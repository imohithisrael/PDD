import json

import numpy as np
import pandas as pd

from app.config import DATASETS_DIR, SAVED_MODELS_DIR
from app.prediction.registry import MODEL_IDS, load_model
from app.preprocessing.features import MODEL_FEATURES
from training import generate_datasets


def test_every_model_loads_with_matching_metadata():
    for mid in MODEL_IDS:
        model, meta = load_model(mid)
        assert model is not None, mid
        assert meta["features"] == MODEL_FEATURES[mid]
        assert meta["dataset"]["synthetic"] is True
        assert set(meta["medians"]) == set(meta["features"])


def test_models_beat_both_baselines_on_held_out_data():
    for mid in MODEL_IDS:
        _, meta = load_model(mid)
        m = meta["metrics"]
        assert m["f1_macro"] > m["baselines"]["majority_class"]["f1_macro"]
        assert m["f1_macro"] > m["baselines"]["rule_layer"]["f1_macro"]
        assert 0.5 < m["roc_auc"] <= 1


def test_saved_metrics_match_a_fresh_evaluation():
    """The metrics in the json must be reproducible, not typed in by hand."""
    from sklearn.model_selection import train_test_split

    for mid in MODEL_IDS:
        model, meta = load_model(mid)
        df = pd.read_csv(DATASETS_DIR / f"{mid}_synthetic.csv")
        _, X_test, _, y_test = train_test_split(df[meta["features"]], df["label"], test_size=0.2, stratify=df["label"], random_state=meta["split"]["seed"])
        order = [list(model.classes_).index(c) for c in meta["classes"]]
        pred = np.array(meta["classes"])[model.predict_proba(X_test)[:, order].argmax(1)]
        assert round(float((pred == y_test.values).mean()), 4) == meta["metrics"]["accuracy"]


def test_dataset_generation_is_reproducible(tmp_path, monkeypatch):
    monkeypatch.setattr(generate_datasets, "DATASETS_DIR", tmp_path)
    generate_datasets.main()
    for mid in MODEL_IDS:
        fresh = pd.read_csv(tmp_path / f"{mid}_synthetic.csv")
        saved = pd.read_csv(DATASETS_DIR / f"{mid}_synthetic.csv")
        pd.testing.assert_frame_equal(fresh, saved)


def test_plots_exist():
    for mid in MODEL_IDS:
        assert (SAVED_MODELS_DIR / "plots" / f"{mid}_confusion.png").exists()
        assert (SAVED_MODELS_DIR / "plots" / f"{mid}_roc.png").exists()


def test_model_with_wrong_hash_is_not_loaded(tmp_path, monkeypatch):
    import json
    import shutil

    from app.prediction import registry

    for name in ("bloating.joblib", "bloating.json"):
        shutil.copy(registry.SAVED_MODELS_DIR / name, tmp_path / name)
    meta = json.loads((tmp_path / "bloating.json").read_text())
    meta["sha256"] = "0" * 64
    (tmp_path / "bloating.json").write_text(json.dumps(meta))
    monkeypatch.setattr(registry, "SAVED_MODELS_DIR", tmp_path)
    registry.clear_cache()
    try:
        assert registry.load_model("bloating") == (None, None)
    finally:
        registry.clear_cache()


def test_shipped_models_pass_their_hash_check():
    from app.prediction import registry

    registry.clear_cache()
    for mid in registry.MODEL_IDS:
        model, meta = registry.load_model(mid)
        assert model is not None and len(meta["sha256"]) == 64
