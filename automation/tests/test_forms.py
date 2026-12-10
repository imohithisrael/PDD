"""Forms: every entry form opens, guides the user and refuses incomplete input before saving."""
from __future__ import annotations

import time

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import Select

from config import settings
from pages.app_pages import CravingsPage, MealsPage, MyFoodsPage, SleepMoodPage, StoolPage, SymptomsPage, WaterPage
from pages.base_page import BasePage
from pages.public_pages import ContactPage
from utils.case import case

M = "Forms"


def checked(el) -> bool:
    return el.get_attribute("aria-checked") == "true"


# ---------------------------------------------------------------- meal form
@case("FORM-001", M, "Meal form opens in a side panel", "High", "Signed in", ["Open /app/meals", "Press 'Log a meal'"], "A dialog titled 'Log a meal' with a food search box")
def test_meal_form_opens(user):
    p = MealsPage(user).open().open_add()
    assert p.dialog().get_attribute("aria-label") == "Log a meal"
    assert p.by_label("Search foods")


@case("FORM-002", M, "A meal needs at least one food", "High", "Meal form open", ["Press 'Save meal' with no food"], "'Add at least one food' and nothing is saved")
def test_meal_needs_food(user):
    p = MealsPage(user).open().open_add()
    p.save("Save meal")
    p.wait_field_error("Add at least one food")


@pytest.mark.parametrize("query,expected", [
    pytest.param("tea", "Masala chai", id="FORM-003", marks=case("FORM-003", M, "Search finds foods by everyday name", "High", "Meal form open", ["Type 'tea'"], "Masala chai is the first suggestion")),
    pytest.param("தயிர்", "Curd", id="FORM-004", marks=case("FORM-004", M, "Search works in Tamil", "Medium", "Meal form open", ["Type 'தயிர்'"], "Curd is suggested")),
    pytest.param("चाय", "chai", id="FORM-005", marks=case("FORM-005", M, "Search works in Hindi", "Medium", "Meal form open", ["Type 'चाय'"], "A chai drink is suggested")),
    pytest.param("coke", "Cola", id="FORM-006", marks=case("FORM-006", M, "Search knows drink aliases", "Medium", "Meal form open", ["Type 'coke'"], "Cola is suggested")),
])
def test_meal_search(user, query, expected):
    p = MealsPage(user).open().open_add()
    results = p.search_results(query)
    assert results and expected.lower() in results[0].lower(), results


@case("FORM-007", M, "Arrow keys and Enter pick the highlighted suggestion", "Medium", "Meal form open", ["Type 'dosa'", "Press Down", "Press Enter"], "The highlighted suggestion is the one added to the meal")
def test_meal_keyboard_pick(user):
    p = MealsPage(user).open().open_add()
    p.search_results("dosa")
    box = p.by_label("Search foods")
    box.send_keys(Keys.ARROW_DOWN)
    active = user.find_element(By.ID, box.get_attribute("aria-activedescendant"))
    name = user.execute_script("return arguments[0].querySelector('span.min-w-0').firstChild.textContent.trim()", active)
    assert active.get_attribute("aria-selected") == "true"
    box.send_keys(Keys.ENTER)
    assert p.button(f"Remove {name}")


@case("FORM-008", M, "Unknown food can be added as a one-off item", "Medium", "Meal form open", ["Type 'grandma special'", "Choose the one-off option"], "It is added without nutrition data")
def test_meal_one_off(user):
    p = MealsPage(user).open().open_add()
    p.type(p.by_label("Search foods"), "grandma special")
    p.click(p.button('Add "grandma special" as a one-off food (no nutrition data)'))
    assert p.has_text("One-off food, no nutrition data")


@case("FORM-009", M, "Amount buttons change the quantity", "Medium", "Meal form with idli added", ["Press 'More Idli' twice", "Press 'Less Idli' once"], "Amount goes 1 to 2 to 1.5")
def test_meal_amount(user):
    p = MealsPage(user).open().open_add().add_food("idli", "Idli")
    p.click(p.button("More Idli")).click(p.button("More Idli"))
    assert p.by_label("Amount of Idli").get_attribute("value") == "2"
    p.click(p.button("Less Idli"))
    assert p.by_label("Amount of Idli").get_attribute("value") == "1.5"


