"""The demo account, the food pictures and the installable app, added after the first full run.

Each demo case starts its own private sandbox through the real button and ends it again before the
test finishes, so the live database is left as it was."""
from __future__ import annotations

import time

import pytest
import requests
from selenium.webdriver.common.by import By

from config import settings
from pages.app_pages import MealsPage, MyFoodsPage
from pages.base_page import BasePage
from utils.browser import refresh_cookie
from utils.case import case

PIC = "img[src*='food-art/']"


def need_api():
    if not settings.API_BASE:
        pytest.skip("API_URL is not set, so the demo cannot start")


def start_demo(d, where: str = "") -> BasePage:
    """Presses 'Try the demo' and waits for the overview."""
    need_api()
    p = BasePage(d).open(where)
    p.click(p.button("Try the demo"))
    assert p.wait_path("app", timeout=settings.API_WAIT * 3)
    p.visible(By.XPATH, "//*[@role='note' and @aria-label='Demo account']", timeout=settings.API_WAIT)
    return p


def end_demo(d) -> None:
    """Ends the sandbox through the API, using the browser's own session cookie."""
    c = refresh_cookie(d)
    if not c:
        return
    s = requests.Session()
    r = s.post(settings.API_BASE + "/auth/refresh", cookies={"gg_refresh": c["value"]}, headers={"User-Agent": d.execute_script("return navigator.userAgent")}, timeout=60)
    token = r.json().get("data", {}).get("accessToken") if r.ok else None
    if token:
        s.delete(settings.API_BASE + "/users/account", headers={"Authorization": f"Bearer {token}"}, json={}, timeout=60)
    d._gg_user = None


def loaded_pictures(d, scope: str = "main") -> list[dict]:
    return d.execute_script(
        f"return [...document.querySelectorAll(\"{scope} {PIC}\")].filter(i => i.offsetParent !== null).map(i => ({{src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0, alt: i.getAttribute('alt')}}))")


def wait_pictures(p: BasePage, scope: str = "main", minimum: int = 1) -> list[dict]:
    """Scrolls through the page so lazy pictures load, then returns them once they have."""
    # Pictures load lazily as they come near the screen, so walk down the page one screen at a time.
    height = p.d.execute_script("return document.body.scrollHeight")
    for y in range(0, height + 1, 600):
        p.d.execute_script("window.scrollTo(0, arguments[0])", y)
        time.sleep(0.08)
    p.wait(settings.API_WAIT).until(lambda d: len(loaded_pictures(d, scope)) >= minimum and all(x["ok"] for x in loaded_pictures(d, scope)))
    return loaded_pictures(p.d, scope)


# ---------------------------------------------------------------- demo

@case("AUTH-041", "Authentication", "'Try the demo' on the home page opens a private demo", "High", "Signed out",
      ["Open the home page", "Press 'Try the demo'"], "The overview opens with the demo notice and synthetic data")
def test_demo_from_home(guest):
    p = start_demo(guest)
    try:
        assert p.has_text("private demo") and p.has_text("synthetic")
        assert p.has_text("Synthetic demo account")
    finally:
        end_demo(guest)


@case("AUTH-042", "Authentication", "'Try the demo' is offered on the sign-in page", "Medium", "Signed out",
      ["Open /login", "Press 'Try the demo'"], "The overview opens without any email or password")
def test_demo_from_login(guest):
    p = start_demo(guest, "login")
    try:
        assert p.path_now.rstrip("/").endswith("/app")
    finally:
        end_demo(guest)


@case("REG-051", "Regression", "The demo comes with about three months of records", "High", "Demo started",
      ["Start the demo", "Read the logging calendar and the gut score"], "90 days with records and a gut score are shown")
def test_demo_has_history(guest):
    p = start_demo(guest)
    try:
        p.wait(settings.API_WAIT).until(lambda d: "days with records" in d.find_element(By.TAG_NAME, "main").text)
        text = p.text()
        days = int(text.split(" days with records")[0].split()[-1])
        assert days >= 85
        assert p.has_text("Gut score")
    finally:
        end_demo(guest)


@case("REG-052", "Regression", "A demo visitor can end the demo from settings", "Medium", "Demo started",
      ["Open Profile and settings", "Press 'End the demo now'", "Confirm"], "The home page opens and the session is gone")
def test_demo_end_from_settings(guest):
    p = start_demo(guest)
    p.open("app/settings")
    p.click(p.button("End the demo now"))
    dialog = p.dialog()
    p.click(dialog.find_element(By.XPATH, ".//button[normalize-space(.)='End the demo']"))
    p.wait(settings.API_WAIT).until(lambda d: "/app" not in BasePage(d).path_now)
    guest.get(settings.url("app"))
    assert BasePage(guest).wait_path("login", timeout=settings.API_WAIT)


