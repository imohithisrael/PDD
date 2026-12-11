"""Dashboard: the Today screen with a demo's 90 days of records."""
from pages.screens import TodayPage
from utils.case import case

M = "Dashboard"


def d(i, title, prio, steps, expected):
    return case(f"TC_DASH_{i:03d}", M, title, prio, "Signed in to a demo with 90 days of records", steps, expected)


def today(driver):
    p = TodayPage(driver).open()
    p.scroll_top()
    return p


@d(1, "Today greets the user", "High", ["Open Today"], "'Hello, …'")
def test_hello(demo, driver):
    assert today(driver).has("Hello,", contains=True)


@d(2, "Demo banner explains the synthetic data", "Medium", ["Open Today"], "'This is your private demo with 90 days of synthetic records…'")
def test_demo_banner(demo, driver):
    assert today(driver).has("private demo with 90 days", contains=True)


@d(3, "Quick log buttons are shown", "High", ["Open Today"], "Log a meal, Symptom, Sleep, Mood and stress")
def test_quick_buttons(demo, driver):
    p = today(driver)
    assert all(p.has(x) for x in ("Log a meal", "Symptom", "Sleep", "Mood and stress"))


@d(4, "Gut score card is shown", "Critical", ["Scroll to the score"], "'Gut score (experimental wellness indicator)'")
def test_score_card(demo, driver):
    assert today(driver).has("Gut score (experimental wellness indicator)")


@d(5, "Gut score has a number out of 100", "High", ["Read the score"], "'/ 100, <category>'")
def test_score_value(demo, driver):
    assert today(driver).has("/ 100", contains=True)


@d(6, "Score can be recalculated", "High", ["Tap Recalculate"], "'Gut score updated: N'")
def test_recalc(demo, driver):
    p = today(driver)
    p.tap("Recalculate")
    assert p.toast("Gut score updated", timeout=40)


@d(7, "Score explains it is not clinical", "Medium", ["Read under the score"], "'It is not a clinical score.'")
def test_not_clinical(demo, driver):
    assert today(driver).has("It is not a clinical score.", contains=True)


@d(8, "'How it is calculated' opens the model card", "Medium", ["Tap 'How it is calculated'"], "Model card")
def test_how(demo, driver):
    p = today(driver)
    p.tap("How it is calculated")
    ok = p.wait_text("Feature importance")
    p.back()
    assert ok


@d(9, "Date range choices", "Medium", ["Find the range picker"], "7, 14, 30 and 90 days")
def test_ranges(demo, driver):
    p = today(driver)
    assert all(p.has(f"{n} days") for n in (7, 14, 30, 90))


@d(10, "Changing the range updates the counts", "High", ["Tap 30 days"], "'Meals, last 30 days'")
def test_range_30(demo, driver):
    p = today(driver)
    p.radio("30 days")
    ok = p.has("Meals, last 30 days", contains=True, timeout=20)
    p.radio("7 days")
    assert ok


@d(11, "Meal count card", "High", ["Read the cards"], "'Meals, last 7 days'")
def test_meals_card(demo, driver):
    assert today(driver).has("Meals, last 7 days", contains=True)


@d(12, "Symptom count card", "Medium", ["Read the cards"], "'Symptoms, last 7 days'")
def test_symptoms_card(demo, driver):
    assert today(driver).has("Symptoms, last 7 days", contains=True)


@d(13, "Water and sleep cards", "Medium", ["Read the cards"], "'Water today' and 'Average sleep'")
def test_water_sleep(demo, driver):
    p = today(driver)
    assert p.has("Water today") and p.has("Average sleep")


@d(14, "Plant variety card", "Low", ["Read the cards"], "'Plants this week'")
def test_plants(demo, driver):
    assert today(driver).has("Plants this week")


@d(15, "Symptoms and sleep chart", "Medium", ["Scroll to the chart"], "'Symptoms and sleep, last 7 days'")
def test_chart(demo, driver):
    assert today(driver).has("Symptoms and sleep, last", contains=True)


@d(16, "Logging calendar", "Medium", ["Scroll down"], "'Logging calendar' with days counted")
def test_calendar(demo, driver):
    p = today(driver)
    assert p.has("Logging calendar") and p.has("days with records", contains=True)


@d(17, "Recent activity list", "High", ["Scroll down"], "'Recent activity'")
def test_activity(demo, driver):
    assert today(driver).has("Recent activity")


@d(18, "Recently eaten foods", "Medium", ["Scroll down"], "'Recently eaten'")
def test_recent_foods(demo, driver):
    assert today(driver).has("Recently eaten")


@d(19, "'Log a meal' opens the meal form from Today", "High", ["Tap 'Log a meal'"], "Meal form sheet")
def test_log_meal(demo, driver):
    p = today(driver)
    p.tap("Log a meal")
    ok = p.wait_text("What did you eat?")
    p.by_desc("Close").click()
    assert ok


@d(20, "Quick water is on Today", "Medium", ["Look under the buttons"], "Buttons to add 150, 250 and 500 ml")
def test_quick_water(demo, driver):
    p = today(driver)
    assert p.by_desc("Add 250 ml of water")
