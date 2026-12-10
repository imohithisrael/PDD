"""Pages a visitor sees without signing in."""
from __future__ import annotations

from selenium.webdriver.common.by import By

from pages.base_page import BasePage

PUBLIC_ROUTES = {
    "": "Find out which foods sit well with you.",
    "features": "Features",
    "how-it-works": "How it works",
    "about": "About GutGenome",
    "pricing": "Pricing",
    "blog": "Blog",
    "contact": "Contact",
    "privacy": "Privacy policy",
    "terms": "Terms and conditions",
    "blog/fodmaps-and-indian-food": "FODMAPs and Indian food",
    "blog/bristol-stool-chart": "The Bristol stool chart in plain words",
    "blog/correlation-is-not-cause": "Reading your gut-brain page",
}


class LandingPage(BasePage):
    path = ""

    def site_nav_links(self) -> list[str]:
        return [a.text.strip() for a in self.d.find_elements(By.CSS_SELECTOR, "nav[aria-label='Site'] a") if a.text.strip()]


class ContactPage(BasePage):
    path = "contact"

    def fill(self, name: str = "", email: str = "", message: str = ""):
        self.type(self.by_label("Name"), name).type(self.by_label("Email"), email).type(self.by_label("Message"), message)
        return self

    def send(self):
        self.click(self.d.find_element(By.CSS_SELECTOR, "main form button.btn-primary, form button.btn-primary"))
        return self


class NotFoundPage(BasePage):
    HEADING = "This page does not exist"
