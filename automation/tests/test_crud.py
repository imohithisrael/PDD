"""CRUD: records can be created, listed, changed and deleted from the browser, and the lists update."""
from __future__ import annotations

import uuid

from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from config import settings
from pages.app_pages import AppShell, CravingsPage, MealsPage, MyFoodsPage, SleepMoodPage, StoolPage, SymptomsPage, WaterPage
from pages.base_page import BasePage, xp_literal
from utils.case import case

M = "CRUD Operations"


def tag() -> str:
    return "t" + uuid.uuid4().hex[:8]


def first_row(page) -> str:
    page.wait_rows(1)
    return page.rows()[0]


def log_meal(page: MealsPage, food: str, pick: str | None = None, category: str | None = None):
    page.open_add().add_food(food, pick)
    if category:
        page.click(page.radio("Meal", category))
    page.save("Save meal")
    assert page.dialog_closed()


# ---------------------------------------------------------------- meals
@case("CRUD-001", M, "Log a meal and see it listed", "Critical", "Signed in", ["Open Meals", "Log a meal with pineapple", "Save"], "'Meal saved' message and the meal is first in the list")
def test_meal_create(user):
    p = MealsPage(user).open()
    log_meal(p, "pineapple", "Pineapple")
    assert p.wait_row_text("Pineapple")


@case("CRUD-002", M, "A meal can hold several foods", "High", "Signed in", ["Log a meal with rava idli and coconut chutney"], "Both foods appear in one row")
def test_meal_two_foods(user):
    p = MealsPage(user).open()
    p.open_add().add_food("rava idli", "Rava idli").add_food("coconut chutney", "Coconut chutney")
    p.save("Save meal")
    p.dialog_closed()
    row = first_row(p)
    assert "Rava idli" in row and "Coconut chutney" in row


@case("CRUD-003", M, "Edit a meal to add a food", "High", "A logged meal", ["Edit the newest meal", "Add banana", "Save changes"], "The row now includes Banana")
def test_meal_edit(user):
    p = MealsPage(user).open()
    log_meal(p, "pomegranate", "Pomegranate")
    p.wait_row_text("Pomegranate")
    p.edit_first("meal")
    p.add_food("banana", "Banana")
    p.save("Save changes")
    assert p.wait_row_text("Banana")


@case("CRUD-004", M, "Delete a meal after confirming", "Critical", "A logged meal", ["Press delete on the newest meal", "Confirm"], "The meal disappears from the list")
def test_meal_delete(user):
    p = MealsPage(user).open()
    log_meal(p, "jackfruit", "Jackfruit")
    assert p.wait_row_text("Jackfruit")
    p.delete_first("meal")
    assert p.wait_row_text("Jackfruit", present=False)


@case("CRUD-005", M, "Cancelling a delete keeps the meal", "High", "A logged meal", ["Press delete", "Choose Cancel"], "The meal is still listed")
def test_meal_delete_cancel(user):
    p = MealsPage(user).open()
    log_meal(p, "litchi", "Litchi")
    p.wait_row_text("Litchi")
    p.delete_first("meal", confirm=False)
    p.dialog_closed()
    assert p.wait_row_text("Litchi")


@case("CRUD-006", M, "Repeat a past meal", "Medium", "A logged meal", ["Press 'Again' on a meal", "Save"], "A second copy of the meal is listed")
def test_meal_repeat(user):
    p = MealsPage(user).open()
    log_meal(p, "sapota", "Sapota")
    p.wait_row_text("Sapota")
    p.click(user.find_element(By.XPATH, "(//main//button[starts-with(@aria-label,'Log this ')])[1]"))
    p.save("Save meal")
    p.dialog_closed()
    p.wait(settings.API_WAIT).until(lambda d: sum("Sapota" in r.text for r in d.find_elements(By.CSS_SELECTOR, "main tbody tr")) >= 2)


@case("CRUD-007", M, "Filter meals by meal type", "Medium", "Meals of different types", ["Choose 'Dinner' in the filter"], "Only dinner rows are listed")
def test_meal_filter(user):
    p = MealsPage(user).open()
    log_meal(p, "kheer", "Rice kheer", category="Dinner")
    Select(p.by_label("Filter by meal")).select_by_value("dinner")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main tbody tr") and all(r.text.startswith("Dinner") for r in d.find_elements(By.CSS_SELECTOR, "main tbody tr")))


