"""Session management: how long a sign-in lasts, where its cookie lives and how it ends."""
from __future__ import annotations

import time

from selenium.webdriver.common.by import By

from config import settings
from drivers.driver_factory import create_driver
from pages.app_pages import AppShell
from pages.auth_pages import LoginPage
from pages.base_page import BasePage
from utils.browser import all_cookies, refresh_cookie, set_cookie
from utils.case import case

M = "Session Management"


def signed_in(d) -> bool:
    """Opens /app and reports where the app settles: the overview (signed in) or the sign-in page."""
    d.get(settings.url("app"))
    p = BasePage(d)
    p.wait(settings.API_WAIT).until(
        lambda x: p.path_now.rstrip("/").endswith("/login")
        or (p.path_now.rstrip("/").endswith("/app") and x.find_elements(By.CSS_SELECTOR, "nav[aria-label='Main']"))
    )
    return p.path_now.rstrip("/").endswith("/app")


@case("SES-001", M, "Reloading keeps the user signed in", "Critical", "Signed in", ["Open /app", "Reload"], "Still on the overview")
def test_reload(user):
    AppShell(user).open()
    user.refresh()
    assert BasePage(user).wait_ready().wait_path("app")


@case("SES-002", M, "A new tab is already signed in", "High", "Signed in", ["Open a new tab", "Go to /app/reports"], "Reports open without signing in again")
def test_new_tab(user):
    AppShell(user).open()
    first = user.current_window_handle
    user.switch_to.new_window("tab")
    try:
        p = BasePage(user).open("app/reports")
        assert p.heading() == "Reports"
    finally:
        user.close()
        user.switch_to.window(first)


@case("SES-003", M, "Signing out in one tab signs out the other on its next page", "High", "Signed in, two tabs", ["Sign out in tab 2", "Navigate in tab 1"], "Tab 1 is sent to sign in")
def test_sign_out_other_tab(fresh_user):
    d, _ = fresh_user
    AppShell(d).open()
    first = d.current_window_handle
    d.switch_to.new_window("tab")
    AppShell(d).open().sign_out()
    BasePage(d).wait_path("login")
    d.close()
    d.switch_to.window(first)
    d.get(settings.url("app/meals"))
    assert BasePage(d).wait_path("login")


@case("SES-004", M, "Clearing cookies ends the session", "High", "Signed in", ["Clear all cookies", "Open /app"], "Sent to sign in")
def test_clear_cookies(fresh_user):
    d, _ = fresh_user
    d.execute_cdp_cmd("Network.clearBrowserCookies", {})
    assert not signed_in(d)


@case("SES-005", M, "Session cookie is only sent to the sign-in endpoints", "High", "Signed in", ["Read the session cookie"], "Its path is /api/v1/auth")
def test_cookie_path(user):
    AppShell(user).open()
    c = refresh_cookie(user)
    assert c and c["path"] == "/api/v1/auth"


@case("SES-006", M, "Session cookie is HttpOnly with a SameSite rule", "Critical", "Signed in", ["Read the session cookie flags"], "HttpOnly is set; SameSite is Strict, Lax or None (None only with Secure)")
def test_cookie_flags(user):
    AppShell(user).open()
    c = refresh_cookie(user)
    assert c["httpOnly"] is True
    assert c.get("sameSite") in ("Strict", "Lax", "None")
    if c.get("sameSite") == "None":
        assert c["secure"] is True
    if settings.API_URL.startswith("https://"):
        assert c["secure"] is True


@case("SES-007", M, "Session lasts about a week, not forever", "Medium", "Signed in", ["Read the cookie expiry"], "Expires between 1 and 8 days from now")
def test_cookie_lifetime(user):
    AppShell(user).open()
    days = (refresh_cookie(user)["expires"] - time.time()) / 86400
    assert 1 < days <= 8


@case("SES-008", M, "Sign out removes the session cookie", "Critical", "Signed in", ["Sign out", "Read cookies"], "No session cookie is left")
def test_sign_out_cookie(fresh_user):
    d, _ = fresh_user
    AppShell(d).open().sign_out()
    BasePage(d).wait_path("login")
    BasePage(d).wait(settings.API_WAIT).until(lambda x: refresh_cookie(x) is None)


@case("SES-009", M, "After sign out a reload does not sign back in", "Critical", "Signed out just now", ["Sign out", "Open /app"], "Sent to sign in")
def test_no_restore(fresh_user):
    d, _ = fresh_user
    AppShell(d).open().sign_out()
    BasePage(d).wait_path("login")
    assert not signed_in(d)


@case("SES-010", M, "The session token changes on every refresh", "High", "Signed in", ["Note the cookie", "Reload the app", "Compare"], "A new value was issued")
def test_rotation(fresh_user):
    d, _ = fresh_user
    AppShell(d).open()
    before = refresh_cookie(d)["value"]
    d.refresh()
    BasePage(d).wait_ready()
    BasePage(d).wait(settings.API_WAIT).until(lambda x: refresh_cookie(x)["value"] != before)


