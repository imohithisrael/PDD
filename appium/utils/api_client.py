"""Talks to the same API the app uses, to make throwaway accounts and to check what the app saved."""
from __future__ import annotations

import time
import uuid
from datetime import datetime, timedelta, timezone

import requests

from config import settings
from utils.case import Blocked


class Api:
    def __init__(self, token: str | None = None):
        self.token = token
        self.s = requests.Session()

    def call(self, method: str, path: str, **kw) -> requests.Response:
        headers = kw.pop("headers", {})
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        for attempt in range(3):
            try:
                r = self.s.request(method, f"{settings.API_URL}/api/v1{path}", headers=headers, timeout=60, **kw)
            except requests.RequestException as e:
                if attempt == 2:
                    raise Blocked(f"API not reachable: {e}") from e
                time.sleep(5)
                continue
            if r.status_code == 429 and attempt < 2:
                time.sleep(int(r.headers.get("Retry-After", "20")) + 1)
                continue
            return r
        return r

    def data(self, method: str, path: str, **kw):
        r = self.call(method, path, **kw)
        r.raise_for_status()
        return r.json().get("data")


def iso(hours_ago: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours_ago)).isoformat().replace("+00:00", "Z")


def healthy(wait_s: int = 180) -> bool:
    """The free API sleeps when idle, so give it time to wake up."""
    end = time.time() + wait_s
    while time.time() < end:
        try:
            if requests.get(f"{settings.API_URL}/health", timeout=30).ok:
                return True
        except requests.RequestException:
            pass
        time.sleep(5)
    return False


class Account:
    def __init__(self, name: str = "Appium Tester", onboarded: bool = True):
        self.name = name
        self.email = f"apm-{uuid.uuid4().hex[:10]}@example.com"
        self.password = settings.TEST_PASSWORD
        self.api = Api()
        r = self.api.call("POST", "/auth/register", json={"name": name, "email": self.email, "password": self.password})
        if r.status_code != 201:
            raise Blocked(f"Could not create a test account: {r.status_code} {r.text[:200]}")
        self.api.token = r.json()["data"]["accessToken"]
        if onboarded:
            self.api.call("PUT", "/users/profile", json={"settings": {"onboardingComplete": True}})

    def seed(self, marker: str = "Appium seed") -> None:
        """A few records of each kind so lists, charts and the overview have something to show."""
        for path, body in [
            ("/meals", {"mealCategory": "breakfast", "mealTime": iso(3), "foodItems": [{"foodId": "idli", "quantity": 2}, {"foodId": "sambar", "quantity": 1}], "notes": marker}),
            ("/meals", {"mealCategory": "lunch", "mealTime": iso(27), "foodItems": [{"foodId": "curd-rice", "quantity": 1}]}),
            ("/symptoms", {"symptomType": "bloating", "severity": 4, "date": iso(2), "notes": marker}),
            ("/hydration", {"quantity": 500, "unit": "ml", "recordedAt": iso(1)}),
            ("/wellness/sleep", {"sleepDuration": 7, "sleepQuality": 4, "recordedAt": iso(10)}),
            ("/wellness/mood", {"mood": 4, "stressLevel": 3, "recordedAt": iso(5), "notes": marker}),
            ("/stool", {"bristolType": 4, "frequency": 1, "recordedAt": iso(6)}),
            ("/cravings", {"craving": "sweet", "intensity": 3, "recordedAt": iso(4)}),
        ]:
            self.api.call("POST", path, json=body)

    def count(self, path: str) -> int:
        r = self.api.call("GET", path, params={"limit": 100})
        body = r.json()
        d = body.get("data")
        return len(d) if isinstance(d, list) else len(d.get("items", [])) if isinstance(d, dict) else 0

    def delete(self):
        try:
            self.api.call("DELETE", "/users/account", json={"password": self.password})
        except Exception:
            pass
