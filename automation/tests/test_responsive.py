"""Responsive design: layouts work from small phones to wide desktops."""
from __future__ import annotations

import pytest
from selenium.webdriver.common.by import By

from config import settings
from pages.base_page import BasePage
from utils.case import case, params

M = "Responsive Design"

PHONE, TABLET = (360, 740), (768, 1024)
GUEST = [("", "home page"), ("login", "sign-in page")]
USER = [("app", "overview"), ("app/meals", "meals page"), ("app/food-guide", "food guide")]


@pytest.fixture
def sized(driver):
    """Resets the window after a test that changes it."""
    yield
    driver.set_window_size(*settings.WINDOW)


def rows(pages, size, label, start):
    return params("RESP", M, [
        {"args": (r, size), "title": f"The {n} fits a {label} without sideways scrolling", "priority": "High",
         "steps": [f"Resize to {size[0]}x{size[1]}", f"Open /{r}"], "expected": "No horizontal page scroll"}
        for r, n in pages
    ], start=start)


@pytest.mark.parametrize("route,size", rows(GUEST, PHONE, "360 px phone", 1) + rows(GUEST, TABLET, "768 px tablet", 3))
def test_guest_fits(guest, sized, route, size):
    guest.set_window_size(*size)
    assert BasePage(guest).open(route).no_horizontal_scroll()


@pytest.mark.parametrize("route,size", rows(USER, PHONE, "360 px phone", 5) + rows(USER, TABLET, "768 px tablet", 8))
def test_user_fits(user, sized, route, size):
    user.set_window_size(*size)
    assert BasePage(user).open(route).no_horizontal_scroll()


@case("RESP-011", M, "Desktop shows the sidebar", "High", "Signed in, 1440 px wide", ["Open /app"], "Sidebar visible, menu button hidden")
def test_desktop_sidebar(user, sized):
    user.set_window_size(1440, 900)
    BasePage(user).open("app")
    assert user.find_element(By.CSS_SELECTOR, "aside nav[aria-label='Main']").is_displayed()
    assert not user.find_element(By.CSS_SELECTOR, "button[aria-label='Open menu']").is_displayed()


@case("RESP-012", M, "Tablet hides the sidebar behind a menu button", "High", "Signed in, 768 px wide", ["Open /app"], "Menu button visible, sidebar hidden")
def test_tablet_menu(user, sized):
    user.set_window_size(*TABLET)
    BasePage(user).open("app")
    assert user.find_element(By.CSS_SELECTOR, "button[aria-label='Open menu']").is_displayed()
    assert not user.find_element(By.CSS_SELECTOR, "aside nav[aria-label='Main']").is_displayed()


@case("RESP-013", M, "Public header collapses into a menu on phones", "Medium", "Signed out, 360 px wide", ["Open the home page"], "Header links hidden; an 'Open menu' button is shown")
def test_public_collapse(guest, sized):
    guest.set_window_size(*PHONE)
    BasePage(guest).open("")
    assert guest.find_element(By.CSS_SELECTOR, "header button[aria-label='Open menu']").is_displayed()


@case("RESP-014", M, "Public phone menu opens and navigates", "Medium", "Signed out, 360 px wide", ["Open the menu", "Choose Features"], "The features page opens")
def test_public_menu_nav(guest, sized):
    guest.set_window_size(*PHONE)
    p = BasePage(guest).open("")
    p.click(p.button("Open menu"))
    p.click(p.clickable(By.XPATH, "//nav[@aria-label='Site menu']//a[normalize-space(.)='Features']"))
    assert p.wait_path("features")


@case("RESP-015", M, "Wide tables scroll inside their box on phones", "Medium", "Signed in, 360 px wide", ["Open Meals"], "The table container scrolls sideways, the page does not")
def test_table_scrolls(user, sized):
    user.set_window_size(*PHONE)
    p = BasePage(user).open("app/meals")
    p.wait(settings.API_WAIT).until(lambda d: d.find_elements(By.CSS_SELECTOR, "main table"))
    box = user.find_element(By.XPATH, "//main//table/ancestor::div[contains(@class,'overflow-x-auto')][1]")
    assert user.execute_script("return getComputedStyle(arguments[0]).overflowX", box) == "auto"
    assert p.no_horizontal_scroll()


@case("RESP-016", M, "Forms use the full width on phones", "Medium", "Signed in, 360 px wide", ["Open Log a meal"], "The side panel is at least 90% of the screen width")
def test_drawer_phone(user, sized):
    user.set_window_size(*PHONE)
    p = BasePage(user).open("app/meals")
    p.click(p.button("Log a meal"))
    width = p.dialog().size["width"]
    assert width >= 0.9 * user.execute_script("return window.innerWidth")


@case("RESP-017", M, "Sign-in works on a phone held sideways", "Medium", "Test account, 844x390", ["Rotate to landscape", "Sign in"], "Signed in")
def test_landscape_login(guest, account, sized):
    guest.set_window_size(844, 390)
    from pages.auth_pages import LoginPage
    p = LoginPage(guest).open()
    p.login(account.email, account.password)
    assert p.wait_path("app")


@case("RESP-018", M, "Overview numbers stack on phones", "Low", "Signed in, 360 px wide", ["Open the overview"], "The summary numbers fit within the screen")
def test_stats_stack(user, sized):
    user.set_window_size(*PHONE)
    p = BasePage(user).open("app")
    p.has_text("Water today", settings.API_WAIT)
    right = user.execute_script("return Math.max(...[...document.querySelectorAll('main dl, main [class*=grid] > div')].map(e => e.getBoundingClientRect().right))")
    assert right <= user.execute_script("return window.innerWidth") + 1


@case("RESP-019", M, "Food guide filters stack on phones", "Low", "Signed in, 360 px wide", ["Open the food guide"], "The search box spans the width")
def test_filters_stack(user, sized):
    user.set_window_size(*PHONE)
    p = BasePage(user).open("app/food-guide")
    box = p.by_label("Search foods")
    assert box.size["width"] >= 0.8 * user.execute_script("return document.querySelector('main').clientWidth") - 48


@case("RESP-020", M, "Large desktop keeps content readable", "Low", "Signed in, 1920 px wide", ["Open Meals"], "Main content is capped in width and centred")
def test_wide(user, sized):
    user.set_window_size(1920, 1080)
    BasePage(user).open("app/meals")
    w = user.find_element(By.ID, "main").size["width"]
    assert w <= 1200