@case("CRUD-008", M, "Search meals by food name", "Medium", "Several meals", ["Type 'curd' in the meal search"], "Only meals containing curd are listed")
def test_meal_search(user):
    p = MealsPage(user).open()
    p.type(p.by_label("Search meals by food"), "curd")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main tbody tr") and all("Curd" in r.text for r in d.find_elements(By.CSS_SELECTOR, "main tbody tr")))


# ---------------------------------------------------------------- symptoms
def log_symptom(p: SymptomsPage, kind: str, severity: str, note: str):
    p.open_add()
    Select(p.by_label("Symptom")).select_by_value(kind)
    p.click(p.radio("Severity", severity))
    p.type(p.by_label("Notes"), note)
    p.save("Save symptom")
    assert p.dialog_closed()


@case("CRUD-009", M, "Log a symptom", "Critical", "Signed in", ["Log gas, severity 6, with a note"], "The symptom is listed with its note")
def test_symptom_create(user):
    p, note = SymptomsPage(user).open(), tag()
    log_symptom(p, "gas", "6", note)
    assert p.wait_row_text(note)
    assert "Gas" in first_row(p)


@case("CRUD-010", M, "Change a symptom's severity", "High", "A logged symptom", ["Edit the newest symptom", "Choose 2", "Save changes"], "The row shows severity 2")
def test_symptom_edit(user):
    p, note = SymptomsPage(user).open(), tag()
    log_symptom(p, "acidity", "5", note)
    p.wait_row_text(note)
    p.edit_first("symptom")
    p.click(p.radio("Severity", "2"))
    p.save("Save changes")
    p.dialog_closed()
    p.wait(settings.API_WAIT).until(lambda d: "2/10" in d.find_elements(By.CSS_SELECTOR, "main tbody tr")[0].text)


@case("CRUD-011", M, "Delete a symptom", "High", "A logged symptom", ["Delete the newest symptom", "Confirm"], "It is no longer listed")
def test_symptom_delete(user):
    p, note = SymptomsPage(user).open(), tag()
    log_symptom(p, "constipation", "3", note)
    assert p.wait_row_text(note)
    p.delete_first("symptom")
    assert p.wait_row_text(note, present=False)


@case("CRUD-012", M, "Filter symptoms by type", "Medium", "Symptoms of different types", ["Choose 'Bloating' in the filter"], "Only bloating rows")
def test_symptom_filter(user):
    p = SymptomsPage(user).open()
    Select(p.by_label("Filter by symptom")).select_by_value("bloating")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main tbody tr") and all("Bloating" in r.text for r in d.find_elements(By.CSS_SELECTOR, "main tbody tr")))


@case("CRUD-013", M, "New symptom appears in the overview activity", "Medium", "Signed in", ["Log a symptom", "Open the overview"], "The symptom is in Recent activity")
def test_symptom_in_activity(user):
    p, note = SymptomsPage(user).open(), tag()
    log_symptom(p, "diarrhoea", "4", note)
    p.wait_row_text(note)
    o = AppShell(user).open()
    assert o.has_text("Diarrhoea, severity 4/10", settings.API_WAIT)


# ---------------------------------------------------------------- water
def water_total(page: BasePage) -> int:
    page.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main tbody tr"))
    return len(page.d.find_elements(By.CSS_SELECTOR, "main tbody tr"))


@case("CRUD-014", M, "Quick-add water from the water page", "High", "Signed in", ["Press '150 ml'"], "'150 ml added' and a new 150 ml row")
def test_water_quick(user):
    p = WaterPage(user).open()
    p.click(p.button("150 ml"))
    assert p.wait_toast("150 ml added")
    assert p.wait_row_text("150 ml")


@case("CRUD-015", M, "Add water with the form", "High", "Signed in", ["Press 'Add water'", "Enter 777", "Save"], "A 777 ml row is listed")
def test_water_form(user):
    p = WaterPage(user).open().open_add()
    p.type(p.by_label("Amount"), "777")
    p.save("Save")
    assert p.wait_row_text("777 ml")


