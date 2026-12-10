from app import create_app
from app.prediction import registry
from tests.conftest import features


def test_health_reports_loaded_models(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json["status"] == "ok"
    assert all(m["loaded"] for m in r.json["models"].values())


def test_prediction_returns_rules_ml_and_sufficiency_separately(client):
    r = client.post("/predict/food-reaction", json={"features": features(), "context": {"historyDays": 20, "mealCount": 40}})
    assert r.status_code == 200
    body = r.json
    for key in ("ruleBased", "mlModel", "dataSufficiency", "explanation", "limitations", "disclaimer"):
        assert key in body
    ml = body["mlModel"]
    assert ml["available"] is True
    assert abs(sum(ml["classProbabilities"].values()) - 1) < 1e-3
    assert ml["prediction"] in ml["classProbabilities"]
    assert ml["modelVersion"].startswith("food_reaction-")
    assert body["dataSufficiency"]["level"] == "adequate"


def test_same_input_gives_same_output(client):
    payload = {"features": features(fodmap=2, lactose=1)}
    a = client.post("/predict/digestion", json=payload).json
    b = client.post("/predict/digestion", json=payload).json
    assert a["mlModel"]["classProbabilities"] == b["mlModel"]["classProbabilities"]


def test_riskier_meal_moves_results_the_right_way(client):
    calm = features(fodmap=0, fat=0, spice=0, portion=1, prev_reaction_rate=0, exposures=10)
    risky = features(fodmap=2, fat=2, spice=3, lactose=1, gluten=1, portion=3, prev_reaction_rate=0.8, exposures=10)
    a = client.post("/predict/food-reaction", json={"features": calm}).json
    b = client.post("/predict/food-reaction", json={"features": risky}).json
    assert b["mlModel"]["classProbabilities"]["reaction"] > a["mlModel"]["classProbabilities"]["reaction"]
    assert b["ruleBased"]["score"] > a["ruleBased"]["score"]


def test_bloating_explanations_name_real_features(client):
    r = client.post("/predict/bloating", json={"features": features(fodmap=2, eating_speed=3, bloating_history_rate=0.7)}).json
    names = {c["feature"] for c in r["mlModel"]["contributions"]}
    assert names, "expected at least one contributing feature"
    assert names <= set(r["inputs"])


def test_missing_and_out_of_range_inputs_are_rejected(client):
    f = features()
    del f["fodmap"]
    r = client.post("/predict/digestion", json={"features": f})
    assert r.status_code == 400 and r.json["error"]["details"]["fodmap"] == "missing"
    r = client.post("/predict/digestion", json={"features": features(stress=42)})
    assert r.status_code == 400 and "stress" in r.json["error"]["details"]
    r = client.post("/predict/digestion", json={"features": features(fat="lots")})
    assert r.status_code == 400
    assert client.post("/predict/digestion", data="not json", content_type="application/json").status_code == 400
    assert client.post("/predict/unknown-model", json={"features": features()}).status_code == 404


def test_missing_model_files_still_return_rules(client, monkeypatch, tmp_path):
    monkeypatch.setattr(registry, "SAVED_MODELS_DIR", tmp_path)
    registry.clear_cache()
    try:
        r = client.post("/predict/bloating", json={"features": features()}).json
        assert r["mlModel"]["available"] is False
        assert r["ruleBased"]["level"] in {"unlikely", "possible", "likely"}
        assert client.get("/health").json["status"] == "degraded"
    finally:
        registry.clear_cache()


def test_service_key_is_enforced_when_set():
    c = create_app({"TESTING": True, "SERVICE_KEY": "secret-key-123"}).test_client()
    assert c.post("/predict/digestion", json={"features": features()}).status_code == 401
    ok = c.post("/predict/digestion", json={"features": features()}, headers={"X-Service-Key": "secret-key-123"})
    assert ok.status_code == 200
    assert c.get("/health").status_code == 200  # health stays open for container checks


def test_refuses_to_start_without_key_when_required():
    import pytest

    with pytest.raises(RuntimeError):
        create_app({"TESTING": True, "SERVICE_KEY": "", "REQUIRE_KEY": True})
    assert create_app({"TESTING": True, "SERVICE_KEY": "k" * 24, "REQUIRE_KEY": True}) is not None
