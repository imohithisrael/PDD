"""Input validation: every form refuses bad input with a clear message and keeps the user's other entries."""
import pytest

from pages.screens import CravingsPage, MealsPage, MyFoodsPage, SettingsPage, SleepMoodPage, StoolPage, SymptomsPage, WaterPage
from utils.case import case, params

M = "Input Validation"
WATER_MSG = "Enter an amount between 1 ml and 5 litres"


def v(n, title, prio, steps, expected, data="", pre="Signed in, form open"):
    return case(f"TC_INPUT_{n:03d}", M, title, prio, pre, steps, expected, data)


def done(p):
    try:
        p.close_sheet()
    except Exception:
        p.back()


# ---------------------------------------------------------------- meal (1-4)
@v(1, "Meal needs at least one food", "Critical", ["Log a meal", "Save with no food"], "'Add at least one food'")
def test_meal_no_food(user, driver):
    p = MealsPage(driver).open().add()
    p.save("Save meal")
    assert p.has("Add at least one food")
    done(p)


@v(2, "Food amount of zero is refused", "High", ["Add Idli", "Amount 0", "Save meal"], "'Every food needs an amount above zero'", data="0")
def test_meal_zero(user, driver):
    p = MealsPage(driver).open().add()
    p.pick_food("idli", "Idli")
    p.type("Amount of Idli", "0")
    p.save("Save meal")
    assert p.has("Every food needs an amount above zero")
    done(p)


@v(3, "Food amount of letters is refused", "Medium", ["Add Idli", "Amount 'abc'", "Save meal"], "Amount error, nothing saved", data="abc")
def test_meal_letters(user, driver):
    p = MealsPage(driver).open().add()
    p.pick_food("idli", "Idli")
    p.type("Amount of Idli", "abc")
    p.save("Save meal")
    assert p.has("Every food needs an amount above zero") or p.value("Amount of Idli") in ("", "0")
    done(p)


@v(4, "Meal notes stop at 500 characters", "Low", ["Type 600 characters in Notes"], "Only 500 are kept", data="600 x 'a'")
def test_meal_notes_limit(user, driver):
    p = MealsPage(driver).open().add()
    p.type("Notes", "a" * 600)
    assert len(p.value("Notes")) <= 500
    done(p)


# ---------------------------------------------------------------- symptom (5-8)
@v(5, "Symptom needs a severity", "Critical", ["Log a symptom", "Save without a severity"], "'Pick how strong it was'")
def test_symptom_no_severity(user, driver):
    p = SymptomsPage(driver).open().add()
    p.save("Save symptom")
    assert p.has("Pick how strong it was")
    done(p)


@v(6, "'Something else' needs a name", "High", ["Pick 'Something else'", "Severity 4", "Save"], "'Name the symptom'")
def test_symptom_no_name(user, driver):
    p = SymptomsPage(driver).open().add()
    p.select("Symptom", "Something else")
    p.by_desc("Severity 4").click()
    p.save("Save symptom")
    assert p.has("Name the symptom")
    done(p)


@v(7, "Duration keeps digits only", "Medium", ["Type 'abc45' in duration"], "Box shows 45", data="abc45")
def test_symptom_duration_digits(user, driver):
    p = SymptomsPage(driver).open().add()
    p.type("Duration in minutes", "abc45")
    assert p.value("Duration in minutes") == "45"
    done(p)


@v(8, "Symptom name stops at 60 characters", "Low", ["Something else", "Type 80 characters"], "60 kept", data="80 x 'b'")
def test_symptom_name_limit(user, driver):
    p = SymptomsPage(driver).open().add()
    p.select("Symptom", "Something else")
    p.type("Symptom name", "b" * 80)
    assert len(p.value("Symptom name")) <= 60
    done(p)


# ---------------------------------------------------------------- water (9-18)
@pytest.mark.parametrize("amount,unit", params("INPUT", M, [
    {"args": (a, u), "title": t, "priority": pr, "pre": "Signed in, water form open", "steps": [f"Unit {u}", f"Amount {a!r}", "Save"],
     "expected": f"'{WATER_MSG}'", "data": f"{a} {u}"}
    for a, u, t, pr in [
        ("0", "ml", "Water amount of zero is refused", "High"),
        ("6000", "ml", "Water above 5 litres is refused", "High"),
        ("5001", "ml", "Water just above the limit is refused", "Medium"),
        ("abc", "ml", "Water amount of letters is refused", "Medium"),
        ("-200", "ml", "Negative water amount is refused", "Medium"),
        ("0.5", "ml", "Water below 1 ml is refused", "Low"),
        ("6", "litres", "Six litres is refused", "Medium"),
        ("", "ml", "Empty water amount is refused", "Medium"),
    ]], start=9))
