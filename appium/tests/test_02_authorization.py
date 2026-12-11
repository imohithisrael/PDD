"""Authorization: private screens are closed to signed-out visitors, and one account never sees another's records."""
import pytest

from conftest import new_account
from data.test_data import SCREENS
from pages.screens import MealsPage, MorePage, MyFoodsPage, SymptomsPage, WaterPage
from utils.api_client import iso
from utils.case import case, params

M = "Authorization"
ROUTES = [(r, t) for r, (t, _) in SCREENS.items()] + [("onboarding", "Set up your profile")]


@pytest.mark.parametrize("route,title", params("AUTHZ", M, [
    {"args": (r, t), "title": f"Signed-out visitor cannot open {t}", "priority": "Critical" if r in ("meals", "settings", "reports", "ai") else "High",
     "pre": "Signed out", "steps": [f"Open gutgenome://{r}"], "expected": "Sent to the welcome screen", "data": f"gutgenome://{r}"}
    for r, t in ROUTES]))
def test_private_screen_closed(signed_out, route, title):
    signed_out.deep_link(route)
    assert signed_out.wait_text("Try the demo", timeout=15)
    assert not signed_out.has("Log a meal", timeout=0, scroll=False)


@pytest.fixture(scope="module")
def other(api_up):
    """A second account with records only it has."""
    acc = new_account()
    for path, body in [
        ("/meals", {"mealCategory": "dinner", "mealTime": iso(4), "foodItems": [{"foodId": "kiwi", "quantity": 1}]}),
        ("/symptoms", {"symptomType": "nausea", "severity": 9, "date": iso(3)}),
        ("/hydration", {"quantity": 1234, "unit": "ml", "recordedAt": iso(2)}),
        ("/my-foods", {"name": "Zz other user dish", "category": "snack", "diet": "vegan", "serving": "1 bowl", "servingG": 150, "nutrition": {"kcal": 100}}),
    ]:
        acc.api.call("POST", path, json=body)
    return acc


N = len(ROUTES)


@case(f"TC_AUTHZ_{N + 1:03d}", M, "Meals list shows only my meals", "Critical", "Two accounts with different meals", ["Sign in as account A", "Open Meals"],
      "Account B's Kiwi meal is not listed")
def test_isolated_meals(user, other, driver):
    p = MealsPage(driver).open()
    assert p.has("Idli", contains=True, timeout=10) and not p.has("Kiwi", timeout=1, contains=True)


@case(f"TC_AUTHZ_{N + 2:03d}", M, "Symptoms list shows only my symptoms", "Critical", "Two accounts", ["Sign in as A", "Open Symptoms"], "B's nausea is not listed")
def test_isolated_symptoms(user, other, driver):
    p = SymptomsPage(driver).open()
    assert p.has("Bloating", contains=True, timeout=10) and not p.has("Nausea", timeout=1, contains=True)


@case(f"TC_AUTHZ_{N + 3:03d}", M, "Water history shows only my entries", "High", "Two accounts", ["Sign in as A", "Open Water"], "B's 1234 ml entry is not listed")
def test_isolated_water(user, other, driver):
    p = WaterPage(driver).open()
    assert not p.has("1234", timeout=2, contains=True) and not p.has("1,234", timeout=0, contains=True)


@case(f"TC_AUTHZ_{N + 4:03d}", M, "Saved foods are private", "High", "Two accounts", ["Sign in as A", "Open My foods"], "B's saved dish is not listed")
def test_isolated_my_foods(user, other, driver):
    p = MyFoodsPage(driver).open()
    assert not p.has("Zz other user dish", timeout=3)


@case(f"TC_AUTHZ_{N + 5:03d}", M, "Account screen shows my email, not another account's", "High", "Two accounts", ["Sign in as A", "Open More"], "A's email only")
def test_isolated_identity(user, other, driver):
    p = MorePage(driver).open()
    assert p.has(user.email) and not p.has(other.email, timeout=1)