@case("FORM-010", M, "A food can be removed before saving", "Medium", "Meal form with a food added", ["Press 'Remove Idli'"], "The food disappears from the meal")
def test_meal_remove_food(user):
    p = MealsPage(user).open().open_add().add_food("idli", "Idli")
    p.click(p.button("Remove Idli"))
    assert not user.find_elements(By.CSS_SELECTOR, "[aria-label='Remove Idli']")


@case("FORM-011", M, "Portion size can be chosen", "Low", "Meal form open", ["Choose 'Large'"], "Large is selected and the others are not")
def test_meal_portion(user):
    p = MealsPage(user).open().open_add()
    p.click(p.radio("Portion", "Large"))
    assert checked(p.radio("Portion", "Large")) and not checked(p.radio("Portion", "Small"))


@case("FORM-012", M, "Eating speed can be chosen", "Low", "Meal form open", ["Choose 'Rushed'"], "Rushed is selected")
def test_meal_speed(user):
    p = MealsPage(user).open().open_add()
    p.click(p.radio("Eating speed", "Rushed"))
    assert checked(p.radio("Eating speed", "Rushed"))


@case("FORM-013", M, "Close button shuts the form without saving", "Medium", "Meal form open", ["Press Close"], "The dialog closes")
def test_drawer_close(user):
    p = MealsPage(user).open().open_add()
    p.click(p.dialog().find_element(By.CSS_SELECTOR, "button[aria-label='Close']"))
    assert p.dialog_closed()


@case("FORM-014", M, "Escape key closes the form", "Medium", "Meal form open", ["Press Escape"], "The dialog closes")
def test_drawer_escape(user):
    p = MealsPage(user).open().open_add()
    user.find_element(By.TAG_NAME, "body").send_keys(Keys.ESCAPE)
    assert p.dialog_closed()


# ---------------------------------------------------------------- symptom form
@case("FORM-015", M, "Symptom needs a severity", "High", "Symptom form open", ["Press 'Save symptom' without a severity"], "'Pick how strong it was'")
def test_symptom_needs_severity(user):
    p = SymptomsPage(user).open().open_add()
    p.save("Save symptom")
    p.wait_field_error("Pick how strong it was")


@case("FORM-016", M, "Strong symptoms show a see-a-doctor note", "Critical", "Symptom form open", ["Choose severity 9"], "A note suggests seeing a doctor")
def test_symptom_warning(user):
    p = SymptomsPage(user).open().open_add()
    p.click(p.radio("Severity", "9"))
    assert p.has_text("please see a doctor")


@case("FORM-017", M, "A custom symptom must be named", "Medium", "Symptom form open", ["Choose 'Other'", "Leave the name empty", "Save"], "'Name the symptom'")
def test_symptom_other_name(user):
    p = SymptomsPage(user).open().open_add()
    Select(p.by_label("Symptom")).select_by_value("other")
    p.click(p.radio("Severity", "3"))
    p.save("Save symptom")
    p.wait_field_error("Name the symptom")


@case("FORM-018", M, "Symptom can be linked to a recent meal", "Low", "Signed in with meals", ["Open the symptom form", "Open 'After which meal?'"], "Recent meals are offered")
def test_symptom_meal_link(user):
    p = SymptomsPage(user).open().open_add()
    sel = Select(p.by_label("After which meal?"))
    p.wait(settings.API_WAIT).until(lambda d: len(sel.options) > 1)


# ---------------------------------------------------------------- water, sleep, mood, stool, cravings
@case("FORM-019", M, "Water form quick amounts fill the field", "Medium", "Water form open", ["Press '500 ml' inside the form"], "Amount field shows 500")
def test_water_quick_fill(user):
    p = WaterPage(user).open().open_add()
    dlg = p.dialog()
    p.click(dlg.find_element(By.XPATH, ".//button[normalize-space(.)='500 ml']"))
    assert p.by_label("Amount").get_attribute("value") == "500"


@case("FORM-020", M, "Switching to litres changes the quick amounts", "Low", "Water form open", ["Choose 'litres'"], "Quick buttons read 0.25, 0.5 and 1 litres")
def test_water_litres(user):
    p = WaterPage(user).open().open_add()
    p.click(p.radio("Unit", "litres"))
    assert p.dialog().find_elements(By.XPATH, ".//button[normalize-space(.)='0.5 l']")


