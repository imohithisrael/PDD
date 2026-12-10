"""Talks to the API directly to create and remove the throwaway accounts the tests use.

Every account is created fresh for the run with a unique email and deleted at the end, so the live
database keeps no test data and no real user's records are ever touched.
"""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

import requests

from config import settings
from utils.logger import get_logger

log = get_logger("api")


@dataclass
class Account:
    name: str
    email: str
    password: str
    token: str = ""
    user_id: str = ""
    session: requests.Session = field(default_factory=requests.Session)

    def call(self, method: str, path: str, **kw) -> requests.Response:
        headers = kw.pop("headers", {})
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        return self.session.request(method, settings.API_BASE + path, headers=headers, timeout=settings.API_WAIT, **kw)


def api_available() -> bool:
    return bool(settings.API_BASE)


def wait_for_api(max_seconds: int = 180) -> bool:
    """Free hosting tiers sleep when idle. Keep asking /health until the API answers."""
    if not api_available():
        return False
    deadline = time.time() + max_seconds
    while time.time() < deadline:
        try:
            r = requests.get(settings.API_URL + "/health", timeout=20)
            if r.status_code == 200:
                return True
        except requests.RequestException:
            pass
        time.sleep(5)
    return False


def iso(hours_ago: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours_ago)).isoformat().replace("+00:00", "Z")


def create_account(label: str, onboarded: bool = True) -> Account:
    tag = uuid.uuid4().hex[:10]
    acc = Account(name=f"E2E {label.title()}", email=f"e2e-{label}-{tag}@example.com", password=settings.TEST_PASSWORD)
    r = acc.call("POST", "/auth/register", json={"name": acc.name, "email": acc.email, "password": acc.password})
    r.raise_for_status()
    body = r.json()["data"]
    acc.token, acc.user_id = body["accessToken"], body["user"]["id"]
    if onboarded:
        acc.call("PUT", "/users/profile", json={"settings": {"onboardingComplete": True}, "dietaryProfile": {"dietType": "vegetarian"}}).raise_for_status()
    log.info("created test account %s", acc.email)
    return acc


def seed_records(acc: Account, marker: str) -> None:
    """A few records of each kind so list pages, charts and the overview have something to show."""
    calls = [
        ("/meals", {"mealCategory": "breakfast", "mealTime": iso(3), "foodItems": [{"foodId": "idli", "quantity": 2}, {"foodId": "sambar", "quantity": 1}], "notes": marker}),
        ("/meals", {"mealCategory": "lunch", "mealTime": iso(27), "foodItems": [{"foodId": "curd-rice", "quantity": 1}]}),
        ("/symptoms", {"symptomType": "bloating", "severity": 4, "date": iso(2), "notes": marker}),
        ("/hydration", {"quantity": 500, "unit": "ml", "recordedAt": iso(1)}),
        ("/wellness/sleep", {"sleepDuration": 7, "sleepQuality": 4, "recordedAt": iso(10)}),
        ("/wellness/mood", {"mood": 4, "stressLevel": 3, "recordedAt": iso(5), "notes": marker}),
        ("/stool", {"bristolType": 4, "frequency": 1, "recordedAt": iso(6)}),
    ]
    for path, body in calls:
        r = acc.call("POST", path, json=body)
        if r.status_code >= 400:
            log.warning("seed %s failed: %s %s", path, r.status_code, r.text[:200])


def delete_account(acc: Account) -> None:
    try:
        r = acc.call("DELETE", "/users/account", json={"password": acc.password})
        log.info("deleted test account %s (%s)", acc.email, r.status_code)
    except requests.RequestException as exc:
        log.warning("could not delete %s: %s", acc.email, exc)


# Values only the second account has. The first account's pages must never show them.
OTHER = {"food": "Kiwi", "symptom": "Nausea", "severity": 9, "water_ml": 1234, "sleep_h": 3.5, "bristol": 7, "dish": "Zz other user dish"}


def seed_other_user(acc: Account) -> None:
    calls = [
        ("/meals", {"mealCategory": "dinner", "mealTime": iso(4), "foodItems": [{"foodId": "kiwi", "quantity": 1}]}),
        ("/symptoms", {"symptomType": "nausea", "severity": OTHER["severity"], "date": iso(3)}),
        ("/hydration", {"quantity": OTHER["water_ml"], "unit": "ml", "recordedAt": iso(2)}),
        ("/wellness/sleep", {"sleepDuration": OTHER["sleep_h"], "sleepQuality": 1, "recordedAt": iso(9)}),
        ("/stool", {"bristolType": OTHER["bristol"], "frequency": 1, "recordedAt": iso(5)}),
        ("/my-foods", {"name": OTHER["dish"], "category": "snack", "diet": "vegan", "serving": "1 bowl", "servingG": 150, "nutrition": {"kcal": 100}}),
    ]
    for path, body in calls:
        r = acc.call("POST", path, json=body)
        if r.status_code >= 400:
            log.warning("seed %s failed: %s %s", path, r.status_code, r.text[:200])
