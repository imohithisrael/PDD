"""Offline handling: what the app does when the phone loses its connection, and how it recovers."""
import time

import pytest

from pages.screens import FoodGuidePage, MealsPage, TodayPage, WaterPage
from utils import adb
from utils.case import case

M = "Offline Handling"


def o(i, title, prio, steps, expected, pre="Signed in"):
    return case(f"TC_OFFLINE_{i:03d}", M, title, prio, pre, steps, expected)


@pytest.fixture
def no_network():
    adb.network(False)
    time.sleep(2)
    yield
    adb.network(True)
    time.sleep(4)


@o(1, "Screens already loaded stay readable offline", "High", ["Open Meals", "Network off", "Look at the list"], "Meals still shown")
def test_cached_list(user, driver):
    p = MealsPage(driver).open()
    adb.network(False)
    try:
        time.sleep(2)
        assert p.has("Log a meal") and p.rows() >= 0
    finally:
        adb.network(True)
        time.sleep(3)


@o(2, "App opens offline without crashing", "Critical", ["Network off", "Restart the app"], "App runs")
def test_start_offline(user, driver, no_network):
    from config import settings
    driver.terminate_app(settings.APP_PACKAGE)
    driver.activate_app(settings.APP_PACKAGE)
    time.sleep(6)
    assert TodayPage(driver).app_running()


@o(3, "Saving offline says the server cannot be reached", "Critical", ["Network off", "Add water", "Save"], "'Cannot reach the GutGenome server'")
def test_save_offline(user, driver):
    p = WaterPage(driver).open().add()
    adb.network(False)
    try:
        time.sleep(2)
        p.save()
        assert p.toast("Cannot reach the GutGenome server", timeout=30)
    finally:
        adb.network(True)
        time.sleep(4)
    p.close_sheet()


@o(4, "Nothing half-saved after an offline save", "High", ["Save offline", "Network on", "Check the server"], "No extra record")
def test_nothing_half_saved(user, driver):
    before = user.count("/hydration")
    p = WaterPage(driver).open().add()
    adb.network(False)
    try:
        time.sleep(2)
        p.save()
        time.sleep(5)
    finally:
        adb.network(True)
        time.sleep(4)
    p.close_sheet()
    assert user.count("/hydration") == before


@o(5, "Food guide works offline once loaded", "Medium", ["Open Food guide", "Network off", "Search 'idli'"], "Idli found")
def test_guide_offline(user, driver):
    p = FoodGuidePage(driver).open()
    adb.network(False)
    try:
        time.sleep(2)
        p.search("idli")
        assert p.has("Idli", timeout=10, scroll=False)
    finally:
        adb.network(True)
        time.sleep(3)


@o(6, "Coming back online loads fresh data", "High", ["Network off", "Network on", "Pull to refresh"], "List loads")
def test_recover(user, driver):
    adb.network(False)
    time.sleep(2)
    adb.network(True)
    time.sleep(5)
    p = MealsPage(driver).open()
    p.pull_to_refresh()
    assert p.has("Idli", contains=True, timeout=30) or p.has("No meals yet", timeout=5)


@o(7, "Saving works again after reconnecting", "Critical", ["Network off then on", "Add water"], "'Water recorded'")
def test_save_after(user, driver):
    adb.network(False)
    time.sleep(2)
    adb.network(True)
    time.sleep(5)
    p = WaterPage(driver).open().add()
    p.save()
    assert p.toast("Water recorded", timeout=40)


@o(8, "Offline sign-in shows a connection message", "High", ["Signed out", "Network off", "Sign in"], "'Cannot reach the GutGenome server'", pre="Signed out")
def test_login_offline(signed_out, driver):
    from pages.screens import LoginPage
    p = LoginPage(driver)
    p.deep_link("login")
    p.wait_text("Email")
    adb.network(False)
    try:
        time.sleep(2)
        p.fill("someone@example.com", "Passw0rd-ok").submit()
        assert p.wait_text("Cannot reach the GutGenome server", contains=True, timeout=30)
    finally:
        adb.network(True)
        time.sleep(4)


@o(9, "Offline demo start shows a message", "Medium", ["Signed out", "Network off", "Try the demo"], "An error message, still on welcome", pre="Signed out")
def test_demo_offline(signed_out, driver):
    adb.network(False)
    try:
        time.sleep(2)
        signed_out.tap("Try the demo")
        shown = signed_out.any_of(["Cannot reach the GutGenome server", "could not be started"], timeout=30, contains=True)
    finally:
        adb.network(True)
        time.sleep(4)
    assert shown and signed_out.has("Try the demo", timeout=10)


@o(10, "Tabs still switch while offline", "Medium", ["Network off", "Tap each tab"], "Every tab opens", pre="Signed in")
def test_tabs_offline(user, driver):
    p = TodayPage(driver).open()
    adb.network(False)
    try:
        time.sleep(1)
        for t in ("Track", "Insights", "Plan", "More", "Today"):
            p.tab(t)
        assert p.app_running()
    finally:
        adb.network(True)
        time.sleep(4)
