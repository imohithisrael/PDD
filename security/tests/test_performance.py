"""Performance: single-user response times for the main routes. Load tests (100 users and up) are run
with k6 from load/k6-load-test.js; their results are summarised in performance-report.md."""
from __future__ import annotations

import os
import time

import pytest

from conftest import iso, numbered

C = "Performance"
BUDGET = float(os.environ.get("PERF_BUDGET_MS", "1500"))

GETS = ["/meals", "/symptoms", "/hydration", "/wellness/sleep", "/wellness/mood", "/stool", "/cravings", "/my-foods", "/foods", "/foods?q=dosa",
        "/foods/categories", "/dashboard/overview", "/dashboard/analytics?days=30", "/dashboard/logging-calendar", "/dashboard/recent-activity",
        "/dashboard/digital-gut-twin", "/gut-score/latest", "/gut-score/history", "/ai/food-badges", "/ai/insights", "/ai/model-card",
        "/nutrients", "/meal-plan", "/recommendations/probiotic", "/water-schedule", "/body", "/users/profile", "/auth/me"]
POSTS = [("/hydration", {"quantity": 100, "unit": "ml", "recordedAt": None}), ("/ai/food-reaction", {"foods": [{"foodId": "idli", "servings": 1}], "mealHour": 9, "save": False})]


def p95(samples):
    s = sorted(samples)
    return s[min(len(s) - 1, int(round(0.95 * (len(s) - 1))))]


@pytest.mark.parametrize("path", numbered("PERF", C, [
    {"args": (p,), "title": f"GET {p} answers within {BUDGET:.0f} ms (p95 of 8 calls)", "severity": "Low", "owasp": "", "cwe": "CWE-400",
     "expected": f"p95 under {BUDGET:.0f} ms"} for p in GETS
]))
def test_get_latency(alice, alice_ids, path):
    alice.req("GET", path)  # warm up
    t = []
    for _ in range(8):
        s = time.perf_counter()
        r = alice.req("GET", path)
        t.append((time.perf_counter() - s) * 1000)
        assert r.status_code == 200
    assert p95(t) < BUDGET, f"p95 {p95(t):.0f} ms"


@pytest.mark.parametrize("path,body", numbered("PERF", C, [
    {"args": (p, b), "title": f"POST {p} answers within {BUDGET:.0f} ms (p95 of 5 calls)", "severity": "Low", "owasp": "", "cwe": "CWE-400",
     "expected": f"p95 under {BUDGET:.0f} ms"} for p, b in POSTS
], start=len(GETS) + 1))
def test_post_latency(fresh, path, body):
    t = []
    for _ in range(5):
        b = {**body, "recordedAt": iso()} if "recordedAt" in body else body
        s = time.perf_counter()
        r = fresh.req("POST", path, json=b)
        t.append((time.perf_counter() - s) * 1000)
        assert r.status_code == 201
    assert p95(t) < BUDGET, f"p95 {p95(t):.0f} ms"