@case("SES-021", "Session Management", "'Sign out everywhere' ends the session", "High", "Signed in with a fresh account",
      ["Open Profile and settings", "Press 'Sign out everywhere'", "Confirm", "Open /app again"], "The sign-in page opens")
def test_sign_out_everywhere(fresh_user):
    d, _acc = fresh_user
    p = BasePage(d).open("app/settings")
    p.click(p.button("Sign out everywhere"))
    dialog = p.dialog()
    p.click(dialog.find_element(By.XPATH, ".//button[normalize-space(.)='Sign out everywhere']"))
    assert p.wait_path("login", timeout=settings.API_WAIT)
    d.get(settings.url("app"))
    assert BasePage(d).wait_path("login", timeout=settings.API_WAIT)


# ---------------------------------------------------------------- pictures

@case("UI-051", "UI Validation", "Every food card in the food guide has a picture", "High", "Signed in",
      ["Open the food guide"], "One loaded picture per card")
def test_guide_cards_pictures(user):
    p = BasePage(user).open("app/food-guide")
    p.visible(By.CSS_SELECTOR, "main [data-food-id]", timeout=settings.API_WAIT)
    cards = len(user.find_elements(By.CSS_SELECTOR, "main li[data-food-id]"))
    pics = wait_pictures(p, "main li[data-food-id]", minimum=cards)
    assert cards >= 20 and len(pics) == cards


@case("UI-052", "UI Validation", "The table view also shows pictures and the choice is remembered", "Low", "Signed in",
      ["Open the food guide", "Press 'Table'", "Reload"], "Rows have pictures and the table is still shown")
def test_guide_table_pictures(user):
    p = BasePage(user).open("app/food-guide")
    p.click(p.button("Table"))
    p.visible(By.CSS_SELECTOR, "main tr[data-food-id]")
    user.refresh()
    p.visible(By.CSS_SELECTOR, "main tr[data-food-id]", timeout=settings.API_WAIT)
    assert wait_pictures(p, "main tr[data-food-id]", minimum=20)
    p.click(p.button("Cards"))  # leave the default for later tests


@case("UI-053", "UI Validation", "Food suggestions in the meal form show pictures", "Medium", "Signed in",
      ["Open Log a meal", "Type 'idli'"], "Each suggestion has a loaded picture")
def test_picker_pictures(user):
    m = MealsPage(user).open()
    m.open_add()
    m.type(m.by_label("Search foods"), "idli")
    m.visible(By.CSS_SELECTOR, "[role='listbox'] [role='option']")
    pics = wait_pictures(m, "[role='listbox']", minimum=2)
    assert any("idli.svg" in x["src"] for x in pics)


@case("A11Y-021", "Accessibility", "Food pictures are decorative, with the food name in text", "Medium", "Signed in",
      ["Open the food guide", "Inspect the pictures"], "Every picture has an empty alt and its card names the food")
def test_pictures_alt(user):
    p = BasePage(user).open("app/food-guide")
    p.visible(By.CSS_SELECTOR, "main li[data-food-id]", timeout=settings.API_WAIT)
    pics = loaded_pictures(user, "main li[data-food-id]")
    assert pics and all(x["alt"] == "" for x in pics)
    names = user.execute_script("return [...document.querySelectorAll('main li[data-food-id] p.font-medium')].map(e => e.textContent.trim())")
    assert all(names)


@case("RESP-021", "Responsive Design", "The food pictures on the home page fit a phone screen", "Low", "Signed out, 360 px wide",
      ["Open the home page on a phone-sized window"], "No sideways scrolling and the pictures fit their grid")
def test_home_pictures_phone(guest):
    guest.set_window_size(360, 780)
    p = BasePage(guest).open("")
    pics = wait_pictures(p, "section[aria-labelledby='foods-heading']", minimum=8)
    widths = guest.execute_script("return [...document.querySelectorAll(\"section[aria-labelledby='foods-heading'] li\")].filter(l => l.offsetParent).map(l => l.getBoundingClientRect().right)")
    assert len(pics) >= 8 and max(widths) <= 360 and p.no_horizontal_scroll()


@case("REG-053", "Regression", "The home page shows the food showcase on desktop", "Low", "Signed out",
      ["Open the home page"], "Sixteen loaded food pictures under 'Built around the food you actually eat'")
def test_home_showcase(guest):
    p = BasePage(guest).open("")
    assert p.has_text("Built around the food you actually eat")
    assert len(wait_pictures(p, "section[aria-labelledby='foods-heading']", minimum=16)) == 16


