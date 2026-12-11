"""Search: the food guide, the meal food picker and the meals list."""
import pytest

from data.test_data import FOODS
from pages.screens import FoodGuidePage, MealsPage, shown_count
from utils.case import case, params

M = "Search"


def guide(driver):
    p = FoodGuidePage(driver).open()
    return p


@pytest.mark.parametrize("query,name", params("SEARCH", M, [
    {"args": (q, n), "title": f"Food guide finds {n}", "priority": "High" if i < 3 else "Medium", "pre": "Signed in",
     "steps": ["Open Food guide", f"Type '{q}'"], "expected": f"{n} is in the results", "data": q}
    for i, (q, n) in enumerate(FOODS)]))
def test_guide_finds(user, driver, query, name):
    p = guide(driver).search(query)
    assert p.has(name, timeout=10, scroll=False)


@case("TC_SEARCH_011", M, "Tamil name search", "Medium", "Signed in", ["Type 'தயிர்'"], "Curd-based foods such as Curd rice", data="தயிர்")
def test_tamil(user, driver):
    p = guide(driver).search("தயிர்")
    assert p.has("Curd rice", timeout=10, scroll=False)


@case("TC_SEARCH_012", M, "Hindi name search", "Medium", "Signed in", ["Type 'पोहा'"], "Poha", data="पोहा")
def test_hindi(user, driver):
    p = guide(driver).search("पोहा")
    assert p.has("Poha", timeout=10, scroll=False)


@case("TC_SEARCH_013", M, "Search narrows the count", "High", "Signed in", ["Note the food count", "Type 'dosa'"], "Fewer foods shown than in total")
def test_narrows(user, driver):
    p = guide(driver)
    shown, total = shown_count(p)
    p.search("dosa")
    after, _ = shown_count(p)
    assert total > 0 and 0 < after < shown


@case("TC_SEARCH_014", M, "No match shows a helpful message", "Medium", "Signed in", ["Type 'zzqqxx'"], "'No foods match. Try another search…'", data="zzqqxx")
def test_no_match(user, driver):
    p = guide(driver).search("zzqqxx")
    assert p.has("No foods match", contains=True, timeout=10)


@case("TC_SEARCH_015", M, "Search ignores letter case", "Low", "Signed in", ["Type 'IDLI'"], "Idli is found", data="IDLI")
def test_case(user, driver):
    p = guide(driver).search("IDLI")
    assert p.has("Idli", timeout=10, scroll=False)


@case("TC_SEARCH_016", M, "Clearing the search shows every food again", "Medium", "Signed in", ["Search 'dosa'", "Empty the box"], "Count back to the total")
def test_clear(user, driver):
    p = guide(driver).search("dosa")
    p.type("Search foods", "")
    p.hide_keyboard()
    shown, total = shown_count(p)
    assert shown == total > 0


@case("TC_SEARCH_017", M, "Meal food picker finds a food", "Critical", "Meal form open", ["Type 'sambar' in the picker"], "'Add Sambar' option", data="sambar")
def test_picker(user, driver):
    p = MealsPage(driver).open().add()
    p.type("Search foods", "sambar")
    assert p.by_desc("Add Sambar", 15)
    p.close_sheet()


@case("TC_SEARCH_018", M, "Meal picker says when nothing matches", "Medium", "Meal form open", ["Type 'qqzzkk'"], "'No food in the catalogue matches' and a one-off option",
      data="qqzzkk")
def test_picker_none(user, driver):
    p = MealsPage(driver).open().add()
    p.type("Search foods", "qqzzkk")
    assert p.has("No food in the catalogue matches", contains=True, timeout=10) and p.has("as a one-off food", contains=True)
    p.close_sheet()


@case("TC_SEARCH_019", M, "Meals list search by food", "High", "Signed in with an Idli meal", ["Meals", "Search 'idli'"], "The Idli meal stays listed", data="idli")
def test_meal_search(user, driver):
    p = MealsPage(driver).open()
    p.type("Search meals by food", "idli").hide_keyboard()
    assert p.has("Idli", contains=True, timeout=15)


@case("TC_SEARCH_020", M, "Meals search with no match", "Medium", "Signed in", ["Meals", "Search 'zzpizzaqq'"], "'No meals match these filters.'", data="zzpizzaqq")
def test_meal_search_none(user, driver):
    p = MealsPage(driver).open()
    p.type("Search meals by food", "zzpizzaqq").hide_keyboard()
    assert p.has("No meals match these filters.", timeout=15)
    p.type("Search meals by food", "")
