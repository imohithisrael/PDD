"""Shared set-up for the API security and functional suite.

Rules this suite follows (from the assessment brief): detection only, nothing destructive, and no
real user's data is read or changed. Every request that writes data uses throwaway accounts the
suite creates itself and deletes at the end.

Settings (environment variables):
    API_URL     the API root, for example http://localhost:5000 (required)
    AI_URL      the AI service root, for the internal-API checks (optional)
    AI_KEY      the AI service key, for the internal happy-path checks (optional)
"""
from __future__ import annotations

import json
import os
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))

API_URL = os.environ.get("API_URL", "").rstrip("/")
if not API_URL:
    raise SystemExit("Set API_URL, for example API_URL=http://localhost:5000")
API = API_URL + "/api/v1"
AI_URL = os.environ.get("AI_URL", "").rstrip("/")
AI_KEY = os.environ.get("AI_KEY", "")
PASSWORD = "Sec-Passw0rd-" + uuid.uuid4().hex[:6]
RAW = Path(__file__).parent / "results" / f"raw-{os.environ.get('RESULTS_NAME', os.environ.get('PYTEST_XDIST_WORKER', 'main'))}.json"
RESULTS: dict[str, dict] = {}
CREATED: list["Client"] = []
TIMEOUT = float(os.environ.get("REQUEST_TIMEOUT", "30"))


def case(cid: str, category: str, title: str, severity: str = "Medium", owasp: str = "", cwe: str = "", expected: str = ""):
    return pytest.mark.case(id=cid, category=category, title=title, severity=severity, owasp=owasp, cwe=cwe, expected=expected)


def numbered(prefix: str, category: str, rows: list[dict], start: int = 1):
    return [pytest.param(*r["args"], id=f"{prefix}-{i:03d}", marks=case(f"{prefix}-{i:03d}", category, r["title"], r.get("severity", "Medium"),
                                                                         r.get("owasp", ""), r.get("cwe", ""), r.get("expected", "")))
            for i, r in enumerate(rows, start=start)]


def iso(hours_ago: float = 1) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours_ago)).isoformat().replace("+00:00", "Z")


class Client:
    """A throwaway user talking to the API, with its own cookie jar (for the refresh cookie)."""

    def __init__(self, label: str):
        self.s = requests.Session()
        self.email = f"sec-{label}-{uuid.uuid4().hex[:10]}@example.com"
        self.password = PASSWORD
        self.token = ""
        self.id = ""

    def req(self, method: str, path: str, auth: bool = True, **kw) -> requests.Response:
        headers = kw.pop("headers", {}) or {}
        if auth and self.token:
            headers.setdefault("Authorization", f"Bearer {self.token}")
        url = path if path.startswith("http") else API + path
        return self.s.request(method, url, headers=headers, timeout=TIMEOUT, **kw)

    def register(self, onboard: bool = True) -> "Client":
        r = self.req("POST", "/auth/register", auth=False, json={"name": "Security Tester", "email": self.email, "password": self.password})
        assert r.status_code == 201, r.text
        self.token, self.id = r.json()["data"]["accessToken"], r.json()["data"]["user"]["id"]
        CREATED.append(self)
        if onboard:
            self.req("PUT", "/users/profile", json={"settings": {"onboardingComplete": True}})
        return self

    def seed(self) -> dict:
        """One record of each kind. Returns their ids."""
        ids = {}
        for key, path, body in [
            ("meal", "/meals", {"mealCategory": "lunch", "mealTime": iso(3), "foodItems": [{"foodId": "curd-rice", "quantity": 1}]}),
            ("symptom", "/symptoms", {"symptomType": "bloating", "severity": 5, "date": iso(2)}),
            ("hydration", "/hydration", {"quantity": 400, "unit": "ml", "recordedAt": iso(1)}),
            ("sleep", "/wellness/sleep", {"sleepDuration": 7, "sleepQuality": 4, "recordedAt": iso(8)}),
            ("mood", "/wellness/mood", {"mood": 3, "stressLevel": 6, "recordedAt": iso(4)}),
            ("stool", "/stool", {"bristolType": 4, "recordedAt": iso(5)}),
            ("craving", "/cravings", {"craving": "sweet", "intensity": 3, "recordedAt": iso(6)}),
            ("myfood", "/my-foods", {"name": "Sec dish " + uuid.uuid4().hex[:5], "category": "snack", "diet": "vegan", "serving": "1 bowl", "servingG": 100, "nutrition": {"kcal": 120}}),
        ]:
            r = self.req("POST", path, json=body)
            assert r.status_code == 201, (path, r.text)
            ids[key] = r.json()["data"]["_id"]
        r = self.req("POST", "/reports/generate", json={"reportType": "meal-history", "format": "csv"})
        if r.status_code == 201:
            ids["report"] = r.json()["data"]["_id"]
        r = self.req("POST", "/ai/food-reaction", json={"foods": [{"foodId": "idli", "servings": 1}], "mealHour": 13, "save": True})
        if r.status_code == 201 and r.json()["data"].get("predictionId"):
            ids["prediction"] = r.json()["data"]["predictionId"]
        r = self.req("POST", "/challenges", json={"foodId": "milk"})
        if r.status_code == 201:
            ids["challenge"] = r.json()["data"]["_id"]
        return ids

    def login(self) -> "Client":
        r = self.req("POST", "/auth/login", auth=False, json={"email": self.email, "password": self.password})
        assert r.status_code == 200, r.text
        self.token = r.json()["data"]["accessToken"]
        return self

    def delete(self):
        try:
            self.req("DELETE", "/users/account", json={"password": self.password})
        except requests.RequestException:
            pass


