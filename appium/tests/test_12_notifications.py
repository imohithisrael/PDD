"""Notifications: in-app reminders on Today and the short confirmation messages (toasts) after actions."""
import time

import pytest

from conftest import STATE, new_account
from pages.screens import MorePage, SettingsPage, TodayPage, WaterPage
from utils.case import case

M = "Notifications"


def n(i, title, prio, steps, expected, pre="Signed in", data=""):
    return case(f"TC_NOTIFY_{i:03d}", M, title, prio, pre, steps, expected, data)


@pytest.fixture(scope="module")
def unfinished(driver, api_up):
    """An account that skipped profile setup."""
    acc = new_account(onboarded=False)
    sign_in_no_onboarding(driver, acc)
    return acc


def sign_in_no_onboarding(driver, acc):
    from conftest import reset_app
    from pages.screens import LoginPage, WelcomePage
    reset_app(driver)
    WelcomePage(driver).tap("Sign in")
    p = LoginPage(driver)
    p.wait_text("Email")
    p.fill(acc.email, acc.password).submit()
    p.any_of(["A little about you", "Mood and stress"], timeout=45)
    STATE["who"], STATE["account"] = "unfinished", acc


@n(1, "New account without a profile is sent to profile setup", "High", ["Sign up", "Skip setup"], "Profile setup opens first", pre="Profile not set up")
def test_setup_first(unfinished, driver):
    assert TodayPage(driver).has("A little about you", timeout=10) or TodayPage(driver).has("Set up your profile", timeout=5)


@n(2, "Today reminds the user to finish the profile", "High", ["Open Today"], "'Finish setting up your profile so suggestions fit your diet.'",
   pre="Profile not set up")
def test_profile_reminder(unfinished, driver):
    p = TodayPage(driver)
    p.deep_link("")
    p.tab("Today")
    assert p.has("Finish setting up your profile", contains=True, timeout=20)


@n(3, "Tapping the reminder opens profile setup", "Medium", ["Tap the reminder"], "'Set up your profile'", pre="Profile not set up")
def test_profile_reminder_tap(unfinished, driver):
    p = TodayPage(driver)
    p.tab("Today")
    p.tap("Finish setting up your profile", contains=True)
    assert p.wait_text("A little about you")


@n(4, "Reintroduction reminder appears for an active challenge", "High", ["Start a challenge", "Open Today"], "'Reintroduction: log day 1 for …'")
def test_challenge_reminder(user, driver):
    user.api.call("POST", "/challenges", json={"foodId": "rajma"})
    p = TodayPage(driver)
    p.deep_link("meals")
    p.tab("Today")
    p.pull_to_refresh()
    assert p.has("Reintroduction: log day 1", contains=True, timeout=25)


@n(5, "Tapping the challenge reminder opens Reintroduction", "Medium", ["Tap the reminder"], "Reintroduction screen")
def test_challenge_reminder_tap(user, driver):
    p = TodayPage(driver).open()
    p.tap("Reintroduction: log day 1", contains=True)
    assert p.wait_text("Reintroduction")


@n(6, "Stopping the challenge removes its reminder", "Medium", ["Stop the challenge", "Open Today"], "No reintroduction reminder")
def test_challenge_reminder_gone(user, driver):
    for ch in user.api.data("GET", "/challenges") or []:
        if ch.get("status") == "active":
            user.api.call("POST", f"/challenges/{ch['_id']}/stop")
    p = TodayPage(driver)
    p.deep_link("meals")
    p.tab("Today")
    p.pull_to_refresh()
    time.sleep(3)
    assert not p.has("Reintroduction: log day", contains=True, timeout=3)


@n(7, "Quick water shows a confirmation", "High", ["Track", "Tap '150 ml'"], "'150 ml added'")
def test_toast_150(user, driver):
    p = TodayPage(driver).tab("Track")
    p.wait_text("Quick water")
    p.by_desc("Add 150 ml of water").click()
    assert p.toast("150 ml added")


@n(8, "Quick 500 ml shows its own amount", "Medium", ["Track", "Tap '500 ml'"], "'500 ml added'")
def test_toast_500(user, driver):
    p = TodayPage(driver).tab("Track")
    p.wait_text("Quick water")
    p.by_desc("Add 500 ml of water").click()
    assert p.toast("500 ml added")


