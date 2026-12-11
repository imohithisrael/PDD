"""Accessibility: everything a screen reader needs (labels, roles, states), sizes and text scaling."""
import xml.etree.ElementTree as ET

import pytest

from pages.screens import LoginPage, MealsPage, SymptomsPage, TodayPage
from utils import adb
from utils.case import case, params

M = "Accessibility"
SCREENS = [("", "Today", "Mood and stress"), ("track", "Track", "Quick water"), ("insights", "Insights", "Analytics"), ("plan", "Plan", "Meal planner"),
           ("more", "More", "Profile and settings"), ("meals", "Meals", "Log a meal"), ("water", "Water", "Add water"),
           ("settings", "Profile and settings", "Save profile"), ("food-guide", "Food guide", "Type of food: "), ("reports", "Reports", "New report")]


def unlabelled(source: str) -> list[str]:
    """Clickable elements with neither a description nor any text inside them."""
    root = ET.fromstring(source.encode("utf-8"))
    bad = []
    for n in root.iter():
        if n.get("clickable") != "true" or n.get("package") not in (None, "in.gutgenome.app"):
            continue
        if n.get("content-desc") or n.get("text"):
            continue
        if any((c.get("text") or c.get("content-desc")) for c in n.iter() if c is not n):
            continue
        if (n.get("class") or "").endswith(("EditText", "ScrollView", "HorizontalScrollView")):
            continue
        bad.append(f"{n.get('class')} {n.get('bounds')}")
    return bad


@pytest.mark.parametrize("route,name,marker", params("A11Y", M, [
    {"args": (r, n, mk), "title": f"Every button on {n} has a name", "priority": "High", "pre": "Signed in (demo)",
     "steps": [f"Open {n}", "Read the accessibility tree"], "expected": "No clickable element without a label or text"}
    for r, n, mk in SCREENS]))
def test_labels(demo, driver, route, name, marker):
    p = TodayPage(driver)
    p.deep_link(route)
    p.wait_text(marker, contains=marker.endswith(": "))
    p.scroll_top()
    bad = unlabelled(driver.page_source)
    assert not bad, f"{len(bad)} unlabelled: {bad[:5]}"


@case("TC_A11Y_011", M, "Tab buttons carry their names", "High", "Signed in (demo)", ["Read the tab bar"], "Each of the five tabs is a button named after it")
def test_tab_roles(demo, driver):
    TodayPage(driver).tab("Today")
    tabs = [driver.find_elements("-android uiautomator", f'new UiSelector().descriptionMatches(".*, {t}$").clickable(true)') for t in ("Today", "Track", "Insights", "Plan", "More")]
    assert all(tabs)


@case("TC_A11Y_012", M, "Sign-in inputs are labelled", "Critical", "Signed out", ["Open sign-in"], "Inputs named Email and Password")
def test_login_labels(signed_out, driver):
    p = LoginPage(driver)
    p.deep_link("login")
    assert p.field("Email", 15) and p.field("Password")


@case("TC_A11Y_013", M, "Meal form inputs are labelled", "High", "Signed in (demo)", ["Open the meal form"], "Search foods and Notes inputs named")
def test_form_labels(demo, driver):
    p = MealsPage(driver).open().add()
    ok = p.field("Search foods") and p.field("Notes")
    p.close_sheet()
    assert ok


@case("TC_A11Y_014", M, "Sheets have a named Close button", "High", "Signed in (demo)", ["Open any form"], "A button named Close")
def test_close_named(demo, driver):
    p = MealsPage(driver).open().add()
    ok = p.by_desc("Close")
    p.close_sheet()
    assert ok


@case("TC_A11Y_015", M, "Severity buttons report which one is chosen", "Medium", "Signed in (demo)", ["Symptom form", "Tap severity 6"],
      "'Severity 6' is checked, others are not")
def test_radio_state(demo, driver):
    p = SymptomsPage(driver).open().add()
    p.by_desc("Severity 6").click()
    ok = p.by_desc("Severity 6").get_attribute("checked") == "true" and p.by_desc("Severity 5").get_attribute("checked") == "false"
    p.close_sheet()
    assert ok


@case("TC_A11Y_016", M, "Switches report on and off", "Medium", "Signed out", ["Sign-up", "Toggle the terms switch"], "Checked state changes")
def test_switch_state(signed_out, driver):
    from pages.screens import RegisterPage
    p = RegisterPage(driver)
    p.deep_link("register")
    p.wait_text("Create account")
    sw = p.switch()
    before = sw.get_attribute("checked")
    sw.click()
    assert p.switch().get_attribute("checked") != before


@case("TC_A11Y_017", M, "Main buttons are big enough to tap", "Medium", "Signed out", ["Measure 'Try the demo'"], "At least 44 dp tall")
def test_touch_size(signed_out, driver):
    dens = int((adb.adb("shell", "wm", "density").split(":")[-1].strip() or "420"))
    el = signed_out.element("Try the demo")
    btn = el if el.get_attribute("clickable") == "true" else driver.find_element("-android uiautomator", 'new UiSelector().description("Try the demo").clickable(true)')
    h_dp = btn.size["height"] / (dens / 160)
    assert h_dp >= 44, f"{h_dp:.0f} dp"


@case("TC_A11Y_018", M, "Larger system text still fits", "High", "Signed in (demo)", ["Set font scale 1.3", "Open Today"], "Content readable, app running")
def test_font_scale(demo, driver):
    adb.adb("shell", "settings", "put", "system", "font_scale", "1.3")
    try:
        p = TodayPage(driver)
        p.deep_link("meals")
        p.tab("Today")
        assert p.has("Mood and stress", timeout=15) and p.app_running()
    finally:
        adb.adb("shell", "settings", "put", "system", "font_scale", "1.0")


@case("TC_A11Y_019", M, "Screens have a heading", "Low", "Signed in (demo)", ["Open Water"], "Header title 'Water' is shown")
def test_heading(demo, driver):
    p = TodayPage(driver)
    p.deep_link("water")
    assert p.wait_text("Today's schedule") and p.has("Water", scroll=False)


@case("TC_A11Y_020", M, "Errors are written out, not shown by colour alone", "Medium", "Signed out", ["Submit an empty sign-in"], "Error text under each field")
def test_error_text(signed_out, driver):
    p = LoginPage(driver)
    p.deep_link("login")
    p.wait_text("Email")
    p.submit()
    assert p.has("Enter a valid email") and p.has("Enter your password")
