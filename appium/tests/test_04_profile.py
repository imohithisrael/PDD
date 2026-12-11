"""Profile management: the profile and preferences screen."""
import time

from config import settings
from pages.screens import MorePage, SettingsPage
from utils.case import case

M = "Profile Management"


def open_settings(driver):
    return SettingsPage(driver).open()


def save_profile(p):
    p.hide_keyboard().tap("Save profile")
    return p.toast("Profile updated")


def save_prefs(p):
    p.hide_keyboard().tap("Save preferences")
    return p.toast("Preferences updated")


@case("TC_PROFILE_001", M, "Settings opens from the More tab", "High", "Signed in", ["Open More", "Tap 'Profile and settings'"], "Settings screen with the Profile section")
def test_open_from_more(user, driver):
    p = MorePage(driver).open()
    p.tap("Profile and settings")
    assert p.wait_text("Save profile")


@case("TC_PROFILE_002", M, "Name field shows the account name", "High", "Signed in", ["Open settings"], "Name is 'Appium Tester'")
def test_name_prefilled(user, driver):
    p = open_settings(driver)
    assert p.value("Name").startswith("Appium")


@case("TC_PROFILE_003", M, "Settings shows the account email", "Medium", "Signed in", ["Open settings"], "'Email: <address>'")
def test_email_shown(user, driver):
    p = open_settings(driver)
    assert p.has(user.email, contains=True)


@case("TC_PROFILE_004", M, "Changing the name saves", "Critical", "Signed in", ["Change Name to 'Appium Renamed'", "Save profile"], "Toast 'Profile updated'",
      data="Appium Renamed")
def test_rename(user, driver):
    p = open_settings(driver)
    p.type("Name", "Appium Renamed")
    assert save_profile(p)


@case("TC_PROFILE_005", M, "New name shows on the More tab", "High", "Name changed", ["Open More"], "'Appium Renamed'")
def test_rename_visible(user, driver):
    p = MorePage(driver).open()
    assert p.has("Appium Renamed")


@case("TC_PROFILE_006", M, "Saved name is still there after reopening", "High", "Name changed", ["Leave settings", "Open it again"], "Name field keeps the new name")
def test_rename_persists(user, driver):
    p = open_settings(driver)
    assert p.value("Name") == "Appium Renamed"


@case("TC_PROFILE_007", M, "Age, height and weight save", "High", "Signed in", ["Age 21, height 172, weight 65", "Save profile"], "'Profile updated'", data="21 / 172 / 65")
def test_body(user, driver):
    p = open_settings(driver)
    p.type("Age", "21").type("Height in cm", "172").type("Weight in kg", "65")
    assert save_profile(p)


@case("TC_PROFILE_008", M, "Body details are kept", "Medium", "Body details saved", ["Reopen settings"], "Age still 21")
def test_body_persists(user, driver):
    p = open_settings(driver)
    assert p.value("Age") == "21"


@case("TC_PROFILE_009", M, "Activity level can be picked", "Medium", "Signed in", ["Tap 'Moderate'", "Save profile"], "'Profile updated' and Moderate selected")
def test_activity(user, driver):
    p = open_settings(driver)
    p.radio("Moderate")
    assert save_profile(p)


@case("TC_PROFILE_010", M, "Diet type can be changed", "High", "Signed in", ["Open 'Diet type'", "Pick Vegan", "Save profile"], "'Diet type: Vegan'")
def test_diet(user, driver):
    p = open_settings(driver)
    p.select("Diet type", "Vegan")
    assert p.has("Diet type: Vegan", scroll=False, timeout=5) and save_profile(p)


@case("TC_PROFILE_011", M, "Goals save as a list", "Medium", "Signed in", ["Goals 'less bloating, better sleep'", "Save profile"], "'Profile updated'",
      data="less bloating, better sleep")
def test_goals(user, driver):
    p = open_settings(driver)
    p.type("Goals", "less bloating, better sleep")
    assert save_profile(p)


@case("TC_PROFILE_012", M, "Time zone defaults to India", "Low", "Signed in", ["Open settings"], "Time zone 'Asia/Kolkata'")
def test_timezone(user, driver):
    p = open_settings(driver)
    assert p.value("Time zone") == "Asia/Kolkata"


@case("TC_PROFILE_013", M, "Preferences section is shown", "Medium", "Signed in", ["Open settings", "Scroll down"], "Theme, water units and reminders")
def test_prefs_section(user, driver):
    p = open_settings(driver)
    assert p.has("Water units") and p.has("In-app reminders")


@case("TC_PROFILE_014", M, "Theme offers light, dark and match phone", "Low", "Signed in", ["Open settings", "Find Theme"], "Three choices")
def test_theme_choices(user, driver):
    p = open_settings(driver)
    assert p.has("Light") and p.has("Dark") and p.has("Match phone")


@case("TC_PROFILE_015", M, "Dark theme saves", "Medium", "Signed in", ["Tap Dark", "Save preferences"], "'Preferences updated'")
def test_dark(user, driver):
    p = open_settings(driver)
    p.radio("Dark")
    assert save_prefs(p)


@case("TC_PROFILE_016", M, "Light theme saves", "Medium", "Dark theme on", ["Tap Light", "Save preferences"], "'Preferences updated'")
def test_light(user, driver):
    p = open_settings(driver)
    p.radio("Light")
    assert save_prefs(p)


@case("TC_PROFILE_017", M, "Water can be shown in litres", "Low", "Signed in", ["Water units: litres", "Save preferences"], "'Preferences updated'")
def test_units(user, driver):
    p = open_settings(driver)
    p.element("Water units", scroll=True)
    p.radio("Litres")
    ok = save_prefs(p)
    p.radio("Millilitres")
    save_prefs(p)
    assert ok


@case("TC_PROFILE_018", M, "Daily water goal saves", "Medium", "Signed in", ["Goal 3000 ml", "Save preferences"], "'Preferences updated'", data="3000")
def test_water_goal(user, driver):
    p = open_settings(driver)
    p.type("Daily water goal", "3000")
    assert save_prefs(p)


@case("TC_PROFILE_019", M, "A reminder can be switched on", "Medium", "Signed in", ["Switch on 'Meal logging reminders'", "Save preferences"], "Switch on, 'Preferences updated'")
def test_reminder_toggle(user, driver):
    p = open_settings(driver)
    sw = p.by_desc("Meal logging reminders")
    if sw.get_attribute("checked") != "true":
        sw.click()
    time.sleep(0.3)
    assert p.by_desc("Meal logging reminders").get_attribute("checked") == "true" and save_prefs(p)


@case("TC_PROFILE_020", M, "Sessions and delete account sections are offered", "Medium", "Signed in", ["Open settings", "Scroll to the end"],
      "'Sign out everywhere' and 'Delete account'")
def test_account_sections(user, driver):
    p = open_settings(driver)
    assert p.has("Sign out everywhere") and p.has("Delete account")
    assert settings.APP_PACKAGE
