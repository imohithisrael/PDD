"""Sign in, sign up and password reset screens."""
from __future__ import annotations

from selenium.webdriver.common.by import By

from pages.base_page import BasePage


class LoginPage(BasePage):
    path = "login"

    def login(self, email: str, password: str, submit: bool = True):
        self.type(self.visible(By.ID, "email"), email)
        self.type(self.d.find_element(By.ID, "password"), password)
        if submit:
            self.click(self.button("Sign in"))
        return self

    def form_error(self, timeout: float | None = None) -> str:
        return self.visible(By.CSS_SELECTOR, "form p.field-error[role='alert']:not([id])", timeout).text


class RegisterPage(BasePage):
    path = "register"

    def fill(self, name: str = "", email: str = "", password: str = "", agree: bool = True):
        self.type(self.visible(By.ID, "name"), name)
        self.type(self.d.find_element(By.ID, "email"), email)
        self.type(self.d.find_element(By.ID, "password"), password)
        box = self.d.find_element(By.CSS_SELECTOR, "form input[type='checkbox']")
        if box.is_selected() != agree:
            self.click(box)
        return self

    def submit(self):
        self.click(self.button("Create account"))
        return self


class ForgotPasswordPage(BasePage):
    path = "forgot-password"

    def request(self, email: str):
        self.type(self.visible(By.ID, "email"), email)
        self.click(self.button("Prepare reset link"))
        return self


class ResetPasswordPage(BasePage):
    path = "reset-password"
