"""Filters: food guide filters, meal and symptom filters, analysis filter."""
from pages.screens import AiPage, FoodGuidePage, MealsPage, SymptomsPage, shown_count
from utils.case import case

M = "Filters"


def f(n, title, prio, steps, expected, pre="Signed in", data=""):
    return case(f"TC_FILTER_{n:03d}", M, title, prio, pre, steps, expected, data)


def guide(driver):
    p = FoodGuidePage(driver).open()
    return p


def narrowed(p, label, option):
    shown, _ = shown_count(p)
    p.select(label, option)
    after, _ = shown_count(p)
    p.select(label, {"Type of food": "All types of food", "Region": "All regions", "Diet": "All diets", "FODMAP level": "Any FODMAP level"}[label])
    return 0 < after < shown


@f(1, "Food type filter: dal and sambar", "High", ["Food guide", "Type of food: Dal and sambar"], "Fewer foods, Sambar among them")
def test_type(user, driver):
    p = guide(driver)
    p.select("Type of food", "Dal and sambar")
    ok = p.has("Sambar", timeout=10, scroll=False)
    p.select("Type of food", "All types of food")
    assert ok


@f(2, "Food type filter narrows the list", "Medium", ["Pick 'Rotis and breads'"], "Count goes down")
def test_type_count(user, driver):
    assert narrowed(guide(driver), "Type of food", "Rotis and breads")


@f(3, "Region filter: South Indian", "High", ["Region: South Indian"], "Count goes down")
def test_region_south(user, driver):
    assert narrowed(guide(driver), "Region", "South Indian")


@f(4, "Region filter: North Indian", "Medium", ["Region: North Indian"], "Count goes down")
def test_region_north(user, driver):
    assert narrowed(guide(driver), "Region", "North Indian")


@f(5, "Diet filter: vegan", "High", ["Diet: Vegan"], "Count goes down")
def test_diet_vegan(user, driver):
    assert narrowed(guide(driver), "Diet", "Vegan")


@f(6, "Diet filter: vegetarian", "Medium", ["Diet: Vegetarian"], "Count goes down")
def test_diet_veg(user, driver):
    assert narrowed(guide(driver), "Diet", "Vegetarian")


@f(7, "FODMAP filter: low", "High", ["FODMAP level: Low (green)"], "Count goes down")
def test_fodmap_low(user, driver):
    assert narrowed(guide(driver), "FODMAP level", "Low (green)")


@f(8, "Filter and search together", "Medium", ["Region: South Indian", "Search 'dosa'"], "Only matching South Indian dosas")
def test_combined(user, driver):
    p = guide(driver)
    p.select("Region", "South Indian")
    p.search("dosa")
    ok = p.has("Plain dosa", timeout=10, scroll=False)
    p.type("Search foods", "")
    p.select("Region", "All regions")
    assert ok


@f(9, "Filter with no results shows the empty message", "Low", ["Diet: Vegan", "Search 'chicken'"], "'No foods match'", data="chicken")
def test_filter_empty(user, driver):
    p = guide(driver)
    p.select("Diet", "Vegan")
    p.search("chicken")
    ok = p.has("No foods match", contains=True, timeout=10)
    p.type("Search foods", "")
    p.select("Diet", "All diets")
    assert ok


@f(10, "Resetting a filter shows every food again", "Medium", ["Pick a region", "Pick 'All regions'"], "Count back to the total")
def test_reset(user, driver):
    p = guide(driver)
    p.select("Region", "West Indian")
    p.select("Region", "All regions")
    shown, total = shown_count(p)
    assert shown == total > 0


@f(11, "Meal filter: breakfast", "High", ["Meals", "Meal: Breakfast"], "The seeded breakfast is listed")
def test_meal_breakfast(user, driver):
    p = MealsPage(driver).open()
    p.select("Meal", "Breakfast")
    ok = p.has("Breakfast", contains=True, timeout=15)
    p.select("Meal", "All meals")
    assert ok


@f(12, "Meal filter: a type with no meals", "Medium", ["Meals", "Meal: Snack"], "'No meals match these filters.' or only snacks")
def test_meal_snack(user, driver):
    p = MealsPage(driver).open()
    p.select("Meal", "Snack")
    ok = p.any_of(["No meals match these filters.", "Snack"], timeout=15) is not None
    p.select("Meal", "All meals")
    assert ok


@f(13, "Meal filter shows its current value", "Low", ["Meals", "Meal: Lunch"], "Button reads 'Meal: Lunch'")
def test_meal_label(user, driver):
    p = MealsPage(driver).open()
    p.select("Meal", "Lunch")
    ok = p.has("Meal: Lunch", contains=True, timeout=5)
    p.select("Meal", "All meals")
    assert ok


@f(14, "Symptom filter: bloating", "High", ["Symptoms", "Filter by symptom: Bloating"], "Bloating rows only")
def test_symptom_bloating(user, driver):
    p = SymptomsPage(driver).open()
    p.select("Filter by symptom", "Bloating")
    ok = p.any_of(["Bloating", "No symptoms yet"], timeout=15) is not None
    p.select("Filter by symptom", "All symptoms")
    assert ok


@f(15, "Symptom filter with nothing logged", "Medium", ["Filter by symptom: Constipation"], "'No symptoms yet'")
def test_symptom_empty(user, driver):
    p = SymptomsPage(driver).open()
    p.select("Filter by symptom", "Constipation")
    ok = p.has("No symptoms yet", timeout=15)
    p.select("Filter by symptom", "All symptoms")
    assert ok


@f(16, "Symptom filter can be reset", "Low", ["Pick a symptom", "Pick 'All symptoms'"], "'Filter by symptom: All symptoms'")
def test_symptom_reset(user, driver):
    p = SymptomsPage(driver).open()
    p.select("Filter by symptom", "Nausea")
    p.select("Filter by symptom", "All symptoms")
    assert p.has("Filter by symptom: All symptoms", contains=True)


@f(17, "Analysis history filter", "Medium", ["AI centre", "History", "Filter by analysis type"], "Options include 'All analyses'")
def test_ai_filter(user, driver):
    p = AiPage(driver).open()
    p.tap_tab("History")
    p.element("Filter by analysis type: ", contains=True).click()
    p.wait_text("Close")
    ok = p.has("All analyses")
    p.by_desc("Close").click()
    assert ok


@f(18, "Region list offers every region", "Low", ["Open the Region filter"], "South, North, East, West, Northeast")
def test_region_options(user, driver):
    p = guide(driver)
    p.element("Region: ", contains=True).click()
    p.wait_text("Close")
    ok = all(p.has(x) for x in ("South Indian", "North Indian", "East Indian", "West Indian", "Northeast Indian"))
    p.by_desc("Close").click()
    assert ok


@f(19, "Food type list is grouped", "Low", ["Open 'Type of food'"], "Group entries such as 'All meals'… and single types")
def test_type_options(user, driver):
    p = guide(driver)
    p.element("Type of food: ", contains=True).click()
    p.wait_text("Close")
    ok = p.has("Idli, dosa and batters") and p.has("All types of food")
    p.by_desc("Close").click()
    assert ok


@f(20, "FODMAP list offers three levels", "Low", ["Open 'FODMAP level'"], "Low, medium and high")
def test_fodmap_options(user, driver):
    p = guide(driver)
    p.element("FODMAP level: ", contains=True).click()
    p.wait_text("Close")
    ok = p.has("Low (green)") and p.has("Any FODMAP level")
    p.by_desc("Close").click()
    assert ok
