import numpy as np
import pandas as pd

from app.config import DISCLAIMER
from app.prediction.registry import load_model
from app.prediction.rules import RULES
from app.preprocessing.features import FEATURE_LABELS, MODEL_FEATURES, validate_features

LIMITATIONS = [
    "The trained model learned from a synthetic educational dataset, not from clinical records.",
    "Model confidence shows how strongly the model leans toward one class. It is not the chance that you have any condition.",
    "The result reflects patterns in the inputs only. It cannot see anything your records do not contain.",
]


def data_sufficiency(context):
    """How much personal history sits behind the inputs. The context comes from the API."""
    context = context if isinstance(context, dict) else {}
    days, meals = int(context.get("historyDays") or 0), int(context.get("mealCount") or 0)
    if days < 3:
        level, note = "none", "Almost no personal history yet, so the result rests on general rules."
    elif days < 14 or meals < 15:
        level, note = "limited", "Less than two weeks of records. Treat the result as a rough guide."
    else:
        level, note = "adequate", "At least two weeks of records back the personal inputs."
    return {"level": level, "historyDays": days, "mealCount": meals, "note": note}


def _explain(model, meta, row, class_index):
    """Occlusion explanation: swap one feature at a time for its training median and see how much the
    probability of the predicted class drops. A big drop means that feature pushed the result.
    All the swapped rows go to the model in one call, which is much faster than one call per feature."""
    import pandas as pd

    names = meta["features"]
    probes = pd.concat([row] * (len(names) + 1), ignore_index=True)
    for i, name in enumerate(names, start=1):
        probes.loc[i, name] = meta["medians"][name]
    proba = model.predict_proba(probes)[:, class_index]
    base = proba[0]
    out = [{"feature": name, "label": FEATURE_LABELS[name], "value": float(row[name].iloc[0]), "effect": round(float(base - proba[i]), 4)}
           for i, name in enumerate(names, start=1)]
    out.sort(key=lambda x: abs(x["effect"]), reverse=True)
    return [x for x in out if abs(x["effect"]) >= 0.005][:5]


def run_prediction(model_id, payload):
    names = MODEL_FEATURES[model_id]
    feats = validate_features(payload, names)
    rules = RULES[model_id](feats)
    sufficiency = data_sufficiency(payload.get("context"))

    model, meta = load_model(model_id)
    if model is None:
        # No silent fallback: the caller still gets the rule-based result, clearly marked as such.
        ml = {"available": False, "reason": "Model files are not available. Run the training script."}
    else:
        row = pd.DataFrame([[feats[n] for n in meta["features"]]], columns=meta["features"])
        classes = meta["classes"]
        order = [list(model.classes_).index(c) for c in classes]
        proba = model.predict_proba(row)[0][order]
        idx = int(np.argmax(proba))
        ml = {
            "available": True,
            "modelId": model_id,
            "modelVersion": meta["version"],
            "algorithm": meta["algorithm"],
            "prediction": classes[idx],
            "classProbabilities": {c: round(float(p), 4) for c, p in zip(classes, proba)},
            "confidence": round(float(proba[idx]), 4),
            "confidenceNote": "How strongly the model leans toward this class. Not the probability of any condition.",
            "contributions": _explain(model, meta, row, order[idx]),
            "trainedOn": "Synthetic educational dataset",
            "evaluation": {k: meta["metrics"][k] for k in ("accuracy", "f1_macro", "roc_auc") if k in meta["metrics"]},
        }

    top = [f["label"].lower() for f in sorted(rules["factors"], key=lambda x: -x["points"])[:3]]
    explanation = (
        f"The rule-based check gave '{rules['level']}' ({rules['score']} of {rules['maxScore']} points)"
        + (f", mainly from: {', '.join(top)}." if top else ", with no strong contributing factors.")
    )
    if ml["available"]:
        explanation += f" The trained model leaned toward '{ml['prediction']}' with {ml['confidence']*100:.0f}% confidence."
    return {
        "modelId": model_id,
        "inputs": feats,
        "ruleBased": rules,
        "mlModel": ml,
        "dataSufficiency": sufficiency,
        "explanation": explanation,
        "limitations": LIMITATIONS,
        "disclaimer": DISCLAIMER,
    }
