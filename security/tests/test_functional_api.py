"""Functional API tests: every route answers its normal request correctly. One case per route.

The cases run in order inside one worker (create, read, update, delete) using an account made just for
this module, so nothing here touches data the other modules depend on."""
from __future__ import annotations

import os
import time

import pytest
import requests

from conftest import AI_KEY, AI_URL, API, API_URL, Client, iso
from endpoints import AI_ROUTES, ROUTES

C = "Functional API"
STATE: dict = {}


@pytest.fixture(scope="module")
def fx() -> Client:
    c = Client("func").register()
    STATE.update(c.seed())
    return c


RECORDS = {
    "/my-foods": {"name": "Func dish", "category": "snack", "diet": "vegan", "serving": "1 bowl", "servingG": 120, "nutrition": {"kcal": 140}},
    "/meals": {"mealCategory": "dinner", "mealTime": iso(5), "foodItems": [{"foodId": "chapati", "quantity": 2}]},
    "/symptoms": {"symptomType": "gas", "severity": 3, "date": iso(4)},
    "/hydration": {"quantity": 300, "unit": "ml", "recordedAt": iso(3)},
    "/wellness/sleep": {"sleepDuration": 6.5, "sleepQuality": 3, "recordedAt": iso(20)},
    "/wellness/mood": {"mood": 4, "stressLevel": 2, "recordedAt": iso(2)},
    "/stool": {"bristolType": 3, "recordedAt": iso(6)},
    "/cravings": {"craving": "salty", "intensity": 2, "recordedAt": iso(7)},
}
UPDATES = {"/my-foods": {"servingG": 150}, "/meals": {"notes": "edited"}, "/symptoms": {"severity": 4}, "/hydration": {"quantity": 350},
           "/wellness/sleep": {"sleepQuality": 4}, "/wellness/mood": {"stressLevel": 3}, "/stool": {"bristolType": 4}, "/cravings": {"intensity": 3}}


def run(fx: Client, method: str, path: str):
    """Sends the normal request for a route and returns the response."""
    base = path.replace("/api/v1", "")
    rec = next((r for r in RECORDS if base == r or base == r + "/:id"), None)
    if base == "/health":
        return requests.get(API_URL + "/health", timeout=30)
    if base == "/auth/register":
        c = Client("reg")
        r = c.req("POST", "/auth/register", auth=False, json={"name": "Func", "email": c.email, "password": c.password})
        c.token = r.json().get("data", {}).get("accessToken", "")
        c.delete()
        return r
    if base == "/auth/login":
        return requests.post(API + "/auth/login", json={"email": fx.email, "password": fx.password}, timeout=30)
    if base == "/auth/refresh":
        return fx.req("POST", "/auth/refresh", auth=False)
    if base == "/auth/logout":
        c = Client("out").register(onboard=False)
        r = c.req("POST", "/auth/logout", auth=False)
        c.delete()
        return r
    if base == "/auth/logout-all":
        c = Client("all").register(onboard=False)
        r = c.req("POST", "/auth/logout-all")
        time.sleep(1.1)  # tokens issued in the same second as the sign-out are refused too
        c.login().delete()
        return r
    if base == "/auth/demo":
        r = requests.post(API + "/auth/demo", timeout=60)
        token = r.json().get("data", {}).get("accessToken")
        if token:  # end the sandbox straight away so it does not wait a day to be cleaned up
            requests.delete(API + "/users/account", headers={"Authorization": f"Bearer {token}"}, json={}, timeout=30)
        return r
    if base == "/auth/forgot-password":
        return requests.post(API + "/auth/forgot-password", json={"email": fx.email}, timeout=30)
    if base == "/auth/reset-password":
        pytest.skip("Needs the reset link from the email; the local test stack has no mail server (SMTP_URL unset)")
    if base == "/users/account" and method == "DELETE":
        c = Client("del").register(onboard=False)
        return c.req("DELETE", "/users/account", json={"password": c.password})
    if base == "/users/profile" and method == "PUT":
        return fx.req("PUT", "/users/profile", json={"body": {"heightCm": 168, "weightKg": 60}})
    if base == "/users/preferences":
        return fx.req("PUT", "/users/preferences", json={"theme": "dark"})
    if base == "/contact":
        if os.environ.get("WRITE_PUBLIC") != "1":
            pytest.skip("Writes a contact message; run with WRITE_PUBLIC=1 against a test deployment")
        return requests.post(API + "/contact", json={"name": "Func", "email": "f@example.com", "message": "Functional test message."}, timeout=30)
    if rec:
        if method == "POST":
            r = fx.req("POST", rec, json=RECORDS[rec])
            STATE[rec] = r.json().get("data", {}).get("_id")
            return r
        if method == "GET" and base == rec:
            return fx.req("GET", rec)
        rid = STATE.get(rec)
        if method == "GET":
            return fx.req("GET", f"{rec}/{rid}")
        if method == "PUT":
            return fx.req("PUT", f"{rec}/{rid}", json=UPDATES[rec])
        if method == "DELETE":
            return fx.req("DELETE", f"{rec}/{rid}")
    if base == "/ai/food-reaction":
        return fx.req("POST", base, json={"foods": [{"foodId": "curd-rice", "servings": 1}], "mealHour": 21})
    if base in ("/ai/digestion-analysis", "/ai/bloating-analysis", "/ai/ibs-risk-explorer", "/ai/personalised-insights", "/gut-score/calculate"):
        return fx.req("POST", base, json={})
    if base.startswith("/ai/predictions/:id"):
        return fx.req(method, f"/ai/predictions/{STATE.get('prediction')}")
    if base == "/reports/generate":
        r = fx.req("POST", base, json={"reportType": "weekly", "format": "pdf"})
        STATE["report2"] = r.json().get("data", {}).get("_id")
        return r
    if base.startswith("/reports/:id"):
        return fx.req(method, base.replace(":id", STATE["report2"]))
    if base == "/data/import/template/:kind":
        return fx.req("GET", "/data/import/template/water")
    if base == "/data/import/:kind":
        return fx.req("POST", "/data/import/water", files={"file": ("w.csv", f"date,amount_ml\n{iso(30)[:10]},250\n", "text/csv")})
    if base == "/foods/:id":
        return fx.req("GET", "/foods/masala-dosa")
    if base == "/challenges" and method == "POST":
        r = fx.req("POST", base, json={"foodId": "rajma"})
        if r.status_code == 409:  # the seed already started one; stop it and start again
            fx.req("POST", f"/challenges/{STATE['challenge']}/stop")
            r = fx.req("POST", base, json={"foodId": "rajma"})
        STATE["challenge2"] = r.json().get("data", {}).get("_id")
        return r
    if base == "/challenges/:id":
        return fx.req(method, f"/challenges/{STATE.get('challenge2') or STATE.get('challenge')}")
    if base == "/challenges/:id/days":
        return fx.req("POST", f"/challenges/{STATE['challenge2']}/days", json={"day": 1, "eatenAt": iso(1), "symptomScore": 1})
    if base == "/challenges/:id/stop":
        return fx.req("POST", f"/challenges/{STATE['challenge2']}/stop")
    return fx.req(method, base)