@pytest.fixture(scope="session")
def alice() -> Client:
    return Client("alice").register()


@pytest.fixture(scope="session")
def alice_ids(alice) -> dict:
    return alice.seed()


@pytest.fixture(scope="session")
def bob() -> Client:
    c = Client("bob").register()
    c.seed()
    return c


@pytest.fixture
def fresh() -> Client:
    return Client("fresh").register()


@pytest.fixture
def anon() -> Client:
    return Client("anon")


def pytest_configure(config):
    config.addinivalue_line("markers", "case: security test case metadata")
    RAW.parent.mkdir(parents=True, exist_ok=True)
    if not hasattr(config, "workerinput") and os.environ.get("KEEP_RESULTS") != "1":
        for f in RAW.parent.glob("raw-*.json"):
            f.unlink()
    try:
        requests.get(API_URL + "/health", timeout=60)  # wakes a sleeping free-tier host
    except requests.RequestException:
        pass


def pytest_collection_modifyitems(config, items):
    ids = {}
    for item in items:
        m = item.get_closest_marker("case")
        if not m:
            raise pytest.UsageError(f"{item.nodeid} has no @case metadata")
        if m.kwargs["id"] in ids:
            raise pytest.UsageError(f"duplicate case id {m.kwargs['id']}")
        ids[m.kwargs["id"]] = item.nodeid


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    rep = (yield).get_result()
    if rep.when == "setup" and rep.passed:
        return
    if rep.when == "teardown" and rep.passed:
        return
    meta = item.get_closest_marker("case").kwargs
    status = "Passed" if rep.passed else "Skipped" if rep.skipped else "Failed"
    reason = ""
    if rep.skipped:
        reason = rep.longrepr[2] if isinstance(rep.longrepr, tuple) else str(rep.longrepr)
    elif rep.failed:
        crash = getattr(rep.longrepr, "reprcrash", None)
        reason = (crash.message if crash else str(rep.longrepr)).splitlines()[0][:400]
    if item.nodeid in RESULTS and RESULTS[item.nodeid]["status"] == "Failed" and rep.when == "teardown":
        return
    RESULTS[item.nodeid] = {**meta, "status": status, "duration": round(rep.duration, 3), "actual": "As expected" if status == "Passed" else reason.replace("Skipped: ", "")}


def pytest_sessionfinish(session, exitstatus):
    for c in CREATED:
        c.delete()
    RAW.write_text(json.dumps(list(RESULTS.values()), indent=1), encoding="utf-8")
    time.sleep(0)
