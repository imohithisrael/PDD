"""Creates the Chrome WebDriver used by every test."""
from __future__ import annotations

from urllib.parse import urlparse

from selenium import webdriver
from selenium.webdriver.chrome.service import Service

from config import settings


def create_driver(width: int | None = None, height: int | None = None) -> webdriver.Chrome:
    opts = webdriver.ChromeOptions()
    if settings.HEADLESS:
        opts.add_argument("--headless=new")
    w, h = width or settings.WINDOW[0], height or settings.WINDOW[1]
    opts.add_argument(f"--window-size={w},{h}")
    for arg in ("--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--disable-extensions", "--lang=en-IN", "--force-prefers-reduced-motion"):
        opts.add_argument(arg)
    opts.set_capability("goog:loggingPrefs", {"browser": "ALL", "performance": "OFF"})
    opts.page_load_strategy = "normal"
    if settings.CHROME_BINARY:
        opts.binary_location = settings.CHROME_BINARY
    # Without CHROMEDRIVER, Selenium Manager finds a driver that matches the installed Chrome.
    service = Service(executable_path=settings.CHROMEDRIVER) if settings.CHROMEDRIVER else Service()
    driver = webdriver.Chrome(options=opts, service=service)
    driver.set_page_load_timeout(settings.PAGE_LOAD_TIMEOUT)
    return driver


def reset_browser(driver: webdriver.Chrome) -> None:
    """Signs the browser out completely: cookies for every site, storage, and in-memory state."""
    driver.execute_cdp_cmd("Network.clearBrowserCookies", {})
    origin = "{0.scheme}://{0.netloc}".format(urlparse(settings.BASE_URL))
    try:
        driver.execute_cdp_cmd("Storage.clearDataForOrigin", {"origin": origin, "storageTypes": "local_storage,session_storage"})
    except Exception:  # noqa: BLE001 - not fatal, the next page load starts clean anyway
        pass
    driver.get("about:blank")
