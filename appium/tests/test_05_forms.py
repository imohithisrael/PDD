"""Forms: every record form opens with the right fields, defaults and controls, and closes cleanly."""
from pages.screens import (CravingsPage, MealsPage, MyFoodsPage, ReportsPage, SleepMoodPage, StoolPage, SymptomsPage,
                           WaterPage)
from utils.case import case

M = "Forms"


def sheet(page_cls, driver, button=None):
    p = page_cls(driver).open()
    if button == "Log mood":
        p.mood_tab()
    if button:
        p.tap(button)
        p.wait_text("Close")
    else:
        p.add()
    return p


def case_(n, title, prio, pre, steps, expected, data=""):
    return case(f"TC_FORM_{n:03d}", M, title, prio, pre, steps, expected, data)


# ---------------------------------------------------------------- meal
@case_(1, "Meal form opens", "Critical", "Signed in", ["Meals", "Log a meal"], "A sheet titled 'Log a meal' with a Close button")
def test_meal_open(user, driver):
    p = sheet(MealsPage, driver)
    assert p.has("What did you eat?")
    p.close_sheet()


@case_(2, "Meal form has food search", "High", "Meal form open", ["Look for the search box"], "'Search foods' input")
def test_meal_search_box(user, driver):
    p = sheet(MealsPage, driver)
    assert p.field("Search foods")
    p.close_sheet()


@case_(3, "Meal type choices", "High", "Meal form open", ["Look at Meal"], "Breakfast, Lunch, Dinner and Snack")
def test_meal_types(user, driver):
    p = sheet(MealsPage, driver)
    assert all(p.has(x) for x in ("Breakfast", "Lunch", "Dinner", "Snack"))
    p.close_sheet()


@case_(4, "Portion choices", "Medium", "Meal form open", ["Look at Portion"], "Small, Usual, Large")
def test_meal_portion(user, driver):
    p = sheet(MealsPage, driver)
    assert all(p.has(x) for x in ("Small", "Usual", "Large"))
    p.close_sheet()


@case_(5, "Eating speed choices", "Medium", "Meal form open", ["Look at Eating speed"], "Slow, Normal, Rushed")
def test_meal_speed(user, driver):
    p = sheet(MealsPage, driver)
    assert all(p.has(x) for x in ("Slow", "Normal", "Rushed"))
    p.close_sheet()


@case_(6, "Meal form has a notes box", "Low", "Meal form open", ["Scroll to Notes"], "Notes input")
def test_meal_notes(user, driver):
    p = sheet(MealsPage, driver)
    assert p.field("Notes")
    p.close_sheet()


@case_(7, "Cancel closes the meal form without saving", "High", "Meal form open", ["Tap Cancel"], "Back on Meals, sheet gone")
def test_meal_cancel(user, driver):
    p = sheet(MealsPage, driver)
    p.hide_keyboard().tap("Cancel")
    assert p.gone("What did you eat?", 10) and p.has("Log a meal")


@case_(8, "Picking a food adds it to the meal", "Critical", "Meal form open", ["Search 'idli'", "Tap Idli"], "Idli listed with an amount and a remove button",
       data="idli")
def test_meal_pick(user, driver):
    p = sheet(MealsPage, driver)
    p.pick_food("idli", "Idli")
    assert p.by_desc("Remove Idli")
    p.close_sheet()


# ---------------------------------------------------------------- symptom
@case_(9, "Symptom form opens", "Critical", "Signed in", ["Symptoms", "Log a symptom"], "Sheet with 'How strong?'")
def test_symptom_open(user, driver):
    p = sheet(SymptomsPage, driver)
    assert p.has("How strong?")
    p.close_sheet()


@case_(10, "Symptom defaults to bloating", "Medium", "Symptom form open", ["Look at Symptom"], "'Symptom: Bloating'")
def test_symptom_default(user, driver):
    p = sheet(SymptomsPage, driver)
    assert p.has("Symptom: Bloating", contains=True)
    p.close_sheet()


@case_(11, "Severity runs from 1 to 10", "High", "Symptom form open", ["Look at the severity buttons"], "Buttons 'Severity 1' to 'Severity 10'")
def test_symptom_scale(user, driver):
    p = sheet(SymptomsPage, driver)
    assert p.by_desc("Severity 1") and p.by_desc("Severity 10")
    p.close_sheet()


@case_(12, "'Something else' asks for a name", "Medium", "Symptom form open", ["Pick 'Something else'"], "'Name it' input appears")
def test_symptom_other(user, driver):
    p = sheet(SymptomsPage, driver)
    p.select("Symptom", "Something else")
    assert p.field("Symptom name")
    p.close_sheet()


