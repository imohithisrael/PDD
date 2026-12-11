"""CRUD operations: create, read, update and delete every kind of record through the app, checked against the API."""
import time

from pages.screens import (CravingsPage, ListPage, MealsPage, MyFoodsPage, ReportsPage, SimulatorPage, SleepMoodPage, StoolPage, SymptomsPage,
                           TodayPage, WaterPage)
from utils.case import case

M = "CRUD Operations"


def c(n, title, prio, steps, expected, pre="Signed in with a few records", data=""):
    return case(f"TC_CRUD_{n:03d}", M, title, prio, pre, steps, expected, data)


def count(user, path):
    return user.count(path)


class MoodPage(SleepMoodPage):
    def open(self, wait_for=None):
        super().open(wait_for)
        return self.mood_tab()


def mood(driver) -> ListPage:
    return MoodPage(driver)


# ---------------------------------------------------------------- meals
@c(1, "Create a meal", "Critical", ["Meals", "Log a meal", "Add Idli", "Save meal"], "'Meal recorded' and one more meal on the server", data="Idli x1")
def test_meal_create(user, driver):
    before = count(user, "/meals")
    p = MealsPage(driver).open().add()
    p.pick_food("idli", "Idli").save("Save meal")
    assert p.toast("Meal recorded")
    assert count(user, "/meals") == before + 1


@c(2, "Read meals", "Critical", ["Open Meals"], "Saved meals are listed with their foods")
def test_meal_read(user, driver):
    p = MealsPage(driver).open()
    assert p.has("Idli", contains=True, timeout=15) and p.rows() >= 1


@c(3, "Update a meal", "High", ["Meals", "Edit the first meal", "Pick Dinner", "Save changes"], "'Meal updated'")
def test_meal_update(user, driver):
    p = MealsPage(driver).open().edit_first()
    p.radio("Dinner").save("Save changes")
    assert p.toast("Meal updated")


@c(4, "Delete a meal", "Critical", ["Meals", "Delete the first meal", "Confirm"], "'Meal deleted' and one fewer on the server")
def test_meal_delete(user, driver):
    before = count(user, "/meals")
    p = MealsPage(driver).open()
    p.delete_first()
    assert p.toast("Meal deleted")
    assert count(user, "/meals") == before - 1


# ---------------------------------------------------------------- symptoms
@c(5, "Create a symptom", "Critical", ["Symptoms", "Log a symptom", "Severity 5", "Save symptom"], "'Symptom recorded'", data="Bloating, 5/10")
def test_symptom_create(user, driver):
    before = count(user, "/symptoms")
    p = SymptomsPage(driver).open().add()
    p.by_desc("Severity 5").click()
    p.save("Save symptom")
    assert p.toast("Symptom recorded") and count(user, "/symptoms") == before + 1


@c(6, "Read symptoms", "High", ["Open Symptoms"], "Symptoms are listed")
def test_symptom_read(user, driver):
    p = SymptomsPage(driver).open()
    assert p.has("Bloating", contains=True, timeout=15) and p.rows() >= 1


@c(7, "Update a symptom", "High", ["Edit the first symptom", "Severity 3", "Save changes"], "'Symptom updated'")
def test_symptom_update(user, driver):
    p = SymptomsPage(driver).open().edit_first()
    p.by_desc("Severity 3").click()
    p.save("Save changes")
    assert p.toast("Symptom updated")


@c(8, "Delete a symptom", "High", ["Delete the first symptom", "Confirm"], "'Symptom deleted'")
def test_symptom_delete(user, driver):
    p = SymptomsPage(driver).open()
    p.delete_first()
    assert p.toast("Symptom deleted")


# ---------------------------------------------------------------- water
@c(9, "Create a water entry", "Critical", ["Water", "Add water", "750 ml", "Save"], "'Water recorded'", data="750 ml")
def test_water_create(user, driver):
    p = WaterPage(driver).open().add()
    p.tap("750 ml").save()
    assert p.toast("Water recorded")


@c(10, "Read water entries", "High", ["Open Water"], "Entries are listed in the history")
def test_water_read(user, driver):
    p = WaterPage(driver).open()
    assert p.has("History") and p.rows() >= 1


@c(11, "Update a water entry", "High", ["Edit the first entry", "Amount 300", "Save"], "'Water updated'", data="300")
def test_water_update(user, driver):
    p = WaterPage(driver).open().edit_first()
    p.type("Amount", "300").save()
    assert p.toast("Water updated")


@c(12, "Delete a water entry", "High", ["Delete the first entry", "Confirm"], "'Water deleted'")
def test_water_delete(user, driver):
    p = WaterPage(driver).open()
    p.delete_first()
    assert p.toast("Water deleted")