@case("FORM-021", M, "Water amount must be sensible", "High", "Water form open", ["Enter 0", "Save"], "'Enter an amount between 1 ml and 5 litres'")
def test_water_zero(user):
    p = WaterPage(user).open().open_add()
    p.type(p.by_label("Amount"), "0")
    p.save("Save")
    p.wait_field_error("Enter an amount between 1 ml and 5 litres")


@case("FORM-022", M, "Sleep hours must be within a day", "High", "Sleep form open", ["Enter 25 hours", "Save"], "'Hours must be between 0 and 24'")
def test_sleep_hours(user):
    p = SleepMoodPage(user).open().open_add()
    p.type(p.by_label("Hours slept"), "25")
    p.save("Save sleep")
    p.wait_field_error("Hours must be between 0 and 24")


@case("FORM-023", M, "Sleep needs a quality rating", "Medium", "Sleep form open", ["Save without a rating"], "'Rate how well you slept'")
def test_sleep_quality(user):
    p = SleepMoodPage(user).open().open_add()
    p.save("Save sleep")
    p.wait_field_error("Rate how well you slept")


@case("FORM-024", M, "Mood needs both ratings", "Medium", "Mood form open", ["Choose only a mood", "Save"], "'Rate both mood and stress'")
def test_mood_both(user):
    p = SleepMoodPage(user).open()
    p.click(p.button("Mood and stress"))
    p.click(p.button("Log mood"))
    p.click(p.radio("Mood", "4"))
    p.save("Save mood")
    p.wait_field_error("Rate both mood and stress")


@case("FORM-025", M, "Stool record needs a type", "Medium", "Stool form open", ["Save without choosing a type"], "'Pick the type that looks closest'")
def test_stool_type(user):
    p = StoolPage(user).open().open_add()
    p.save("Save")
    p.wait_field_error("Pick the type that looks closest")


@case("FORM-026", M, "Stool form offers all seven Bristol types", "Low", "Stool form open", ["Look at the type picker"], "Seven choices")
def test_stool_seven(user):
    StoolPage(user).open().open_add()
    assert len(user.find_elements(By.CSS_SELECTOR, "[role='radiogroup'][aria-label='Bristol type'] [role='radio']")) == 7


@case("FORM-027", M, "Craving needs an intensity", "Medium", "Craving form open", ["Choose 'Sweet'", "Save without intensity"], "'Rate how strong the craving was'")
def test_craving_intensity(user):
    p = CravingsPage(user).open().open_add()
    p.click(p.radio("Craving", "Sweet"))
    p.click(p.dialog().find_element(By.XPATH, ".//button[@type='submit' or normalize-space(.)='Save']"))
    p.wait_field_error("Rate how strong the craving was")


# ---------------------------------------------------------------- saved food form
@case("FORM-028", M, "Saved food form shows every field", "Medium", "Signed in", ["Open /app/my-foods", "Press 'Save a food'"], "Name, type, diet, serving, nutrition, FODMAP, tags and plants")
def test_custom_food_fields(user):
    p = MyFoodsPage(user).open().open_add()
    for label in ("Name", "Type of food", "Diet", "One serving", "Serving weight (g or ml)", "Plant ingredients"):
        assert p.by_label(label), label
    assert p.has_text("Nutrition per serving")


@case("FORM-029", M, "Saved food needs a name", "High", "Saved food form open", ["Leave the name empty", "Save"], "'Give the food a name'")
def test_custom_food_name(user):
    p = MyFoodsPage(user).open().open_add()
    p.save("Save")
    p.wait_field_error("Give the food a name")


@case("FORM-030", M, "Serving weight must be positive", "Medium", "Saved food form open", ["Enter serving weight 0", "Save"], "'Serving weight must be between 1 and 2000 g'")
def test_custom_food_weight(user):
    p = MyFoodsPage(user).open().open_add()
    p.type(p.by_label("Name"), "Test dish")
    p.type(p.by_label("Serving weight (g or ml)"), "0")
    p.save("Save")
    p.wait_field_error("Serving weight must be between 1 and 2000 g")


@case("FORM-031", M, "Nutrition values must be numbers", "Medium", "Saved food form open", ["Type 'abc' as energy", "Save"], "A message about nutrition values")
def test_custom_food_nutrition(user):
    p = MyFoodsPage(user).open().open_add()
    p.type(p.by_label("Name"), "Test dish")
    box = p.dialog().find_element(By.XPATH, ".//label[contains(., 'Energy (kcal)')]//input")
    p.type(box, "abc")
    p.save("Save")
    assert p.has_text("Nutrition values must be numbers")


