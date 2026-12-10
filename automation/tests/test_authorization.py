"""Authorization: private pages need a session, and one user never sees another user's records."""
from __future__ import annotations

import re

import pytest
from selenium.webdriver.common.by import By

from config import settings
from pages.app_pages import APP_ROUTES, AppShell, MealsPage
from pages.base_page import BasePage
from utils import api_client
from utils.api_client import OTHER
from utils.case import case, params

M = "Authorization"

ROUTE_ROWS = [
    {"args": (r,), "title": f"Signed-out visitor is sent from /{r} to sign in", "priority": "Critical" if r in ("app", "app/settings", "app/reports") else "High",
     "pre": "Signed out", "steps": [f"Open /{r}"], "expected": "/login opens and no private content is shown"}
    for r in APP_ROUTES
]


@pytest.mark.parametrize("route", params("AUTHZ", M, ROUTE_ROWS))
def test_protected_route_redirects(guest, route):
    p = BasePage(guest)
    guest.get(settings.url(route))
    assert p.wait_path("login"), f"stayed on {p.path_now}"
    assert not guest.find_elements(By.CSS_SELECTOR, "nav[aria-label='Main']")


@case("AUTHZ-022", M, "Profile set-up needs a session", "High", "Signed out", ["Open /onboarding"], "/login opens")
def test_onboarding_needs_login(guest):
    p = BasePage(guest)
    guest.get(settings.url("onboarding"))
    assert p.wait_path("login")


@pytest.mark.parametrize("route", params("AUTHZ", M, [
    {"args": (r,), "title": f"Signed-in user opening /{r} goes to the overview", "priority": "Medium", "pre": "Signed in", "steps": [f"Open /{r}"], "expected": "/app opens"}
    for r in ("login", "register", "forgot-password")
], start=23))
def test_guest_only_routes(user, route):
    p = BasePage(user)
    user.get(settings.url(route))
    assert p.wait_path("app")


def _absent(page: BasePage, needle: str):
    """Looks only at record rows and activity items, not menus or filter lists that name every type."""
    page.wait_ready()
    # Positive control: the user's own records (or the empty state) must have loaded first,
    # otherwise an empty page would pass for the wrong reason.
    page.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main table tbody tr, main ol li") or "No saved foods yet" in d.find_element(By.TAG_NAME, "main").text)
    items = page.d.find_elements(By.CSS_SELECTOR, "main table tbody tr, main ol li")
    text = " | ".join(i.text for i in items)
    assert needle not in text, f"found another user's data: {needle!r}"


ISOLATION = [
    ("AUTHZ-026", "Meals page shows only the user's own meals", "app/meals", OTHER["food"]),
    ("AUTHZ-027", "Symptoms page shows only the user's own symptoms", "app/symptoms", OTHER["symptom"]),
    ("AUTHZ-028", "Water page shows only the user's own entries", "app/water", f"{OTHER['water_ml']} ml"),
    ("AUTHZ-029", "My foods lists only the user's saved foods", "app/my-foods", OTHER["dish"]),
    ("AUTHZ-030", "Overview activity lists only the user's records", "app", f"severity {OTHER['severity']}/10"),
    ("AUTHZ-031", "Sleep page shows only the user's own sleep", "app/sleep-mood", f"{OTHER['sleep_h']} h"),
]


@pytest.mark.parametrize("cid,title,route,needle", [
    pytest.param(c, t, r, n, id=c, marks=case(c, M, t, "Critical", "Two accounts with different records; signed in as the first", [f"Open /{r}", "Read the page"], "None of the second account's records appear"))
    for c, t, r, n in ISOLATION
])
def test_records_isolated(user, other_account, cid, title, route, needle):
    p = BasePage(user).open(route)
    _absent(p, needle)