# Deletes go last so the reads and updates find their records.
ORDERED = sorted(ROUTES, key=lambda r: (r["method"] == "DELETE", r["path"].endswith("/stop")))


@pytest.mark.parametrize("method,path", [
    pytest.param(r["method"], r["path"], id=f"API-{i:03d}", marks=pytest.mark.case(
        id=f"API-{i:03d}", category=C, title=f"{r['method']} {r['path']} handles a normal request", severity="Medium", owasp="", cwe="",
        expected="2xx with success: true (a file for downloads)"))
    for i, r in enumerate(ORDERED, start=1)
])
def test_route(fx, method, path):
    r = run(fx, method, path)
    assert 200 <= r.status_code < 300, (r.status_code, r.text[:300])
    if r.headers.get("content-type", "").startswith("application/json") and path != "/health" and "attachment" not in r.headers.get("content-disposition", ""):
        assert r.json()["success"] is True


AI_BODIES = {
    "/predict/digestion": {"features": {}},
    "/predict/food_reaction": {"features": {}},
    "/predict/bloating": {"features": {}},
    "/analyze/patterns": {"meals": [], "symptoms": []},
    "/analyze/bloating-triggers": {"meals": [], "symptoms": []},
    "/analyze/ibs-risk": {"symptoms": [], "stools": [], "days": 14},
    "/analyze/best-worst-days": {"days": []},
}


@pytest.mark.parametrize("method,path", [
    pytest.param(r["method"], r["path"], id=f"API-{len(ORDERED) + i:03d}", marks=pytest.mark.case(
        id=f"API-{len(ORDERED) + i:03d}", category=C, title=f"AI service {r['method']} {r['path']} answers the API's request", severity="Medium", owasp="", cwe="",
        expected="200 for a well-formed request with the service key, or 400 for an empty feature set; never 500"))
    for i, r in enumerate(AI_ROUTES, start=1)
])
def test_ai_route(method, path):
    if not AI_URL:
        pytest.skip("AI_URL not set; the AI service is internal and not reachable from here")
    r = requests.request(method, AI_URL + path, json=AI_BODIES.get(path), headers={"X-Service-Key": AI_KEY}, timeout=30)
    assert r.status_code in (200, 400), (r.status_code, r.text[:200])
