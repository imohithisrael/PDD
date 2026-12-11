"""Shared screen actions. Every page object builds on these, so waits, scrolling and deep links live in one place.

React Native draws text as TextView (the `text` attribute) and buttons with their label as the
content description, so most lookups try both.
"""
from __future__ import annotations

import time

from appium.webdriver.common.appiumby import AppiumBy
from selenium.common.exceptions import NoSuchElementException, StaleElementReferenceException, TimeoutException, WebDriverException
from selenium.webdriver.support.ui import WebDriverWait

from config import settings


def q(text: str) -> str:
    return text.replace("\\", "\\\\").replace('"', '\\"')


def sel_text(text: str) -> str:
    return f'new UiSelector().text("{q(text)}")'


def sel_contains(text: str) -> str:
    return f'new UiSelector().textContains("{q(text)}")'


def sel_desc(text: str) -> str:
    return f'new UiSelector().description("{q(text)}")'


def sel_desc_contains(text: str) -> str:
    return f'new UiSelector().descriptionContains("{q(text)}")'


SCROLL = 'new UiScrollable(new UiSelector().className("android.widget.ScrollView").scrollable(true).instance(0)).setMaxSearchSwipes(12)'
HSCROLL = 'new UiScrollable(new UiSelector().className("android.widget.HorizontalScrollView").scrollable(true).instance(0)).setAsHorizontalList()'


