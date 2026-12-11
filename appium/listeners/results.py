"""Pytest plugin that records every test case result for the reports.

For a failed test it saves a device screenshot, the stack trace, the failure reason and the last
lines of the device log. Results are written to reports/raw/results.json at the end of the run.
"""
from __future__ import annotations

import json
import re
import time
import traceback

import pytest

from config import settings
from utils import adb
from utils.case import Blocked

RESULTS: dict[str, dict] = {}
DRIVER = {"d": None}  # set by conftest once the Appium session exists


def _meta(item) -> dict:
    m = item.get_closest_marker("case")
    if m:
        return dict(m.kwargs)
    return {"id": item.name, "module": "Other", "title": item.name, "priority": "Medium", "pre": "", "steps": [], "expected": "", "data": ""}


def pytest_configure(config):
    for d in (settings.RAW_DIR, settings.SCREENSHOT_DIR, settings.LOG_DIR):
        d.mkdir(parents=True, exist_ok=True)
    for f in settings.SCREENSHOT_DIR.glob("*.png"):
        f.unlink()


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    rep = outcome.get_result()
    if rep.when == "setup" and rep.passed:
        return
    if rep.when == "teardown" and (rep.passed or item.nodeid in getattr(item.session, "_recorded", set())):
        return
    meta = _meta(item)
    row = RESULTS.get(meta["id"]) or {**meta, "duration": 0.0}
    row["duration"] = round(row.get("duration", 0) + rep.duration, 2)
    exc = call.excinfo.value if call.excinfo else None
    if rep.passed and rep.when == "call":
        row.update(status="Passed", actual=meta.get("expected") or "As expected", reason="")
    elif rep.skipped:
        reason = str(exc) if exc else "Skipped"
        reason = re.sub(r"^Skipped: ", "", reason)
        row.update(status="Skipped", actual="Not run", reason=reason)
    elif rep.failed:
        if isinstance(exc, Blocked):
            row.update(status="Blocked", actual="Not run", reason=str(exc))
        else:
            reason = (call.excinfo.exconly() if call.excinfo else "Failed").strip().splitlines()[0][:400]
            row.update(status="Failed", actual=reason, reason=reason,
                       trace="".join(traceback.format_exception(call.excinfo.type, exc, call.excinfo.tb))[-6000:] if call.excinfo else "")
            d = DRIVER["d"]
            if d is not None:
                name = f"{meta['id']}.png"
                try:
                    d.get_screenshot_as_file(str(settings.SCREENSHOT_DIR / name))
                    row["screenshot"] = name
                except Exception:
                    pass
                try:
                    row["activity"] = d.current_activity
                except Exception:
                    pass
            row["device_log"] = adb.logcat_tail(80)[-4000:]
    else:
        return
    if rep.when != "call" and row.get("status") == "Passed":
        return
    row["finished"] = time.time()
    RESULTS[meta["id"]] = row
    item.session.__dict__.setdefault("_recorded", set()).add(item.nodeid)


def pytest_sessionfinish(session, exitstatus):
    settings.RAW_DIR.mkdir(parents=True, exist_ok=True)
    (settings.RAW_DIR / "results.json").write_text(json.dumps(list(RESULTS.values()), indent=1, ensure_ascii=False), encoding="utf-8")
