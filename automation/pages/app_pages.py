"""The signed-in part of the app: the shell (sidebar, header) and the tracker pages."""
from __future__ import annotations

import time

from selenium.webdriver.common.by import By

from config import settings
from pages.base_page import BasePage, xp_literal

# Every page in the signed-in sidebar with the heading it shows.
APP_ROUTES = {
    "app": None,  # "Hello, <name>"
    "app/analytics": "Analytics",
    "app/meals": "Meals",
    "app/symptoms": "Symptoms",
    "app/stool": "Stool",
    "app/water": "Water",
    "app/sleep-mood": "Sleep and mood",
    "app/cravings": "Cravings",
    "app/gut-twin": "Digital Gut Twin",
    "app/simulator": "Food reaction simulator",
    "app/ai": "AI centre",
    "app/gut-brain": "Gut-brain",
    "app/nutrients": "Nutrients",
    "app/meal-plan": "Meal planner",
    "app/reintroduction": "Reintroduction challenge",
    "app/probiotics": "Probiotic and fermented foods",
    "app/food-guide": "Indian food guide",
    "app/my-foods": "My foods",
    "app/reports": "Reports",
    "app/model-card": "Model card",
    "app/settings": "Profile and settings",
}


class AppShell(BasePage):
    path = "app"

    def sidebar_links(self) -> list[tuple[str, str]]:
        links = self.d.find_elements(By.CSS_SELECTOR, "nav[aria-label='Main'] a")
        return [(a.text.strip(), a.get_attribute("href")) for a in links if a.text.strip()]

    def go(self, label: str):
        self.click(self.clickable(By.XPATH, f"//nav[@aria-label='Main']//a[normalize-space(.)={xp_literal(label)}]"))
        self.wait_ready()
        return self

    def sign_out(self):
        self.click(self.button("Account menu"))
        self.click(self.button("Sign out"))
        return self


class RecordPage(BasePage):
    """A tracker page built on the shared record table (meals, symptoms, water, sleep, mood, stool)."""

    add_label = ""

    def rows(self) -> list[str]:
        return [r.text for r in self.d.find_elements(By.CSS_SELECTOR, "main table tbody tr")]

    def wait_rows(self, at_least: int = 1, timeout: float | None = None) -> list[str]:
        self.wait(timeout or settings.API_WAIT).until(lambda d: len(d.find_elements(By.CSS_SELECTOR, "main table tbody tr")) >= at_least)
        return self.rows()

    def wait_row_text(self, text: str, present: bool = True, timeout: float | None = None) -> bool:
        def check(d):
            found = any(text in r.text for r in d.find_elements(By.CSS_SELECTOR, "main table tbody tr"))
            return found == present
        try:
            self.wait(timeout or settings.API_WAIT).until(check)
            return True
        except Exception:  # noqa: BLE001
            return False

    def open_add(self):
        self.click(self.button(self.add_label))
        self.dialog()
        return self

    def edit_first(self, singular: str):
        self.click(self.button(f"Edit this {singular} record"))
        self.dialog()
        return self

    def delete_first(self, singular: str, confirm: bool = True):
        self.click(self.button(f"Delete this {singular} record"))
        dlg = self.visible(By.CSS_SELECTOR, "[role='alertdialog']")
        self.click(dlg.find_element(By.XPATH, ".//button[normalize-space(.)='Delete']" if confirm else ".//button[normalize-space(.)='Cancel']"))
        return self



class MealsPage(RecordPage):
    path = "app/meals"
    add_label = "Log a meal"

    def add_food(self, query: str, pick: str | None = None):
        box = self.by_label("Search foods")
        self.type(box, query)
        opt = self.clickable(By.XPATH, f"//*[@role='option'][contains(normalize-space(.), {xp_literal(pick or query)})]")
        self.click(opt)
        return self

    def search_results(self, query: str) -> list[str]:
        self.type(self.by_label("Search foods"), query)
        time.sleep(0.4)
        # The visible food name is the first text inside the option's name span.
        return self.d.execute_script(
            "return [...document.querySelectorAll(\"[role='listbox'] [role='option']\")].map(o => (o.querySelector('span.min-w-0')?.firstChild?.textContent || o.innerText).trim())"
        )


class SymptomsPage(RecordPage):
    path = "app/symptoms"
    add_label = "Log a symptom"


class WaterPage(RecordPage):
    path = "app/water"
    add_label = "Add water"


class SleepMoodPage(RecordPage):
    path = "app/sleep-mood"
    add_label = "Log sleep"


class StoolPage(RecordPage):
    path = "app/stool"
    add_label = "Log a bowel movement"


class CravingsPage(RecordPage):
    path = "app/cravings"
    add_label = "Log a craving"


class MyFoodsPage(RecordPage):
    path = "app/my-foods"
    add_label = "Save a food"


class FoodGuidePage(BasePage):
    path = "app/food-guide"

    def count_text(self) -> str:
        return self.visible(By.XPATH, "//main//p[contains(., ' foods') and contains(., ' of ')]").text


class SettingsPage(BasePage):
    path = "app/settings"


class SimulatorPage(BasePage):
    path = "app/simulator"
