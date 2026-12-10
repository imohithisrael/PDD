"""Regression: every page stays free of script errors, and bugs fixed during development stay fixed."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

import pytest
from selenium.webdriver.common.by import By

from config import settings
from pages.app_pages import APP_ROUTES, AppShell, MealsPage, MyFoodsPage, SleepMoodPage, WaterPage
from pages.auth_pages import RegisterPage
from pages.base_page import BasePage
from pages.public_pages import PUBLIC_ROUTES
from utils.browser import severe_console
from utils.case import case, params

M = "Regression"


@pytest.mark.parametrize("route", params("REG", M, [
    {"args": (r,), "title": f"/{r} loads without script errors", "priority": "High", "pre": "Signed in",
     "steps": [f"Open /{r}", "Read the browser console"], "expected": "No errors logged"} for r in APP_ROUTES
]))
def test_app_console_clean(user, route):
    user.get_log("browser")
    BasePage(user).open(route).heading()
    assert severe_console(user) == []


@pytest.mark.parametrize("route", params("REG", M, [
    {"args": (r,), "title": f"/{r or 'home'} loads without script errors", "priority": "Medium", "pre": "Signed out",
     "steps": [f"Open /{r}", "Read the browser console"], "expected": "No errors logged"} for r in PUBLIC_ROUTES
], start=22))
def test_public_console_clean(guest, route):
    BasePage(guest).open(route).heading()
    assert severe_console(guest) == []


def early_morning_zone() -> str:
    """A time zone where it is currently before 7 am, to reproduce the early-morning sleep bug."""
    from zoneinfo import ZoneInfo
    for zone in ("Pacific/Kiritimati", "Pacific/Auckland", "Asia/Tokyo", "Asia/Kolkata", "Asia/Dubai", "Europe/London", "America/Sao_Paulo",
                 "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Pacific/Honolulu", "Pacific/Pago_Pago"):
        if datetime.now(timezone.utc).astimezone(ZoneInfo(zone)).hour < 7:
            return zone
    return "Pacific/Kiritimati"


@case("REG-034", M, "Sleep can be logged before 7 am", "High", "Signed in; browser clock before 7 am", ["Set the browser to a time zone where it is early morning", "Log last night's sleep"], "Saved instead of 'Date cannot be in the future'")
def test_early_sleep(user):
    user.execute_cdp_cmd("Emulation.setTimezoneOverride", {"timezoneId": early_morning_zone()})
    try:
        p = SleepMoodPage(user).open().open_add()
        p.type(p.by_label("Hours slept"), "6.9")
        p.click(p.radio("Sleep quality", "4"))
        p.save("Save sleep")
        assert p.dialog_closed()
    finally:
        user.execute_cdp_cmd("Emulation.setTimezoneOverride", {"timezoneId": ""})


@case("REG-035", M, "Record buttons have proper names", "Low", "Signed in with water entries", ["Open Water"], "Buttons read 'Edit this water entry record', not 'entrie'")
def test_button_names(user):
    p = WaterPage(user).open()
    p.wait_rows(1)
    labels = [b.get_attribute("aria-label") for b in user.find_elements(By.CSS_SELECTOR, "main tbody button[aria-label]")]
    assert "Edit this water entry record" in labels and not any("entrie" in l for l in labels)


@case("REG-036", M, "Food guide second page shows different foods", "Low", "Signed in", ["Open the food guide", "Go to page 2"], "Page 2 starts with a different food")
def test_guide_paging(user):
    p = BasePage(user).open("app/food-guide")
    first = user.find_element(By.CSS_SELECTOR, "main [data-food-id]").text
    p.click(p.button("Next page"))
    p.wait(settings.WAIT).until(lambda d: d.find_element(By.CSS_SELECTOR, "main [data-food-id]").text != first)
    assert p.has_text("Page 2 of")


@case("REG-037", M, "Clicking a suggestion adds the food", "High", "Meal form open", ["Type 'upma'", "Click the suggestion"], "Rava upma is added")
def test_click_option(user):
    p = MealsPage(user).open().open_add().add_food("upma", "Rava upma")
    assert p.button("Remove Rava upma")


@case("REG-038", M, "Phone menu closes with Escape", "Low", "Signed in, 390 px wide", ["Open the menu", "Press Escape"], "The menu closes")
def test_menu_escape(user):
    user.set_window_size(390, 844)
    try:
        p = AppShell(user).open()
        p.click(p.button("Open menu"))
        p.visible(By.CSS_SELECTOR, "[role='dialog'][aria-label='Menu']")
        user.switch_to.active_element.send_keys("")
        p.wait(settings.WAIT).until(lambda d: not d.find_elements(By.CSS_SELECTOR, "[role='dialog'][aria-label='Menu']"))
    finally:
        user.set_window_size(*settings.WINDOW)


@case("REG-039", M, "Typing in a confirmation dialog keeps the focus", "Critical", "Signed in", ["Open Delete account", "Type a long password"], "All characters land in the password box")
def test_dialog_typing(user):
    p = BasePage(user).open("app/settings")
    p.click(p.button("Delete account"))
    box = p.visible(By.CSS_SELECTOR, "[role='alertdialog'] input[type='password']")
    box.send_keys("a-long-password-123")
    assert box.get_attribute("value") == "a-long-password-123"
    p.click(p.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)='Cancel']"))


@case("REG-040", M, "Logging calendar counts today after a new record", "Medium", "Signed in", ["Quick-add water", "Open the overview"], "The streak is at least 1 day")
def test_calendar_today(user):
    p = WaterPage(user).open()
    p.click(p.button("150 ml"))
    p.wait_toast("150 ml added")
    o = AppShell(user).open()
    label = o.visible(By.CSS_SELECTOR, "[role='img'][aria-label^='Logging calendar']", settings.API_WAIT).get_attribute("aria-label")
    assert "current streak 0 days" not in label


@case("REG-041", M, "Meal score is recalculated after an edit", "Medium", "Signed in", ["Log a fried-food meal", "Edit it to add salad", "Compare scores"], "The score changes")
def test_score_recalculated(user):
    p = MealsPage(user).open()
    p.open_add().add_food("samosa", "Samosa")
    p.save("Save meal")
    p.dialog_closed()
    p.wait_row_text("Samosa")
    score = lambda: p.d.find_elements(By.CSS_SELECTOR, "main tbody tr")[0].find_elements(By.CSS_SELECTOR, "td.num")[0].text
    before = score()
    p.edit_first("meal")
    p.add_food("cucumber", "Cucumber")
    p.save("Save changes")
    p.dialog_closed()
    p.wait(settings.API_WAIT).until(lambda d: score() != before)


@case("REG-042", M, "Water today goes up after a quick add", "Medium", "Signed in", ["Read 'Water today'", "Quick-add 500 ml", "Read it again"], "The total rises by 500 ml")
def test_water_today(user):
    import re
    o = AppShell(user).open()
    read = lambda: int(re.search(r"Water today\s+(\d[\d,]*) ml", o.text()).group(1).replace(",", ""))
    o.has_text("Water today", settings.API_WAIT)
    before = read()
    o.click(o.button("500 ml"))
    o.wait(settings.API_WAIT).until(lambda d: read() == before + 500)


@case("REG-043", M, "Deleting a saved food keeps old meals readable", "High", "A meal logged with a saved food", ["Delete the saved food", "Open Meals"], "The old meal still shows the food's name")
def test_deleted_food_meal(user):
    name = f"Gone dish {uuid.uuid4().hex[:6]}"
    mf = MyFoodsPage(user).open().open_add()
    mf.type(mf.by_label("Name"), name)
    mf.save("Save")
    mf.dialog_closed()
    m = MealsPage(user).open()
    m.open_add().add_food(name, name)
    m.save("Save meal")
    m.dialog_closed()
    mf = MyFoodsPage(user).open()
    mf.wait_row_text(name)
    mf.click(user.find_element(By.XPATH, f"//main//tr[contains(., '{name}')]//button[starts-with(@aria-label,'Delete')]"))
    mf.click(mf.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)='Delete']"))
    mf.wait_row_text(name, present=False)
    assert MealsPage(user).open().wait_row_text(name)


@case("REG-044", M, "Litres setting changes how water is shown", "Low", "Signed in", ["Choose litres in Settings", "Open Water", "Switch back to ml"], "Amounts show in L")
def test_units(user):
    s = BasePage(user).open("app/settings")
    s.click(s.radio("Water units", "Litres"))
    s.click(s.button("Save preferences"))
    s.wait_toast("Preferences updated")
    w = WaterPage(user).open()
    w.wait(settings.API_WAIT).until(lambda d: any(" L" in r.text for r in d.find_elements(By.CSS_SELECTOR, "main tbody tr")))
    s = BasePage(user).open("app/settings")
    s.click(s.radio("Water units", "Millilitres"))
    s.click(s.button("Save preferences"))
    s.wait_toast("Preferences updated")


@case("REG-045", M, "Reloading a public deep link works on the static host", "High", "Signed out", ["Open /about", "Reload"], "The about page shows again (no host 404 page)")
def test_public_reload(guest):
    p = BasePage(guest).open("about")
    guest.refresh()
    assert p.wait_ready().heading() == "About GutGenome"


@case("REG-046", M, "Theme is remembered in a new tab", "Low", "Signed in", ["Choose dark theme", "Open a new tab"], "The new tab starts dark")
def test_theme_new_tab(user):
    p = AppShell(user).open()
    p.click(p.button("Dark theme"))
    first = user.current_window_handle
    user.switch_to.new_window("tab")
    try:
        BasePage(user).open("app/meals")
        assert "dark" in user.find_element(By.TAG_NAME, "html").get_attribute("class")
        AppShell(user).click(AppShell(user).button("Light theme"))
    finally:
        user.close()
        user.switch_to.window(first)


@case("REG-047", M, "Tamil food names appear when Tamil is chosen", "Medium", "Signed in", ["Choose Tamil in Settings", "Search 'idli' in the meal form", "Switch back"], "The suggestion shows இட்லி")
def test_tamil_names(user):
    s = BasePage(user).open("app/settings")
    s.wait(settings.API_WAIT).until(lambda d: s.by_label("Name").get_attribute("value"))
    s.click(s.radio("Food name language", "Tamil"))
    s.click(s.button("Save profile"))
    s.wait_toast("Profile updated")
    try:
        m = MealsPage(user).open().open_add()
        m.type(m.by_label("Search foods"), "idli")
        assert m.has_text("இட்லி")
    finally:
        s = BasePage(user).open("app/settings")
        s.wait(settings.API_WAIT).until(lambda d: s.by_label("Name").get_attribute("value"))
        s.click(s.radio("Food name language", "None"))
        s.click(s.button("Save profile"))
        s.wait_toast("Profile updated")


@case("REG-048", M, "Nutrients reflect logged meals", "Medium", "Signed in with meals", ["Open Nutrients"], "Protein average is above zero")
def test_nutrients_nonzero(user):
    import re
    p = BasePage(user).open("app/nutrients")
    p.has_text("Protein", settings.API_WAIT)
    row = user.find_element(By.XPATH, "//main//tr[contains(., 'Protein')]").text
    assert any(float(n) > 0 for n in re.findall(r"\d+(?:\.\d+)?", row))


@case("REG-049", M, "Repeat meal keeps the meal type", "Low", "A logged dinner", ["Press 'Again' on a dinner"], "The form opens with Dinner selected")
def test_repeat_keeps_type(user):
    p = MealsPage(user).open()
    p.open_add().add_food("chapati", "Chapati")
    p.click(p.radio("Meal", "Dinner"))
    p.save("Save meal")
    p.dialog_closed()
    p.wait_row_text("Chapati")
    p.click(user.find_element(By.CSS_SELECTOR, "main button[aria-label='Log this dinner again']"))
    assert p.radio("Meal", "Dinner").get_attribute("aria-checked") == "true"


@case("REG-050", M, "Full first-day journey", "Critical", "API reachable", ["Sign up", "Finish set-up", "Log a meal and a symptom", "Check the overview"], "Both records appear in recent activity")
def test_first_day(guest, api_ready, registered):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")
    email = f"e2e-journey-{uuid.uuid4().hex[:10]}@example.com"
    registered(email, "Passw0rd-ok")
    r = RegisterPage(guest).open()
    r.fill("Journey Tester", email, "Passw0rd-ok").submit()
    assert r.wait_path("onboarding")
    for _ in range(3):
        r.click(r.button("Continue"))
    r.click(r.button("Finish setup"))
    assert r.wait_path("app")
    m = MealsPage(guest).open()
    m.open_add().add_food("pongal", "Ven pongal")
    m.save("Save meal")
    m.dialog_closed()
    s = BasePage(guest).open("app/symptoms")
    s.click(s.button("Log a symptom"))
    s.click(s.radio("Severity", "3"))
    s.save("Save symptom")
    s.dialog_closed()
    o = AppShell(guest).open()
    assert o.has_text("Ven pongal", settings.API_WAIT) and o.has_text("severity 3/10")
