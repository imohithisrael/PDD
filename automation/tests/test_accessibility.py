"""Accessibility: labels, landmarks, keyboard use and screen reader announcements."""
from __future__ import annotations

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys

from config import settings
from pages.app_pages import AppShell, MealsPage
from pages.auth_pages import LoginPage
from pages.base_page import BasePage
from utils.a11y import audit
from utils.case import case, params

M = "Accessibility"

GUEST_PAGES = [("", "Home page"), ("login", "Sign-in page"), ("register", "Sign-up page"), ("contact", "Contact page")]
USER_PAGES = [("app", "Overview"), ("app/settings", "Settings"), ("app/food-guide", "Food guide")]


@pytest.mark.parametrize("route", params("A11Y", M, [
    {"args": (r,), "title": f"{n} has no detectable accessibility problems", "priority": "High", "pre": "Signed out",
     "steps": [f"Open /{r}", "Run the DOM accessibility check"], "expected": "Every field labelled, every button named, one h1, lang set, no duplicate ids"}
    for r, n in GUEST_PAGES
]))
def test_guest_page_audit(guest, route):
    BasePage(guest).open(route).heading()
    assert audit(guest) == []


@pytest.mark.parametrize("route", params("A11Y", M, [
    {"args": (r,), "title": f"{n} has no detectable accessibility problems", "priority": "High", "pre": "Signed in",
     "steps": [f"Open /{r}", "Run the DOM accessibility check"], "expected": "Every field labelled, every button named, one h1, lang set, no duplicate ids"}
    for r, n in USER_PAGES
], start=5))
def test_user_page_audit(user, route):
    BasePage(user).open(route).heading()
    assert audit(user) == []


@case("A11Y-008", M, "Meal form has no detectable accessibility problems", "High", "Signed in", ["Open Log a meal", "Add a food", "Run the check"], "No problems")
def test_meal_form_audit(user):
    MealsPage(user).open().open_add().add_food("idli", "Idli")
    assert audit(user) == []


@case("A11Y-009", M, "Skip link is first and jumps to the main content", "High", "Signed in", ["Find the first focusable element", "Focus it", "Press Enter"], "It is 'Skip to content', it becomes visible on focus, and Enter moves to main")
def test_skip_link(user):
    p = AppShell(user).open()
    link = user.execute_script("return document.querySelector('a[href], button, input, select, textarea, [tabindex]:not([tabindex=\"-1\"])')")
    assert link.get_attribute("href").endswith("#main")
    user.execute_script("arguments[0].focus()", link)
    assert link.is_displayed() and link.text == "Skip to content"
    link.send_keys(Keys.ENTER)
    p.wait(settings.WAIT).until(lambda d: d.switch_to.active_element.get_attribute("id") == "main" or d.current_url.endswith("#main"))


@case("A11Y-010", M, "Sign-in can be completed with the keyboard alone", "Critical", "Test account exists", ["Tab to email, type", "Tab to password, type", "Press Enter"], "Signed in")
def test_keyboard_login(guest, account):
    p = LoginPage(guest).open()
    p.find(By.ID, "email").send_keys(account.email, Keys.TAB)
    guest.switch_to.active_element.send_keys(account.password, Keys.ENTER)
    assert p.wait_path("app")


@case("A11Y-011", M, "Opening a form moves focus into it", "High", "Signed in", ["Press 'Log a meal'"], "Keyboard focus is inside the dialog")
def test_drawer_focus_in(user):
    p = MealsPage(user).open().open_add()
    p.wait(settings.WAIT).until(lambda d: d.execute_script("return !!document.activeElement.closest('[role=dialog]')"))


@case("A11Y-012", M, "Closing a form returns focus to the button that opened it", "Medium", "Meal form open", ["Press Escape"], "Focus is back on 'Log a meal'")
def test_drawer_focus_back(user):
    p = MealsPage(user).open().open_add()
    user.switch_to.active_element.send_keys(Keys.ESCAPE)
    p.dialog_closed()
    p.wait(settings.WAIT).until(lambda d: "Log a meal" in (d.switch_to.active_element.text or ""))


