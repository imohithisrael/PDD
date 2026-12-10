"""Business logic: the server enforces the app's rules itself instead of trusting the browser."""
from __future__ import annotations

import requests

from conftest import API, case, iso

C = "Business Logic"
A04, A01 = "A04:2021 Insecure Design", "A01:2021 Broken Access Control"


def meal(c, **extra):
    return c.req("POST", "/meals", json={"mealCategory": "lunch", "mealTime": iso(2), "foodItems": [{"foodId": "idli", "quantity": 2}], **extra})


@case("BIZ-001", C, "Records cannot be dated in the future", "Medium", A04, "CWE-20", "400 'Date cannot be in the future'")
def test_future(alice):
    r = alice.req("POST", "/hydration", json={"quantity": 200, "unit": "ml", "recordedAt": "2099-01-01T00:00:00Z"})
    assert r.status_code == 400 and "future" in r.text


@case("BIZ-002", C, "Records cannot be dated before 2000", "Low", A04, "CWE-20", "400")
def test_old(alice):
    assert alice.req("POST", "/hydration", json={"quantity": 200, "unit": "ml", "recordedAt": "1990-01-01T00:00:00Z"}).status_code == 400


@case("BIZ-003", C, "Litres are converted to millilitres on the server", "Low", A04, "", "quantityMl 1500 for 1.5 l")
def test_litres(alice):
    r = alice.req("POST", "/hydration", json={"quantity": 1.5, "unit": "l", "recordedAt": iso()})
    assert r.json()["data"]["quantityMl"] == 1500