# ---------------------------------------------------------------- sleep
@c(13, "Create a sleep record", "High", ["Sleep and mood", "Log sleep", "7.5 hours, quality 4", "Save sleep"], "'Sleep recorded'", data="7.5 h, 4/5")
def test_sleep_create(user, driver):
    p = SleepMoodPage(driver).open().add()
    p.type("Hours slept", "7.5")
    p.hide_keyboard().by_desc("Sleep quality 4").click()
    p.save("Save sleep")
    assert p.toast("Sleep recorded")


@c(14, "Read sleep records", "Medium", ["Open Sleep and mood"], "'Morning of' rows")
def test_sleep_read(user, driver):
    p = SleepMoodPage(driver).open()
    assert p.has("Morning of", contains=True, timeout=15)


@c(15, "Update a sleep record", "Medium", ["Edit the first sleep record", "Quality 2", "Save sleep"], "'Sleep updated'")
def test_sleep_update(user, driver):
    p = SleepMoodPage(driver).open().edit_first()
    p.by_desc("Sleep quality 2").click()
    p.save("Save sleep")
    assert p.toast("Sleep updated")


@c(16, "Delete a sleep record", "Medium", ["Delete the first sleep record", "Confirm"], "'Sleep deleted'")
def test_sleep_delete(user, driver):
    p = SleepMoodPage(driver).open()
    p.delete_first()
    assert p.toast("Sleep deleted")


# ---------------------------------------------------------------- mood
@c(17, "Create a mood record", "High", ["Log mood", "Mood 4, stress 3", "Save mood"], "'Mood recorded'", data="4/5, stress 3/10")
def test_mood_create(user, driver):
    p = mood(driver).open()
    p.mood_tab().tap("Log mood")
    p.wait_text("Close")
    p.by_desc("Mood 4").click()
    p.by_desc("Stress 3").click()
    p.save("Save mood")
    assert p.toast("Mood recorded")


@c(18, "Read mood records", "Medium", ["Open Sleep and mood", "Scroll to mood"], "Rows like 'Good mood, stress 3/10'")
def test_mood_read(user, driver):
    p = mood(driver).open()
    assert p.has("mood, stress", contains=True, timeout=15)


@c(19, "Update a mood record", "Medium", ["Edit the first mood record", "Stress 6", "Save mood"], "'Mood updated'")
def test_mood_update(user, driver):
    p = mood(driver).open()
    p.element("Edit this mood record")
    p.edit_first()
    p.by_desc("Stress 6").click()
    p.save("Save mood")
    assert p.toast("Mood updated")


@c(20, "Delete a mood record", "Medium", ["Delete the first mood record", "Confirm"], "'Mood deleted'")
def test_mood_delete(user, driver):
    p = mood(driver).open()
    p.element("Delete this mood record")
    p.delete_first()
    assert p.toast("Mood deleted")


# ---------------------------------------------------------------- stool
@c(21, "Create a stool record", "High", ["Stool", "Log a bowel movement", "Type 4", "Save"], "'Stool recorded'", data="Bristol type 4")
def test_stool_create(user, driver):
    p = StoolPage(driver).open().add()
    p.tap("Type 4").save()
    assert p.toast("Stool recorded")


@c(22, "Read stool records", "Medium", ["Open Stool"], "Rows with the Bristol type")
def test_stool_read(user, driver):
    p = StoolPage(driver).open()
    assert p.has("Type 4", timeout=15) and p.rows() >= 1


@c(23, "Update a stool record", "Medium", ["Edit the first record", "Type 5", "Save"], "'Stool updated'")
def test_stool_update(user, driver):
    p = StoolPage(driver).open().edit_first()
    p.tap("Type 5").save()
    assert p.toast("Stool updated")


@c(24, "Delete a stool record", "Medium", ["Delete the first record", "Confirm"], "'Stool deleted'")
def test_stool_delete(user, driver):
    p = StoolPage(driver).open()
    p.delete_first()
    assert p.toast("Stool deleted")


# ---------------------------------------------------------------- cravings
@c(25, "Create a craving", "High", ["Cravings", "Log a craving", "Salty, strength 3", "Save"], "'Craving recorded'", data="Salty 3/5")
def test_craving_create(user, driver):
    p = CravingsPage(driver).open().add()
    p.radio("Salty")
    p.by_desc("Intensity 3").click()
    p.save()
    assert p.toast("Craving recorded")


@c(26, "Read cravings", "Medium", ["Open Cravings"], "Cravings are listed")
def test_craving_read(user, driver):
    p = CravingsPage(driver).open()
    assert p.has("Salty", contains=True, timeout=15)


@c(27, "Update a craving", "Medium", ["Edit the first craving", "Strength 5", "Save"], "'Craving updated'")
def test_craving_update(user, driver):
    p = CravingsPage(driver).open().edit_first()
    p.by_desc("Intensity 5").click()
    p.save()
    assert p.toast("Craving updated")


