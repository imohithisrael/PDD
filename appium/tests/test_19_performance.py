"""Performance smoke tests: how long the app takes to start, switch tabs, open screens and save, against simple budgets.
The API runs on a free plan, so budgets for screens that load data are generous."""
import time

import pytest

from config import settings
from pages.screens import FoodGuidePage, TodayPage, WaterPage
from utils.case import case, params

M = "Performance Smoke Tests"
LOCAL = 6.0     # seconds, screens that draw from data already on the phone
REMOTE = 12.0   # seconds, screens that call the API


def timed(fn) -> float:
    t = time.time()
    fn()
    return time.time() - t


@case("TC_PERF_001", M, "Cold start to a usable Today screen", "Critical", "Signed in (demo)", ["Close the app", "Open it", "Wait for Today"],
      f"Under {REMOTE:.0f} s")
def test_cold_start(demo, driver):
    driver.terminate_app(settings.APP_PACKAGE)
    p = TodayPage(driver)

    def go():
        driver.activate_app(settings.APP_PACKAGE)
        p.wait_text("Mood and stress", timeout=60)
    t = timed(go)
    assert t < REMOTE, f"{t:.1f} s"


@case("TC_PERF_002", M, "Warm start from the background", "High", "Signed in (demo)", ["Send to background", "Bring back"], f"Under {LOCAL:.0f} s")
def test_warm_start(demo, driver):
    p = TodayPage(driver)
    p.tab("Today")
    driver.background_app(-1)
    t = timed(lambda: (driver.activate_app(settings.APP_PACKAGE), p.wait_text("Mood and stress", timeout=30)))
    assert t < LOCAL, f"{t:.1f} s"


@pytest.mark.parametrize("tab,marker", params("PERF", M, [
    {"args": (t, mk), "title": f"{t} tab opens quickly", "priority": "High" if t == "Today" else "Medium", "pre": "Signed in (demo)",
     "steps": [f"Tap {t}"], "expected": f"Content within {LOCAL:.0f} s"}
    for t, mk in [("Track", "Quick water"), ("Insights", "Analytics"), ("Plan", "Meal planner"), ("More", "Profile and settings"), ("Today", "Mood and stress")]],
    start=3))
def test_tab_speed(demo, driver, tab, marker):
    p = TodayPage(driver)
    t = timed(lambda: (p.tab(tab), p.wait_text(marker, timeout=30)))
    assert t < LOCAL, f"{t:.1f} s"


@pytest.mark.parametrize("route,marker", params("PERF", M, [
    {"args": (r, mk), "title": f"{n} loads within budget", "priority": "Medium", "pre": "Signed in (demo)",
     "steps": [f"Open {n}"], "expected": f"'{mk}' within {REMOTE:.0f} s"}
    for r, n, mk in [("meals", "Meals", "Log a meal"), ("analytics", "Analytics", "Meals per day"), ("gut-twin", "Digital Gut Twin", "Data completeness"),
                     ("nutrients", "Nutrients", "Dietary diversity"), ("meal-plan", "Meal planner", "Another plan"), ("reports", "Reports", "New report"),
                     ("model-card", "Model card", "Feature importance"), ("water", "Water", "Today's schedule"), ("probiotics", "Probiotic foods", "Probiotic foods")]],
    start=8))
def test_screen_speed(demo, driver, route, marker):
    p = TodayPage(driver)
    t = timed(lambda: (p.deep_link(route), p.wait_text(marker, timeout=60), p.settle(60)))
    assert t < REMOTE, f"{t:.1f} s"


@case("TC_PERF_017", M, "Food search answers fast", "High", "Signed in (demo)", ["Food guide", "Type 'dosa'"], "Results within 3 s")
def test_search_speed(demo, driver):
    p = FoodGuidePage(driver).open()
    t = timed(lambda: (p.type("Search foods", "dosa"), p.wait_text("Plain dosa", timeout=20)))
    assert t < 3.0 + 2.0, f"{t:.1f} s"  # 2 s allowed for typing through the automation


@case("TC_PERF_018", M, "Saving a record is quick", "High", "Signed in (demo)", ["Water", "Add water", "Save"], f"Confirmation within {REMOTE:.0f} s")
def test_save_speed(demo, driver):
    p = WaterPage(driver).open().add()
    t = timed(lambda: (p.save(), p.toast("Water recorded", timeout=60)))
    assert t < REMOTE, f"{t:.1f} s"


@case("TC_PERF_019", M, "Opening a form is instant", "Medium", "Signed in (demo)", ["Water", "Add water"], f"Form within {LOCAL:.0f} s")
def test_form_speed(demo, driver):
    p = WaterPage(driver).open()
    t = timed(lambda: (p.tap("Add water"), p.wait_text("Close")))
    p.close_sheet()
    assert t < LOCAL, f"{t:.1f} s"


@case("TC_PERF_020", M, "App memory stays reasonable", "Medium", "Signed in (demo), after many screens", ["Read the app's memory use"], "Under 400 MB")
def test_memory(demo, driver):
    from utils import adb
    out = adb.adb("shell", "dumpsys", "meminfo", settings.APP_PACKAGE)
    import re
    m = re.search(r"TOTAL PSS:\s+(\d+)", out) or re.search(r"^\s*TOTAL\s+(\d+)", out, re.M)
    mb = int(m.group(1)) / 1024 if m else 0
    assert 0 < mb < 400, f"{mb:.0f} MB"
