"""Page objects for the GutGenome screens. Each one knows its deep link, its header title and the
few actions tests need on it."""
from __future__ import annotations

import time

from config import settings
from pages.base_page import BasePage


class WelcomePage(BasePage):
    route = "welcome"
    title = "Try the demo"

    def start_demo(self):
        self.tap("Try the demo")
        # Building the private copy can take a while when the free server is waking up.
        TodayPage(self.d).wait_text("Today", timeout=120)
        TodayPage(self.d).settle()
        return TodayPage(self.d)


class LoginPage(BasePage):
    route = "login"
    title = "Sign in"

    def fill(self, email: str, password: str):
        self.type("Email", email)
        self.type("Password", password)
        self.hide_keyboard()
        return self

    def submit(self):
        self.hide_keyboard()
        self.element("Sign in", scroll=True)
        # The header and the button both say "Sign in"; the button is the clickable one.
        btns = [e for e in self.d.find_elements("-android uiautomator", 'new UiSelector().description("Sign in").clickable(true)')]
        (btns[-1] if btns else self.element("Sign in")).click()
        return self

    def sign_in(self, email: str, password: str):
        self.wait_text("Email")
        self.fill(email, password).submit()
        TodayPage(self.d).wait_text("Today", timeout=settings.API_WAIT)
        TodayPage(self.d).settle()
        return TodayPage(self.d)


class RegisterPage(BasePage):
    route = "register"
    title = "Create your account"
    TERMS = "I understand GutGenome is an educational tracker"

    def fill(self, name: str, email: str, password: str, agree: bool = True):
        self.type("Name", name)
        self.type("Email", email)
        self.type("Password", password)
        self.hide_keyboard()
        if agree:
            self.agree()
        return self

    def switch(self):
        return self.element_by_class("android.widget.Switch")

    def agree(self):
        sw = self.switch()
        if sw.get_attribute("checked") != "true":
            sw.click()
        return self

    def submit(self):
        self.hide_keyboard()
        self.tap("Create account")
        return self


class ForgotPage(BasePage):
    route = "forgot-password"
    title = "Reset your password"


class OnboardingPage(BasePage):
    route = "onboarding"
    title = "Set up your profile"


class TodayPage(BasePage):
    route = ""
    title = "Today"

    def open(self, wait_for: str | None = None):
        self.tab("Today")
        self.settle()
        return self

    def tab(self, name: str):
        els = self.d.find_elements("-android uiautomator", f'new UiSelector().descriptionMatches(".*, {name}$").className("android.view.View")')
        if els:
            els[0].click()
        else:
            self.deep_link({"Today": "", "Track": "track", "Insights": "insights", "Plan": "plan", "More": "more"}[name])
        time.sleep(0.5)
        return self


class ListPage(BasePage):
    """A tracker screen built on the shared record list (meals, symptoms, water and so on)."""
    add_label = ""
    noun = ""        # singular label used in the edit and delete buttons, for example "meal"
    saved_toast = ""

    def add(self):
        self.tap(self.add_label)
        self.wait_text("Close")
        return self

    def save(self, label: str = "Save"):
        self.hide_keyboard()
        self.tap(label)
        return self

    def close_sheet(self):
        self.hide_keyboard()
        self.by_desc("Close").click()
        time.sleep(0.5)
        return self

    def edit_first(self):
        self.by_desc(f"Edit this {self.noun} record").click()
        self.wait_text("Close")
        return self

    def delete_first(self, confirm: bool = True):
        self.by_desc(f"Delete this {self.noun} record").click()
        self.wait_text(f"Delete this {self.noun} record?")
        self.tap("Delete" if confirm else "Cancel")
        return self

    def rows(self) -> int:
        return len(self.d.find_elements("accessibility id", f"Delete this {self.noun} record"))


class MealsPage(ListPage):
    route, title, add_label, noun = "meals", "Meals", "Log a meal", "meal"

    def pick_food(self, query: str, name: str):
        self.type("Search foods", query)
        self.by_desc(f"Add {name}", settings.API_WAIT).click()
        self.hide_keyboard()
        return self


class SymptomsPage(ListPage):
    route, title, add_label, noun = "symptoms", "Symptoms", "Log a symptom", "symptom"


class WaterPage(ListPage):
    route, title, add_label, noun = "water", "Water", "Add water", "water entry"


class StoolPage(ListPage):
    route, title, add_label, noun = "stool", "Stool", "Log a bowel movement", "stool"


class SleepMoodPage(ListPage):
    route, title, add_label, noun = "sleep-mood", "Sleep and mood", "Log sleep", "sleep"

    def mood_tab(self):
        """The screen has two tabs; mood records and 'Log mood' are on the second."""
        self.by_desc("Mood and stress").click()
        self.wait_text("Log mood")
        self.noun = "mood"
        return self


class CravingsPage(ListPage):
    route, title, add_label, noun = "cravings", "Cravings", "Log a craving", "craving"


class MyFoodsPage(ListPage):
    route, title, add_label, noun = "my-foods", "My foods", "Save a food", "saved food"


class SettingsPage(BasePage):
    route, title = "settings", "Profile and settings"


class FoodGuidePage(BasePage):
    route, title = "food-guide", "Food guide"

    def search(self, text: str):
        self.type("Search foods", text)
        self.hide_keyboard()
        time.sleep(0.8)
        return self


class ReportsPage(BasePage):
    route, title = "reports", "Reports"


class SimulatorPage(BasePage):
    route, title = "simulator", "Food reaction simulator"


class AiPage(BasePage):
    route, title = "ai", "AI centre"


class MorePage(BasePage):
    route, title = "more", "More"


class SimplePage(BasePage):
    def __init__(self, driver, route: str, title: str):
        super().__init__(driver)
        self.route, self.title = route, title


def shown_count(page) -> tuple[int, int]:
    """Reads 'N of M foods' on the food guide."""
    import re
    end = time.time() + 10
    while time.time() < end:
        for t in page.texts():
            m = re.match(r"^\s*(\d+) of (\d+) foods", t)
            if m:
                return int(m.group(1)), int(m.group(2))
        time.sleep(0.5)
    return -1, -1
