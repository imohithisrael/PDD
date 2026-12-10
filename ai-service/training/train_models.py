"""Trains, evaluates and saves GutGenome's three models.

Steps for each model:
  1. Load its synthetic dataset.
  2. Stratified 80/20 train/test split with a fixed seed. The test set is not touched until step 5.
  3. 5-fold cross-validation on the training set only (macro F1).
  4. Fit the pipeline on the whole training set. Scaling lives inside the pipeline, so it learns from
     training data only, which keeps test data from leaking in.
  5. Evaluate once on the test set: accuracy, precision, recall, F1, confusion matrix, ROC-AUC.
     Two baselines are reported next to the model: always guessing the most common class, and the
     transparent rule layer from app/prediction/rules.py.
  6. Save the model (joblib), its metadata (json) and evaluation plots.

Run: python -m training.train_models   (from the ai-service folder)
"""
import hashlib
import json
import platform
from datetime import datetime, timezone

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import sklearn  # noqa: E402
from sklearn.ensemble import RandomForestClassifier  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score, recall_score,  # noqa: E402
                             roc_auc_score, roc_curve)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split  # noqa: E402
from sklearn.pipeline import Pipeline  # noqa: E402
from sklearn.preprocessing import StandardScaler  # noqa: E402

from app.config import DATASETS_DIR, SAVED_MODELS_DIR  # noqa: E402
from app.prediction.rules import RULES  # noqa: E402
from app.preprocessing.features import FEATURE_LABELS, MODEL_FEATURES  # noqa: E402

SEED = 42
VERSION = "1.0.0"

SPECS = {
    "digestion": {
        "title": "Digestive symptom pattern classifier",
        "algorithm": "Random Forest",
        "classes": ["settled", "mild-discomfort", "marked-discomfort"],
        "pipeline": lambda: Pipeline([("model", RandomForestClassifier(n_estimators=300, max_depth=10, min_samples_leaf=5, class_weight="balanced", random_state=SEED, n_jobs=-1))]),
        # rule level -> class, used only for the rule baseline
        "rule_map": {"low": "settled", "moderate": "mild-discomfort", "elevated": "marked-discomfort"},
    },
    "food_reaction": {
        "title": "Food reaction classifier",
        "algorithm": "Logistic Regression",
        "classes": ["no-reaction", "reaction"],
        "pipeline": lambda: Pipeline([("scale", StandardScaler()), ("model", LogisticRegression(max_iter=2000, class_weight="balanced", random_state=SEED))]),
        "rule_map": {"unlikely": "no-reaction", "possible": "no-reaction", "likely": "reaction"},
    },
    "bloating": {
        "title": "Bloating pattern classifier",
        "algorithm": "Random Forest",
        "classes": ["no-bloating", "bloating"],
        "pipeline": lambda: Pipeline([("model", RandomForestClassifier(n_estimators=300, max_depth=8, min_samples_leaf=5, class_weight="balanced", random_state=SEED, n_jobs=-1))]),
        "rule_map": {"unlikely": "no-bloating", "possible": "no-bloating", "likely": "bloating"},
    },
}


def metrics_for(y_true, y_pred, classes):
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision_macro": round(float(precision_score(y_true, y_pred, labels=classes, average="macro", zero_division=0)), 4),
        "recall_macro": round(float(recall_score(y_true, y_pred, labels=classes, average="macro", zero_division=0)), 4),
        "f1_macro": round(float(f1_score(y_true, y_pred, labels=classes, average="macro", zero_division=0)), 4),
    }


def plot_confusion(cm, classes, title, path):
    fig, ax = plt.subplots(figsize=(4.6, 4))
    ax.imshow(cm, cmap="Greens")
    ax.set_xticks(range(len(classes)), classes, rotation=30, ha="right", fontsize=8)
    ax.set_yticks(range(len(classes)), classes, fontsize=8)
    for i in range(len(classes)):
        for j in range(len(classes)):
            ax.text(j, i, cm[i][j], ha="center", va="center", fontsize=10, color="white" if cm[i][j] > cm.max() * 0.55 else "black")
    ax.set_xlabel("Predicted")
    ax.set_ylabel("Actual")
    ax.set_title(title, fontsize=10)
    fig.tight_layout()
    fig.savefig(path, dpi=130)
    plt.close(fig)


def plot_roc(y_test, proba, classes, title, path):
    fig, ax = plt.subplots(figsize=(4.6, 4))
    if len(classes) == 2:
        fpr, tpr, _ = roc_curve((y_test == classes[1]).astype(int), proba[:, 1])
        ax.plot(fpr, tpr, label=classes[1])
    else:
        for k, c in enumerate(classes):
            fpr, tpr, _ = roc_curve((y_test == c).astype(int), proba[:, k])
            ax.plot(fpr, tpr, label=c)
    ax.plot([0, 1], [0, 1], linestyle="--", color="grey", linewidth=1)
    ax.set_xlabel("False positive rate")
    ax.set_ylabel("True positive rate")
    ax.set_title(title, fontsize=10)
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(path, dpi=130)
    plt.close(fig)


