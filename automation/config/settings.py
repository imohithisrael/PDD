"""Run settings, all read from environment variables so the same suite runs locally and in CI.

BASE_URL  the deployed web app, for example https://<user>.github.io/<repo>/  (required)
API_URL   the deployed API root, for example https://gutgenome-api.onrender.com  (needed for the
          tests that sign in; without it those tests are reported as Blocked, not as failures)
"""
from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
RESULTS_DIR = Path(os.environ.get("RESULTS_DIR", ROOT.parent / "Test Results"))
RAW_DIR = ROOT / "reports" / "raw"
SCREENSHOT_DIR = ROOT / "screenshots"
LOG_DIR = ROOT / "logs"


def _base_url() -> str:
    url = os.environ.get("BASE_URL", "").strip()
    if not url:
        raise SystemExit("BASE_URL is not set. Example: BASE_URL=https://<user>.github.io/<repo>/")
    if not url.endswith("/"):
        url += "/"
    host = urlparse(url).hostname or ""
    # The suite is meant for the live deployment. Running it against a local server needs an explicit opt-in.
    if host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"} and os.environ.get("ALLOW_LOCAL_TARGET") != "1":
        raise SystemExit(f"BASE_URL points at {host}. The E2E suite runs against the live site; set ALLOW_LOCAL_TARGET=1 only for framework debugging.")
    return url


BASE_URL = _base_url()
API_URL = os.environ.get("API_URL", "").strip().rstrip("/")
API_BASE = f"{API_URL}/api/v1" if API_URL else ""

HEADLESS = os.environ.get("HEADLESS", "1") != "0"
WINDOW = tuple(int(x) for x in os.environ.get("WINDOW_SIZE", "1366,900").split(","))
WAIT = float(os.environ.get("EXPLICIT_WAIT", "15"))
# Free hosting tiers sleep when idle, so the first API call of a run can be slow.
API_WAIT = float(os.environ.get("API_WAIT", "25"))
PAGE_LOAD_TIMEOUT = float(os.environ.get("PAGE_LOAD_TIMEOUT", "60"))
CHROME_BINARY = os.environ.get("CHROME_BINARY", "")
CHROMEDRIVER = os.environ.get("CHROMEDRIVER", "")
# Pages that must render within this many milliseconds in the performance smoke tests.
PAGE_BUDGET_MS = int(os.environ.get("PAGE_BUDGET_MS", "5000"))
# Must match the API's REFRESH_REUSE_GRACE_SECONDS: replays inside this window are allowed on purpose.
REUSE_GRACE_SECONDS = int(os.environ.get("REUSE_GRACE_SECONDS", "10"))
# An unset GitHub secret arrives as an empty string, so an empty value also falls back to the default.
TEST_PASSWORD = os.environ.get("E2E_PASSWORD") or "E2e-Passw0rd-" + os.environ.get("GITHUB_RUN_ID", "local")


def url(path: str = "") -> str:
    """Absolute URL for an app path such as 'app/meals'. Never build URLs any other way."""
    return BASE_URL + path.lstrip("/")