@case_(13, "Strong symptoms show a see-a-doctor note", "High", "Symptom form open", ["Tap severity 9"], "Note about seeing a doctor")
def test_symptom_warning(user, driver):
    p = sheet(SymptomsPage, driver)
    p.by_desc("Severity 9").click()
    assert p.has("please see a doctor", contains=True)
    p.close_sheet()


@case_(14, "Symptom form has a duration box", "Low", "Symptom form open", ["Find 'How long (minutes)'"], "Duration input")
def test_symptom_duration(user, driver):
    p = sheet(SymptomsPage, driver)
    assert p.field("Duration in minutes")
    p.close_sheet()


# ---------------------------------------------------------------- water
@case_(15, "Water form opens", "High", "Signed in", ["Water", "Add water"], "Sheet with Amount")
def test_water_open(user, driver):
    p = sheet(WaterPage, driver)
    assert p.field("Amount")
    p.close_sheet()


@case_(16, "Water amount starts at 250", "Medium", "Water form open", ["Read Amount"], "250")
def test_water_default(user, driver):
    p = sheet(WaterPage, driver)
    assert p.value("Amount") == "250"
    p.close_sheet()


@case_(17, "Quick amounts are offered", "Medium", "Water form open", ["Look under Amount"], "150, 250, 500 and 750 ml buttons")
def test_water_quick(user, driver):
    p = sheet(WaterPage, driver)
    assert all(p.has(f"{v} ml") for v in (150, 250, 500, 750))
    p.close_sheet()


@case_(18, "A quick amount fills the box", "Medium", "Water form open", ["Tap '500 ml'"], "Amount becomes 500")
def test_water_quick_fill(user, driver):
    p = sheet(WaterPage, driver)
    p.tap("500 ml")
    assert p.value("Amount") == "500"
    p.close_sheet()


@case_(19, "Litres changes the quick amounts", "Low", "Water form open", ["Tap 'litres'"], "0.25, 0.5 and 1 litres buttons")
def test_water_litres(user, driver):
    p = sheet(WaterPage, driver)
    p.radio("litres")
    assert p.has("0.25 litres") and p.has("1 litres")
    p.close_sheet()


# ---------------------------------------------------------------- sleep and mood
@case_(20, "Sleep form opens", "High", "Signed in", ["Sleep and mood", "Log sleep"], "Sheet with 'Hours slept'")
def test_sleep_open(user, driver):
    p = sheet(SleepMoodPage, driver)
    assert p.field("Hours slept")
    p.close_sheet()


@case_(21, "Sleep quality runs from 1 to 5", "Medium", "Sleep form open", ["Look at 'How well did you sleep?'"], "'Sleep quality 1' to 'Sleep quality 5'")
def test_sleep_scale(user, driver):
    p = sheet(SleepMoodPage, driver)
    assert p.by_desc("Sleep quality 1") and p.by_desc("Sleep quality 5")
    p.close_sheet()


@case_(22, "Sleep form asks which morning", "Low", "Sleep form open", ["Look for 'Morning of'"], "'Morning of' date field")
def test_sleep_date(user, driver):
    p = sheet(SleepMoodPage, driver)
    assert p.has("Morning of")
    p.close_sheet()


@case_(23, "Sleep form saves with 'Save sleep'", "Medium", "Sleep form open", ["Look at the buttons"], "'Save sleep' and Cancel")
def test_sleep_buttons(user, driver):
    p = sheet(SleepMoodPage, driver)
    assert p.has("Save sleep") and p.has("Cancel")
    p.close_sheet()


@case_(24, "Mood form opens", "High", "Signed in", ["Sleep and mood", "Log mood"], "Sheet with Mood and Stress")
def test_mood_open(user, driver):
    p = sheet(SleepMoodPage, driver, "Log mood")
    assert p.by_desc("Mood 1") and p.by_desc("Stress 10")
    p.close_sheet()


@case_(25, "Mood form has a notes box", "Low", "Mood form open", ["Find 'What is going on?'"], "Notes input")
def test_mood_notes(user, driver):
    p = sheet(SleepMoodPage, driver, "Log mood")
    assert p.has("What is going on?") and p.field("Notes")
    p.close_sheet()


@case_(26, "Mood form saves with 'Save mood'", "Medium", "Mood form open", ["Look at the buttons"], "'Save mood'")
def test_mood_button(user, driver):
    p = sheet(SleepMoodPage, driver, "Log mood")
    assert p.has("Save mood")
    p.close_sheet()