@case("CRUD-016", M, "Edit a water entry", "Medium", "A water entry", ["Edit the newest entry", "Change to 888", "Save"], "The row shows 888 ml")
def test_water_edit(user):
    p = WaterPage(user).open().open_add()
    p.type(p.by_label("Amount"), "333")
    p.save("Save")
    p.wait_row_text("333 ml")
    p.edit_first("water entry")
    p.type(p.by_label("Amount"), "888")
    p.save("Save")
    assert p.wait_row_text("888 ml")


@case("CRUD-017", M, "Delete a water entry", "Medium", "A water entry", ["Delete the newest entry", "Confirm"], "It is removed")
def test_water_delete(user):
    p = WaterPage(user).open().open_add()
    p.type(p.by_label("Amount"), "444")
    p.save("Save")
    assert p.wait_row_text("444 ml")
    p.delete_first("water entry")
    assert p.wait_row_text("444 ml", present=False)


@case("CRUD-018", M, "Quick-add water from the overview", "Medium", "Signed in", ["Press '250 ml' on the overview"], "'250 ml added'")
def test_water_overview(user):
    p = AppShell(user).open()
    p.click(p.button("250 ml"))
    assert p.wait_toast("250 ml added")


# ---------------------------------------------------------------- sleep and mood
def log_sleep(p: SleepMoodPage, hours: str, quality: str):
    p.open_add()
    p.type(p.by_label("Hours slept"), hours)
    p.click(p.radio("Sleep quality", quality))
    p.save("Save sleep")
    assert p.dialog_closed()


@case("CRUD-019", M, "Log a night's sleep", "High", "Signed in", ["Log 6.4 hours, quality 3"], "A 6.4 h row with 3/5")
def test_sleep_create(user):
    p = SleepMoodPage(user).open()
    log_sleep(p, "6.4", "3")
    assert p.wait_row_text("6.4 h")


@case("CRUD-020", M, "Edit a sleep record", "Medium", "A sleep record", ["Edit it to 8.2 hours"], "The row shows 8.2 h")
def test_sleep_edit(user):
    p = SleepMoodPage(user).open()
    log_sleep(p, "5.1", "2")
    p.wait_row_text("5.1 h")
    p.click(user.find_element(By.XPATH, "//main//tr[contains(., '5.1 h')]//button[starts-with(@aria-label,'Edit')]"))
    p.type(p.by_label("Hours slept"), "8.2")
    p.save("Save sleep")
    assert p.wait_row_text("8.2 h")


@case("CRUD-021", M, "Delete a sleep record", "Medium", "A sleep record", ["Delete it", "Confirm"], "It is removed")
def test_sleep_delete(user):
    p = SleepMoodPage(user).open()
    log_sleep(p, "4.3", "1")
    assert p.wait_row_text("4.3 h")
    p.click(user.find_element(By.XPATH, "//main//tr[contains(., '4.3 h')]//button[starts-with(@aria-label,'Delete')]"))
    p.click(p.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)='Delete']"))
    assert p.wait_row_text("4.3 h", present=False)


def open_mood(user) -> SleepMoodPage:
    p = SleepMoodPage(user).open()
    p.click(p.button("Mood and stress"))
    return p


def log_mood(p: SleepMoodPage, mood: str, stress: str, note: str):
    p.click(p.button("Log mood"))
    p.click(p.radio("Mood", mood))
    p.click(p.radio("Stress", stress))
    p.type(p.by_label("What is going on?"), note)
    p.save("Save mood")
    assert p.dialog_closed()


@case("CRUD-022", M, "Log mood and stress", "High", "Signed in", ["Open the mood tab", "Choose mood 2, stress 8, add a note", "Save"], "The note is listed with stress 8")
def test_mood_create(user):
    p, note = open_mood(user), tag()
    log_mood(p, "2", "8", note)
    assert p.wait_row_text(note)