@c(28, "Delete a craving", "Medium", ["Delete the first craving", "Confirm"], "'Craving deleted'")
def test_craving_delete(user, driver):
    p = CravingsPage(driver).open()
    p.delete_first()
    assert p.toast("Craving deleted")


# ---------------------------------------------------------------- saved foods
@c(29, "Save a custom food", "High", ["My foods", "Save a food", "Name, serving, weight", "Save"], "'Saved food recorded'",
   data="Appium kozhukattai, 2 pieces, 120 g")
def test_food_create(user, driver):
    p = MyFoodsPage(driver).open().add()
    p.type("Name", "Appium kozhukattai").type("One serving", "2 pieces").type("Serving weight", "120")
    p.save()
    assert p.toast("Saved food recorded")


@c(30, "Read saved foods", "Medium", ["Open My foods"], "'Appium kozhukattai' listed")
def test_food_read(user, driver):
    p = MyFoodsPage(driver).open()
    assert p.has("Appium kozhukattai", timeout=15)


@c(31, "Update a saved food", "Medium", ["Edit it", "Rename to 'Appium kozhukattai v2'", "Save"], "'Saved food updated'")
def test_food_update(user, driver):
    p = MyFoodsPage(driver).open().edit_first()
    p.type("Name", "Appium kozhukattai v2").save()
    assert p.toast("Saved food updated")


@c(32, "Delete a saved food", "Medium", ["Delete it", "Confirm"], "'Saved food deleted'")
def test_food_delete(user, driver):
    p = MyFoodsPage(driver).open()
    p.delete_first()
    assert p.toast("Saved food deleted")


# ---------------------------------------------------------------- reports
def back_from_share(p, driver):
    time.sleep(3)
    for _ in range(3):
        if p.has("Your reports", timeout=1):
            return
        driver.back()
        time.sleep(1)


@c(33, "Generate a report", "Critical", ["Reports", "PDF", "Generate and open"], "'Report generated' and the share sheet opens")
def test_report_create(user, driver):
    p = ReportsPage(driver).open()
    p.tap("Generate and open")
    ok = p.toast("Report generated", timeout=60)
    back_from_share(p, driver)
    assert ok


@c(34, "List reports", "High", ["Open Reports"], "The new report is under 'Your reports'")
def test_report_read(user, driver):
    p = ReportsPage(driver).open()
    assert p.has("Your reports") and p.by_desc("Preview report", 15)


@c(35, "Preview a report", "Medium", ["Tap the preview button"], "'Report preview' with the summary")
def test_report_preview(user, driver):
    p = ReportsPage(driver).open()
    p.element("Preview report")
    p.by_desc("Preview report").click()
    assert p.wait_text("Report preview")
    p.by_desc("Close").click()


@c(36, "Delete a report", "Medium", ["Tap delete", "Confirm"], "'Report deleted'")
def test_report_delete(user, driver):
    p = ReportsPage(driver).open()
    p.element("Delete report")
    p.by_desc("Delete report").click()
    p.wait_text("Delete this report?")
    p.tap("Delete")
    assert p.toast("Report deleted")


# ---------------------------------------------------------------- saved analyses and quick add
@c(37, "Save a meal analysis", "High", ["Simulator", "Add Idli", "Analyse this meal (save on)"], "'Analysis complete and saved to your history'")
def test_analysis_create(user, driver):
    p = SimulatorPage(driver).open()
    MealsPage(driver).pick_food("idli", "Idli")
    p.tap("Analyse this meal")
    assert p.toast("saved to your history", timeout=90)


@c(38, "Saved analysis appears in the AI centre", "Medium", ["AI centre", "History"], "At least one saved analysis")
def test_analysis_read(user, driver):
    p = SimulatorPage(driver)
    p.deep_link("ai")
    p.wait_text("Digestion comfort")
    p.tap_tab("History")
    assert p.by_desc("Delete this saved analysis", 30)


@c(39, "Delete a saved analysis", "Medium", ["AI centre", "Delete the analysis", "Confirm"], "'Prediction deleted'")
def test_analysis_delete(user, driver):
    p = SimulatorPage(driver)
    p.deep_link("ai")
    p.wait_text("Digestion comfort")
    p.tap_tab("History")
    p.element("Delete this saved analysis")
    p.by_desc("Delete this saved analysis").click()
    p.wait_text("Delete this saved analysis?")
    p.tap("Delete")
    assert p.toast("Prediction deleted")


@c(40, "Quick water from Track adds an entry", "High", ["Track", "Tap '250 ml'"], "'250 ml added' and one more entry on the server")
def test_quick_water(user, driver):
    before = count(user, "/hydration")
    p = TodayPage(driver).tab("Track")
    p.wait_text("Quick water")
    p.by_desc("Add 250 ml of water").click()
    assert p.toast("250 ml added") and count(user, "/hydration") == before + 1