class BasePage:
    route = ""  # deep link path, for example "meals"
    title = ""  # header title of the screen

    def __init__(self, driver):
        self.d = driver

    # ---------------------------------------------------------------- waiting
    def wait(self, timeout: float | None = None) -> WebDriverWait:
        return WebDriverWait(self.d, timeout or settings.WAIT, poll_frequency=0.4,
                             ignored_exceptions=(NoSuchElementException, StaleElementReferenceException))

    def _find_now(self, uia: str):
        els = self.d.find_elements(AppiumBy.ANDROID_UIAUTOMATOR, uia)
        return els[0] if els else None

    def element(self, text: str, timeout: float | None = None, contains: bool = False, scroll: bool = True):
        """An element whose text or content description matches. Scrolls the screen to find it if needed."""
        sels = [sel_contains(text), sel_desc_contains(text)] if contains else [sel_text(text), sel_desc(text)]
        end = time.time() + (timeout if timeout is not None else settings.WAIT)
        tried_scroll = False
        while True:
            for s in sels:
                el = self._find_now(s)
                if el is not None:
                    return el
            if scroll and not tried_scroll:
                tried_scroll = True
                for s in sels:
                    el = self._find_now(f"{SCROLL}.scrollIntoView({s})")
                    if el is not None:
                        return el
            if time.time() > end:
                raise NoSuchElementException(f"Nothing on screen with {'text containing' if contains else 'text'} '{text}'")
            time.sleep(0.4)

    def has(self, text: str, timeout: float = settings.SHORT, contains: bool = False, scroll: bool = True) -> bool:
        try:
            self.element(text, timeout, contains, scroll)
            return True
        except (NoSuchElementException, WebDriverException):
            return False

    def gone(self, text: str, timeout: float | None = None) -> bool:
        end = time.time() + (timeout or settings.WAIT)
        while time.time() < end:
            if not self.has(text, timeout=0, scroll=False):
                return True
            time.sleep(0.5)
        return False

    def wait_text(self, text: str, timeout: float | None = None, contains: bool = False):
        return self.element(text, timeout or settings.API_WAIT, contains)

    def any_of(self, texts: list[str], timeout: float | None = None, contains: bool = False) -> str | None:
        end = time.time() + (timeout or settings.WAIT)
        while time.time() < end:
            for t in texts:
                if self.has(t, timeout=0, contains=contains, scroll=False):
                    return t
            time.sleep(0.5)
        return None

    # ---------------------------------------------------------------- actions
    def tap(self, text: str, timeout: float | None = None, contains: bool = False):
        el = self.element(text, timeout, contains)
        el.click()
        return self

    def element_by_class(self, cls: str, timeout: float | None = None):
        el = self._find_now(f'new UiSelector().className("{cls}")') or self._find_now(f'{SCROLL}.scrollIntoView(new UiSelector().className("{cls}"))')
        if el is None:
            el = self.wait(timeout).until(lambda d: d.find_element(AppiumBy.CLASS_NAME, cls))
        return el

    def tap_tab(self, name: str):
        """Taps a tab in a row of tabs that may scroll sideways."""
        el = self._find_now(sel_text(name)) or self._find_now(f"{HSCROLL}.scrollIntoView({sel_text(name)})")
        if el is None:
            raise NoSuchElementException(f"No tab '{name}'")
        el.click()
        time.sleep(0.5)
        return self

    def by_desc(self, label: str, timeout: float | None = None):
        return self.wait(timeout).until(lambda d: d.find_element(AppiumBy.ACCESSIBILITY_ID, label))

    def field(self, label: str, timeout: float | None = None):
        """A text input. Inputs carry their label as the accessibility label."""
        try:
            return self.by_desc(label, timeout or settings.SHORT)
        except TimeoutException:
            el = self._find_now(f"{SCROLL}.scrollIntoView({sel_desc(label)})")
            if el is None:
                raise NoSuchElementException(f"No input labelled '{label}'")
            return el

    def type(self, label: str, value: str, clear: bool = True):
        el = self.field(label)
        el.click()
        if clear:
            el.clear()
        if value:
            el.send_keys(value)
        return self

    def value(self, label: str) -> str:
        return self.field(label).text or ""

    def hide_keyboard(self):
        try:
            if self.d.is_keyboard_shown():
                self.d.hide_keyboard()
        except WebDriverException:
            pass
        return self

    def back(self):
        self.hide_keyboard()
        self.d.back()
        time.sleep(0.4)
        return self

    def scroll_down(self, times: int = 1):
        size = self.d.get_window_size()
        for _ in range(times):
            self.d.swipe(size["width"] // 2, int(size["height"] * 0.75), size["width"] // 2, int(size["height"] * 0.3), 350)
        return self

    def scroll_top(self):
        try:
            self._find_now(f"{SCROLL}.scrollToBeginning(10)")
        except WebDriverException:
            pass
        return self

    def pull_to_refresh(self):
        size = self.d.get_window_size()
        self.d.swipe(size["width"] // 2, int(size["height"] * 0.3), size["width"] // 2, int(size["height"] * 0.8), 500)
        return self

    # ---------------------------------------------------------------- navigation
    def deep_link(self, path: str):
        self.d.execute_script("mobile: deepLink", {"url": f"{settings.SCHEME}://{path}", "package": settings.APP_PACKAGE})
        time.sleep(0.6)
        return self

    def open(self, wait_for: str | None = None):
        self.deep_link(self.route)
        target = wait_for if wait_for is not None else self.title
        if target:
            self.wait_text(target)
        self.settle()
        return self

    def settle(self, timeout: float | None = None):
        """Waits until loading spinners are gone."""
        end = time.time() + (timeout or settings.API_WAIT)
        while time.time() < end:
            if not self.d.find_elements(AppiumBy.CLASS_NAME, "android.widget.ProgressBar"):
                return self
            time.sleep(0.4)
        return self

    def toast(self, text: str, timeout: float | None = None) -> bool:
        return self.has(text, timeout=timeout or settings.API_WAIT, contains=True, scroll=False)

    # ---------------------------------------------------------------- checks
    def source(self) -> str:
        return self.d.page_source

    def texts(self) -> list[str]:
        return [e.text for e in self.d.find_elements(AppiumBy.CLASS_NAME, "android.widget.TextView") if e.text]

    def app_running(self) -> bool:
        return self.d.query_app_state(settings.APP_PACKAGE) == 4  # running in foreground

    def window(self) -> dict:
        return self.d.get_window_size()


def _select(self, label: str, option: str):
    """Opens a drop-down (shown as a button '<label>: <current>') and picks an option from its sheet."""
    self.element(f"{label}: ", contains=True).click()
    self.wait_text("Close")
    self.tap(option)
    time.sleep(0.6)
    return self


def _radio(self, option: str):
    """Taps an option in a row of radio buttons (segmented control)."""
    self.tap(option)
    time.sleep(0.3)
    return self


BasePage.select = _select
BasePage.radio = _radio