@case("FORM-032", M, "Tag buttons toggle on and off", "Low", "Saved food form open", ["Press 'Fermented' twice"], "aria-pressed goes true then false")
def test_custom_food_tags(user):
    p = MyFoodsPage(user).open().open_add()
    tag = p.dialog().find_element(By.XPATH, ".//button[normalize-space(.)='Fermented']")
    p.click(tag)
    assert tag.get_attribute("aria-pressed") == "true"
    p.click(tag)
    assert tag.get_attribute("aria-pressed") == "false"


@case("FORM-033", M, "Food types are grouped in the type list", "Low", "Saved food form open", ["Open 'Type of food'"], "Groups such as Snacks and Drinks")
def test_custom_food_groups(user):
    p = MyFoodsPage(user).open().open_add()
    groups = [g.get_attribute("label") for g in p.by_label("Type of food").find_elements(By.TAG_NAME, "optgroup")]
    assert "Snacks" in groups and "Drinks" in groups


# ---------------------------------------------------------------- contact form (validation only, nothing is sent)
@case("FORM-034", M, "Contact form lists every missing field", "Medium", "Signed out", ["Open /contact", "Press Send with empty fields"], "Errors for name, email and message")
def test_contact_empty(guest):
    p = ContactPage(guest).open()
    p.send()
    p.wait_field_error("Enter your name")
    errs = " ".join(p.field_errors())
    assert "Enter a valid email" in errs and "Write at least a short sentence" in errs


@case("FORM-035", M, "Contact message must be more than a word", "Low", "Signed out", ["Enter a 5 letter message", "Send"], "'Write at least a short sentence'")
def test_contact_short(guest):
    p = ContactPage(guest).open().fill("Tester", "t@example.com", "hello").send()
    p.wait_field_error("Write at least a short sentence")


@case("FORM-036", M, "Contact email is checked", "Low", "Signed out", ["Enter 'abc' as email", "Send"], "'Enter a valid email'")
def test_contact_email(guest):
    p = ContactPage(guest).open().fill("Tester", "abc", "This is a proper message.").send()
    p.wait_field_error("Enter a valid email")


# ---------------------------------------------------------------- settings and tools
@case("FORM-037", M, "Profile cannot be saved without a name", "Medium", "Signed in", ["Clear the name", "Save profile"], "The browser flags the empty name and nothing is saved")
def test_settings_empty_name(user, account):
    p = BasePage(user).open("app/settings")
    p.wait(settings.API_WAIT).until(lambda d: p.by_label("Name").get_attribute("value"))
    box = p.by_label("Name")
    p.type(box, "")
    p.click(p.button("Save profile"))
    assert user.execute_script("return arguments[0].validity.valueMissing", box)
    assert not p.has_text("Profile updated", 2)


@case("FORM-038", M, "Age must be a number", "Medium", "Signed in", ["Type 'old' as age", "Save profile"], "'Age, height and weight must be numbers'")
def test_settings_age(user):
    p = BasePage(user).open("app/settings")
    p.wait(settings.API_WAIT).until(lambda d: p.by_label("Name").get_attribute("value"))
    p.type(p.by_label("Age"), "old")
    p.click(p.button("Save profile"))
    assert p.has_text("Age, height and weight must be numbers")


@case("FORM-039", M, "Simulator needs at least one food", "Medium", "Signed in", ["Open /app/simulator"], "'Analyse this meal' is disabled until a food is added")
def test_simulator_disabled(user):
    p = BasePage(user).open("app/simulator")
    btn = user.find_element(By.XPATH, "//button[contains(., 'Analyse this meal')]")
    assert not btn.is_enabled()
    p.type(p.by_label("Search foods"), "idli")
    p.click(p.clickable(By.XPATH, "//*[@role='option'][contains(., 'Idli')]"))
    assert btn.is_enabled()


@case("FORM-040", M, "Simulator time slider updates its label", "Low", "Signed in", ["Move the time slider to 8"], "Label reads 'Time of the meal: 8:00'")
def test_simulator_slider(user):
    p = BasePage(user).open("app/simulator")
    p.set_value(p.find(By.ID, "sim-hour"), "8")
    assert p.has_text("Time of the meal: 8:00")