def test_water_bad(user, driver, amount, unit):
    p = WaterPage(driver).open().add()
    if unit == "litres":
        p.radio("litres")
    p.type("Amount", amount)
    p.save()
    assert p.has(WATER_MSG)
    done(p)


@v(17, "Five litres exactly is allowed", "Medium", ["Amount 5000 ml", "Save"], "'Water recorded'", data="5000 ml")
def test_water_max_ok(user, driver):
    p = WaterPage(driver).open().add()
    p.type("Amount", "5000").save()
    assert p.toast("Water recorded")


@v(18, "One millilitre is allowed", "Low", ["Amount 1 ml", "Save"], "'Water recorded'", data="1 ml")
def test_water_min_ok(user, driver):
    p = WaterPage(driver).open().add()
    p.type("Amount", "1").save()
    assert p.toast("Water recorded")


# ---------------------------------------------------------------- sleep and mood (19-24)
@v(19, "Sleep over 24 hours is refused", "High", ["Log sleep", "Hours 25", "Quality 3", "Save sleep"], "'Hours must be between 0 and 24'", data="25")
def test_sleep_too_long(user, driver):
    p = SleepMoodPage(driver).open().add()
    p.type("Hours slept", "25").hide_keyboard()
    p.by_desc("Sleep quality 3").click()
    p.save("Save sleep")
    assert p.has("Hours must be between 0 and 24")
    done(p)


@v(20, "Negative sleep is refused", "Medium", ["Hours -1", "Save sleep"], "'Hours must be between 0 and 24'", data="-1")
def test_sleep_negative(user, driver):
    p = SleepMoodPage(driver).open().add()
    p.type("Hours slept", "-1").hide_keyboard()
    p.by_desc("Sleep quality 3").click()
    p.save("Save sleep")
    assert p.has("Hours must be between 0 and 24")
    done(p)


@v(21, "Sleep needs a quality rating", "High", ["Hours 7", "No quality", "Save sleep"], "'Rate how well you slept'")
def test_sleep_no_quality(user, driver):
    p = SleepMoodPage(driver).open().add()
    p.save("Save sleep")
    assert p.has("Rate how well you slept")
    done(p)


@v(22, "Sleep hours of letters are refused", "Medium", ["Hours 'lots'", "Quality 3", "Save sleep"], "'Hours must be between 0 and 24'", data="lots")
def test_sleep_letters(user, driver):
    p = SleepMoodPage(driver).open().add()
    p.type("Hours slept", "lots").hide_keyboard()
    p.by_desc("Sleep quality 3").click()
    p.save("Save sleep")
    assert p.has("Hours must be between 0 and 24")
    done(p)


@v(23, "Mood needs both ratings", "High", ["Log mood", "Rate mood only", "Save mood"], "'Rate both mood and stress'")
def test_mood_one(user, driver):
    p = SleepMoodPage(driver).open()
    p.mood_tab().tap("Log mood")
    p.wait_text("Close")
    p.by_desc("Mood 3").click()
    p.save("Save mood")
    assert p.has("Rate both mood and stress")
    done(p)


@v(24, "Mood with no ratings is refused", "Medium", ["Log mood", "Save mood"], "'Rate both mood and stress'")
def test_mood_none(user, driver):
    p = SleepMoodPage(driver).open()
    p.mood_tab().tap("Log mood")
    p.wait_text("Close")
    p.save("Save mood")
    assert p.has("Rate both mood and stress")
    done(p)


# ---------------------------------------------------------------- stool and craving (25-27)
@v(25, "Stool needs a type", "High", ["Log a bowel movement", "Save with no type"], "'Pick the type that looks closest'")
def test_stool_no_type(user, driver):
    p = StoolPage(driver).open().add()
    p.save()
    assert p.has("Pick the type that looks closest")
    done(p)


@v(26, "Stool 'Times' keeps digits only", "Low", ["Type 'x3' in Times"], "Box shows 3", data="x3")
def test_stool_digits(user, driver):
    p = StoolPage(driver).open().add()
    p.type("Times", "x3")
    assert p.value("Times") == "3"
    done(p)


@v(27, "Craving needs a strength", "High", ["Log a craving", "Save with no strength"], "'Rate how strong the craving was'")
def test_craving_no_intensity(user, driver):
    p = CravingsPage(driver).open().add()
    p.save()
    assert p.has("Rate how strong the craving was")
    done(p)


# ---------------------------------------------------------------- custom food (28-35)
def food_form(driver):
    return MyFoodsPage(driver).open().add()


