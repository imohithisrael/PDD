"""Fixtures and reporting hooks shared by every test.

Browsers: one Chrome per worker process, reused across tests to keep the run fast. Tests ask for the
state they need: `guest` (signed out, clean storage) or `user` (signed in as this worker's account).

Accounts: each worker creates its own throwaway account through the API at the start and deletes it
at the end. When API_URL is not set, tests that need an account are reported as Blocked.
"""
from __future__ import annotations

import json
import os
import sys
import time
import traceback
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))

from config import settings  # noqa: E402
from drivers.driver_factory import create_driver, reset_browser  # noqa: E402
from pages.auth_pages import LoginPage  # noqa: E402
from utils import api_client  # noqa: E402
from utils.logger import get_logger  # noqa: E402

log = get_logger()
WORKER = os.environ.get("PYTEST_XDIST_WORKER", "main")
RESULTS: dict[str, dict] = {}
REGISTERED: list[tuple[str, str]] = []  # accounts created through the sign-up form, removed at the end


def pytest_configure(config):
    config.addinivalue_line("markers", "case(id, module, title, priority, pre, steps, expected): test case metadata")
    for d in (settings.RAW_DIR, settings.SCREENSHOT_DIR, settings.LOG_DIR):
        d.mkdir(parents=True, exist_ok=True)
    # The main process (not the xdist workers) starts each run with empty result folders.
    if not hasattr(config, "workerinput"):
        for d, pattern in ((settings.RAW_DIR, "results-*.json"), (settings.SCREENSHOT_DIR, "*.png"), (settings.LOG_DIR, "*.log")):
            for f in d.glob(pattern):
                f.unlink()


def pytest_collection_modifyitems(config, items):
    missing = [i.nodeid for i in items if not i.get_closest_marker("case")]
    if missing:
        raise pytest.UsageError("Every test needs @case metadata. Missing on:\n  " + "\n  ".join(missing[:20]))
    seen: dict[str, str] = {}
    for item in items:
        cid = item.get_closest_marker("case").kwargs["id"]
        if cid in seen:
            raise pytest.UsageError(f"Duplicate test case id {cid}: {seen[cid]} and {item.nodeid}")
        seen[cid] = item.nodeid


# ---------------------------------------------------------------- browsers
@pytest.fixture(scope="session")
def driver():
    d = create_driver()
    d._gg_user = None  # which account this browser is signed in as
    yield d
    d.quit()


@pytest.fixture
def guest(driver):
    reset_browser(driver)
    driver._gg_user = None
    driver.set_window_size(*settings.WINDOW)
    yield driver


# ---------------------------------------------------------------- accounts
@pytest.fixture(scope="session")
def api_ready():
    if not api_client.api_available():
        return False
    ok = api_client.wait_for_api()
    if not ok:
        log.error("API at %s did not answer /health", settings.API_URL)
    return ok


def _need_api(api_ready):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set or the API is not reachable, so tests that need an account cannot run")


@pytest.fixture(scope="session")
def account(api_ready):
    _need_api(api_ready)
    acc = api_client.create_account(f"w{WORKER}")
    api_client.seed_records(acc, marker=f"E2E-MARK-{acc.email.split('@')[0]}")
    yield acc
    api_client.delete_account(acc)


@pytest.fixture(scope="session")
def other_account(api_ready):
    """A second user whose records must never appear for the first one."""
    _need_api(api_ready)
    acc = api_client.create_account(f"o{WORKER}")
    api_client.seed_other_user(acc)
    yield acc
    api_client.delete_account(acc)


def ui_login(driver, email: str, password: str):
    reset_browser(driver)
    page = LoginPage(driver).open()
    page.login(email, password)
    if not page.wait_path("app", timeout=settings.API_WAIT * 2):
        raise AssertionError(f"Could not sign in as {email}: still on {page.path_now}")
    page.wait_ready()


