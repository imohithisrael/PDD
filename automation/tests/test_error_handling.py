"""Error handling: when the network or the API misbehaves, the app explains what happened and keeps working."""
from __future__ import annotations

import pytest
from selenium.webdriver.common.by import By

from config import settings
from pages.app_pages import AppShell, MealsPage, WaterPage
from pages.auth_pages import ForgotPasswordPage, LoginPage, RegisterPage
from pages.base_page import BasePage
from pages.public_pages import ContactPage
from utils.browser import block_api, set_offline, severe_console, unblock
from utils.case import case

M = "Error Handling"


@pytest.fixture
def offline_api(driver):
    """Unblocks the API after the test, whatever happened."""
    yield
    unblock(driver)
    set_offline(driver, False)


def need_api(api_ready):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")


@case("ERR-001", M, "Sign-in explains when the server cannot be reached", "High", "API unreachable", ["Block the API", "Try to sign in"], "'Cannot reach the GutGenome server' and the form stays usable")
def test_login_api_down(guest, api_ready, offline_api):
    need_api(api_ready)
    p = LoginPage(guest).open()
    block_api(guest)
    p.login("someone@example.com", "Passw0rd-x")
    assert "Cannot reach the GutGenome server" in p.form_error(settings.API_WAIT)
    assert p.button("Sign in").is_enabled()


@case("ERR-002", M, "A page section shows an error with a retry button", "High", "Signed in, API blocked", ["Block the API", "Open Meals"], "'This section could not load' with 'Try again'")
def test_section_error(user, offline_api):
    p = MealsPage(user).open()
    block_api(user, ["*/api/v1/meals*"])
    p.open()
    p.visible(By.XPATH, "//*[@role='alert'][contains(., 'This section could not load')]", settings.API_WAIT)
    assert p.button("Try again")


@case("ERR-003", M, "Try again loads the data once the API is back", "High", "Section error shown", ["Unblock the API", "Press 'Try again'"], "The meal list appears")
def test_retry(user, offline_api):
    p = MealsPage(user).open()
    block_api(user, ["*/api/v1/meals*"])
    p.open()
    p.visible(By.XPATH, "//*[@role='alert'][contains(., 'This section could not load')]", settings.API_WAIT)
    unblock(user)
    p.click(p.button("Try again"))
    p.wait_rows(1)


@case("ERR-004", M, "A failed save keeps the form and its contents", "Critical", "Signed in", ["Open Log a meal and add idli", "Block the API", "Save"], "An error message; the form stays open with idli still in it")
def test_failed_save_keeps_form(user, offline_api):
    p = MealsPage(user).open().open_add().add_food("idli", "Idli")
    block_api(user, ["*/api/v1/meals*"])
    p.save("Save meal")
    assert p.wait_toast("Cannot reach the GutGenome server")
    assert p.button("Remove Idli")


@case("ERR-005", M, "Unknown blog article shows the not-found page", "Low", "Signed out", ["Open /blog/does-not-exist"], "'This page does not exist'")
def test_unknown_article(guest):
    p = BasePage(guest).open("blog/does-not-exist")
    assert p.heading() == "This page does not exist"


@case("ERR-006", M, "Unknown nested app address shows the in-app 404", "Low", "Signed in", ["Open /app/meals/123/edit"], "In-app 'This page does not exist'")
def test_unknown_nested(user):
    p = BasePage(user).open("app/meals/123/edit")
    assert p.heading() == "This page does not exist"


@case("ERR-007", M, "Going offline is announced and a save waits for the connection", "High", "Signed in", ["Go offline", "Press '250 ml'", "Go back online"], "An offline notice, no false success while offline, then '250 ml added' once online")
def test_offline_quick_add(user, offline_api):
    p = WaterPage(user).open()
    set_offline(user, True)
    p.visible(By.XPATH, "//*[@role='status'][contains(., 'You are offline')]")
    p.click(p.button("250 ml"))
    assert not p.has_text("250 ml added", 2)
    set_offline(user, False)
    assert p.wait_toast("250 ml added")


@case("ERR-008", M, "Overview failure does not break navigation", "High", "Signed in, overview API blocked", ["Block /dashboard/overview", "Open the overview", "Click Meals"], "An error block on the overview, and Meals still opens")
def test_overview_error_nav(user, offline_api):
    block_api(user, ["*/api/v1/dashboard/overview*"])
    shell = AppShell(user).open()
    shell.visible(By.XPATH, "//*[@role='alert']", settings.API_WAIT)
    shell.go("Meals")
    assert shell.wait_path("app/meals")


@case("ERR-009", M, "AI service failure is reported in the simulator", "High", "Signed in, AI endpoint blocked", ["Block /ai/food-reaction", "Run the simulator"], "An error message and the page stays usable")
def test_ai_error(user, offline_api):
    p = BasePage(user).open("app/simulator")
    p.type(p.by_label("Search foods"), "idli")
    p.click(p.clickable(By.XPATH, "//*[@role='option'][contains(., 'Idli')]"))
    block_api(user, ["*/api/v1/ai/food-reaction*"])
    p.click(user.find_element(By.XPATH, "//button[contains(., 'Analyse this meal')]"))
    assert p.wait_toast("Cannot reach the GutGenome server")
    assert user.find_element(By.XPATH, "//button[contains(., 'Analyse this meal')]").is_enabled()