@case("SES-011", M, "A copied old session token is refused and ends the session", "Critical", "Signed in", ["Save the cookie", "Reload (token rotates)", "Wait past the 10 s race allowance", "Put the old cookie back", "Reload"], "Sent to sign in: reuse of an old token revokes the session")
def test_reuse_detection(fresh_user):
    d, _ = fresh_user
    AppShell(d).open()
    old = refresh_cookie(d)
    d.refresh()
    BasePage(d).wait_ready()
    BasePage(d).wait(settings.API_WAIT).until(lambda x: refresh_cookie(x)["value"] != old["value"])
    time.sleep(settings.REUSE_GRACE_SECONDS + 1)  # past the allowance for a browser racing itself
    set_cookie(d, old)
    assert not signed_in(d)


@case("SES-012", M, "After a reuse alarm even the newest token stops working", "Critical", "Signed in", ["Trigger reuse detection", "Put the newest cookie back", "Reload"], "Still signed out")
def test_family_revoked(fresh_user):
    d, _ = fresh_user
    AppShell(d).open()
    old = refresh_cookie(d)
    d.refresh()
    BasePage(d).wait_ready()
    BasePage(d).wait(settings.API_WAIT).until(lambda x: refresh_cookie(x)["value"] != old["value"])
    newest = refresh_cookie(d)
    time.sleep(settings.REUSE_GRACE_SECONDS + 1)
    set_cookie(d, old)
    assert not signed_in(d)
    set_cookie(d, newest)
    assert not signed_in(d)


@case("SES-013", M, "Deleting the account ends the session", "Critical", "Signed in to a throwaway account", ["Settings > Delete account", "Enter the password", "Confirm", "Open /app"], "Back on the home page, then sent to sign in")
def test_delete_account(fresh_user):
    d, acc = fresh_user
    p = BasePage(d).open("app/settings")
    p.click(p.button("Delete account"))
    dlg = p.visible(By.CSS_SELECTOR, "[role='alertdialog']")
    p.type(dlg.find_element(By.CSS_SELECTOR, "input[type='password']"), acc.password)
    p.click(dlg.find_element(By.XPATH, ".//button[normalize-space(.)='Delete everything']"))
    assert p.wait_path("")
    assert not signed_in(d)


@case("SES-014", M, "The access token is never put in a cookie", "High", "Signed in", ["List every cookie the browser holds"], "Only the session cookie; no JWT-looking cookie")
def test_no_jwt_cookie(user):
    AppShell(user).open()
    for c in all_cookies(user):
        assert not c["value"].startswith("eyJ"), c["name"]


@case("SES-015", M, "User details come back after a reload", "Medium", "Signed in", ["Reload", "Open the account menu"], "The account's email is shown")
def test_user_restored(user, account):
    shell = AppShell(user).open()
    user.refresh()
    shell.wait_ready()
    shell.click(shell.button("Account menu"))
    assert shell.has_text(account.email)
    shell.click(shell.button("Account menu"))


@case("SES-016", M, "A fresh browser is not signed in", "Critical", "Another account signed in elsewhere", ["Start a brand-new browser", "Open /app"], "Sent to sign in")
def test_fresh_browser(user):
    other = create_driver()
    try:
        assert not signed_in(other)
    finally:
        other.quit()


@case("SES-017", M, "Two browsers can be signed in at once and sign out separately", "High", "Signed in in two browsers", ["Sign in in browser B", "Sign out in browser B", "Use browser A"], "Browser A stays signed in")
def test_parallel_sessions(user, account):
    AppShell(user).open()
    other = create_driver()
    try:
        LoginPage(other).open().login(account.email, account.password)
        assert BasePage(other).wait_path("app")
        AppShell(other).sign_out()
        BasePage(other).wait_path("login")
    finally:
        other.quit()
    assert signed_in(user)


@case("SES-018", M, "Signing in as another user replaces the session", "High", "Two accounts", ["Sign in as A", "Sign out", "Sign in as B"], "The overview greets B")
def test_switch_user(fresh_user, other_account):
    d, _ = fresh_user
    AppShell(d).open().sign_out()
    BasePage(d).wait_path("login")
    LoginPage(d).open().login(other_account.email, other_account.password)
    p = BasePage(d)
    assert p.wait_path("app")
    assert p.heading() == "Hello, " + other_account.name.split()[0]


@case("SES-019", M, "Reloading the sign-in page repeatedly stays stable", "Low", "Signed out", ["Open /login three times in a row"], "The form shows each time, with no redirect loop")
def test_login_reload_loop(guest):
    p = LoginPage(guest)
    for _ in range(3):
        p.open()
        assert p.heading() == "Sign in"


@case("SES-020", M, "Sign out works from the phone layout", "High", "Signed in, 390 px wide", ["Resize to phone width", "Open the account menu", "Sign out"], "The home page opens and the session ends")
def test_mobile_sign_out(fresh_user):
    d, _ = fresh_user
    d.set_window_size(390, 844)
    try:
        AppShell(d).open().sign_out()
        assert BasePage(d).wait_path("login")
        assert not signed_in(d)
    finally:
        d.set_window_size(*settings.WINDOW)
