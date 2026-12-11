"""Regression: every screen still opens with its content, and the main journeys still work end to end."""
import time

import pytest

from data.test_data import SCREENS
from pages.screens import FoodGuidePage, MealsPage, SimplePage, TodayPage
from utils.case import case, params

M = "Regression"
PUBLIC = [("about", "About GutGenome", "About GutGenome"), ("privacy", "Privacy", "Privacy policy"), ("terms", "Terms", "Terms and conditions"),
          ("forgot-password", "Password reset", "Send reset link")]


@pytest.mark.parametrize("route,title,marker", params("REGR", M, [
    {"args": (r, t, mk), "title": f"{t} screen opens with its content", "priority": "Critical" if r in ("meals", "symptoms", "settings") else "High",
     "pre": "Signed in (demo)", "steps": [f"Open gutgenome://{r}"], "expected": f"'{mk.strip(': ')}' shown"}
    for r, (t, mk) in SCREENS.items()]))
def test_screen(demo, driver, route, title, marker):
    p = SimplePage(driver, route, title)
    p.deep_link(route)
    assert p.wait_text(marker, contains=marker.endswith(": "))
    assert p.app_running()


N = len(SCREENS)


@pytest.mark.parametrize("route,title,marker", params("REGR", M, [
    {"args": (r, t, mk), "title": f"{t} page opens while signed in", "priority": "Medium", "pre": "Signed in (demo)",
     "steps": [f"Open gutgenome://{r}"], "expected": f"'{mk}' shown"}
    for r, t, mk in PUBLIC], start=N + 1))
def test_public(demo, driver, route, title, marker):
    p = SimplePage(driver, route, title)
    p.deep_link(route)
    assert p.wait_text(marker)
    p.back()


K = N + len(PUBLIC)


def rg(i, title, prio, steps, expected, data=""):
    return case(f"TC_REGR_{K + i:03d}", M, title, prio, "Signed in (demo)", steps, expected, data)


def today(driver):
    p = TodayPage(driver).open()
    p.scroll_top()
    return p


@rg(1, "Log a meal from Today", "Critical", ["Today", "Log a meal", "Add Idli and Sambar", "Save meal"], "'Meal recorded'", data="Idli, Sambar")
def test_quick_meal(demo, driver):
    p = today(driver)
    p.tap("Log a meal")
    m = MealsPage(driver)
    m.pick_food("idli", "Idli")
    m.pick_food("sambar", "Sambar")
    m.save("Save meal")
    assert p.toast("Meal recorded")


@rg(2, "Log a symptom from Today", "Critical", ["Today", "Symptom", "Severity 4", "Save symptom"], "'Symptom recorded'")
def test_quick_symptom(demo, driver):
    p = today(driver)
    p.tap("Symptom")
    p.wait_text("How strong?")
    p.by_desc("Severity 4").click()
    p.hide_keyboard().tap("Save symptom")
    assert p.toast("Symptom recorded")


@rg(3, "Log sleep from Today", "High", ["Today", "Sleep", "Quality 4", "Save sleep"], "'Sleep recorded'")
def test_quick_sleep(demo, driver):
    p = today(driver)
    p.tap("Sleep")
    p.wait_text("Hours slept")
    p.by_desc("Sleep quality 4").click()
    p.tap("Save sleep")
    assert p.toast("Sleep recorded")


@rg(4, "Log mood from Today", "High", ["Today", "Mood and stress", "Mood 4, stress 3", "Save mood"], "'Mood recorded'")
def test_quick_mood(demo, driver):
    p = today(driver)
    p.tap("Mood and stress")
    p.wait_text("Save mood")
    p.by_desc("Mood 4").click()
    p.by_desc("Stress 3").click()
    p.tap("Save mood")
    assert p.toast("Mood recorded")


@rg(5, "Food reaction simulator gives a result", "Critical", ["Simulator", "Add Curd rice", "Save off", "Analyse this meal"], "'Analysis complete'",
    data="Curd rice")
def test_simulator(demo, driver):
    p = SimplePage(driver, "simulator", "Food reaction simulator").open("Foods in the meal")
    MealsPage(driver).pick_food("curd rice", "Curd rice")
    sw = p.by_desc("Save the result to my prediction history")
    if sw.get_attribute("checked") == "true":
        sw.click()
    p.tap("Analyse this meal")
    assert p.toast("Analysis complete", timeout=90)


@rg(6, "Simulator shows the three results", "High", ["After analysing"], "Overall food reaction, Digestion comfort, Bloating")
def test_simulator_results(demo, driver):
    p = SimplePage(driver, "simulator", "")
    assert p.has("Overall food reaction", timeout=20) and p.has("Bloating")


@rg(7, "AI digestion analysis runs", "High", ["AI centre", "Analyse meal"], "'… Saved to your history.'")
def test_ai_digestion(demo, driver):
    p = SimplePage(driver, "ai", "AI centre").open("Digestion comfort")
    p.tap("Analyse meal")
    assert p.toast("Saved to your history", timeout=90)


@rg(8, "AI bloating trigger search runs", "High", ["AI centre", "Bloating triggers", "Find possible bloating triggers"], "'… Saved to your history.'")
def test_ai_bloating(demo, driver):
    p = SimplePage(driver, "ai", "AI centre").open("Digestion comfort")
    p.tap_tab("Bloating triggers")
    p.tap("Find possible bloating triggers")
    assert p.toast("Saved to your history", timeout=90)