@case("CRUD-051", "CRUD Operations", "A saved food gets the picture for its type", "Low", "Signed in",
      ["Open My foods"], "Each saved food row shows a picture for its category")
def test_my_food_picture(user, account):
    name = f"Picture dish {int(time.time() * 1000) % 10**8}"
    account.call("POST", "/my-foods", json={"name": name, "category": "sweet", "diet": "vegetarian", "serving": "1 piece", "servingG": 40, "nutrition": {"kcal": 150}})
    m = MyFoodsPage(user).open()
    m.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main table tbody tr") or "No saved foods yet" in d.find_element(By.TAG_NAME, "main").text)
    rows = user.find_elements(By.CSS_SELECTOR, "main table tbody tr")
    assert rows
    pics = wait_pictures(m, "main table tbody", minimum=len(rows))
    assert all("/food-art/category/" in x["src"] for x in pics)


@case("ERR-021", "Error Handling", "A picture that fails to load falls back to a plain plate", "Low", "Signed in",
      ["Open the food guide", "Break the first picture's address"], "The plain plate picture is shown instead, once")
def test_picture_fallback(user):
    p = BasePage(user).open("app/food-guide")
    p.visible(By.CSS_SELECTOR, "main li[data-food-id] " + PIC, timeout=settings.API_WAIT)
    user.execute_script("document.querySelector(\"main li[data-food-id] img\").src = document.querySelector(\"main li[data-food-id] img\").src.replace(/[^/]+\\.svg$/, 'no-such-food.svg')")
    p.wait(settings.API_WAIT).until(lambda d: d.execute_script("const i = document.querySelector('main li[data-food-id] img'); return i.src.endsWith('category/other.svg') && i.naturalWidth > 0"))


@case("PERF-021", "Performance Smoke Tests", "Every food in the catalogue has a small picture on the site", "Medium", "Signed in through the API",
      ["Read the catalogue from the API", "Request each food's picture from the site"], "All pictures return 200 as SVG, each under 15 KB")
def test_all_pictures_served(account):
    r = account.call("GET", "/foods?limit=1000")
    foods = r.json()["data"]
    assert len(foods) >= 350
    s = requests.Session()
    bad, big = [], []
    for f in foods:
        if f.get("custom"):
            continue
        res = s.get(settings.url(f"food-art/{f['id']}.svg"), timeout=30)
        if res.status_code != 200 or "svg" not in res.headers.get("content-type", ""):
            bad.append(f["id"])
        elif len(res.content) > 15 * 1024:
            big.append((f["id"], len(res.content)))
    assert not bad and not big, (bad[:10], big[:10])


# ---------------------------------------------------------------- installable app

@case("REG-054", "Regression", "The site can be installed as an app on phones and laptops", "High", "Signed out",
      ["Open the home page", "Ask Chrome whether the page can be installed"], "A valid manifest with icons and no installability errors")
def test_installable(guest):
    p = BasePage(guest).open("")
    p.wait(settings.API_WAIT).until(lambda d: d.execute_script("return navigator.serviceWorker && navigator.serviceWorker.controller !== undefined"))
    manifest = guest.execute_cdp_cmd("Page.getAppManifest", {})
    assert manifest.get("url", "").endswith("manifest.webmanifest") and not manifest.get("errors")
    p.wait(settings.API_WAIT).until(lambda d: d.execute_cdp_cmd("Page.getInstallabilityErrors", {}).get("installabilityErrors") == [])
    data = requests.get(settings.url("manifest.webmanifest"), timeout=30).json()
    assert data["display"] == "standalone" and {"192x192", "512x512"} <= {i["sizes"] for i in data["icons"]}


@case("ERR-022", "Error Handling", "After one visit the app itself opens without a connection", "Medium", "Signed out, site visited once",
      ["Open the home page and wait for the service worker", "Go offline", "Open the home page again"], "The page loads from the saved copy instead of the browser's offline error")
def test_offline_shell(guest):
    from utils.browser import set_offline
    p = BasePage(guest).open("")
    p.wait(settings.API_WAIT).until(lambda d: d.execute_script("return navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))") is True)
    guest.refresh()  # the worker now controls the page and saves the shell
    p.wait(settings.API_WAIT).until(lambda d: d.execute_script("return !!navigator.serviceWorker.controller"))
    try:
        set_offline(guest, True)
        guest.get(settings.url(""))
        p.wait(settings.API_WAIT).until(lambda d: "GutGenome" in d.title and d.find_elements(By.CSS_SELECTOR, "#root *"))
    finally:
        set_offline(guest, False)
