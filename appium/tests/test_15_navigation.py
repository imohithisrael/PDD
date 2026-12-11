"""Navigation: the five tabs, every link on them, and the way back."""
import pytest

from data.test_data import TAB_TITLES
from pages.screens import TodayPage
from utils.case import case, params

M = "Navigation"

LINKS = [
    ("Track", "Meals", "Log a meal"), ("Track", "Symptoms", "Log a symptom"), ("Track", "Water", "Add water"),
    ("Track", "Sleep and mood", "Log sleep"), ("Track", "Stool", "Log a bowel movement"), ("Track", "Cravings", "Log a craving"),
    ("Insights", "Analytics", "Meals per day"), ("Insights", "Digital Gut Twin", "Data completeness"), ("Insights", "AI centre", "Digestion comfort"),
    ("Insights", "Food reaction simulator", "Foods in the meal"), ("Insights", "Gut-brain", "Take a break"), ("Insights", "Nutrients", "Dietary diversity"),
    ("Plan", "Meal planner", "Another plan"), ("Plan", "Food guide", "Type of food: "), ("Plan", "Probiotic foods", "Probiotic foods"),
    ("Plan", "Reintroduction challenge", "Start a challenge"), ("Plan", "My foods", "Save a food"),
    ("More", "Reports", "New report"), ("More", "Model card", "Feature importance"), ("More", "Profile and settings", "Save profile"),
    ("More", "About GutGenome", "About GutGenome"), ("More", "Privacy", "Privacy policy"), ("More", "Terms", "Terms and conditions"),
]


@pytest.mark.parametrize("tab,marker", params("NAV", M, [
    {"args": (t, mk), "title": f"{t} tab opens", "priority": "Critical" if t == "Today" else "High", "pre": "Signed in (demo)",
     "steps": [f"Tap the {t} tab"], "expected": f"{t} content, for example '{mk}'"}
    for t, mk in TAB_TITLES.items()]))
def test_tab(demo, driver, tab, marker):
    p = TodayPage(driver).tab(tab)
    assert p.wait_text(marker)


@pytest.mark.parametrize("tab,link,marker", params("NAV", M, [
    {"args": (t, l, mk), "title": f"{t} > {l} opens", "priority": "High" if t != "More" else "Medium", "pre": "Signed in (demo)",
     "steps": [f"Tap the {t} tab", f"Tap '{l}'"], "expected": f"'{l}' screen with '{mk.strip(': ')}'"}
    for t, l, mk in LINKS], start=6))
def test_link(demo, driver, tab, link, marker):
    p = TodayPage(driver).tab(tab)
    p.tap(link)
    contains = marker.endswith(": ")
    assert p.wait_text(marker, contains=contains)
    p.back()


@case("TC_NAV_029", M, "Back returns from a screen to its tab", "High", "Signed in (demo)", ["Track", "Meals", "Press Back"], "Track tab again")
def test_back(demo, driver):
    p = TodayPage(driver).tab("Track")
    p.tap("Meals")
    p.wait_text("Log a meal")
    p.back()
    assert p.wait_text("Quick water")


@case("TC_NAV_030", M, "Header back arrow works", "Medium", "Signed in (demo)", ["Plan", "Food guide", "Tap the back arrow"], "Plan tab again")
def test_header_back(demo, driver):
    p = TodayPage(driver).tab("Plan")
    p.tap("Food guide")
    p.wait_text("Type of food: ", contains=True)
    arrows = driver.find_elements("-android uiautomator", 'new UiSelector().descriptionMatches("(?i)(navigate up|back|go back).*")')
    (arrows[0].click() if arrows else p.back())
    assert p.wait_text("Meal planner")
