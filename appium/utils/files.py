"""Puts test CSV files on the device and picks them in the system file picker."""
from __future__ import annotations

import time

from config import settings
from utils import adb

DEVICE_DIR = "/sdcard/Download"
PICKERS = ("com.google.android.documentsui", "com.android.documentsui")


def push_all():
    for f in settings.RESOURCES.glob("*.csv"):
        adb.adb("push", str(f), f"{DEVICE_DIR}/{f.name}")
    adb.adb("shell", "content", "call", "--method", "scan_volume", "--uri", "content://media", "--arg", "external_primary")


def picker_open(driver, timeout: float = 15) -> bool:
    end = time.time() + timeout
    while time.time() < end:
        try:
            if driver.current_package in PICKERS:
                return True
        except Exception:
            pass
        time.sleep(0.5)
    return False


def pick(page, name: str) -> bool:
    """With the picker open, finds the file (Recent, then Downloads) and taps it."""
    d = page.d
    if not picker_open(d):
        return False
    if page.has(name, timeout=4, scroll=False):
        page.tap(name)
        return True
    for desc in ("Show roots", "Open navigation drawer"):
        els = d.find_elements("accessibility id", desc)
        if els:
            els[0].click()
            break
    time.sleep(1)
    if page.has("Downloads", timeout=5, scroll=False):
        page.tap("Downloads")
    elif page.has("Download", timeout=2, scroll=False):
        page.tap("Download")
    time.sleep(1.5)
    if page.has(name, timeout=8):
        page.tap(name)
        return True
    return False
