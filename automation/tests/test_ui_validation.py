"""UI validation: pages show the right content, widgets behave, and the look settings stick."""
from __future__ import annotations

import re

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from config import settings
from pages.app_pages import APP_ROUTES, AppShell, FoodGuidePage
from pages.base_page import BasePage
from utils.case import case, params

M = "UI Validation"


@pytest.mark.parametrize("route,heading", params("UI", M, [
    {"args": (r, h), "title": f"/{r} loads directly with one main heading", "priority": "High", "pre": "Signed in",
     "steps": [f"Type /{r} in the address bar"], "expected": f"Exactly one h1{': ' + repr(h) if h else ''} and no error message"}
    for r, h in APP_ROUTES.items()
]))
def test_app_page_heading(user, route, heading):
    BasePage(user).open(route)
    h1s = [h.text.strip() for h in user.find_elements(By.TAG_NAME, "h1") if h.is_displayed()]
    assert len(h1s) == 1, h1s
    assert h1s[0] == heading if heading else h1s[0].startswith("Hello, ")
    assert not user.find_elements(By.XPATH, "//main//*[contains(., 'Could not load') or contains(., 'Something went wrong')][not(*)]")


@case("UI-022", M, "Overview shows the summary numbers", "High", "Signed in with records", ["Open /app"], "Gut score, water today, average sleep and plants this week are shown")
def test_overview_stats(user):
    p = AppShell(user).open()
    for label in ("Gut score", "Water today", "Average sleep", "Plants this week"):
        assert p.has_text(label), label


@case("UI-023", M, "Logging calendar shows logged days", "Medium", "Signed in with records today", ["Open /app", "Find the logging calendar"], "The calendar, its legend and at least one active day are shown")
def test_calendar(user):
    p = AppShell(user).open()
    img = p.visible(By.CSS_SELECTOR, "[role='img'][aria-label^='Logging calendar']", settings.API_WAIT)
    active = int(re.search(r"(\d+) active days", img.get_attribute("aria-label")).group(1))
    assert active >= 1
    assert p.has_text("More kinds logged")


@case("UI-024", M, "Meal rows show foods with FODMAP markers", "Medium", "A logged meal with idli", ["Open /app/meals"], "The idli chip is shown with its FODMAP marker")
def test_meal_chips(user):
    p = BasePage(user).open("app/meals")
    p.wait(settings.API_WAIT).until(lambda d: "Idli" in d.find_element(By.TAG_NAME, "main").text)
    assert user.find_elements(By.XPATH, "//main//*[contains(., 'estimated FODMAP')]")


@case("UI-025", M, "Meal rows show a meal score", "Medium", "A logged meal", ["Open /app/meals"], "A number from 0 to 100 in the Meal score column")
def test_meal_score_shown(user):
    p = BasePage(user).open("app/meals")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main tbody tr"))
    cells = [c.text for c in user.find_elements(By.CSS_SELECTOR, "main tbody tr td.num")]
    assert any(c.isdigit() and 0 <= int(c) <= 100 for c in cells)


@case("UI-026", M, "Food guide lists the full catalogue", "High", "Signed in", ["Open /app/food-guide"], "At least 350 foods are counted")
def test_guide_count(user):
    p = FoodGuidePage(user).open()
    total = int(re.search(r"of (\d+) foods", p.count_text()).group(1))
    assert total >= 350


@case("UI-027", M, "Food guide filters by type of food", "Medium", "Signed in", ["Open /app/food-guide", "Choose 'All drinks'"], "Only drinks are listed, including soft drinks")
def test_guide_drinks(user):
    p = FoodGuidePage(user).open()
    Select(p.by_label("Type of food")).select_by_value("group:Drinks")
    p.type(p.by_label("Search foods"), "cola")
    assert p.has_text("Cola")
    p.type(p.by_label("Search foods"), "idli")
    assert p.has_text("No foods match")


@case("UI-028", M, "Region filter offers every region", "Low", "Signed in", ["Open /app/food-guide", "Open the Region list"], "Seven regions plus 'All regions'")
def test_guide_regions(user):
    p = FoodGuidePage(user).open()
    opts = [o.text for o in Select(p.by_label("Region")).options]
    assert len(opts) == 8 and "International" in opts and "Northeast Indian" in opts