@case("FORM-041", M, "Report form offers every report type", "Low", "Signed in", ["Open /app/reports", "Open the Report list"], "Nine report types")
def test_report_types(user):
    p = BasePage(user).open("app/reports")
    assert len(Select(p.find(By.ID, "r-type")).options) == 9


@case("FORM-042", M, "Report date range defaults to a valid range", "Low", "Signed in", ["Open /app/reports"], "From date is before To date")
def test_report_dates(user):
    p = BasePage(user).open("app/reports")
    assert p.find(By.ID, "r-from").get_attribute("value") <= p.find(By.ID, "r-to").get_attribute("value")


@case("FORM-043", M, "Reintroduction lists foods to test", "Medium", "Signed in", ["Open /app/reintroduction", "Open 'Food to test'"], "Common trigger foods are offered")
def test_reintro_foods(user):
    p = BasePage(user).open("app/reintroduction")
    assert len(Select(p.by_label("Food to test")).options) >= 3


@case("FORM-044", M, "Meal planner low-FODMAP switch works", "Medium", "Signed in", ["Tick 'Low-FODMAP foods only'"], "The plan is rebuilt and every food is marked low")
def test_planner_low_fodmap(user):
    p = BasePage(user).open("app/meal-plan")
    p.click(p.find(By.XPATH, "//label[contains(., 'Low-FODMAP foods only')]//input"))
    p.wait(settings.API_WAIT).until(lambda d: not d.find_elements(By.XPATH, "//main//*[contains(., 'High estimated FODMAP') or contains(., 'Medium estimated FODMAP')][not(*)]"))


@case("FORM-045", M, "AI centre lists the user's meals to analyse", "Medium", "Signed in with meals", ["Open /app/ai"], "The meal list has the logged meals")
def test_ai_meal_list(user):
    p = BasePage(user).open("app/ai")
    sel = Select(p.by_label("Meal to analyse"))
    p.wait(settings.API_WAIT).until(lambda d: len(sel.options) >= 1 and sel.options[0].text.strip())


@case("FORM-046", M, "Breathing timer starts and can pause", "Low", "Signed in", ["Open /app/gut-brain", "Press Start", "Press Pause"], "The button changes to Pause and then Resume")
def test_breathing(user):
    p = BasePage(user).open("app/gut-brain")
    p.click(p.button("Start"))
    assert p.has_text("Breathe in")
    time.sleep(1.5)  # let the timer pass its first second, so pausing offers Resume
    p.click(p.button("Pause"))
    assert p.button("Resume")


@case("FORM-047", M, "Food guide search can be cleared", "Low", "Signed in", ["Search 'zzz'", "Clear the box"], "The full list comes back")
def test_guide_clear(user):
    p = BasePage(user).open("app/food-guide")
    box = p.by_label("Search foods")
    p.type(box, "zzz")
    assert p.has_text("No foods match")
    p.type(box, "")
    assert p.has_text("Idli")


@case("FORM-048", M, "Sign-in errors clear after fixing the input", "Low", "Signed out", ["Submit an empty form", "Type a valid email", "Submit again"], "The email error disappears")
def test_login_error_clears(guest):
    from pages.auth_pages import LoginPage
    p = LoginPage(guest).open()
    p.click(p.button("Sign in"))
    p.wait_field_error("Enter a valid email")
    p.type(p.find(By.ID, "email"), "someone@example.com")
    p.click(p.button("Sign in"))
    p.wait(settings.WAIT).until(lambda d: "Enter a valid email" not in " ".join(p.field_errors()))


@case("FORM-049", M, "Water goal setting rejects text", "Low", "Signed in", ["Type 'lots' as daily water goal", "Save preferences"], "An error is shown and the goal is unchanged")
def test_settings_water_goal(user):
    p = BasePage(user).open("app/settings")
    box = p.by_label("Daily water goal (ml)")
    p.wait(settings.API_WAIT).until(lambda d: box.get_attribute("value"))
    p.type(box, "lots")
    p.click(p.button("Save preferences"))
    assert p.has_text("not valid", settings.API_WAIT) or p.has_text("number", settings.API_WAIT)


@case("FORM-050", M, "CSV import button waits for a file", "Medium", "Signed in", ["Open /app/settings", "Look at 'Import file'"], "Disabled until a file is chosen")
def test_import_disabled(user):
    BasePage(user).open("app/settings")
    assert not user.find_element(By.XPATH, "//button[contains(., 'Import file')]").is_enabled()
