"""Creates the Appium session for the installed GutGenome app (UiAutomator2 on Android)."""
from __future__ import annotations

from appium import webdriver
from appium.options.android import UiAutomator2Options

from config import settings


def create_driver() -> webdriver.Remote:
    o = UiAutomator2Options()
    o.platform_name = "Android"
    o.automation_name = "UiAutomator2"
    o.device_name = settings.DEVICE_NAME
    o.app_package = settings.APP_PACKAGE
    o.app_activity = settings.APP_ACTIVITY
    o.no_reset = True                 # keep the signed-in session between tests
    o.auto_grant_permissions = True
    o.new_command_timeout = 600
    o.set_capability("appium:disableWindowAnimation", True)
    o.set_capability("appium:uiautomator2ServerInstallTimeout", 120000)
    o.set_capability("appium:adbExecTimeout", 120000)
    o.set_capability("appium:androidInstallTimeout", 180000)
    d = webdriver.Remote(settings.APPIUM_URL, options=o)
    d.implicitly_wait(0)
    d.update_settings({"waitForIdleTimeout": 100, "enableMultiWindows": True})
    return d