@case("UI-029", M, "Two foods can be compared side by side", "Medium", "Signed in", ["Tick Idli and Plain dosa"], "A 'Comparing' table shows both foods")
def test_guide_compare(user):
    p = FoodGuidePage(user).open()
    for name in ("Idli", "Plain dosa"):
        p.click(p.by_label(f"Compare {name}"))
    p.visible(By.XPATH, "//h2[normalize-space(.)='Comparing']")
    head = user.find_element(By.XPATH, "//h2[normalize-space(.)='Comparing']/ancestor::section[1]//thead").text
    assert "Idli" in head and "Plain dosa" in head


@case("UI-030", M, "Comparison is limited to three foods", "Low", "Signed in", ["Tick three foods", "Look at the fourth checkbox"], "The fourth checkbox is disabled")
def test_guide_compare_limit(user):
    p = FoodGuidePage(user).open()
    for name in ("Idli", "Plain dosa", "Masala dosa"):
        p.click(p.by_label(f"Compare {name}"))
    assert not p.by_label("Compare Rava dosa").is_enabled()


@case("UI-031", M, "Dark theme can be switched on", "Medium", "Signed in", ["Click the dark theme button in the header"], "The page switches to dark colours")
def test_theme_dark(user):
    p = AppShell(user).open()
    p.click(p.button("Dark theme"))
    assert "dark" in user.find_element(By.TAG_NAME, "html").get_attribute("class")


@case("UI-032", M, "Light theme can be switched back", "Medium", "Signed in, dark theme on", ["Click the light theme button"], "The dark colours are removed")
def test_theme_light(user):
    p = AppShell(user).open()
    p.click(p.button("Dark theme"))
    p.click(p.button("Light theme"))
    assert "dark" not in (user.find_element(By.TAG_NAME, "html").get_attribute("class") or "")


@case("UI-033", M, "Theme choice survives a reload", "Low", "Signed in", ["Choose dark theme", "Reload"], "Still dark, with no flash of the light theme")
def test_theme_persists(user):
    p = AppShell(user).open()
    p.click(p.button("Dark theme"))
    user.refresh()
    assert "dark" in user.find_element(By.TAG_NAME, "html").get_attribute("class")
    p.click(p.button("Light theme"))


@case("UI-034", M, "Medical disclaimer is shown on the home page", "Critical", "Signed out", ["Open the home page"], "The footer says GutGenome does not diagnose, treat or prevent any medical condition")
def test_disclaimer(guest):
    p = BasePage(guest).open("")
    assert p.has_text("It does not diagnose, treat or prevent any medical condition")


@case("UI-035", M, "Home page example day shows meal scores", "Low", "Signed out", ["Open the home page"], "Meal score 80 and Meal score 60 in the example")
def test_landing_example(guest):
    p = BasePage(guest).open("")
    assert p.has_text("Meal score 80") and p.has_text("Meal score 60")


@case("UI-036", M, "Water page offers quick-add amounts", "Medium", "Signed in", ["Open /app/water"], "Buttons for 150, 250 and 500 ml")
def test_water_quick(user):
    p = BasePage(user).open("app/water")
    for ml in (150, 250, 500):
        assert p.button(f"{ml} ml")


@case("UI-037", M, "Stool page explains the seven Bristol types", "Medium", "Signed in", ["Open /app/stool"], "Type 1 to Type 7 are described")
def test_bristol_reference(user):
    p = BasePage(user).open("app/stool")
    p.visible(By.XPATH, "//h2[normalize-space(.)='The seven types']")
    terms = [t.text for t in user.find_elements(By.CSS_SELECTOR, "main dt")]
    assert all(f"Type {i}" in terms for i in range(1, 8))


@case("UI-038", M, "Symptom rows show the symptom and severity", "Medium", "A logged symptom", ["Open /app/symptoms"], "The bloating record is listed with its severity")
def test_symptom_row(user):
    p = BasePage(user).open("app/symptoms")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main tbody tr"))
    assert any("Bloating" in r.text for r in user.find_elements(By.CSS_SELECTOR, "main tbody tr"))


