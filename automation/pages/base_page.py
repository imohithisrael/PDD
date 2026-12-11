"""Shared helpers for every page object: navigation, explicit waits and common widgets."""
from __future__ import annotations

import time

from selenium.common.exceptions import TimeoutException
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.remote.webdriver import WebDriver
from selenium.webdriver.remote.webelement import WebElement
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from config import settings


def xp_literal(text: str) -> str:
    """Quotes a string for XPath, including strings that contain both kinds of quote."""
    if "'" not in text:
        return f"'{text}'"
    if '"' not in text:
        return f'"{text}"'
    return "concat(" + ", \"'\", ".join(f"'{p}'" for p in text.split("'")) + ")"


class BasePage:
    path = ""

    def __init__(self, driver: WebDriver):
        self.d = driver

    # ---------- navigation ----------
    def open(self, path: str | None = None):
        self.d.get(settings.url(self.path if path is None else path))
        self.wait_ready()
        return self

    def wait_ready(self, timeout: float | None = None):
        """Waits for the React app to mount and for loading skeletons to go away."""
        w = WebDriverWait(self.d, timeout or settings.API_WAIT)
        w.until(lambda d: d.execute_script("return document.readyState") == "complete")
        w.until(lambda d: d.execute_script("const r=document.getElementById('root'); return !!r && r.children.length > 0"))
        w.until(lambda d: not d.find_elements(By.CSS_SELECTOR, "[aria-busy='true'], .animate-pulse"))
        return self

    @property
    def path_now(self) -> str:
        return self.d.current_url.split(settings.BASE_URL.rstrip("/"), 1)[-1].split("?")[0].split("#")[0] or "/"

    def wait_path(self, expected: str, timeout: float | None = None) -> bool:
        expected = "/" + expected.strip("/") if expected.strip("/") else "/"
        try:
            WebDriverWait(self.d, timeout or settings.API_WAIT).until(lambda d: self.path_now.rstrip("/") == expected.rstrip("/") or (expected == "/" and self.path_now in ("", "/")))
            return True
        except TimeoutException:
            return False

    # ---------- finding ----------
    def wait(self, timeout: float | None = None) -> WebDriverWait:
        return WebDriverWait(self.d, timeout or settings.WAIT)

    def find(self, by: str, value: str, timeout: float | None = None) -> WebElement:
        return self.wait(timeout).until(EC.presence_of_element_located((by, value)))

    def visible(self, by: str, value: str, timeout: float | None = None) -> WebElement:
        return self.wait(timeout).until(EC.visibility_of_element_located((by, value)))

    def clickable(self, by: str, value: str, timeout: float | None = None) -> WebElement:
        return self.wait(timeout).until(EC.element_to_be_clickable((by, value)))

    def exists(self, by: str, value: str) -> bool:
        return bool(self.d.find_elements(by, value))

    def heading(self, timeout: float | None = None) -> str:
        return self.visible(By.TAG_NAME, "h1", timeout or settings.API_WAIT).text.strip()

    def button(self, name: str, exact: bool = True, timeout: float | None = None) -> WebElement:
        """A button found by its visible text or aria-label, like a screen reader would."""
        lit = xp_literal(name)
        cond = f"normalize-space(.)={lit} or @aria-label={lit}" if exact else f"contains(normalize-space(.), {lit}) or contains(@aria-label, {lit})"
        return self.clickable(By.XPATH, f"//*[self::button or @role='button' or @role='radio' or @role='option' or @role='tab'][{cond}]", timeout)

    def link(self, name: str, timeout: float | None = None) -> WebElement:
        return self.clickable(By.XPATH, f"//a[normalize-space(.)={xp_literal(name)}]", timeout)

    def by_label(self, label: str, timeout: float | None = None) -> WebElement:
        """An input found through its <label for> or aria-label."""
        lit = xp_literal(label)
        return self.visible(By.XPATH, f"//*[self::input or self::select or self::textarea][@id=//label[normalize-space(.)={lit}]/@for or @aria-label={lit}]", timeout)

    def radio(self, group: str, option: str) -> WebElement:
        return self.clickable(By.XPATH, f"//*[@role='radiogroup'][@aria-label={xp_literal(group)}]//*[@role='radio'][normalize-space(.)={xp_literal(option)}]")

    # ---------- actions ----------
    def click(self, el: WebElement):
        self.d.execute_script("arguments[0].scrollIntoView({block:'center'})", el)
        try:
            el.click()
        except Exception:  # noqa: BLE001 - an overlay animation can intercept the first click
            time.sleep(0.3)
            self.d.execute_script("arguments[0].click()", el)
        return self

    def type(self, el: WebElement, text: str, clear: bool = True):
        if clear:
            el.send_keys(Keys.CONTROL, "a")
            el.send_keys(Keys.DELETE)
        el.send_keys(text)
        return self

    def set_value(self, el: WebElement, value: str):
        """For date, time and range inputs, where typing depends on the locale."""
        self.d.execute_script(
            "const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(arguments[0]),'value').set;s.call(arguments[0],arguments[1]);"
            "arguments[0].dispatchEvent(new Event('input',{bubbles:true}));arguments[0].dispatchEvent(new Event('change',{bubbles:true}));",
            el, value,
        )
        return self

    def select(self, el: WebElement, value: str):
        from selenium.webdriver.support.ui import Select
        Select(el).select_by_value(value)
        return self

    # ---------- feedback ----------
    TOASTS = "[aria-live='polite'] [role='status'], [aria-live='polite'] [role='alert']"

    def toast(self, timeout: float | None = None) -> str:
        """Text of the newest message toast."""
        self.visible(By.CSS_SELECTOR, self.TOASTS, timeout or settings.API_WAIT)
        return self.d.find_elements(By.CSS_SELECTOR, self.TOASTS)[-1].text.strip()

    def wait_toast(self, text: str, timeout: float | None = None) -> str:
        """Waits for a toast containing text, ignoring older ones still on screen."""
        def find(d):
            hits = [t.text for t in d.find_elements(By.CSS_SELECTOR, self.TOASTS) if text in t.text]
            return hits[-1] if hits else False
        return self.wait(timeout or settings.API_WAIT).until(find)

    def save(self, label: str):
        self.click(self.button(label))
        return self

    def field_errors(self) -> list[str]:
        return [e.text.strip() for e in self.d.find_elements(By.CSS_SELECTOR, ".field-error") if e.text.strip()]

    def wait_field_error(self, text: str, timeout: float | None = None) -> str:
        el = self.visible(By.XPATH, f"//*[contains(@class,'field-error')][contains(normalize-space(.), {xp_literal(text)})]", timeout)
        return el.text

    def dialog(self, timeout: float | None = None) -> WebElement:
        return self.visible(By.CSS_SELECTOR, "[role='dialog'], [role='alertdialog']", timeout)

    def dialog_closed(self, timeout: float | None = None) -> bool:
        try:
            self.wait(timeout or settings.API_WAIT).until(lambda d: not d.find_elements(By.CSS_SELECTOR, "[role='dialog'], [role='alertdialog']"))
            return True
        except TimeoutException:
            return False

    def text(self) -> str:
        return self.d.find_element(By.TAG_NAME, "body").text

    def has_text(self, text: str, timeout: float | None = None) -> bool:
        try:
            self.wait(timeout).until(lambda d: text in d.find_element(By.TAG_NAME, "body").text)
            return True
        except TimeoutException:
            return False

    def no_horizontal_scroll(self, settle: float = 5.0) -> bool:
        """True when the page fits the window. Pictures and fonts that are still loading can widen the page
        for a moment, so it checks again for a few seconds before saying it does not fit."""
        script = "return document.documentElement.scrollWidth <= window.innerWidth + 1"
        end = time.time() + settle
        while True:
            if self.d.execute_script(script):
                return True
            if time.time() > end:
                return False
            time.sleep(0.5)
