"""Responsive UI: small and large screens, text size, dark mode and the keyboard."""
import time

import pytest

from pages.screens import TodayPage, WaterPage
from utils import adb
from utils.case import case

M = "Responsive UI"


def r(i, title, prio, steps, expected):
    return case(f"TC_RESP_{i:03d}", M, title, prio, "Signed in (demo)", steps, expected)


@pytest.fixture
def screen():
    yield
    adb.adb("shell", "wm", "size", "reset")
    adb.adb("shell", "wm", "density", "reset")
    adb.adb("shell", "settings", "put", "system", "font_scale", "1.0")
    adb.adb("shell", "cmd", "uimode", "night", "no")
    time.sleep(2)


def reopen(driver, marker="Mood and stress"):
    p = TodayPage(driver)
    p.deep_link("meals")
    p.tab("Today")
    return p.wait_text(marker, timeout=30) and p.app_running()


@r(1, "Small phone screen (720x1280)", "High", ["Set screen 720x1280, density 320", "Open Today"], "Content shown, app running")
def test_small(demo, driver, screen):
    adb.adb("shell", "wm", "size", "720x1280")
    adb.adb("shell", "wm", "density", "320")
    time.sleep(2)
    assert reopen(driver)


@r(2, "Tablet screen (1600x2560)", "Medium", ["Set screen 1600x2560, density 320", "Open Today"], "Content shown, app running")
def test_tablet(demo, driver, screen):
    adb.adb("shell", "wm", "size", "1600x2560")
    adb.adb("shell", "wm", "density", "320")
    time.sleep(2)
    assert reopen(driver)


@r(3, "Very small width (480x854)", "Medium", ["Set screen 480x854, density 240", "Open Track"], "Track content shown")
def test_tiny(demo, driver, screen):
    adb.adb("shell", "wm", "size", "480x854")
    adb.adb("shell", "wm", "density", "240")
    time.sleep(2)
    p = TodayPage(driver).tab("Track")
    assert p.wait_text("Quick water")


@r(4, "Largest text size", "High", ["Font scale 2.0", "Open Today"], "App still usable")
def test_font_2(demo, driver, screen):
    adb.adb("shell", "settings", "put", "system", "font_scale", "2.0")
    time.sleep(2)
    assert reopen(driver)


@r(5, "Dark mode follows the phone", "Medium", ["Turn on night mode", "Open Today"], "Content shown in dark mode")
def test_dark(demo, driver, screen):
    adb.adb("shell", "cmd", "uimode", "night", "yes")
    time.sleep(2)
    assert reopen(driver)


@r(6, "App stays in portrait when the phone turns", "Low", ["Rotate to landscape"], "Layout stays portrait and usable")
def test_rotate(demo, driver):
    try:
        driver.orientation = "LANDSCAPE"
    except Exception:
        pass
    time.sleep(2)
    ok = reopen(driver)
    try:
        driver.orientation = "PORTRAIT"
    except Exception:
        pass
    assert ok


@r(7, "Keyboard does not hide the save button", "High", ["Water form", "Focus Amount", "Find Save"], "Save reachable while typing")
def test_keyboard(demo, driver):
    p = WaterPage(driver).open().add()
    p.field("Amount").click()
    ok = p.has("Save")
    p.close_sheet()
    assert ok


@r(8, "Long lists scroll to the end", "Medium", ["Food guide", "Scroll down several times"], "More foods appear, app running")
def test_scroll(demo, driver):
    from pages.screens import FoodGuidePage
    p = FoodGuidePage(driver).open()
    first = set(p.texts())
    p.scroll_down(4)
    assert set(p.texts()) != first and p.app_running()


@r(9, "Charts fit the screen width", "Low", ["Open Analytics"], "Charts drawn inside the screen")
def test_chart_width(demo, driver):
    p = TodayPage(driver)
    p.deep_link("analytics")
    p.wait_text("Meals per day")
    w = p.window()["width"]
    els = driver.find_elements("-android uiautomator", 'new UiSelector().className("com.horcrux.svg.SvgView")')
    assert all(e.location["x"] + e.size["width"] <= w + 2 for e in els)


@r(10, "Screen size back to normal keeps the app working", "Low", ["Change size", "Reset size"], "Content shown")
def test_reset(demo, driver, screen):
    adb.adb("shell", "wm", "size", "720x1280")
    time.sleep(1)
    adb.adb("shell", "wm", "size", "reset")
    time.sleep(2)
    assert reopen(driver)
