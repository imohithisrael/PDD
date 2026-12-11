"""Everything the Appium suite needs to know about where it runs. Override any value with an environment variable."""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

APPIUM_URL = os.environ.get("APPIUM_URL", "http://127.0.0.1:4723")
APP_PACKAGE = os.environ.get("APP_PACKAGE", "in.gutgenome.app")
APP_ACTIVITY = os.environ.get("APP_ACTIVITY", ".MainActivity")
APK_PATH = os.environ.get("APK_PATH", "")  # installed by the runner script; the driver only launches it
SCHEME = os.environ.get("APP_SCHEME", "gutgenome")
DEVICE_NAME = os.environ.get("DEVICE_NAME", "emulator-5554")

# The app talks to this API. Tests use it to create throwaway accounts and to check what the app saved.
API_URL = os.environ.get("API_URL", "https://api.gutgenome.in").rstrip("/")
TEST_PASSWORD = os.environ.get("E2E_PASSWORD") or "Apm-Passw0rd-" + os.environ.get("GITHUB_RUN_ID", "local")

WAIT = float(os.environ.get("WAIT", "15"))          # normal waits for screens and elements
API_WAIT = float(os.environ.get("API_WAIT", "45"))  # waits that include a network call (the free API can be slow)
SHORT = 3.0

RAW_DIR = ROOT / "reports" / "raw"
SCREENSHOT_DIR = ROOT / "screenshots"
LOG_DIR = ROOT / "logs"
RESOURCES = ROOT / "resources"