@pytest.fixture
def user(driver, account):
    """The browser, signed in as this worker's account. Signs in again only when needed."""
    driver.set_window_size(*settings.WINDOW)
    if driver._gg_user != account.email:
        ui_login(driver, account.email, account.password)
        driver._gg_user = account.email
    yield driver


@pytest.fixture
def fresh_user(driver, api_ready):
    """A brand-new signed-in account for tests that sign out, delete or change the account."""
    _need_api(api_ready)
    acc = api_client.create_account(f"f{WORKER}")
    ui_login(driver, acc.email, acc.password)
    driver._gg_user = None  # do not let later tests assume this session
    yield driver, acc
    api_client.delete_account(acc)


@pytest.fixture
def registered():
    """Lets a test record an account it created through the sign-up form so it gets deleted."""
    def add(email: str, password: str):
        REGISTERED.append((email, password))
    return add


def pytest_sessionfinish(session, exitstatus):
    for email, password in REGISTERED:
        try:
            acc = api_client.Account(name="", email=email, password=password)
            r = acc.call("POST", "/auth/login", json={"email": email, "password": password})
            if r.status_code == 200:
                acc.token = r.json()["data"]["accessToken"]
                api_client.delete_account(acc)
        except Exception as exc:  # noqa: BLE001
            log.warning("cleanup of %s failed: %s", email, exc)
    out = settings.RAW_DIR / f"results-{WORKER}.json"
    out.write_text(json.dumps(list(RESULTS.values()), indent=1, ensure_ascii=False), encoding="utf-8")


# ---------------------------------------------------------------- results
def _driver_of(item):
    for name in ("user", "guest", "driver"):
        d = item.funcargs.get(name)
        if d is not None:
            return d[0] if isinstance(d, tuple) else d
    fu = item.funcargs.get("fresh_user")
    return fu[0] if fu else None


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    rep = outcome.get_result()
    meta = item.get_closest_marker("case").kwargs
    if rep.when == "setup" and rep.passed:
        return
    if rep.when == "teardown" and (rep.passed or item.nodeid in RESULTS and RESULTS[item.nodeid]["status"] != "Passed"):
        return
    if rep.when == "call" or rep.failed or rep.skipped:
        status = "Passed" if rep.passed else "Skipped" if rep.skipped else "Failed"
        reason = ""
        if rep.skipped:
            reason = rep.longrepr[2] if isinstance(rep.longrepr, tuple) else str(rep.longrepr)
            reason = reason.replace("Skipped: ", "")
            if reason.startswith("BLOCKED"):
                status = "Blocked"
        elif rep.failed:
            crash = getattr(rep.longrepr, "reprcrash", None)
            reason = (crash.message if crash else str(rep.longrepr)).splitlines()[0][:400]
        entry = {
            **{k: meta.get(k) for k in ("id", "module", "title", "priority", "pre", "expected")},
            "steps": meta.get("steps", []),
            "status": status,
            "phase": rep.when,
            "duration": round(rep.duration, 2),
            "reason": reason,
            "actual": "As expected" if status == "Passed" else reason,
            "nodeid": item.nodeid,
            "worker": WORKER,
            "finished_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "rerun": getattr(item, "execution_count", 1) - 1,
        }
        if rep.failed:
            entry["trace"] = rep.longreprtext[-4000:]
            d = _driver_of(item)
            if d is not None:
                try:
                    shot = settings.SCREENSHOT_DIR / f"{meta['id']}.png"
                    d.save_screenshot(str(shot))
                    entry["screenshot"] = shot.name
                    entry["url"] = d.current_url
                    logs = d.get_log("browser")
                    entry["console"] = [f"{l.get('level')}: {l.get('message')}"[:500] for l in logs][-30:]
                except Exception:  # noqa: BLE001 - the browser itself may have crashed
                    entry["console"] = ["could not read browser state: " + traceback.format_exc(limit=1)]
            log.error("%s %s failed: %s", meta["id"], meta["title"], reason)
        else:
            log.info("%s %s %s (%.2fs)", meta["id"], status.upper(), meta["title"], rep.duration)
        RESULTS[item.nodeid] = entry
