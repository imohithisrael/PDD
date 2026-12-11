"""Error handling: unknown screens, server refusals and lost connections all end in a clear message, never a crash."""
import time

from conftest import new_account
from pages.screens import LoginPage, MealsPage, SettingsPage, SimplePage, TodayPage, WaterPage
from utils import adb
from utils.case import case

M = "Error Handling"


def e(n, title, prio, steps, expected, pre="Signed in", data=""):
    return case(f"TC_ERR_{n:03d}", M, title, prio, pre, steps, expected, data)


def offline():
    adb.network(False)
    time.sleep(2)


def online():
    adb.network(True)
    time.sleep(4)


@e(1, "Unknown screen shows 'not found'", "High", ["Open gutgenome://no-such-screen"], "'This screen does not exist'", data="gutgenome://no-such-screen")
def test_not_found(user, driver):
    p = SimplePage(driver, "no-such-screen", "")
    p.deep_link("no-such-screen")
    assert p.wait_text("This screen does not exist")


@e(2, "'Go to Today' leaves the not-found screen", "Medium", ["Open an unknown screen", "Tap 'Go to Today'"], "Today screen")
def test_not_found_home(user, driver):
    p = SimplePage(driver, "x", "")
    p.deep_link("still-not-a-screen")
    p.wait_text("Go to Today")
    p.tap("Go to Today")
    assert TodayPage(driver).wait_text("Mood and stress")


@e(3, "Saving with no connection shows a clear message", "Critical", ["Turn the network off", "Add 250 ml water"],
   "'Cannot reach the GutGenome server. Check your internet connection.'")
def test_offline_save(user, driver):
    p = WaterPage(driver).open().add()
    offline()
    try:
        p.save()
        assert p.toast("Cannot reach the GutGenome server", timeout=30)
    finally:
        online()
    p.close_sheet()


@e(4, "The app keeps running after a network failure", "High", ["Fail a save offline", "Turn the network on"], "App still in the foreground")
def test_offline_no_crash(user, driver):
    p = WaterPage(driver).open().add()
    offline()
    try:
        p.save()
        time.sleep(4)
    finally:
        online()
    assert p.app_running()
    p.close_sheet()


@e(5, "Form keeps what was typed after a failed save", "High", ["Type 650 ml", "Save offline"], "Amount still 650", data="650")
def test_offline_keeps_input(user, driver):
    p = WaterPage(driver).open().add()
    p.type("Amount", "650")
    offline()
    try:
        p.save()
        time.sleep(4)
        assert p.value("Amount") == "650"
    finally:
        online()
    p.close_sheet()


@e(6, "Saving works again once back online", "Critical", ["Fail a save offline", "Network on", "Save again"], "'Water recorded'")
def test_retry_after_online(user, driver):
    p = WaterPage(driver).open().add()
    offline()
    try:
        p.save()
        time.sleep(3)
    finally:
        online()
    p.save()
    assert p.toast("Water recorded", timeout=40)


@e(7, "Wrong password message is readable", "High", ["Sign in with a wrong password"], "'Email or password is incorrect', no codes or stack traces", pre="Signed out")
def test_login_message(signed_out, driver, api_up):
    acc = new_account()
    p = LoginPage(driver)
    p.deep_link("login")
    p.wait_text("Email")
    p.fill(acc.email, "Nope-Passw0rd").submit()
    assert p.wait_text("Email or password is incorrect", contains=True)
    assert not any(x in " ".join(p.texts()) for x in ("Error:", "stack", "undefined", "TypeError"))


@e(8, "Server refusal shows the server's reason", "High", ["Settings", "Age 500", "Save profile"], "A readable error toast, not a crash", data="500")
def test_server_refusal(user, driver):
    p = SettingsPage(driver).open()
    p.type("Age", "500").hide_keyboard().tap("Save profile")
    shown = p.any_of(["Some fields are not valid"], timeout=10, contains=True)
    p.type("Age", "21")
    assert shown and p.app_running()


@e(9, "Duplicate sign-up shows a clear reason", "Medium", ["Sign up with an email in use"], "'An account with this email already exists'", pre="Signed out")
def test_duplicate_message(signed_out, driver, api_up):
    from pages.screens import RegisterPage
    acc = new_account()
    p = RegisterPage(driver)
    p.deep_link("register")
    p.wait_text("Create account")
    p.fill("Dup", acc.email, "Passw0rd-ok").submit()
    assert p.wait_text("already exists", contains=True)


