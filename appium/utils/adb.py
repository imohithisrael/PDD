"""Small adb helpers: device facts for the report, logcat capture, network switches for the offline tests."""
from __future__ import annotations

import subprocess

from config import settings


def adb(*args: str, timeout: int = 30) -> str:
    try:
        return subprocess.run(["adb", "-s", settings.DEVICE_NAME, *args], capture_output=True, text=True, timeout=timeout).stdout.strip()
    except Exception as e:  # adb missing or the device went away: the caller only wants text
        return f"(adb failed: {e})"


def prop(name: str) -> str:
    return adb("shell", "getprop", name)


def device_info() -> dict:
    return {
        "device": prop("ro.product.model") or "Android emulator",
        "android_version": prop("ro.build.version.release"),
        "api_level": prop("ro.build.version.sdk"),
        "app_version": app_version(),
    }


def app_version() -> str:
    out = adb("shell", "dumpsys", "package", settings.APP_PACKAGE)
    for line in out.splitlines():
        line = line.strip()
        if line.startswith("versionName="):
            return line.split("=", 1)[1]
    return ""


def logcat_tail(lines: int = 150) -> str:
    return adb("logcat", "-d", "-t", str(lines), "ReactNativeJS:V", "AndroidRuntime:E", "*:S")


def clear_logcat():
    adb("logcat", "-c")


def network(on: bool):
    state = "enable" if on else "disable"
    adb("shell", "svc", "wifi", state)
    adb("shell", "svc", "data", state)