@case("AUTHZ-032", M, "Stool page shows only the user's own records", "Critical", "Two accounts; signed in as the first", ["Open /app/stool"], "The second account's type 7 record is not listed")
def test_stool_isolated(user, other_account):
    p = BasePage(user).open("app/stool")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main table tbody tr"))
    rows = [r.text for r in user.find_elements(By.CSS_SELECTOR, "main table tbody tr")]
    assert not any(re.search(r"\bType 7\b", r) for r in rows)


@case("AUTHZ-033", M, "Food guide search does not find another user's saved food", "Critical", "Two accounts; signed in as the first", ["Open /app/food-guide", "Search for the other account's saved food"], "No result")
def test_guide_isolated(user, other_account):
    p = BasePage(user).open("app/food-guide")
    p.type(p.by_label("Search foods"), OTHER["dish"])
    assert p.has_text("No foods match")
    p.type(p.by_label("Search foods"), "idli")
    assert p.has_text("Idli")


@case("AUTHZ-034", M, "Meal food search does not offer another user's saved food", "Critical", "Two accounts; signed in as the first", ["Open Log a meal", "Search for the other account's saved food"], "Not offered")
def test_picker_isolated(user, other_account):
    p = MealsPage(user).open()
    p.open_add()
    assert OTHER["dish"] not in " ".join(p.search_results("Zz other"))
    assert "Idli" in p.search_results("idli")


@case("AUTHZ-035", M, "New account must finish set-up before the dashboard", "High", "An account that has not finished set-up", ["Sign in", "Open /app"], "/onboarding opens instead")
def test_onboarding_gate(guest, api_ready):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")
    acc = api_client.create_account("gate", onboarded=False)
    try:
        p = BasePage(guest)
        guest.get(settings.url("login"))
        from pages.auth_pages import LoginPage
        LoginPage(guest).wait_ready().login(acc.email, acc.password)
        assert p.wait_path("onboarding")
        guest.get(settings.url("app/meals"))
        assert p.wait_path("onboarding")
    finally:
        api_client.delete_account(acc)


@case("AUTHZ-036", M, "Access token is not kept in browser storage", "Critical", "Signed in", ["Sign in", "Read localStorage and sessionStorage"], "No token-like value is stored")
def test_no_token_in_storage(user):
    BasePage(user).open("app")
    dump = user.execute_script("return JSON.stringify({...localStorage}) + JSON.stringify({...sessionStorage})")
    assert not re.search(r"eyJ[\w-]+\.[\w-]+\.[\w-]+", dump)


@case("AUTHZ-037", M, "Refresh cookie cannot be read by page scripts", "Critical", "Signed in", ["Sign in", "Read document.cookie"], "The session cookie is HttpOnly and not visible")
def test_cookie_httponly(user):
    BasePage(user).open("app")
    assert "gg_refresh" not in user.execute_script("return document.cookie")


@case("AUTHZ-038", M, "Settings shows the signed-in user's own details", "High", "Signed in", ["Open /app/settings"], "The name field holds this account's name")
def test_settings_own_profile(user, account):
    p = BasePage(user).open("app/settings")
    p.wait(settings.API_WAIT).until(lambda d: p.by_label("Name").get_attribute("value"))
    assert p.by_label("Name").get_attribute("value") == account.name


@case("AUTHZ-039", M, "A signed-out visitor never sees the private navigation", "High", "Signed out", ["Open /app/settings", "Wait for the redirect"], "No sidebar or account menu is rendered")
def test_no_private_nav(guest):
    p = BasePage(guest)
    guest.get(settings.url("app/settings"))
    p.wait_path("login")
    assert not guest.find_elements(By.CSS_SELECTOR, "[aria-label='Account menu']")


@case("AUTHZ-040", M, "Overview greets the signed-in user, not someone else", "High", "Two accounts; signed in as the first", ["Open /app"], "The greeting uses this account's first name only")
def test_greeting_own_name(user, account, other_account):
    shell = AppShell(user).open()
    assert shell.heading() == "Hello, " + account.name.split()[0]