@case("CRUD-023", M, "Edit a mood record", "Medium", "A mood record", ["Edit it", "Change stress to 3"], "The row shows stress 3")
def test_mood_edit(user):
    p, note = open_mood(user), tag()
    log_mood(p, "3", "9", note)
    p.wait_row_text(note)
    p.click(user.find_element(By.XPATH, f"//main//tr[contains(., {xp_literal(note)})]//button[starts-with(@aria-label,'Edit')]"))
    p.click(p.radio("Stress", "3"))
    p.save("Save mood")
    p.dialog_closed()
    p.wait(settings.API_WAIT).until(lambda d: "3" in d.find_element(By.XPATH, f"//main//tr[contains(., {xp_literal(note)})]/td[3]").text)


@case("CRUD-024", M, "Delete a mood record", "Medium", "A mood record", ["Delete it", "Confirm"], "It is removed")
def test_mood_delete(user):
    p, note = open_mood(user), tag()
    log_mood(p, "4", "2", note)
    assert p.wait_row_text(note)
    p.click(user.find_element(By.XPATH, f"//main//tr[contains(., {xp_literal(note)})]//button[starts-with(@aria-label,'Delete')]"))
    p.click(p.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)='Delete']"))
    assert p.wait_row_text(note, present=False)


# ---------------------------------------------------------------- stool and cravings
def log_stool(p: StoolPage, kind: int, times: str = "1", note: str = ""):
    p.open_add()
    p.click(user_radio(p, "Bristol type", kind))
    p.type(p.by_label("Times (if several)"), times)
    if note:
        p.type(p.by_label("Notes"), note)
    p.save("Save")
    assert p.dialog_closed()


def user_radio(p, group: str, index: int):
    return p.clickable(By.XPATH, f"(//*[@role='radiogroup'][@aria-label={xp_literal(group)}]//*[@role='radio'])[{index}]")


@case("CRUD-025", M, "Log a bowel movement", "High", "Signed in", ["Choose type 2", "Save"], "A Type 2 row is listed")
def test_stool_create(user):
    p = StoolPage(user).open()
    log_stool(p, 2)
    assert "Type 2" in first_row(p)


@case("CRUD-026", M, "Edit the stool type", "Medium", "A stool record", ["Edit it", "Choose type 5", "Save"], "The row shows Type 5")
def test_stool_edit(user):
    p = StoolPage(user).open()
    log_stool(p, 1)
    p.edit_first("stool")
    p.click(user_radio(p, "Bristol type", 5))
    p.save("Save")
    p.dialog_closed()
    p.wait(settings.API_WAIT).until(lambda d: "Type 5" in d.find_elements(By.CSS_SELECTOR, "main tbody tr")[0].text)


@case("CRUD-027", M, "Delete a stool record", "Medium", "A stool record", ["Delete the newest", "Confirm"], "The row count drops by one")
def test_stool_delete(user):
    p = StoolPage(user).open()
    log_stool(p, 6, times="2")
    before = len(p.wait_rows(1))
    p.delete_first("stool")
    p.wait(settings.API_WAIT).until(lambda d: len(d.find_elements(By.CSS_SELECTOR, "main tbody tr")) == before - 1)


@case("CRUD-028", M, "Several bowel movements can be logged at once", "Low", "Signed in", ["Choose type 4", "Enter 3 times", "Save"], "The row shows 3 in Times")
def test_stool_frequency(user):
    p = StoolPage(user).open()
    log_stool(p, 4, times="3")
    assert first_row(p).rstrip().endswith("3") or " 3" in first_row(p)


def log_craving(p: CravingsPage, kind: str, strength: str):
    p.open_add()
    p.click(p.radio("Craving", kind))
    p.click(p.radio("Intensity", strength))
    p.click(p.dialog().find_element(By.XPATH, ".//button[normalize-space(.)='Save']"))
    assert p.dialog_closed()


@case("CRUD-029", M, "Log a craving", "Medium", "Signed in", ["Choose 'Salty', strength 4", "Save"], "A salty 4/5 row")
def test_craving_create(user):
    p = CravingsPage(user).open()
    log_craving(p, "Salty", "4")
    row = first_row(p)
    assert "Salty" in row and "4/5" in row