@case("ERR-010", M, "Deleting a record that is already gone shows 'not found'", "Medium", "Signed in", ["Log water in the browser", "Delete it through the API", "Delete it in the browser"], "'Water not found' (or similar) and the list refreshes")
def test_delete_gone(user, account):
    p = WaterPage(user).open().open_add()
    p.type(p.by_label("Amount"), "321")
    p.save("Save")
    p.wait_row_text("321 ml")
    rid = next(w["_id"] for w in account.call("GET", "/hydration").json()["data"] if w["quantityMl"] == 321)
    account.call("DELETE", f"/hydration/{rid}")
    p.click(user.find_element(By.XPATH, "//main//tr[contains(., '321 ml')]//button[starts-with(@aria-label,'Delete')]"))
    p.click(p.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)='Delete']"))
    assert p.wait_toast("not found")


@case("ERR-011", M, "Editing a record that is already gone shows 'not found'", "Medium", "Signed in", ["Log water", "Delete it through the API", "Edit and save it in the browser"], "A 'not found' message")
def test_edit_gone(user, account):
    p = WaterPage(user).open().open_add()
    p.type(p.by_label("Amount"), "654")
    p.save("Save")
    p.wait_row_text("654 ml")
    rid = next(w["_id"] for w in account.call("GET", "/hydration").json()["data"] if w["quantityMl"] == 654)
    account.call("DELETE", f"/hydration/{rid}")
    p.click(user.find_element(By.XPATH, "//main//tr[contains(., '654 ml')]//button[starts-with(@aria-label,'Edit')]"))
    p.type(p.by_label("Amount"), "655")
    p.save("Save")
    assert p.wait_toast("not found")


@case("ERR-012", M, "Contact form reports a failed send", "Medium", "API blocked", ["Block the API", "Send a valid message"], "An error message; nothing claims success")
def test_contact_down(guest, api_ready, offline_api):
    need_api(api_ready)
    p = ContactPage(guest).open()
    block_api(guest)
    p.fill("Tester", "t@example.com", "Checking the error message path.").send()
    assert p.has_text("Cannot reach the GutGenome server", settings.API_WAIT)
    assert not p.has_text("Message sent", 1)


@case("ERR-013", M, "Sign-up reports a failed request", "Medium", "API blocked", ["Block the API", "Submit a valid sign-up"], "An error message on the form")
def test_register_down(guest, api_ready, offline_api):
    need_api(api_ready)
    p = RegisterPage(guest).open()
    block_api(guest)
    p.fill("Tester", "blocked@example.com", "Passw0rd-ok").submit()
    assert p.has_text("Cannot reach the GutGenome server", settings.API_WAIT)


@case("ERR-014", M, "Reset request reports a failed request", "Low", "API blocked", ["Block the API", "Request a reset"], "An error message")
def test_forgot_down(guest, api_ready, offline_api):
    need_api(api_ready)
    p = ForgotPasswordPage(guest).open()
    block_api(guest)
    p.request("someone@example.com")
    assert p.has_text("Cannot reach the GutGenome server", settings.API_WAIT)


@case("ERR-015", M, "Home page has no script errors", "High", "Signed out", ["Open the home page", "Read the browser console"], "No errors")
def test_console_landing(guest):
    BasePage(guest).open("")
    assert severe_console(guest) == []


@case("ERR-016", M, "Overview has no script errors", "High", "Signed in", ["Open the overview", "Read the console"], "No errors")
def test_console_overview(user):
    user.get_log("browser")
    AppShell(user).open()
    assert severe_console(user) == []


@case("ERR-017", M, "Sign-in works on a slow connection", "Medium", "Test account, slow network", ["Throttle to 400 ms latency", "Sign in"], "The button shows 'Signing in' and sign-in succeeds")
def test_slow_login(guest, account, offline_api):
    p = LoginPage(guest).open()
    set_offline(guest, False, latency_ms=400, kbps=400)
    p.login(account.email, account.password)
    assert p.wait_path("app", timeout=settings.API_WAIT * 2)


@case("ERR-018", M, "A failed delete leaves the record in place", "High", "Signed in", ["Block the API", "Delete a meal", "Confirm"], "An error message and the meal is still listed")
def test_failed_delete(user, offline_api):
    p = MealsPage(user).open()
    p.wait_rows(1)
    before = p.rows()[0]
    block_api(user, ["*/api/v1/meals/*"])
    p.delete_first("meal")
    assert p.wait_toast("Cannot reach the GutGenome server")
    assert p.rows()[0] == before


@case("ERR-019", M, "Opening a protected page while the API is down does not show private data", "High", "Signed out, API blocked", ["Block the API", "Open /app"], "The user is sent to sign in")
def test_protected_api_down(guest, offline_api):
    block_api(guest)
    p = BasePage(guest)
    guest.get(settings.url("app"))
    assert p.wait_path("login")


@case("ERR-020", M, "Health endpoint of the API is up", "Critical", "API configured", ["Call /health"], "Status ok and database connected")
def test_api_health(api_ready):
    need_api(api_ready)
    import requests
    body = requests.get(settings.API_URL + "/health", timeout=settings.API_WAIT).json()
    assert body == {"status": "ok", "database": "connected"}
