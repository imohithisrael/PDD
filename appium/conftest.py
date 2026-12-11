"""Shared fixtures: one Appium session for the run, and helpers that put the app in a known state
(signed out, signed in to a throwaway account, or signed in to a private demo copy)."""
from __future__ import annotations

import os
import sys
import time

import pytest

sys.path.insert(0, os.path.dirname(__file__))

from config import settings  # noqa: E402
from drivers.driver_factory import create_driver  # noqa: E402
from listeners import results  # noqa: E402
from pages.base_page import BasePage  # noqa: E402
from pages.screens import LoginPage, TodayPage, WelcomePage  # noqa: E402
from utils import api_client  # noqa: E402
from utils.case import Blocked  # noqa: E402
from utils.logger import get_logger  # noqa: E402

log = get_logger()
STATE = {"who": None, "account": None, "accounts": []}


def pytest_collection_modifyitems(config, items):
    """Runs signed-out tests first, then tests on throwaway accounts, then demo tests, so the app
    switches accounts as rarely as possible (the demo is started once). Order inside each group is kept."""
    def group(item):
        f = set(item.fixturenames)
        if "demo" in f:
            return 2
        if f & {"user", "fresh_user", "unfinished", "other"}:
            return 1
        if "signed_out" in f:
            return 0
        return None
    last, keyed = 0, []
    for i, it in enumerate(items):
        g = group(it)
        g = last if g is None else g
        last = g
        keyed.append((g, i, it))
    items[:] = [it for _, _, it in sorted(keyed, key=lambda x: (x[0], x[1]))]


@pytest.fixture(scope="session")
def api_up():
    return api_client.healthy(240)


@pytest.fixture(scope="session")
def driver():
    d = create_driver()
    results.DRIVER["d"] = d
    yield d
    results.DRIVER["d"] = None
    try:
        d.quit()
    except Exception:
        pass


@pytest.fixture(autouse=True)
def _foreground(request, driver):
    """Every test starts with the app open and no keyboard in the way."""
    try:
        if driver.query_app_state(settings.APP_PACKAGE) != 4:
            driver.activate_app(settings.APP_PACKAGE)
            time.sleep(1.5)
        BasePage(driver).hide_keyboard()
    except Exception as e:
        log.warning("foreground check failed: %s", e)
    log.info("start %s", request.node.nodeid)


def reset_app(driver):
    """Clears the app's storage and cookies, which signs it out, then opens it on the welcome screen."""
    driver.execute_script("mobile: clearApp", {"appId": settings.APP_PACKAGE})
    driver.activate_app(settings.APP_PACKAGE)
    STATE["who"] = None
    STATE["account"] = None
    WelcomePage(driver).wait_text("Try the demo", timeout=settings.API_WAIT)


def need_api(api_up):
    if not api_up:
        raise Blocked("The API did not answer /health, so tests that need it cannot run")


def new_account(seed: bool = False, onboarded: bool = True) -> api_client.Account:
    acc = api_client.Account(onboarded=onboarded)
    if seed:
        acc.seed()
    STATE["accounts"].append(acc)
    return acc


def sign_in(driver, acc: api_client.Account):
    reset_app(driver)
    WelcomePage(driver).tap("Sign in")
    LoginPage(driver).sign_in(acc.email, acc.password)
    STATE["who"], STATE["account"] = "user", acc


@pytest.fixture
def signed_out(driver):
    p = WelcomePage(driver)
    if STATE["who"] is not None:
        reset_app(driver)
    elif not p.has("Try the demo", timeout=1, scroll=False):
        p.deep_link("welcome")
        if not p.has("Try the demo", timeout=8, scroll=False):
            reset_app(driver)
    return p


@pytest.fixture
def user(driver, api_up):
    """Signed in to a throwaway account that already has a few records of each kind."""
    need_api(api_up)
    if STATE["who"] != "user" or STATE["account"] is None:
        sign_in(driver, new_account(seed=True))
    return STATE["account"]


@pytest.fixture
def fresh_user(driver, api_up):
    """A brand new account signed in, for tests that change things (cannot be shared)."""
    need_api(api_up)
    acc = new_account(seed=True)
    sign_in(driver, acc)
    return acc


@pytest.fixture
def demo(driver, api_up):
    """Signed in to a private demo copy with 90 days of records."""
    need_api(api_up)
    if STATE["who"] != "demo":
        reset_app(driver)
        WelcomePage(driver).start_demo()
        STATE["who"] = "demo"
    return TodayPage(driver)


@pytest.fixture
def page(driver):
    return BasePage(driver)


def pytest_sessionfinish(session, exitstatus):
    for acc in STATE["accounts"]:
        acc.delete()