@rg(9, "IBS pattern indicator runs", "High", ["AI centre", "IBS pattern explorer", "Calculate indicator"], "'… Saved to your history.'")
def test_ai_ibs(demo, driver):
    p = SimplePage(driver, "ai", "AI centre").open("Digestion comfort")
    p.tap_tab("IBS pattern explorer")
    p.tap("Calculate indicator")
    assert p.toast("Saved to your history", timeout=90)


@rg(10, "Gut-brain correlations calculate", "High", ["Gut-brain", "Calculate"], "'Analysis complete'")
def test_gut_brain(demo, driver):
    p = SimplePage(driver, "gut-brain", "Gut-brain").open("Take a break")
    p.scroll_top()
    p.any_of(["Calculate", "Recalculate"], timeout=20)
    p.tap("Recalculate" if p.has("Recalculate", timeout=1) else "Calculate")
    assert p.toast("Analysis complete", timeout=90)


@rg(11, "Breathing break starts and pauses", "Low", ["Gut-brain", "Start", "Pause"], "Button changes to Pause, then Resume")
def test_breathing(demo, driver):
    p = SimplePage(driver, "gut-brain", "Gut-brain").open("Take a break")
    p.tap("Start")
    time.sleep(2)
    ok = p.has("Pause", timeout=5)
    p.tap("Pause")
    assert ok and p.has("Resume", timeout=5)


@rg(12, "Meal planner makes another plan", "Medium", ["Meal planner", "Another plan"], "A plan is still shown")
def test_planner(demo, driver):
    p = SimplePage(driver, "meal-plan", "Meal planner").open("Another plan")
    p.tap("Another plan")
    assert p.has("Log this meal", timeout=20)


@rg(13, "Planner meal can be logged", "Medium", ["Meal planner", "Log this meal"], "Meal form opens with the foods")
def test_planner_log(demo, driver):
    p = SimplePage(driver, "meal-plan", "Meal planner").open("Another plan")
    p.tap("Log this meal")
    ok = p.wait_text("Save meal")
    p.by_desc("Close").click()
    assert ok


@rg(14, "Running challenge can be stopped", "High", ["Reintroduction", "Stop challenge", "Stop"], "'Challenge stopped'")
def test_challenge_stop(demo, driver):
    p = SimplePage(driver, "reintroduction", "Reintroduction").open("Reintroduction")
    p.settle()
    if not p.has("Stop challenge", timeout=5):
        pytest.skip("No challenge running in this demo copy")
    p.tap("Stop challenge")
    p.wait_text("Stop this challenge?")
    driver.find_elements("-android uiautomator", 'new UiSelector().description("Stop").clickable(true)')[-1].click()
    assert p.toast("Challenge stopped")


@rg(15, "A new challenge can be started", "High", ["Reintroduction", "Food to test: Rajma", "Start"], "'Challenge started'", data="Rajma")
def test_challenge_start(demo, driver):
    p = SimplePage(driver, "reintroduction", "Reintroduction").open("Reintroduction")
    p.wait_text("Start a challenge", timeout=20)
    p.select("Food to test", "Rajma")
    p.tap("Start")
    assert p.toast("Challenge started")


@rg(16, "Two foods can be compared", "Medium", ["Food guide", "Tick Idli and Sambar", "Compare 2"], "'Comparing per serving'")
def test_compare(demo, driver):
    p = FoodGuidePage(driver).open()
    p.search("idli")
    p.by_desc("Compare Idli").click()
    p.search("sambar")
    p.by_desc("Compare Sambar").click()
    p.hide_keyboard().tap("Compare 2")
    ok = p.wait_text("Comparing per serving")
    p.by_desc("Close").click()
    assert ok


@rg(17, "Analytics range can change", "Medium", ["Analytics", "30 days"], "Charts reload")
def test_analytics_range(demo, driver):
    p = SimplePage(driver, "analytics", "Analytics").open("Meals per day")
    p.scroll_top()
    p.radio("30 days")
    assert p.has("Meals per day", timeout=20) and p.app_running()


@rg(18, "Nutrients range can change", "Low", ["Nutrients", "30 days"], "Dietary diversity still shown")
def test_nutrients_range(demo, driver):
    p = SimplePage(driver, "nutrients", "Nutrients").open("Dietary diversity")
    p.scroll_top()
    p.radio("30 days")
    assert p.has("Dietary diversity", timeout=20)


@rg(19, "Digital Gut Twin explains what stands out", "Medium", ["Open Digital Gut Twin"], "'What stands out'")
def test_twin(demo, driver):
    p = SimplePage(driver, "gut-twin", "Digital Gut Twin").open("Data completeness")
    assert p.has("What stands out")


@rg(20, "Model card lists the model scores", "Medium", ["Open Model card"], "'ROC-AUC' and the confusion matrix")
def test_model_card(demo, driver):
    p = SimplePage(driver, "model-card", "Model card").open("Feature importance")
    assert p.has("ROC-AUC") and p.has("Confusion matrix", contains=True)


@rg(21, "A past meal can be logged again", "Medium", ["Meals", "Again"], "'Log the same meal again'")
def test_again(demo, driver):
    p = MealsPage(driver).open()
    p.tap("Again")
    ok = p.wait_text("Log the same meal again")
    p.by_desc("Close").click()
    assert ok


@rg(22, "Stool chart guide is shown", "Low", ["Open Stool"], "'The seven types'")
def test_stool_guide(demo, driver):
    p = SimplePage(driver, "stool", "Stool").open("Log a bowel movement")
    assert p.has("The seven types")
