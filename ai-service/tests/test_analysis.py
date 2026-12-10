from datetime import date, datetime, timedelta

import numpy as np

from app.analysis.ibs import ibs_risk
from app.analysis.patterns import best_worst_days, bloating_triggers, food_associations, patterns

START = date(2026, 10, 1)


def build(days=30, seed=1, stress_link=True):
    """A synthetic user: curd rice is followed by bloating, idli is not, and stress tracks symptoms."""
    rng = np.random.default_rng(seed)
    meals, symptoms, mood, sleep, stool, water = [], [], [], [], [], []
    for d in range(days):
        day = START + timedelta(days=d)
        ds = day.isoformat()
        stress = int(rng.integers(2, 10))
        mood.append({"day": ds, "mood": 3, "stress": stress})
        sleep.append({"day": ds, "hours": float(rng.normal(7, 1)), "quality": 3})
        stool.append({"day": ds, "bristolType": int(rng.choice([3, 4, 4, 6]))})
        water.append({"day": ds, "ml": 2000})
        t1 = datetime(day.year, day.month, day.day, 8)
        meals.append({"id": f"b{d}", "day": ds, "time": t1.isoformat(), "speed": "normal", "portion": "medium", "score": 70,
                      "foods": [{"id": "idli", "name": "Idli", "tags": ["fermented"]}]})
        t2 = datetime(day.year, day.month, day.day, 13)
        has_curd = d % 2 == 0
        foods = [{"id": "curd-rice", "name": "Curd rice", "tags": ["dairy", "lactose"]}] if has_curd else [{"id": "rice", "name": "Rice", "tags": []}]
        meals.append({"id": f"l{d}", "day": ds, "time": t2.isoformat(), "speed": "fast" if has_curd else "normal", "portion": "medium", "score": 50, "foods": foods})
        if has_curd:
            symptoms.append({"day": ds, "time": (t2 + timedelta(hours=2)).isoformat(), "type": "bloating", "severity": 6 if not stress_link else 3 + stress // 2})
        elif stress_link and stress >= 8:
            symptoms.append({"day": ds, "time": datetime(day.year, day.month, day.day, 20).isoformat(), "type": "gas", "severity": 4})
    return {"meals": meals, "symptoms": symptoms, "mood": mood, "sleep": sleep, "stool": stool, "water": water}


def test_food_association_finds_the_planted_trigger_and_clears_the_safe_food():
    res = food_associations(build())
    by_key = {f["key"]: f for f in res["foods"]}
    assert by_key["curd-rice"]["patternStrength"] == "strong"
    assert by_key["curd-rice"]["badge"] == "trigger"
    assert by_key["idli"]["reactionRate"] == 0
    assert by_key["idli"]["badge"] == "safe"
    assert by_key["curd-rice"]["medianHoursToSymptom"] == 2.0
    assert res["dataSufficiency"]["level"] == "adequate"


def test_two_reactions_are_not_enough_to_call_a_trigger():
    from app.analysis.patterns import _strength
    assert _strength(4, 0.5, 1.6, 0.3, 2) == "weak"
    assert _strength(4, 0.75, 1.9, 0.4, 3) == "moderate"
    assert _strength(6, 0.83, 2.1, 0.4, 5) == "strong"
    assert _strength(3, 1.0, None, 0, 3) == "moderate"  # other meals never caused symptoms


def test_food_association_refuses_to_judge_tiny_samples():
    res = food_associations(build(days=2))
    assert res["dataSufficiency"]["level"] == "insufficient"
    assert all(f["patternStrength"] == "insufficient" for f in res["foods"])
    assert all(f["badge"] in ("watch", "not-enough-data") for f in res["foods"])


def test_correlation_reports_n_and_ci_and_never_claims_causation():
    res = patterns(build())
    stress = next(c for c in res["correlations"] if c["x"] == "stress" and c["y"] == "symptom_burden")
    assert stress["available"] and stress["r"] > 0.3
    assert stress["n"] == 30
    assert stress["ci95"][0] < stress["r"] < stress["ci95"][1]
    assert "does not show that one causes the other" in stress["interpretation"]


def test_correlation_is_withheld_with_too_few_days():
    res = patterns(build(days=6))
    assert all(not c["available"] for c in res["correlations"])
    assert "at least 10" in res["correlations"][0]["reason"]


def test_bloating_context_compares_groups():
    res = bloating_triggers(build())
    speed = next(f for f in res["contextFactors"] if f["factor"] == "Eating speed")
    assert speed["available"] and speed["groupA"]["rate"] > speed["groupB"]["rate"]


def test_best_and_worst_days_point_at_the_trigger():
    res = best_worst_days(build())
    assert res["available"]
    assert res["worst"]["symptomBurden"] > res["best"]["symptomBurden"]
    assert res["moreOnWorstDays"][0]["key"] == "curd-rice"
    assert best_worst_days(build(days=4))["available"] is False


def test_ibs_indicator_needs_a_week_and_returns_a_timeline():
    assert ibs_risk(build(days=5))["available"] is False
    res = ibs_risk(build())
    assert res["available"] and len(res["timeline"]) == 30
    assert res["latest"]["level"] in {"low", "moderate", "elevated"}
    assert 0 <= res["latest"]["indicator"] <= 100
    assert "not a diagnosis" in res["limitations"][0]


def test_empty_input_is_handled(client):
    for path in ("/analyze/patterns", "/analyze/bloating-triggers", "/analyze/ibs-risk", "/analyze/best-worst-days"):
        r = client.post(path, json={})
        assert r.status_code == 200, path
    assert client.post("/analyze/patterns", json={"meals": "nope"}).status_code == 400
    assert client.post("/analyze/patterns", json={"meals": [{"day": "2026-10-01"}]}).status_code == 400