@case("A11Y-013", M, "Dialogs are modal and named", "High", "Signed in", ["Open a form", "Open a delete confirmation"], "Both have aria-modal and a name")
def test_dialog_semantics(user):
    p = MealsPage(user).open().open_add()
    d1 = p.dialog()
    assert d1.get_attribute("aria-modal") == "true" and d1.get_attribute("aria-label")
    user.find_element(By.TAG_NAME, "body").send_keys(Keys.ESCAPE)
    p.dialog_closed()
    p.wait_rows(1)
    p.click(user.find_element(By.XPATH, "(//main//button[starts-with(@aria-label,'Delete')])[1]"))
    d2 = p.visible(By.CSS_SELECTOR, "[role='alertdialog']")
    assert d2.get_attribute("aria-modal") == "true" and d2.get_attribute("aria-label")
    p.click(d2.find_element(By.XPATH, ".//button[normalize-space(.)='Cancel']"))


@case("A11Y-014", M, "Messages are announced to screen readers", "Medium", "Signed in", ["Quick-add water"], "The message appears inside an aria-live region with role status")
def test_live_region(user):
    p = BasePage(user).open("app/water")
    p.click(p.button("150 ml"))
    p.visible(By.CSS_SELECTOR, "[aria-live='polite'] [role='status']", settings.API_WAIT)


@case("A11Y-015", M, "Field errors are announced", "Medium", "Signed out", ["Submit the empty sign-in form"], "Errors have role alert")
def test_errors_role(guest):
    p = LoginPage(guest).open()
    p.click(p.button("Sign in"))
    p.wait_field_error("Enter a valid email")
    assert all(e.get_attribute("role") == "alert" for e in guest.find_elements(By.CSS_SELECTOR, ".field-error"))


@case("A11Y-016", M, "Charts can be read as tables", "High", "Signed in with records", ["Open Analytics", "Press 'Show as table'"], "A data table replaces the chart")
def test_chart_table(user):
    p = BasePage(user).open("app/analytics")
    btn = p.button("Show as table")
    p.click(btn)
    assert btn.get_attribute("aria-pressed") == "true"
    assert user.find_elements(By.CSS_SELECTOR, "main table")


@case("A11Y-017", M, "Choice buttons report their state", "Medium", "Signed in", ["Open the meal form", "Pick a portion"], "The options are radios with aria-checked")
def test_radio_state(user):
    MealsPage(user).open().open_add()
    opts = user.find_elements(By.CSS_SELECTOR, "[role='radiogroup'][aria-label='Portion'] [role='radio']")
    assert len(opts) == 3 and sum(o.get_attribute("aria-checked") == "true" for o in opts) == 1


@case("A11Y-018", M, "Page language is English", "Low", "Signed out", ["Read the html lang attribute"], "lang='en'")
def test_lang(guest):
    BasePage(guest).open("")
    assert guest.find_element(By.TAG_NAME, "html").get_attribute("lang") == "en"


@case("A11Y-019", M, "Keyboard focus is visible", "High", "Signed out", ["Tab to the first link on the home page"], "The focused element shows an outline or ring")
def test_focus_visible(guest):
    BasePage(guest).open("")
    guest.find_element(By.TAG_NAME, "body").send_keys(Keys.TAB)
    style = guest.execute_script("const s=getComputedStyle(document.activeElement); return [s.outlineStyle, s.outlineWidth, s.boxShadow]")
    assert (style[0] != "none" and style[1] != "0px") or style[2] != "none"


@case("A11Y-020", M, "Content reflows at 200% zoom", "Medium", "Signed in", ["Use a 683 px wide window (1366 px at 200%)", "Open Meals"], "No sideways page scrolling")
def test_zoom_reflow(user):
    user.set_window_size(683, 900)
    try:
        p = BasePage(user).open("app/meals")
        assert p.no_horizontal_scroll()
    finally:
        user.set_window_size(*settings.WINDOW)