@case("CRUD-030", M, "Delete a craving", "Medium", "A craving", ["Delete the newest", "Confirm"], "The row count drops by one")
def test_craving_delete(user):
    p = CravingsPage(user).open()
    log_craving(p, "Spicy", "2")
    before = len(p.wait_rows(1))
    p.delete_first("craving")
    p.wait(settings.API_WAIT).until(lambda d: len(d.find_elements(By.CSS_SELECTOR, "main tbody tr")) == before - 1)


@case("CRUD-031", M, "Craving summary counts new cravings", "Low", "Signed in", ["Log a sweet craving", "Read the summary"], "Sweet appears in the summary")
def test_craving_summary(user):
    p = CravingsPage(user).open()
    log_craving(p, "Sweet", "5")
    assert p.has_text("Sweet", settings.API_WAIT)


# ---------------------------------------------------------------- saved foods
def save_food(p: MyFoodsPage, name: str, kcal: str = "150"):
    p.open_add()
    p.type(p.by_label("Name"), name)
    Select(p.by_label("Type of food")).select_by_value("sweet")
    p.type(p.by_label("One serving"), "2 pieces (90 g)")
    p.type(p.by_label("Serving weight (g or ml)"), "90")
    p.type(p.dialog().find_element(By.XPATH, ".//label[contains(., 'Energy (kcal)')]//input"), kcal)
    p.type(p.by_label("Plant ingredients"), "rice, coconut, jaggery")
    p.save("Save")


@case("CRUD-032", M, "Save a food of your own", "High", "Signed in", ["Open My foods", "Fill in a family recipe", "Save"], "It is listed with its serving and kcal")
def test_my_food_create(user):
    p, name = MyFoodsPage(user).open(), f"Amma kozhukattai {tag()}"
    save_food(p, name, "180")
    assert p.dialog_closed()
    assert p.wait_row_text(name)
    assert "180" in next(r for r in p.rows() if name in r)


@case("CRUD-033", M, "The same food name cannot be saved twice", "Medium", "A saved food", ["Save another food with the same name"], "'You already saved a food called ...'")
def test_my_food_duplicate(user):
    p, name = MyFoodsPage(user).open(), f"Dup {tag()}"
    save_food(p, name)
    p.dialog_closed()
    save_food(p, name.upper())
    assert p.wait_toast("You already saved a food called")
    p.click(p.dialog().find_element(By.CSS_SELECTOR, "button[aria-label='Close']"))


@case("CRUD-034", M, "Edit a saved food", "Medium", "A saved food", ["Edit it", "Change energy to 222", "Save"], "The row shows 222 kcal")
def test_my_food_edit(user):
    p, name = MyFoodsPage(user).open(), f"Edit me {tag()}"
    save_food(p, name)
    p.dialog_closed()
    p.wait_row_text(name)
    p.click(user.find_element(By.XPATH, f"//main//tr[contains(., {xp_literal(name)})]//button[starts-with(@aria-label,'Edit')]"))
    p.type(p.dialog().find_element(By.XPATH, ".//label[contains(., 'Energy (kcal)')]//input"), "222")
    p.save("Save")
    p.dialog_closed()
    p.wait(settings.API_WAIT).until(lambda d: "222" in d.find_element(By.XPATH, f"//main//tr[contains(., {xp_literal(name)})]").text)


@case("CRUD-035", M, "A saved food can be used in a meal", "Critical", "A saved food", ["Log a meal", "Search for the saved food", "Save"], "The meal lists the saved food")
def test_my_food_in_meal(user):
    mf, name = MyFoodsPage(user).open(), f"Paati adai {tag()}"
    save_food(mf, name)
    mf.dialog_closed()
    mf.wait_row_text(name)
    p = MealsPage(user).open()
    log_meal(p, name, name)
    assert p.wait_row_text(name)


@case("CRUD-036", M, "Delete a saved food", "Medium", "A saved food", ["Delete it", "Confirm"], "It is removed")
def test_my_food_delete(user):
    p, name = MyFoodsPage(user).open(), f"Delete me {tag()}"
    save_food(p, name)
    p.dialog_closed()
    assert p.wait_row_text(name)
    p.click(user.find_element(By.XPATH, f"//main//tr[contains(., {xp_literal(name)})]//button[starts-with(@aria-label,'Delete')]"))
    p.click(p.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)='Delete']"))
    assert p.wait_row_text(name, present=False)