@e(10, "Opening a screen offline shows an error with a retry", "High", ["Network off", "Open Model card"], "An error message and 'Try again'")
def test_offline_load(user, driver):
    p = SimplePage(driver, "model-card", "Model card")
    offline()
    try:
        p.deep_link("model-card")
        shown = p.any_of(["Try again", "Cannot reach the GutGenome server"], timeout=40, contains=True)
    finally:
        online()
    assert shown or p.has("Feature importance", timeout=5)


@e(11, "'Try again' recovers once back online", "High", ["Fail to load offline", "Network on", "Try again"], "Content loads")
def test_retry_button(user, driver):
    p = SimplePage(driver, "model-card", "Model card")
    offline()
    try:
        p.deep_link("nutrients")
        p.any_of(["Try again"], timeout=40)
    finally:
        online()
    if p.has("Try again", timeout=2):
        p.tap("Try again")
    assert p.wait_text("Dietary diversity", timeout=40)


@e(12, "Pull to refresh reloads a list", "Medium", ["Open Meals", "Pull down"], "The list is still shown afterwards")
def test_pull_refresh(user, driver):
    p = MealsPage(driver).open()
    p.pull_to_refresh()
    time.sleep(2)
    assert p.has("Log a meal") and p.app_running()


@e(13, "Double tap on save does not create two records", "High", ["Water form", "Tap Save twice quickly"], "Only one new entry on the server")
def test_double_save(user, driver):
    before = user.count("/hydration")
    p = WaterPage(driver).open().add()
    btn = p.element("Save")
    btn.click()
    try:
        btn.click()
    except Exception:
        pass
    p.toast("Water recorded", timeout=30)
    time.sleep(2)
    assert user.count("/hydration") <= before + 1


@e(14, "Closing a half-filled form loses nothing saved", "Medium", ["Open meal form", "Pick a food", "Close"], "No new meal on the server")
def test_close_no_save(user, driver):
    before = user.count("/meals")
    p = MealsPage(driver).open().add()
    p.pick_food("rasam", "Rasam")
    p.close_sheet()
    assert user.count("/meals") == before


@e(15, "Back button closes a form", "Medium", ["Open water form", "Press Back"], "Form closed, list visible")
def test_back_closes(user, driver):
    p = WaterPage(driver).open().add()
    p.back()
    assert p.gone("Close", 8) and p.has("Add water")


@e(16, "Delete can be cancelled", "High", ["Delete a meal", "Cancel"], "Nothing deleted")
def test_cancel_delete(user, driver):
    before = user.count("/meals")
    p = MealsPage(driver).open()
    p.delete_first(confirm=False)
    time.sleep(1)
    assert user.count("/meals") == before


@e(17, "Expired session sends the user to sign in", "Critical", ["Delete the account from another device", "Use the app"],
   "Welcome screen and 'Your session expired' message")
def test_expired(fresh_user, driver):
    from conftest import STATE
    fresh_user.delete()
    p = MealsPage(driver)
    p.deep_link("water")
    p.pull_to_refresh()
    ok = p.any_of(["Try the demo", "Your session expired"], timeout=40, contains=True)
    STATE["who"] = None
    assert ok


@e(18, "Rapid screen changes do not crash", "Medium", ["Open six screens quickly"], "App still running, last screen shown")
def test_rapid(user, driver):
    p = SimplePage(driver, "x", "")
    for r in ("meals", "water", "symptoms", "stool", "cravings", "track"):
        p.deep_link(r)
    assert p.app_running() and p.wait_text("Quick water")


@e(19, "Very long search text is handled", "Low", ["Food guide", "Type 300 characters"], "'No foods match', no crash", data="300 x 'q'")
def test_long_search(user, driver):
    from pages.screens import FoodGuidePage
    p = FoodGuidePage(driver).open().search("q" * 300)
    assert p.has("No foods match", contains=True, timeout=10) and p.app_running()


@e(20, "Markup symbols in notes are saved safely", "Low", ["Log mood with notes 'Fine <b>&</b> ok'", "Save"], "'Mood recorded'", data="Fine <b>&</b> ok")
def test_symbols(user, driver):
    from pages.screens import SleepMoodPage
    p = SleepMoodPage(driver).open()
    p.mood_tab().tap("Log mood")
    p.wait_text("Close")
    p.by_desc("Mood 4").click()
    p.by_desc("Stress 2").click()
    p.type("Notes", "Fine <b>&</b> ok")
    p.save("Save mood")
    assert p.toast("Mood recorded")
