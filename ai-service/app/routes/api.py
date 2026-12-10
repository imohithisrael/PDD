import hmac

from flask import Blueprint, current_app, jsonify, request

from app.analysis.ibs import ibs_risk
from app.analysis.patterns import best_worst_days, bloating_triggers, patterns
from app.config import SERVICE_KEY
from app.prediction.predict import run_prediction
from app.prediction.registry import MODEL_IDS, load_model, status
from app.utils.errors import ApiError, clean

bp = Blueprint("api", __name__)


@bp.before_request
def check_key():
    key = current_app.config.get("SERVICE_KEY", SERVICE_KEY)
    if key and request.endpoint != "api.health":
        if not hmac.compare_digest(request.headers.get("X-Service-Key", ""), key):
            raise ApiError(401, "UNAUTHORIZED", "Missing or wrong service key")


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError(400, "VALIDATION_ERROR", "Send a JSON object")
    return data


@bp.get("/health")
def health():
    models = status()
    return jsonify({"status": "ok" if all(m["loaded"] for m in models.values()) else "degraded", "models": models})


@bp.get("/models")
def models():
    out = {}
    for mid in MODEL_IDS:
        _, meta = load_model(mid)
        out[mid] = clean(meta) if meta else {"loaded": False}
    return jsonify(out)


@bp.post("/predict/<model_id>")
def predict(model_id):
    key = model_id.replace("-", "_")
    if key not in MODEL_IDS:
        raise ApiError(404, "NOT_FOUND", "Unknown model")
    return jsonify(clean(run_prediction(key, body())))


@bp.post("/analyze/patterns")
def analyze_patterns():
    return jsonify(clean(patterns(body())))


@bp.post("/analyze/bloating-triggers")
def analyze_bloating():
    return jsonify(clean(bloating_triggers(body())))


@bp.post("/analyze/ibs-risk")
def analyze_ibs():
    return jsonify(clean(ibs_risk(body())))


@bp.post("/analyze/best-worst-days")
def analyze_best_worst():
    return jsonify(clean(best_worst_days(body())))