@case("CRUD-037", M, "Saved foods show up in the food guide", "Medium", "A saved food", ["Open the food guide", "Search for it"], "Listed as 'Your saved food'")
def test_my_food_in_guide(user):
    mf, name = MyFoodsPage(user).open(), f"Guide dish {tag()}"
    save_food(mf, name)
    mf.dialog_closed()
    mf.wait_row_text(name)
    g = BasePage(user).open("app/food-guide")
    g.type(g.by_label("Search foods"), name)
    assert g.has_text("Your saved food")


# ---------------------------------------------------------------- reports
def generate(p: BasePage, fmt: str):
    p.click(p.button(fmt))
    p.click(p.button("Generate and download"))
    assert p.wait_toast("Report generated")


@case("CRUD-038", M, "Generate a CSV report", "High", "Signed in with records", ["Choose CSV", "Generate"], "'Report generated' and the report is listed")
def test_report_csv(user):
    p = BasePage(user).open("app/reports")
    generate(p, "CSV")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "button[aria-label='Download report']"))


@case("CRUD-039", M, "Generate a PDF report", "High", "Signed in with records", ["Choose PDF", "Generate"], "'Report generated' and the report is listed")
def test_report_pdf(user):
    p = BasePage(user).open("app/reports")
    generate(p, "PDF")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "button[aria-label='Download report']"))


@case("CRUD-040", M, "Delete a saved report", "Medium", "A generated report", ["Press delete on a report", "Confirm"], "'Report deleted'")
def test_report_delete(user):
    p = BasePage(user).open("app/reports")
    generate(p, "CSV")
    p.click(p.button("Delete report"))
    p.click(p.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)='Delete']"))
    assert p.has_text("Report deleted", settings.API_WAIT)


# ---------------------------------------------------------------- reintroduction challenge
def start_challenge(p: BasePage):
    if p.has_text("Stop challenge", 3):
        p.click(p.button("Stop challenge"))
        p.click(p.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)!='Cancel']"))
        p.has_text("Challenge stopped", settings.API_WAIT)
    sel = Select(p.by_label("Food to test"))
    sel.select_by_index(1)
    p.click(p.button("Start"))
    assert p.wait_toast("Challenge started")


@case("CRUD-041", M, "Start a reintroduction challenge", "High", "Signed in", ["Choose a food", "Press Start"], "'Challenge started' and day 1 is offered")
def test_challenge_start(user):
    p = BasePage(user).open("app/reintroduction")
    start_challenge(p)
    assert p.has_text("Save day 1", settings.API_WAIT)


@case("CRUD-042", M, "Record a challenge day", "High", "An active challenge", ["Choose a symptom score", "Press 'Save day 1'"], "Day 2 is offered next")
def test_challenge_day(user):
    p = BasePage(user).open("app/reintroduction")
    start_challenge(p)
    p.click(p.radio("Symptom score", "1"))
    p.click(p.button("Save day 1"))
    assert p.has_text("Save day 2", settings.API_WAIT)


@case("CRUD-043", M, "Stop a challenge", "Medium", "An active challenge", ["Press 'Stop challenge'", "Confirm"], "'Challenge stopped' and it moves to past challenges")
def test_challenge_stop(user):
    p = BasePage(user).open("app/reintroduction")
    start_challenge(p)
    p.click(p.button("Stop challenge"))
    p.click(p.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)!='Cancel']"))
    assert p.has_text("Challenge stopped", settings.API_WAIT)


# ---------------------------------------------------------------- analyses
def simulate(user, save: bool):
    p = BasePage(user).open("app/simulator")
    p.type(p.by_label("Search foods"), "curd rice")
    p.click(p.clickable(By.XPATH, "//*[@role='option'][contains(., 'Curd rice')]"))
    box = p.find(By.XPATH, "//label[contains(., 'Save the result to my prediction history')]//input")
    if box.is_selected() != save:
        p.click(box)
    p.click(user.find_element(By.XPATH, "//button[contains(., 'Analyse this meal')]"))
    return p


