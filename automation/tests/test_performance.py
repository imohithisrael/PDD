"""Performance smoke tests: pages and key actions finish within simple time and size budgets.
These are smoke checks from one browser. Load testing of the API is done separately with k6."""
from __future__ import annotations

import time

import pytest
import requests
from selenium.webdriver.common.by import By

from config import settings
from pages.app_pages import MealsPage
from pages.base_page import BasePage
from utils.browser import nav_timing
from utils.case import case, params

M = "Performance Smoke Tests"
BUDGET = settings.PAGE_BUDGET_MS


def time_to_heading(page: BasePage, route: str) -> float:
    start = time.perf_counter()
    page.open(route)
    page.heading()
    return (time.perf_counter() - start) * 1000


GUEST = ["", "login", "register", "features", "blog", "privacy"]
USER = ["app", "app/meals", "app/analytics", "app/food-guide", "app/gut-twin", "app/settings"]


@pytest.mark.parametrize("route", params("PERF", M, [
    {"args": (r,), "title": f"/{r} shows its heading within {BUDGET} ms", "priority": "High" if r == "" else "Medium", "pre": "Signed out",
     "steps": [f"Open /{r}", "Time until the h1 is visible"], "expected": f"Under {BUDGET} ms"} for r in GUEST
]))
def test_guest_page_speed(guest, route):
    assert time_to_heading(BasePage(guest), route) < BUDGET


@pytest.mark.parametrize("route", params("PERF", M, [
    {"args": (r,), "title": f"/{r} shows its heading within {BUDGET} ms", "priority": "Medium", "pre": "Signed in",
     "steps": [f"Open /{r}", "Time until the h1 is visible and data has loaded"], "expected": f"Under {BUDGET} ms"} for r in USER
], start=7))
def test_user_page_speed(user, route):
    assert time_to_heading(BasePage(user), route) < BUDGET


def resources(d, kind: str) -> list[dict]:
    return d.execute_script("return performance.getEntriesByType('resource').filter(r => r.initiatorType === arguments[0] || r.name.endsWith(arguments[1])).map(r => ({name: r.name, size: r.decodedBodySize, dur: r.duration}))", kind, ".js" if kind == "script" else ".css")


@case("PERF-013", M, "JavaScript on the home page stays under 1 MB", "Medium", "Signed out", ["Open the home page", "Add up script sizes"], "Under 1,000,000 bytes before compression")
def test_js_budget(guest):
    BasePage(guest).open("")
    total = sum(r["size"] for r in resources(guest, "script"))
    assert 0 < total < 1_000_000, total


@case("PERF-014", M, "Stylesheets stay under 100 KB", "Low", "Signed out", ["Open the home page", "Add up CSS sizes"], "Under 100,000 bytes")
def test_css_budget(guest):
    BasePage(guest).open("")
    total = sum(r["size"] for r in resources(guest, "link"))
    assert total < 100_000, total


@case("PERF-015", M, "Home page needs few requests", "Low", "Signed out", ["Open the home page", "Count network requests"], "Fewer than 25")
def test_request_count(guest):
    BasePage(guest).open("")
    assert guest.execute_script("return performance.getEntriesByType('resource').length") < 25


@case("PERF-016", M, "API health check answers quickly", "High", "API configured", ["Call /health five times"], "Median under 1500 ms")
def test_api_latency(api_ready):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")
    times = []
    for _ in range(5):
        t = time.perf_counter()
        requests.get(settings.API_URL + "/health", timeout=settings.API_WAIT)
        times.append((time.perf_counter() - t) * 1000)
    assert sorted(times)[2] < 1500, times


@case("PERF-017", M, "Food search answers while typing", "Medium", "Signed in", ["Open the meal form", "Type 'dosa'"], "Suggestions appear within 500 ms")
def test_search_speed(user):
    p = MealsPage(user).open().open_add()
    box = p.by_label("Search foods")
    t = time.perf_counter()
    box.send_keys("dosa")
    p.wait(2).until(lambda d: d.find_elements(By.CSS_SELECTOR, "[role='listbox'] [role='option']"))
    assert (time.perf_counter() - t) * 1000 < 500


@case("PERF-018", M, "Saving a meal takes under 3 seconds", "Medium", "Signed in", ["Log a meal with idli", "Time until the form closes"], "Under 3000 ms")
def test_save_speed(user):
    p = MealsPage(user).open().open_add().add_food("idli", "Idli")
    t = time.perf_counter()
    p.save("Save meal")
    p.dialog_closed()
    assert (time.perf_counter() - t) * 1000 < 3000


@case("PERF-019", M, "Overview data arrives within 3 seconds", "Medium", "Signed in with records", ["Open the overview", "Read the timing of /dashboard/overview"], "Under 3000 ms")
def test_overview_api(user):
    BasePage(user).open("app")
    BasePage(user).has_text("Water today", settings.API_WAIT)
    durs = user.execute_script("return performance.getEntriesByType('resource').filter(r => r.name.includes('/dashboard/overview')).map(r => r.duration)")
    assert durs and min(durs) < 3000, durs


@case("PERF-020", M, "Home page is interactive quickly", "High", "Signed out", ["Open the home page", "Read navigation timing"], "DOMContentLoaded under 3000 ms")
def test_dcl(guest):
    BasePage(guest).open("")
    t = nav_timing(guest)
    assert t.get("domContentLoadedEventEnd", 0) < 3000, t.get("domContentLoadedEventEnd")
