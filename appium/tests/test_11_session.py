"""Session management: staying signed in, signing out, sessions ending elsewhere and account deletion."""
import time

from config import settings
from conftest import STATE, new_account, reset_app, sign_in
from pages.screens import LoginPage, MorePage, SettingsPage, TodayPage
from utils.case import case

M = "Session Management"


def s(n, title, prio, steps, expected, pre="Signed in", data=""):
    return case(f"TC_SESSION_{n:03d}", M, title, prio, pre, steps, expected, data)


def click_confirm(driver, label):
    els = driver.find_elements("-android uiautomator", f'new UiSelector().description("{label}").clickable(true)')
    els[-1].click()


def restart(driver):
    driver.terminate_app(settings.APP_PACKAGE)
    time.sleep(1)
    driver.activate_app(settings.APP_PACKAGE)


@s(1, "Session survives sending the app to the background", "Critical", ["Press Home for 3 seconds", "Return to the app"], "Still signed in")
def test_background(user, driver):
    driver.background_app(3)
    assert TodayPage(driver).open().has("Mood and stress", timeout=20)


@s(2, "Session survives a restart", "Critical", ["Close the app", "Open it"], "Today screen, no sign-in asked")
def test_restart(user, driver):
    restart(driver)
    assert TodayPage(driver).wait_text("Mood and stress")


@s(3, "Session survives two restarts in a row", "Medium", ["Restart twice"], "Still signed in")
def test_restart_twice(user, driver):
    restart(driver)
    TodayPage(driver).wait_text("Mood and stress")
    restart(driver)
    assert TodayPage(driver).wait_text("Mood and stress")


@s(4, "Deep link opens the screen directly when signed in", "Medium", ["Open gutgenome://water"], "Water screen")
def test_deep_link(user, driver):
    p = TodayPage(driver)
    p.deep_link("water")
    assert p.wait_text("Today's schedule")


@s(5, "Back from Today does not show the sign-in screen", "High", ["On Today, press Back"], "No sign-in screen appears")
def test_back_from_today(user, driver):
    p = TodayPage(driver).open()
    p.back()
    driver.activate_app(settings.APP_PACKAGE)
    assert not p.has("Forgot your password?", timeout=3, scroll=False)


@s(6, "Signing in on another device keeps this session", "High", ["Sign in to the same account through the API", "Use the app"], "App still works")
def test_second_device(user, driver):
    from utils.api_client import Api
    r = Api().call("POST", "/auth/login", json={"email": user.email, "password": user.password})
    p = TodayPage(driver)
    p.deep_link("meals")
    assert r.status_code == 200 and p.wait_text("Log a meal")


@s(7, "Signing out ends the session for good", "Critical", ["Sign out", "Restart the app"], "Welcome screen after the restart")
def test_sign_out_restart(fresh_user, driver):
    p = MorePage(driver).open()
    p.tap("Sign out")
    p.wait_text("Sign out?")
    click_confirm(driver, "Sign out")
    p.wait_text("Try the demo")
    STATE["who"] = None
    restart(driver)
    assert p.wait_text("Try the demo")


@s(8, "Clearing the app's data signs it out", "High", ["Clear app storage", "Open the app"], "Welcome screen")
def test_clear_data(user, driver):
    reset_app(driver)
    assert TodayPage(driver).has("Try the demo")


@s(9, "Switching accounts shows the new account", "High", ["Sign in as A", "Sign out", "Sign in as B"], "More shows B's email")
def test_switch(driver, api_up):
    a, b = new_account(), new_account()
    sign_in(driver, a)
    sign_in(driver, b)
    p = MorePage(driver).open()
    assert p.has(b.email) and not p.has(a.email, timeout=1)


@s(10, "Sign out everywhere asks first", "High", ["Settings", "Sign out everywhere"], "'Sign out on every device?' dialog")
def test_everywhere_confirm(user, driver):
    p = SettingsPage(driver).open()
    p.tap("Sign out everywhere")
    ok = p.wait_text("Sign out on every device?")
    p.tap("Cancel")
    assert ok


@s(11, "Sign out everywhere ends this session", "Critical", ["Settings", "Sign out everywhere", "Confirm"], "'Signed out on every device' and the welcome screen")
def test_everywhere(fresh_user, driver):
    p = SettingsPage(driver).open()
    p.tap("Sign out everywhere")
    p.wait_text("Sign out on every device?")
    click_confirm(driver, "Sign out everywhere")
    STATE["who"] = None
    assert p.wait_text("Try the demo")