# ---------------------------------------------------------------- stool
@case_(27, "Stool form opens with the Bristol chart", "High", "Signed in", ["Stool", "Log a bowel movement"], "'Which looks closest? (Bristol stool chart)'")
def test_stool_open(user, driver):
    p = sheet(StoolPage, driver)
    assert p.has("Which looks closest? (Bristol stool chart)")
    p.close_sheet()


@case_(28, "All seven stool types are offered", "Medium", "Stool form open", ["Scroll the chart"], "Type 1 to Type 7")
def test_stool_types(user, driver):
    p = sheet(StoolPage, driver)
    assert p.has("Type 1") and p.has("Type 7")
    p.close_sheet()


@case_(29, "Picking a type explains it", "Low", "Stool form open", ["Tap Type 4"], "A note under the chart")
def test_stool_pick(user, driver):
    p = sheet(StoolPage, driver)
    p.tap("Type 4")
    assert p.has("One day on its own means very little.", contains=True)
    p.close_sheet()


@case_(30, "Stool form has a 'Times' box", "Low", "Stool form open", ["Find 'Times (if several)'"], "Times input")
def test_stool_times(user, driver):
    p = sheet(StoolPage, driver)
    assert p.field("Times")
    p.close_sheet()


# ---------------------------------------------------------------- craving
@case_(31, "Craving form opens", "High", "Signed in", ["Cravings", "Log a craving"], "Sheet with 'Craving for'")
def test_craving_open(user, driver):
    p = sheet(CravingsPage, driver)
    assert p.has("Craving for")
    p.close_sheet()


@case_(32, "Craving kinds are offered", "Medium", "Craving form open", ["Look at 'Craving for'"], "Sweet, Salty, Spicy and more")
def test_craving_kinds(user, driver):
    p = sheet(CravingsPage, driver)
    assert all(p.has(x) for x in ("Sweet", "Salty", "Spicy"))
    p.close_sheet()


@case_(33, "Craving strength runs from 1 to 5", "Medium", "Craving form open", ["Look at 'How strong?'"], "'Intensity 1' to 'Intensity 5'")
def test_craving_scale(user, driver):
    p = sheet(CravingsPage, driver)
    assert p.by_desc("Intensity 1") and p.by_desc("Intensity 5")
    p.close_sheet()


@case_(34, "'I had it' switch", "Low", "Craving form open", ["Find 'I had it'"], "A switch that starts off")
def test_craving_switch(user, driver):
    p = sheet(CravingsPage, driver)
    assert p.by_desc("I had it").get_attribute("checked") == "false"
    p.close_sheet()


# ---------------------------------------------------------------- custom food
@case_(35, "Custom food form opens", "High", "Signed in", ["My foods", "Save a food"], "Sheet with Name and 'One serving'")
def test_food_open(user, driver):
    p = sheet(MyFoodsPage, driver)
    assert p.field("Name") and p.field("One serving")
    p.close_sheet()


@case_(36, "Custom food asks for nutrition", "Medium", "Custom food form open", ["Scroll to 'Nutrition per serving'"], "Nutrition inputs")
def test_food_nutrition(user, driver):
    p = sheet(MyFoodsPage, driver)
    assert p.has("Nutrition per serving")
    p.close_sheet()


@case_(37, "Custom food has FODMAP, fat and spice choices", "Low", "Custom food form open", ["Scroll down"], "'FODMAP level (your best guess)', 'Oil and fat', 'Spice'")
def test_food_levels(user, driver):
    p = sheet(MyFoodsPage, driver)
    assert p.has("FODMAP level (your best guess)") and p.has("Oil and fat") and p.has("Spice")
    p.close_sheet()


@case_(38, "Custom food Close button closes the sheet", "Medium", "Custom food form open", ["Tap Close"], "Back on My foods")
def test_food_close(user, driver):
    p = sheet(MyFoodsPage, driver)
    p.close_sheet()
    assert p.has("Save a food") and p.gone("Nutrition per serving", 5)


# ---------------------------------------------------------------- report
@case_(39, "Report form offers PDF and CSV", "High", "Signed in", ["Open Reports"], "Format: PDF or CSV")
def test_report_format(user, driver):
    p = ReportsPage(driver).open()
    assert p.has("PDF") and p.has("CSV") and p.has("Generate and open")


@case_(40, "Own dates switch shows From and To", "Medium", "Reports open", ["Switch on 'Choose my own dates'"], "From and To date fields")
def test_report_dates(user, driver):
    p = ReportsPage(driver).open()
    p.by_desc("Choose my own dates").click()
    assert p.has("From") and p.has("To")
    p.by_desc("Choose my own dates").click()