@v(28, "Saved food needs a name", "High", ["Save a food", "Empty name", "Save"], "'Give the food a name'")
def test_food_no_name(user, driver):
    p = food_form(driver)
    p.save()
    assert p.has("Give the food a name")
    done(p)


@v(29, "One-letter food name is refused", "Medium", ["Name 'x'", "Save"], "'Give the food a name'", data="x")
def test_food_short_name(user, driver):
    p = food_form(driver)
    p.type("Name", "x").save()
    assert p.has("Give the food a name")
    done(p)


@v(30, "Saved food needs a serving", "Medium", ["Name ok", "Empty 'One serving'", "Save"], "'Describe one serving…'")
def test_food_no_serving(user, driver):
    p = food_form(driver)
    p.type("Name", "Test dish").type("One serving", "").save()
    assert p.has("Describe one serving", contains=True)
    done(p)


@v(31, "Serving weight of zero is refused", "Medium", ["Serving weight 0", "Save"], "'Serving weight must be between 1 and 2000 g'", data="0")
def test_food_zero_weight(user, driver):
    p = food_form(driver)
    p.type("Name", "Test dish").type("Serving weight", "0").save()
    assert p.has("Serving weight must be between 1 and 2000 g")
    done(p)


@v(32, "Serving weight over 2 kg is refused", "Medium", ["Serving weight 2500", "Save"], "'Serving weight must be between 1 and 2000 g'", data="2500")
def test_food_heavy(user, driver):
    p = food_form(driver)
    p.type("Name", "Test dish").type("Serving weight", "2500").save()
    assert p.has("Serving weight must be between 1 and 2000 g")
    done(p)


@v(33, "Unrealistic energy value is refused", "Medium", ["Energy 99999 kcal", "Save"], "'Nutrition values must be numbers within a sensible range'", data="99999")
def test_food_kcal(user, driver):
    p = food_form(driver)
    p.type("Name", "Test dish").type("Energy (kcal)", "99999").save()
    assert p.has("Nutrition values must be numbers within a sensible range")
    done(p)


@v(34, "Negative protein is refused", "Low", ["Protein -5", "Save"], "Nutrition range error", data="-5")
def test_food_protein(user, driver):
    p = food_form(driver)
    p.type("Name", "Test dish").type("Protein (g)", "-5").save()
    assert p.has("Nutrition values must be numbers within a sensible range")
    done(p)


@v(35, "Food name stops at 80 characters", "Low", ["Type 100 characters"], "80 kept", data="100 x 'c'")
def test_food_name_limit(user, driver):
    p = food_form(driver)
    p.type("Name", "c" * 100)
    assert len(p.value("Name")) <= 80
    done(p)


# ---------------------------------------------------------------- settings (36-40)
@v(36, "Age of letters is refused", "High", ["Settings", "Age 'twenty'", "Save profile"], "'Age, height and weight must be numbers'", data="twenty",
   pre="Signed in")
def test_age_letters(user, driver):
    p = SettingsPage(driver).open()
    p.type("Age", "twenty").hide_keyboard().tap("Save profile")
    ok = p.toast("Age, height and weight must be numbers")
    p.type("Age", "21")
    assert ok


@v(37, "Height of letters is refused", "Medium", ["Height 'tall'", "Save profile"], "'Age, height and weight must be numbers'", data="tall", pre="Signed in")
def test_height_letters(user, driver):
    p = SettingsPage(driver).open()
    p.type("Height in cm", "tall").hide_keyboard().tap("Save profile")
    ok = p.toast("Age, height and weight must be numbers")
    p.type("Height in cm", "172")
    assert ok


@v(38, "Impossible age is refused by the server", "Medium", ["Age 500", "Save profile"], "An error toast, the age is not saved", data="500", pre="Signed in")
def test_age_range(user, driver):
    p = SettingsPage(driver).open()
    p.type("Age", "500").hide_keyboard().tap("Save profile")
    ok = not p.toast("Profile updated", timeout=8)
    p.type("Age", "21")
    assert ok


@v(39, "Empty name is refused by the server", "Medium", ["Name empty", "Save profile"], "An error, the name is kept", pre="Signed in")
def test_name_empty(user, driver):
    p = SettingsPage(driver).open()
    p.type("Name", "").hide_keyboard().tap("Save profile")
    ok = not p.toast("Profile updated", timeout=8)
    assert ok


@v(40, "Water goal of letters is refused", "Low", ["Daily water goal 'lots'", "Save preferences"], "Not saved", data="lots", pre="Signed in")
def test_goal_letters(user, driver):
    p = SettingsPage(driver).open()
    p.type("Daily water goal", "lots").hide_keyboard().tap("Save preferences")
    assert not p.toast("Preferences updated", timeout=8)