def train_one(model_id, spec):
    features = MODEL_FEATURES[model_id]
    df = pd.read_csv(DATASETS_DIR / f"{model_id}_synthetic.csv")
    X, y = df[features], df["label"]
    classes = spec["classes"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=SEED)

    pipe = spec["pipeline"]()
    cv = cross_val_score(pipe, X_train, y_train, cv=StratifiedKFold(5, shuffle=True, random_state=SEED), scoring="f1_macro")
    pipe.fit(X_train, y_train)

    # Reorder probability columns to our class order so every consumer sees the same order.
    order = [list(pipe.classes_).index(c) for c in classes]
    proba = pipe.predict_proba(X_test)[:, order]
    y_pred = np.array(classes)[proba.argmax(1)]

    m = metrics_for(y_test, y_pred, classes)
    if len(classes) == 2:
        m["roc_auc"] = round(float(roc_auc_score((y_test == classes[1]).astype(int), proba[:, 1])), 4)
    else:
        # Macro one-vs-rest AUC, worked out per class so our own class order can be kept.
        m["roc_auc"] = round(float(np.mean([roc_auc_score((y_test == c).astype(int), proba[:, k]) for k, c in enumerate(classes)])), 4)
    m["per_class"] = {
        c: {"precision": round(float(precision_score(y_test, y_pred, labels=[c], average="macro", zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, y_pred, labels=[c], average="macro", zero_division=0)), 4),
            "support": int((y_test == c).sum())}
        for c in classes
    }
    cm = confusion_matrix(y_test, y_pred, labels=classes)
    m["confusion_matrix"] = {"labels": classes, "matrix": cm.tolist()}
    m["cv_f1_macro"] = {"mean": round(float(cv.mean()), 4), "std": round(float(cv.std()), 4), "folds": 5}

    majority = y_train.value_counts().idxmax()
    rule_pred = [spec["rule_map"][RULES[model_id]({k: float(v) for k, v in row.items()})["level"]] for row in X_test.to_dict("records")]
    m["baselines"] = {
        "majority_class": {"predicts": majority, **metrics_for(y_test, np.full(len(y_test), majority), classes)},
        "rule_layer": metrics_for(y_test, np.array(rule_pred), classes),
    }

    if hasattr(pipe.named_steps["model"], "feature_importances_"):
        imp = pipe.named_steps["model"].feature_importances_
    else:
        imp = np.abs(pipe.named_steps["model"].coef_).mean(0)
        imp = imp / imp.sum()
    importance = sorted(({"feature": f, "label": FEATURE_LABELS[f], "importance": round(float(v), 4)} for f, v in zip(features, imp)), key=lambda x: -x["importance"])

    plots = SAVED_MODELS_DIR / "plots"
    plots.mkdir(parents=True, exist_ok=True)
    plot_confusion(cm, classes, f"{spec['title']}\nconfusion matrix (test set)", plots / f"{model_id}_confusion.png")
    plot_roc(y_test, proba, classes, f"{spec['title']}\nROC curve (test set)", plots / f"{model_id}_roc.png")

    meta = {
        "modelId": model_id, "title": spec["title"], "version": f"{model_id}-{VERSION}", "algorithm": spec["algorithm"],
        "features": features, "featureLabels": {f: FEATURE_LABELS[f] for f in features}, "classes": classes,
        "medians": {f: float(X_train[f].median()) for f in features},
        "metrics": m, "featureImportance": importance,
        "dataset": {"file": f"datasets/{model_id}_synthetic.csv", "rows": int(len(df)), "train": int(len(X_train)), "test": int(len(X_test)),
                    "synthetic": True, "labelCounts": {k: int(v) for k, v in y.value_counts().items()}},
        "split": {"method": "stratified train/test", "testSize": 0.2, "seed": SEED},
        "trainedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "environment": {"python": platform.python_version(), "sklearn": sklearn.__version__},
        "intendedUse": "Educational demonstration of an ML pipeline inside GutGenome. Not for diagnosis or treatment.",
        "limitations": [
            "Trained on synthetic data whose labels come from a known formula. High scores show the model learned that formula, not real biology.",
            "Not validated on real people. Results must not be treated as medical findings.",
            "Confidence is how strongly the model leans to one class, not the chance of having any condition.",
        ],
    }
    SAVED_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    model_path = SAVED_MODELS_DIR / f"{model_id}.joblib"
    joblib.dump(pipe, model_path)
    # The service only loads a model whose file still matches this hash (see app/prediction/registry.py).
    meta["sha256"] = hashlib.sha256(model_path.read_bytes()).hexdigest()
    (SAVED_MODELS_DIR / f"{model_id}.json").write_text(json.dumps(meta, indent=2))
    return meta


def main():
    for model_id, spec in SPECS.items():
        meta = train_one(model_id, spec)
        m = meta["metrics"]
        b = m["baselines"]
        print(f"{model_id:14s} {spec['algorithm']:20s} acc={m['accuracy']:.3f} f1={m['f1_macro']:.3f} auc={m['roc_auc']:.3f} "
              f"cvF1={m['cv_f1_macro']['mean']:.3f}  | majority f1={b['majority_class']['f1_macro']:.3f}  rules f1={b['rule_layer']['f1_macro']:.3f}")


if __name__ == "__main__":
    main()