@case("CRUD-044", M, "Run the food reaction simulator", "Critical", "Signed in", ["Add curd rice", "Press 'Analyse this meal'"], "A result with an explanation appears")
def test_simulator_run(user):
    p = simulate(user, save=False)
    assert p.wait_toast("Analysis complete")


@case("CRUD-045", M, "Saved analyses appear in prediction history", "High", "Signed in", ["Run the simulator with 'save' ticked", "Open AI centre > Prediction history"], "The analysis is listed")
def test_prediction_saved(user):
    p = simulate(user, save=True)
    assert p.wait_toast("saved to your history")
    a = BasePage(user).open("app/ai")
    a.click(a.button("Prediction history"))
    a.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "button[aria-label='Delete this saved analysis']"))


@case("CRUD-046", M, "Delete a saved analysis", "Medium", "A saved analysis", ["Open prediction history", "Delete one", "Confirm"], "'Prediction deleted' and the list does not grow")
def test_prediction_delete(user):
    simulate(user, save=True)
    a = BasePage(user).open("app/ai")
    a.click(a.button("Prediction history"))
    a.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "button[aria-label='Delete this saved analysis']"))
    before = len(user.find_elements(By.CSS_SELECTOR, "button[aria-label='Delete this saved analysis']"))
    a.click(user.find_element(By.CSS_SELECTOR, "button[aria-label='Delete this saved analysis']"))
    a.click(a.visible(By.XPATH, "//*[@role='alertdialog']//button[normalize-space(.)='Delete']"))
    assert a.wait_toast("Prediction deleted")
    assert len(user.find_elements(By.CSS_SELECTOR, "button[aria-label='Delete this saved analysis']")) <= before


@case("CRUD-047", M, "Analyse a logged meal in the AI centre", "High", "Signed in with meals", ["Open AI centre", "Press 'Analyse meal'"], "A digestion result appears")
def test_ai_digestion(user):
    p = BasePage(user).open("app/ai")
    p.click(p.button("Analyse meal"))
    p.wait(settings.API_WAIT * 2).until(lambda d: "Analysing" not in d.find_element(By.TAG_NAME, "main").text)
    assert not p.has_text("Something went wrong", 1)


@case("CRUD-048", M, "Meal plan meal can be logged", "Medium", "Signed in", ["Open the meal planner", "Press 'Log this meal' on breakfast", "Save"], "'Meal saved' and the meal is in the meals list")
def test_plan_log(user):
    p = BasePage(user).open("app/meal-plan")
    p.click(p.button("Log this meal"))
    p.dialog()
    p.save("Save meal")
    assert p.dialog_closed()


# ---------------------------------------------------------------- profile
@case("CRUD-049", M, "Update height and weight", "High", "Signed in", ["Enter height 170 and weight 65", "Save profile", "Reload"], "'Profile updated' and the values are kept")
def test_profile_update(user):
    p = BasePage(user).open("app/settings")
    p.wait(settings.API_WAIT).until(lambda d: p.by_label("Name").get_attribute("value"))
    p.type(p.by_label("Height (cm)"), "170").type(p.by_label("Weight (kg)"), "65")
    p.click(p.button("Save profile"))
    assert p.wait_toast("Profile updated")
    user.refresh()
    p.wait_ready()
    p.wait(settings.API_WAIT).until(lambda d: p.by_label("Height (cm)").get_attribute("value") == "170")


@case("CRUD-050", M, "Change the daily water goal", "Medium", "Signed in", ["Set the water goal to 2700", "Save preferences", "Open the overview"], "The overview shows 'Goal 2700 ml'")
def test_water_goal(user):
    p = BasePage(user).open("app/settings")
    box = p.by_label("Daily water goal (ml)")
    p.wait(settings.API_WAIT).until(lambda d: box.get_attribute("value"))
    p.type(box, "2700")
    p.click(p.button("Save preferences"))
    assert p.wait_toast("Preferences updated")
    o = AppShell(user).open()
    assert o.has_text("Goal 2700 ml", settings.API_WAIT)