@case("UI-039", M, "Model card shows model metrics", "High", "Signed in", ["Open /app/model-card"], "Accuracy and F1 values are listed for the classifiers")
def test_model_card(user):
    p = BasePage(user).open("app/model-card")
    assert p.has_text("Accuracy", settings.API_WAIT) and p.has_text("F1 (macro)")


@case("UI-040", M, "Reports page offers PDF and CSV", "Medium", "Signed in", ["Open /app/reports"], "Report type list and PDF/CSV choice")
def test_reports_formats(user):
    p = BasePage(user).open("app/reports")
    assert p.button("PDF") and p.button("CSV")
    assert len(Select(p.find(By.ID, "r-type")).options) >= 5


@case("UI-041", M, "Nutrients page shows reference values", "Medium", "Signed in with meals", ["Open /app/nutrients"], "A table with 'Your average' and 'Reference' columns")
def test_nutrients(user):
    p = BasePage(user).open("app/nutrients")
    assert p.has_text("Your average", settings.API_WAIT) and p.has_text("Reference")


@case("UI-042", M, "Meal planner fills every meal of the day", "Medium", "Signed in", ["Open /app/meal-plan"], "Four 'Log this meal' buttons, one per meal")
def test_meal_plan(user):
    p = BasePage(user).open("app/meal-plan")
    p.wait(settings.API_WAIT).until(lambda d: len(d.find_elements(By.XPATH, "//button[normalize-space(.)='Log this meal']")) >= 4)


@case("UI-043", M, "Probiotic page lists fermented foods", "Low", "Signed in", ["Open /app/probiotics"], "Curd is among the suggestions")
def test_probiotics(user):
    p = BasePage(user).open("app/probiotics")
    assert p.has_text("Curd", settings.API_WAIT)


@case("UI-044", M, "Digital Gut Twin shows its sections", "Medium", "Signed in with records", ["Open /app/gut-twin"], "Sections such as 'Data completeness' and 'Meal timing'")
def test_gut_twin(user):
    p = BasePage(user).open("app/gut-twin")
    assert p.has_text("Data completeness", settings.API_WAIT) and p.has_text("Meal timing")


@case("UI-045", M, "Header theme switch has three choices", "Low", "Signed in", ["Look at the theme switch"], "Light, dark and match system")
def test_theme_choices(user):
    AppShell(user).open()
    radios = user.find_elements(By.CSS_SELECTOR, "[role='radiogroup'][aria-label='Theme'] [role='radio']")
    assert [r.get_attribute("aria-label") for r in radios] == ["Light theme", "Dark theme", "Match system theme"]


@case("UI-046", M, "Browser tab title names the page", "Low", "Signed in", ["Open /app/meals"], "Tab title 'Meals | GutGenome'")
def test_tab_title(user):
    p = BasePage(user).open("app/meals")
    p.wait(settings.WAIT).until(lambda d: d.title == "Meals | GutGenome")


@case("UI-047", M, "Unknown public address shows a friendly 404", "Medium", "Signed out", ["Open /no-such-page"], "'This page does not exist' with a link home")
def test_public_404(guest):
    p = BasePage(guest).open("no-such-page")
    assert p.heading() == "This page does not exist"
    assert p.link("Back to home")


@case("UI-048", M, "Unknown in-app address keeps the app layout", "Medium", "Signed in", ["Open /app/no-such-page"], "404 message inside the app with 'Back to overview'")
def test_app_404(user):
    p = BasePage(user).open("app/no-such-page")
    assert p.heading() == "This page does not exist"
    assert p.link("Back to overview")
    assert user.find_elements(By.CSS_SELECTOR, "nav[aria-label='Main']")


@case("UI-049", M, "Notifications button states how many there are", "Low", "Signed in", ["Look at the bell button"], "Its label reads 'Notifications (n)'")
def test_notifications_label(user):
    AppShell(user).open()
    btn = user.find_element(By.CSS_SELECTOR, "button[aria-label^='Notifications (']")
    assert re.fullmatch(r"Notifications \(\d+\)", btn.get_attribute("aria-label"))


@case("UI-050", M, "Account menu shows who is signed in", "Medium", "Signed in", ["Open the account menu"], "The account's name and email are shown")
def test_account_menu(user, account):
    p = AppShell(user).open()
    p.click(p.button("Account menu"))
    assert p.has_text(account.email)
    p.click(p.button("Account menu"))