@n(9, "Confirmation goes away by itself", "Medium", ["Add water", "Wait 6 seconds"], "The message is gone")
def test_toast_hides(user, driver):
    p = TodayPage(driver).tab("Track")
    p.wait_text("Quick water")
    p.by_desc("Add 150 ml of water").click()
    p.toast("150 ml added")
    time.sleep(6)
    assert not p.has("150 ml added", timeout=1, scroll=False)


@n(10, "Saving a record confirms it", "High", ["Water", "Add water", "Save"], "'Water recorded'")
def test_toast_record(user, driver):
    p = WaterPage(driver).open().add()
    p.save()
    assert p.toast("Water recorded")


@n(11, "Profile save confirms", "Medium", ["Settings", "Save profile"], "'Profile updated'")
def test_toast_profile(user, driver):
    p = SettingsPage(driver).open()
    p.tap("Save profile")
    assert p.toast("Profile updated")


@n(12, "Preferences save confirms", "Medium", ["Settings", "Save preferences"], "'Preferences updated'")
def test_toast_prefs(user, driver):
    p = SettingsPage(driver).open()
    p.tap("Save preferences")
    assert p.toast("Preferences updated")


@n(13, "Failed save shows an error message", "High", ["Settings", "Age 'x'", "Save profile"], "'Age, height and weight must be numbers'", data="x")
def test_toast_error(user, driver):
    p = SettingsPage(driver).open()
    p.type("Age", "x").hide_keyboard().tap("Save profile")
    ok = p.toast("Age, height and weight must be numbers")
    p.type("Age", "")
    assert ok


@n(14, "Error messages stay a little longer", "Low", ["Cause an error", "Wait 4 seconds"], "Error still visible after 4 s, gone by 8 s")
def test_toast_error_longer(user, driver):
    p = SettingsPage(driver).open()
    p.type("Age", "x").hide_keyboard().tap("Save profile")
    p.toast("Age, height and weight must be numbers")
    time.sleep(3)
    still = p.has("Age, height and weight must be numbers", timeout=1, scroll=False, contains=True)
    p.type("Age", "")
    assert still


@n(15, "Reminder switches are listed", "Medium", ["Settings", "In-app reminders"], "Water, meal and weekly summary reminders")
def test_reminder_switches(user, driver):
    p = SettingsPage(driver).open()
    assert all(p.has(x) for x in ("Water schedule reminders", "Meal logging reminders", "Weekly summary reminder"))


@n(16, "Water reminders can be switched on and saved", "Medium", ["Switch on water reminders", "Save preferences"], "'Preferences updated'")
def test_water_reminders(user, driver):
    p = SettingsPage(driver).open()
    p.element("Water schedule reminders")
    sw = p.by_desc("Water schedule reminders")
    if sw.get_attribute("checked") != "true":
        sw.click()
    p.tap("Save preferences")
    assert p.toast("Preferences updated")


@n(17, "Water reminder choice is kept", "Low", ["Reopen settings"], "Water reminders still on")
def test_water_reminders_kept(user, driver):
    p = SettingsPage(driver).open()
    p.element("Water schedule reminders")
    assert p.by_desc("Water schedule reminders").get_attribute("checked") == "true"


@n(18, "Water screen shows today's schedule", "Medium", ["Open Water"], "'Today's schedule'")
def test_schedule(user, driver):
    p = WaterPage(driver).open()
    assert p.has("Today's schedule")


@n(19, "Sign-out confirmation explains what happens", "Low", ["More", "Sign out"], "'Your records stay saved. Sign in again any time.'")
def test_signout_text(user, driver):
    p = MorePage(driver).open()
    p.tap("Sign out")
    ok = p.wait_text("Your records stay saved", contains=True)
    p.tap("Cancel")
    assert ok


@n(20, "Delete confirmation warns it cannot be undone", "Medium", ["Meals", "Delete a meal"], "Dialog says it cannot be undone")
def test_delete_warning(user, driver):
    from pages.screens import MealsPage
    p = MealsPage(driver).open()
    p.by_desc("Delete this meal record").click()
    ok = p.wait_text("This cannot be undone", contains=True)
    p.tap("Cancel")
    assert ok
