"""Chrome DevTools helpers: network blocking, cookies, console logs and timings."""
from __future__ import annotations

from selenium.webdriver.remote.webdriver import WebDriver

from config import settings


def block_api(driver: WebDriver, patterns: list[str] | None = None) -> None:
    """Makes requests to the API fail as if the server were down. Patterns are matched against URLs."""
    driver.execute_cdp_cmd("Network.enable", {})
    driver.execute_cdp_cmd("Network.setBlockedURLs", {"urls": patterns or [f"*{settings.API_BASE.split('://', 1)[-1]}*"]})


def unblock(driver: WebDriver) -> None:
    driver.execute_cdp_cmd("Network.setBlockedURLs", {"urls": []})


def set_offline(driver: WebDriver, offline: bool, latency_ms: int = 0, kbps: int = -1) -> None:
    driver.execute_cdp_cmd("Network.enable", {})
    tput = -1 if kbps < 0 else kbps * 128
    driver.execute_cdp_cmd("Network.emulateNetworkConditions", {"offline": offline, "latency": latency_ms, "downloadThroughput": tput, "uploadThroughput": tput})


def all_cookies(driver: WebDriver) -> list[dict]:
    return driver.execute_cdp_cmd("Network.getAllCookies", {})["cookies"]


def refresh_cookie(driver: WebDriver) -> dict | None:
    return next((c for c in all_cookies(driver) if c["name"] == "gg_refresh"), None)


def set_cookie(driver: WebDriver, cookie: dict) -> None:
    keep = {k: cookie[k] for k in ("name", "value", "domain", "path", "secure", "httpOnly", "sameSite", "expires") if k in cookie}
    driver.execute_cdp_cmd("Network.setCookie", keep)


def severe_console(driver: WebDriver) -> list[str]:
    """Console errors from the page, ignoring failed network requests (those are tested separately)."""
    out = []
    for entry in driver.get_log("browser"):
        msg = entry.get("message", "")
        if entry.get("level") == "SEVERE" and "Failed to load resource" not in msg and "favicon" not in msg:
            out.append(msg)
    return out


def nav_timing(driver: WebDriver) -> dict:
    return driver.execute_script("const n = performance.getEntriesByType('navigation')[0]; return n ? n.toJSON() : {}")