@case("BIZ-004", C, "Meal nutrition comes from the catalogue, not the client", "High", A04, "CWE-602", "Client-sent nutrition for a catalogue food is ignored (2 idli = 232 kcal)")
def test_nutrition_server(alice):
    r = alice.req("POST", "/meals", json={"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"foodId": "idli", "quantity": 2, "nutrition": {"kcal": 1}}]})
    assert r.json()["data"]["nutritionalEstimates"]["kcal"] == 232


@case("BIZ-005", C, "Meal score is computed on the server", "High", A04, "CWE-602", "A client-sent mealScore of 100 is replaced")
def test_score_server(alice):
    r = meal(alice, mealScore=100, foodItems=[{"foodId": "samosa", "quantity": 3}])
    assert r.status_code == 201 and r.json()["data"]["mealScore"] != 100


@case("BIZ-006", C, "A record always belongs to the caller", "Critical", A01, "CWE-639", "userId in the body is ignored on create")
def test_owner_create(alice, bob):
    r = meal(alice, userId=bob.id)
    assert r.json()["data"]["userId"] == alice.id


@case("BIZ-007", C, "A record cannot be moved to another user", "Critical", A01, "CWE-639", "userId in an update is ignored")
def test_owner_update(alice, bob):
    rid = meal(alice).json()["data"]["_id"]
    alice.req("PUT", f"/meals/{rid}", json={"userId": bob.id, "notes": "moved?"})
    assert alice.req("GET", f"/meals/{rid}").status_code == 200
    assert bob.req("GET", f"/meals/{rid}").status_code == 404


@case("BIZ-008", C, "Saved food names are unique per user", "Low", A04, "", "409 CONFLICT for the same name in other letter case")
def test_food_unique(fresh):
    body = {"name": "Same Dish", "category": "snack", "diet": "vegan", "serving": "1", "servingG": 10, "nutrition": {}}
    assert fresh.req("POST", "/my-foods", json=body).status_code == 201
    assert fresh.req("POST", "/my-foods", json={**body, "name": "same dish"}).status_code == 409


@case("BIZ-009", C, "Another user's saved food cannot be used in a meal", "High", A01, "CWE-639", "400 Unknown food id")
def test_food_foreign(alice, alice_ids, bob):
    r = bob.req("POST", "/meals", json={"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"foodId": "my-" + alice_ids["myfood"], "quantity": 1}]})
    assert r.status_code == 400


@case("BIZ-010", C, "Only one reintroduction challenge can run at a time", "Medium", A04, "", "409 CHALLENGE_ACTIVE for a second one")
def test_one_challenge(fresh):
    assert fresh.req("POST", "/challenges", json={"foodId": "milk"}).status_code == 201
    assert fresh.req("POST", "/challenges", json={"foodId": "rajma"}).status_code == 409


@case("BIZ-011", C, "Challenge days must be logged in order", "Medium", A04, "", "Logging day 2 first gives 400")
def test_challenge_order(fresh):
    cid = fresh.req("POST", "/challenges", json={"foodId": "milk"}).json()["data"]["_id"]
    assert fresh.req("POST", f"/challenges/{cid}/days", json={"day": 2, "eatenAt": iso(), "symptomScore": 1}).status_code == 400


@case("BIZ-012", C, "A stopped challenge cannot be continued", "Medium", A04, "", "409 CHALLENGE_CLOSED")
def test_challenge_closed(fresh):
    cid = fresh.req("POST", "/challenges", json={"foodId": "milk"}).json()["data"]["_id"]
    fresh.req("POST", f"/challenges/{cid}/stop")
    assert fresh.req("POST", f"/challenges/{cid}/days", json={"day": 1, "eatenAt": iso(), "symptomScore": 1}).status_code in (404, 409)


@case("BIZ-013", C, "Unknown foods cannot start a challenge", "Low", A04, "CWE-20", "400")
def test_challenge_unknown(fresh):
    assert fresh.req("POST", "/challenges", json={"foodId": "unicorn"}).status_code == 400


@case("BIZ-014", C, "CSV import is all or nothing", "High", A04, "CWE-20", "A file with one bad row imports nothing")
def test_import_atomic(fresh):
    before = len(fresh.req("GET", "/hydration").json()["data"])
    csv = f"date,amount_ml\n{iso(30)[:10]},250\n{iso(30)[:10]},99999\n"
    r = fresh.req("POST", "/data/import/water", files={"file": ("w.csv", csv, "text/csv")})
    assert r.status_code == 400 and len(fresh.req("GET", "/hydration").json()["data"]) == before


@case("BIZ-015", C, "Reports cannot cover more than a year", "Low", A04, "CWE-770", "400")
def test_report_range(alice):
    r = alice.req("POST", "/reports/generate", json={"reportType": "weekly", "format": "csv", "from": "2024-01-01", "to": "2026-01-01"})
    assert r.status_code == 400


@case("BIZ-016", C, "Predictions are stored only when asked", "Low", A04, "", "save=false returns no predictionId")
def test_no_save(alice):
    r = alice.req("POST", "/ai/food-reaction", json={"foods": [{"foodId": "idli", "servings": 1}], "mealHour": 9, "save": False})
    assert r.status_code == 201 and r.json()["data"]["predictionId"] is None


@case("BIZ-017", C, "A deleted prediction is gone", "Low", A04, "", "404 after delete")
def test_prediction_delete(fresh):
    pid = fresh.req("POST", "/ai/food-reaction", json={"foods": [{"foodId": "idli", "servings": 1}], "mealHour": 9}).json()["data"]["predictionId"]
    assert fresh.req("DELETE", f"/ai/predictions/{pid}").status_code == 200
    assert fresh.req("GET", f"/ai/predictions/{pid}").status_code == 404


@case("BIZ-018", C, "A symptom cannot be linked to another user's meal", "High", A01, "CWE-639", "400 'The linked meal was not found'")
def test_symptom_link(alice_ids, bob):
    r = bob.req("POST", "/symptoms", json={"symptomType": "gas", "severity": 3, "date": iso(), "associatedMealId": alice_ids["meal"]})
    assert r.status_code == 400


@case("BIZ-019", C, "Meals keep their food details after a saved food is deleted", "Medium", A04, "", "The meal still lists the food by name")
def test_snapshot(fresh):
    fid = fresh.req("POST", "/my-foods", json={"name": "Snapshot dish", "category": "snack", "diet": "vegan", "serving": "1", "servingG": 10, "nutrition": {"kcal": 50}}).json()["data"]["_id"]
    mid = fresh.req("POST", "/meals", json={"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"foodId": f"my-{fid}", "quantity": 1}]}).json()["data"]["_id"]
    fresh.req("DELETE", f"/my-foods/{fid}")
    assert fresh.req("GET", f"/meals/{mid}").json()["data"]["foodItems"][0]["name"] == "Snapshot dish"


@case("BIZ-020", C, "Gut score is stored once per day", "Low", A04, "", "Two calculations on the same day give one history entry for today")
def test_gut_score_daily(alice):
    alice.req("POST", "/gut-score/calculate")
    alice.req("POST", "/gut-score/calculate")
    hist = alice.req("GET", "/gut-score/history").json()["data"]
    days = [h.get("day") or h.get("calculatedAt", "")[:10] for h in (hist if isinstance(hist, list) else hist.get("history", []))]
    assert len(days) == len(set(days))


@case("BIZ-021", C, "Account deletion removes every record", "Critical", "A04:2021 Insecure Design", "CWE-212", "Logging in fails and the old token sees nothing")
def test_delete_everything(fresh):
    fresh.seed()
    assert fresh.req("DELETE", "/users/account", json={"password": fresh.password}).status_code == 200
    r = fresh.req("GET", "/meals")
    assert r.status_code in (401, 404) or r.json()["data"] == []


@case("BIZ-022", C, "Two sessions of one user are independent", "Medium", "A07:2021 Identification and Authentication Failures", "", "Logging out one leaves the other working")
def test_two_sessions(alice):
    a = requests.Session()
    b = requests.Session()
    for s in (a, b):
        s.post(API + "/auth/login", json={"email": alice.email, "password": alice.password}, timeout=30)
    a.post(API + "/auth/logout", timeout=30)
    assert b.post(API + "/auth/refresh", timeout=30).status_code == 200


@case("BIZ-023", C, "Foods outside the catalogue are marked as estimates", "Low", A04, "", "A one-off food has nutrition.isEstimate = true")
def test_one_off(alice):
    r = alice.req("POST", "/meals", json={"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"name": "Grandma special", "quantity": 1}]})
    assert r.json()["data"]["foodItems"][0]["nutrition"]["isEstimate"] is True


@case("BIZ-024", C, "Water per entry is limited to 5 litres", "Low", A04, "CWE-20", "5001 ml refused, 5000 ml accepted")
def test_water_limit(alice):
    assert alice.req("POST", "/hydration", json={"quantity": 5001, "unit": "ml", "recordedAt": iso()}).status_code == 400
    assert alice.req("POST", "/hydration", json={"quantity": 5000, "unit": "ml", "recordedAt": iso()}).status_code == 201


@case("BIZ-025", C, "Meal plan never suggests fried, sugary or alcoholic items", "Medium", A04, "", "No such tags in the plan")
def test_plan_rules(alice):
    plan = alice.req("GET", "/meal-plan").text
    for tag in ("fried", "added-sugar", "alcohol", "carbonated"):
        assert f'"{tag}"' not in plan


@case("BIZ-026", C, "Jain diet plans leave out root vegetables", "Medium", A04, "", "No onion, garlic or potato in a Jain plan")
def test_jain_plan(fresh):
    fresh.req("PUT", "/users/profile", json={"dietaryProfile": {"dietType": "jain"}})
    plan = fresh.req("GET", "/meal-plan").text.lower()
    for plant in ('"onion"', '"garlic"', '"potato"'):
        assert plant not in plan


@case("BIZ-027", C, "Import types are limited to the four supported kinds", "Low", A04, "CWE-20", "404 for an unsupported kind")
def test_import_kind(alice):
    r = alice.req("POST", "/data/import/meals", files={"file": ("m.csv", "a\n", "text/csv")})
    assert r.status_code == 404


@case("BIZ-028", C, "The demo seed cannot be started over HTTP", "High", "A05:2021 Security Misconfiguration", "CWE-749", "No seed or admin routes exist")
def test_no_seed_route(alice):
    for path in ("/seed", "/admin", "/debug", "/users"):
        assert alice.req("POST", path).status_code in (401, 404)


@case("BIZ-029", C, "Predictions of the food simulator are labelled with method and model version", "Low", "A04:2021 Insecure Design", "", "Each part says whether it came from a model or from rules, and a disclaimer is attached")
def test_prediction_labels(alice):
    d = alice.req("POST", "/ai/food-reaction", json={"foods": [{"foodId": "curd-rice", "servings": 1}], "mealHour": 21, "save": False}).json()["data"]
    assert d["disclaimer"] and d["acidity"]["method"] == "rule-based"
    assert "modelVersion" in str(d["reaction"]) or "method" in str(d["reaction"])


@case("BIZ-030", C, "Pages past the end return an empty list, not an error", "Low", A04, "", "200 with an empty array")
def test_far_page(alice):
    r = alice.req("GET", "/meals?page=9999")
    assert r.status_code == 200 and r.json()["data"] == []