@s(12, "Ending all sessions elsewhere signs this phone out on restart", "Critical", ["Sign out everywhere from another device", "Restart the app"],
   "Welcome screen")
def test_everywhere_remote(fresh_user, driver):
    fresh_user.api.call("POST", "/auth/logout-all")
    restart(driver)
    STATE["who"] = None
    assert TodayPage(driver).wait_text("Try the demo")


@s(13, "Delete account needs the password", "High", ["Settings", "Delete account", "Confirm with no password"], "Not deleted, still signed in")
def test_delete_needs_password(user, driver):
    p = SettingsPage(driver).open()
    p.tap("Delete account")
    p.wait_text("Delete your account and all records?")
    click_confirm(driver, "Delete everything")
    time.sleep(2)
    still = p.has("Delete your account and all records?", timeout=2) or p.has("Profile and settings", timeout=2)
    if p.has("Cancel", timeout=1, scroll=False):
        p.tap("Cancel")
    assert still


@s(14, "Wrong password does not delete the account", "Critical", ["Delete account", "Wrong password", "Confirm"], "An error; the account still works")
def test_delete_wrong(user, driver):
    p = SettingsPage(driver).open()
    p.tap("Delete account")
    p.wait_text("Delete your account and all records?")
    p.type("Password", "Wrong-Passw0rd")
    click_confirm(driver, "Delete everything")
    time.sleep(3)
    if p.has("Cancel", timeout=1, scroll=False):
        p.tap("Cancel")
    from utils.api_client import Api
    r = Api().call("POST", "/auth/login", json={"email": user.email, "password": user.password})
    assert r.status_code == 200


@s(15, "Deleting the account signs out and removes it", "Critical", ["Delete account", "Right password", "Delete everything"],
   "'Your account and all records were deleted' and the welcome screen")
def test_delete_account(fresh_user, driver):
    p = SettingsPage(driver).open()
    p.tap("Delete account")
    p.wait_text("Delete your account and all records?")
    p.type("Password", fresh_user.password)
    click_confirm(driver, "Delete everything")
    STATE["who"] = None
    assert p.wait_text("Try the demo", timeout=40)


@s(16, "A deleted account cannot sign in", "High", ["Delete an account", "Sign in with it"], "'Email or password is incorrect'", pre="Account deleted")
def test_deleted_cannot_login(signed_out, driver, api_up):
    acc = new_account()
    acc.delete()
    p = LoginPage(driver)
    p.deep_link("login")
    p.wait_text("Email")
    p.fill(acc.email, acc.password).submit()
    assert p.wait_text("Email or password is incorrect", contains=True)


@s(17, "Signed-out visitor sees the welcome screen after a restart", "Medium", ["Signed out", "Restart"], "Welcome screen", pre="Signed out")
def test_signed_out_restart(signed_out, driver):
    restart(driver)
    assert signed_out.wait_text("Try the demo")


@s(18, "Demo copy can be ended from settings", "High", ["Start the demo", "Settings", "End the demo now", "Confirm"], "Welcome screen",
   pre="Demo running")
def test_end_demo(signed_out, driver, api_up):
    signed_out.start_demo()
    p = SettingsPage(driver).open()
    p.tap("End the demo now")
    p.wait_text("End the demo?")
    btns = driver.find_elements("-android uiautomator", 'new UiSelector().descriptionMatches("End.*|Delete.*").clickable(true)')
    btns[-1].click()
    STATE["who"] = None
    assert p.wait_text("Try the demo", timeout=40)


@s(19, "Session survives switching to another app", "Medium", ["Open Settings app", "Come back"], "Still signed in")
def test_other_app(user, driver):
    driver.activate_app("com.android.settings")
    time.sleep(2)
    driver.activate_app(settings.APP_PACKAGE)
    p = TodayPage(driver)
    p.deep_link("more")
    assert p.wait_text(user.email)


@s(20, "Name on More matches the signed-in account", "Medium", ["Open More"], "The account's name and email")
def test_identity(user, driver):
    p = MorePage(driver).open()
    assert p.has(user.email) and p.has(user.name.split()[0], contains=True)
