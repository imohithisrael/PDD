"""Loads trained models and their metadata from saved_models/. Nothing is trained at request time.

Model files are pickles (joblib), and loading a pickle can run code. Two things keep that safe here:
the files ship inside the image and are never uploaded at run time, and each file's SHA-256 must match
the hash written into its metadata when it was trained, so a swapped or damaged file is not loaded.
"""
import hashlib
import json
import logging
import threading

import joblib

from app.config import SAVED_MODELS_DIR

MODEL_IDS = ("digestion", "food_reaction", "bloating")
_cache = {}
_lock = threading.Lock()


def load_model(model_id):
    """Returns (pipeline, metadata), or (None, None) when the files are missing or unreadable."""
    with _lock:
        if model_id in _cache:
            return _cache[model_id]
        model_path = SAVED_MODELS_DIR / f"{model_id}.joblib"
        meta_path = SAVED_MODELS_DIR / f"{model_id}.json"
        try:
            meta = json.loads(meta_path.read_text())
            expected = meta.get("sha256")
            actual = hashlib.sha256(model_path.read_bytes()).hexdigest()
            if not expected or expected != actual:
                logging.getLogger(__name__).error("Model %s failed its hash check and was not loaded", model_id)
                return None, None
            pipeline = joblib.load(model_path)
            # Trained with n_jobs=-1. For one row at a time, starting a pool of threads costs far more than
            # the prediction itself, so predictions run on one thread.
            for step in getattr(pipeline, "named_steps", {}).values():
                if hasattr(step, "n_jobs"):
                    step.n_jobs = 1
        except Exception:
            return None, None
        _cache[model_id] = (pipeline, meta)
        return _cache[model_id]


def clear_cache():
    with _lock:
        _cache.clear()


def status():
    out = {}
    for mid in MODEL_IDS:
        model, meta = load_model(mid)
        out[mid] = {"loaded": model is not None, "version": meta["version"] if meta else None}
    return out
