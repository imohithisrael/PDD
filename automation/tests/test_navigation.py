"""Navigation: every page is reachable from links, the address bar and the browser buttons."""
from __future__ import annotations

import pytest
from selenium.webdriver.common.by import By

from config import settings
from pages.app_pages import APP_ROUTES, AppShell
from pages.base_page import BasePage, xp_literal
from pages.public_pages import PUBLIC_ROUTES, LandingPage
from utils.case import case, params

M = "Navigation"


@pytest.mark.parametrize("route,heading", params("NAV", M, [
    {"args": (r, h), "title": f"Public page /{r} opens with its heading", "priority": "High" if r in ("", "privacy", "terms") else "Medium",
     "pre": "Signed out", "steps": [f"Open /{r}"], "expected": f"Heading '{h}'"}
    for r, h in PUBLIC_ROUTES.items()
]))
def test_public_route(guest, route, heading):
    p = BasePage(guest).open(route)
    assert p.heading() == heading


SIDEBAR = [("Meals", "app/meals"), ("Symptoms", "app/symptoms"), ("Water", "app/water"), ("Analytics", "app/analytics"),
           ("Food guide", "app/food-guide"), ("My foods", "app/my-foods"), ("Reports", "app/reports"), ("Profile and settings", "app/settings")]


@pytest.mark.parametrize("label,route", params("NAV", M, [
    {"args": (lbl, r), "title": f"Sidebar link '{lbl}' opens its page", "priority": "High", "pre": "Signed in",
     "steps": ["Open the overview", f"Click '{lbl}' in the sidebar"], "expected": f"/{r} opens with heading '{APP_ROUTES[r]}'"}
    for lbl, r in SIDEBAR
], start=13))
def test_sidebar_link(user, label, route):
    shell = AppShell(user).open()
    shell.go(label)
    assert shell.wait_path(route)
    assert shell.heading() == APP_ROUTES[route]


@case("NAV-021", M, "Header links on public pages work", "Medium", "Signed out", ["Open the home page", "Click each header link in turn"], "Each page opens")
def test_header_links(guest):
    p = LandingPage(guest).open()
    for label, route in (("Features", "features"), ("How it works", "how-it-works"), ("About", "about"), ("Blog", "blog"), ("Pricing", "pricing")):
        p.click(p.clickable(By.XPATH, f"//nav[@aria-label='Site']//a[normalize-space(.)={xp_literal(label)}]"))
        assert p.wait_path(route), label


@case("NAV-022", M, "Logo returns to the home page", "Low", "Signed out", ["Open /about", "Click the GutGenome logo"], "The home page opens")
def test_logo_home(guest):
    p = BasePage(guest).open("about")
    p.click(p.clickable(By.CSS_SELECTOR, "header a[aria-label='GutGenome home']"))
    assert p.wait_path("")


@case("NAV-023", M, "Footer links open contact, privacy and terms", "Low", "Signed out", ["Click each footer link"], "Each page opens")
def test_footer_links(guest):
    p = LandingPage(guest).open()
    for label, route in (("Contact", "contact"), ("Privacy policy", "privacy"), ("Terms and conditions", "terms")):
        p.click(p.clickable(By.XPATH, f"//footer//a[normalize-space(.)={xp_literal(label)}]"))
        assert p.wait_path(route), label


@case("NAV-024", M, "Main call to action opens sign-up", "High", "Signed out", ["Open the home page", "Click 'Create a free account'"], "/register opens")
def test_cta_register(guest):
    p = LandingPage(guest).open()
    p.click(p.clickable(By.XPATH, "//main//a[contains(normalize-space(.), 'Create a free account')]"))
    assert p.wait_path("register")


@case("NAV-025", M, "'See how it works' opens the explanation page", "Low", "Signed out", ["Click 'See how it works'"], "/how-it-works opens")
def test_cta_how(guest):
    p = LandingPage(guest).open()
    p.click(p.link("See how it works"))
    assert p.wait_path("how-it-works")


@case("NAV-026", M, "Blog article opens and links back to the list", "Low", "Signed out", ["Open /blog", "Open the first article", "Click 'All articles'"], "The article and then the list open")
def test_blog_round_trip(guest):
    p = BasePage(guest).open("blog")
    p.click(p.clickable(By.CSS_SELECTOR, "main a[href*='/blog/']"))
    p.wait(settings.WAIT).until(lambda d: "/blog/" in d.current_url)
    p.click(p.link("All articles"))
    assert p.wait_path("blog")


@case("NAV-027", M, "Browser back and forward work inside the app", "High", "Signed in", ["Open meals, then water", "Press back", "Press forward"], "Meals, then water again")
def test_back_forward(user):
    p = BasePage(user).open("app/meals")
    p.open("app/water")
    user.back()
    assert p.wait_path("app/meals")
    user.forward()
    assert p.wait_path("app/water")


@case("NAV-028", M, "Reloading a deep link keeps the page", "Critical", "Signed in", ["Open /app/water", "Reload the browser tab"], "Still on the water page and still signed in")
def test_deep_link_reload(user):
    p = BasePage(user).open("app/water")
    user.refresh()
    p.wait_ready()
    assert p.wait_path("app/water")
    assert p.heading() == "Water"


@case("NAV-029", M, "Current page is marked in the sidebar", "Medium", "Signed in", ["Open /app/meals", "Inspect the sidebar"], "The Meals link has aria-current=page")
def test_active_link(user):
    BasePage(user).open("app/meals")
    current = user.find_elements(By.CSS_SELECTOR, "nav[aria-label='Main'] a[aria-current='page']")
    assert [a.text.strip() for a in current] == ["Meals"]


@case("NAV-030", M, "Phone menu opens and navigates", "High", "Signed in, 390 px wide window", ["Resize to phone width", "Open the menu", "Choose Water"], "The water page opens and the menu closes")
def test_mobile_menu(user):
    user.set_window_size(390, 844)
    try:
        p = BasePage(user).open("app")
        p.click(p.button("Open menu"))
        p.click(p.clickable(By.XPATH, "//*[@role='dialog'][@aria-label='Menu']//a[normalize-space(.)='Water']"))
        assert p.wait_path("app/water")
    finally:
        user.set_window_size(*settings.WINDOW)
