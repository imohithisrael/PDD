"""Authentication: sign in, sign up, password reset and sign out."""
from __future__ import annotations

import uuid

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys

from config import settings
from pages.app_pages import AppShell
from pages.auth_pages import ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage
from utils.case import case, params

M = "Authentication"


def new_email() -> str:
    return f"e2e-reg-{uuid.uuid4().hex[:12]}@example.com"


# ---------------------------------------------------------------- sign-in form, no account needed
@case("AUTH-001", M, "Sign-in page shows the form", "High", "Signed out", ["Open /login"], "Heading 'Sign in' with email and password fields")
def test_login_page_renders(guest):
    p = LoginPage(guest).open()
    assert p.heading() == "Sign in"
    assert p.find(By.ID, "email").get_attribute("type") == "email"
    assert p.find(By.ID, "password").get_attribute("type") == "password"


@case("AUTH-002", M, "Empty sign-in form shows both field errors", "High", "Signed out", ["Open /login", "Press Sign in with empty fields"], "'Enter a valid email' and 'Enter your password' appear and no request is sent")
def test_login_empty(guest):
    p = LoginPage(guest).open()
    p.click(p.button("Sign in"))
    p.wait_field_error("Enter a valid email")
    assert "Enter your password" in p.field_errors()
    assert p.path_now.endswith("/login")


@pytest.mark.parametrize("email", params("AUTH", M, [
    {"args": ("plainaddress",), "title": "Email without @ is rejected"},
    {"args": ("user@",), "title": "Email without domain is rejected"},
    {"args": ("@example.com",), "title": "Email without name part is rejected"},
    {"args": ("user name@example.com",), "title": "Email with a space is rejected"},
], start=3))
def test_login_bad_email(guest, email):
    p = LoginPage(guest).open()
    p.login(email, "whatever123")
    p.wait_field_error("Enter a valid email")


@case("AUTH-007", M, "Password is masked while typing", "High", "Signed out", ["Open /login", "Type a password"], "The password field is of type password")
def test_password_masked(guest):
    p = LoginPage(guest).open()
    pw = p.find(By.ID, "password")
    pw.send_keys("secret123")
    assert pw.get_attribute("type") == "password"


@case("AUTH-008", M, "Sign-in fields support password managers", "Low", "Signed out", ["Open /login", "Read autocomplete attributes"], "email and current-password autocomplete hints are set")
def test_login_autocomplete(guest):
    p = LoginPage(guest).open()
    assert p.find(By.ID, "email").get_attribute("autocomplete") == "email"
    assert p.find(By.ID, "password").get_attribute("autocomplete") == "current-password"


@case("AUTH-009", M, "Forgot password link opens the reset request page", "Medium", "Signed out", ["Open /login", "Click 'Forgot your password?'"], "/forgot-password opens")
def test_forgot_link(guest):
    p = LoginPage(guest).open()
    p.click(p.link("Forgot your password?"))
    assert p.wait_path("forgot-password")
    assert p.heading() == "Reset your password"


@case("AUTH-010", M, "Create one link opens the sign-up page", "Medium", "Signed out", ["Open /login", "Click 'Create one'"], "/register opens")
def test_register_link(guest):
    p = LoginPage(guest).open()
    p.click(p.link("Create one"))
    assert p.wait_path("register")


# ---------------------------------------------------------------- sign in against the live API
@case("AUTH-011", M, "Sign in with valid details", "Critical", "Test account exists", ["Open /login", "Enter the account email and password", "Press Sign in"], "The overview opens and greets the user by first name")
def test_login_success(guest, account):
    p = LoginPage(guest).open()
    p.login(account.email, account.password)
    assert p.wait_path("app")
    assert p.heading().startswith("Hello, E2E")


@case("AUTH-012", M, "Wrong password is refused", "Critical", "Test account exists", ["Open /login", "Enter a wrong password", "Press Sign in"], "'Email or password is incorrect' and the user stays on /login")
def test_login_wrong_password(guest, account):
    p = LoginPage(guest).open()
    p.login(account.email, "Wrong-password-1")
    assert "Email or password is incorrect" in p.form_error(settings.API_WAIT)
    assert p.path_now.endswith("/login")


@case("AUTH-013", M, "Unknown email gets the same message as a wrong password", "High", "API reachable", ["Open /login", "Enter an email with no account"], "The same generic message, so accounts cannot be discovered")
def test_login_unknown_email(guest, api_ready):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")
    p = LoginPage(guest).open()
    p.login(new_email(), "Whatever-123")
    assert "Email or password is incorrect" in p.form_error(settings.API_WAIT)


@case("AUTH-014", M, "Email is not case sensitive", "Medium", "Test account exists", ["Sign in with the email in capitals"], "Sign-in succeeds")
def test_login_uppercase(guest, account):
    p = LoginPage(guest).open()
    p.login(account.email.upper(), account.password)
    assert p.wait_path("app")


@case("AUTH-015", M, "Spaces around the email are ignored", "Low", "Test account exists", ["Sign in with spaces before and after the email"], "Sign-in succeeds")
def test_login_trimmed(guest, account):
    p = LoginPage(guest).open()
    p.login(f"  {account.email}  ", account.password)
    assert p.wait_path("app")


@case("AUTH-016", M, "Welcome message after sign-in", "Low", "Test account exists", ["Sign in"], "A 'Welcome back' message appears")
def test_login_toast(guest, account):
    p = LoginPage(guest).open()
    p.login(account.email, account.password)
    assert p.wait_toast("Welcome back")


@case("AUTH-017", M, "Returns to the requested page after sign-in", "High", "Signed out, test account exists", ["Open /app/water", "Get sent to /login", "Sign in"], "The water page opens, not the overview")
def test_login_return_to(guest, account):
    p = LoginPage(guest)
    guest.get(settings.url("app/water"))
    assert p.wait_path("login")
    p.login(account.email, account.password)
    assert p.wait_path("app/water")


@case("AUTH-018", M, "Credentials never appear in the address bar", "Critical", "Test account exists", ["Sign in", "Read the URL"], "No email or password in the URL")
def test_no_credentials_in_url(guest, account):
    p = LoginPage(guest).open()
    p.login(account.email, account.password)
    p.wait_path("app")
    assert account.password not in guest.current_url and "password" not in guest.current_url.lower()


# ---------------------------------------------------------------- sign up
@case("AUTH-019", M, "Sign-up page shows the form", "High", "Signed out", ["Open /register"], "Name, email, password and a terms checkbox")
def test_register_renders(guest):
    p = RegisterPage(guest).open()
    assert p.heading() == "Create your account"
    for fid in ("name", "email", "password"):
        assert p.find(By.ID, fid).is_displayed()
    assert p.find(By.CSS_SELECTOR, "form input[type='checkbox']")


@case("AUTH-020", M, "Empty sign-up form lists every problem", "High", "Signed out", ["Open /register", "Press Create account"], "Errors for name, email, password and terms")
def test_register_empty(guest):
    p = RegisterPage(guest).open()
    p.submit()
    p.wait_field_error("Enter your name")
    errs = " ".join(p.field_errors())
    for msg in ("Enter a valid email", "Use at least 8 characters", "Please read and accept the terms"):
        assert msg in errs


@pytest.mark.parametrize("pw,msg", params("AUTH", M, [
    {"args": ("abc1", "Use at least 8 characters"), "title": "Password shorter than 8 characters is refused", "priority": "High"},
    {"args": ("12345678", "Include at least one letter"), "title": "Password without a letter is refused", "priority": "High"},
    {"args": ("abcdefgh", "Include at least one number"), "title": "Password without a number is refused", "priority": "High"},
], start=21))
def test_register_weak_password(guest, pw, msg):
    p = RegisterPage(guest).open()
    p.fill("Test", new_email(), pw).submit()
    p.wait_field_error(msg)


@case("AUTH-024", M, "Terms must be accepted", "High", "Signed out", ["Fill the form", "Leave the terms box unticked", "Submit"], "'Please read and accept the terms' and no account is created")
def test_register_terms(guest):
    p = RegisterPage(guest).open()
    p.fill("Test", new_email(), "Passw0rd-ok", agree=False).submit()
    p.wait_field_error("Please read and accept the terms")
    assert p.path_now.endswith("/register")


@case("AUTH-025", M, "New account goes to profile set-up", "Critical", "API reachable", ["Fill the sign-up form", "Submit"], "Account created and /onboarding opens")
def test_register_success(guest, api_ready, registered):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")
    email = new_email()
    registered(email, "Passw0rd-ok")
    p = RegisterPage(guest).open()
    p.fill("New Tester", email, "Passw0rd-ok").submit()
    assert p.wait_path("onboarding")
    assert p.heading() == "A little about you"


@case("AUTH-026", M, "An email can only be registered once", "High", "Test account exists", ["Sign up with an email that already has an account"], "'An account with this email already exists'")
def test_register_duplicate(guest, account):
    p = RegisterPage(guest).open()
    p.fill("Copy", account.email, "Passw0rd-ok").submit()
    assert p.has_text("An account with this email already exists", settings.API_WAIT)


@case("AUTH-027", M, "Sign in link on the sign-up page", "Low", "Signed out", ["Open /register", "Click 'Sign in'"], "/login opens")
def test_register_to_login(guest):
    p = RegisterPage(guest).open()
    # The page is loaded on demand, so wait for the link rather than looking once.
    p.click(p.clickable(By.XPATH, "//main//a[normalize-space(.)='Sign in'] | //div[contains(@class,'max-w-sm')]//a[normalize-space(.)='Sign in']"))
    assert p.wait_path("login")


@case("AUTH-028", M, "Terms link on the sign-up page", "Low", "Signed out", ["Open /register", "Click 'terms'"], "/terms opens")
def test_register_terms_link(guest):
    p = RegisterPage(guest).open()
    p.click(p.link("terms"))
    assert p.wait_path("terms")


@case("AUTH-029", M, "Privacy link on the sign-up page", "Low", "Signed out", ["Open /register", "Click 'privacy policy'"], "/privacy opens")
def test_register_privacy_link(guest):
    p = RegisterPage(guest).open()
    p.click(p.link("privacy policy"))
    assert p.wait_path("privacy")


@case("AUTH-030", M, "Password hint is shown on sign-up", "Low", "Signed out", ["Open /register"], "The rule 'At least 8 characters, with a letter and a number' is visible")
def test_register_hint(guest):
    p = RegisterPage(guest).open()
    assert p.has_text("At least 8 characters, with a letter and a number")


# ---------------------------------------------------------------- password reset
@case("AUTH-031", M, "Reset request page shows the form", "Medium", "Signed out", ["Open /forgot-password"], "Email field and 'Prepare reset link' button")
def test_forgot_renders(guest):
    p = ForgotPasswordPage(guest).open()
    assert p.heading() == "Reset your password"
    assert p.button("Prepare reset link")


@case("AUTH-032", M, "Reset request needs a valid email", "Medium", "Signed out", ["Open /forgot-password", "Enter 'nope'", "Submit"], "'Enter a valid email'")
def test_forgot_invalid(guest):
    p = ForgotPasswordPage(guest).open()
    p.request("nope")
    p.wait_field_error("Enter a valid email")


@case("AUTH-033", M, "Reset request does not reveal whether an email is registered", "High", "API reachable", ["Request a reset for an unknown email"], "The same neutral confirmation is shown")
def test_forgot_neutral(guest, api_ready):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")
    p = ForgotPasswordPage(guest).open()
    p.request(new_email())
    assert p.has_text("If that email has an account", settings.API_WAIT)


@case("AUTH-034", M, "Reset page without a token explains what to do", "Medium", "Signed out", ["Open /reset-password with no token"], "'Reset link missing' with a link to ask again")
def test_reset_no_token(guest):
    p = ResetPasswordPage(guest).open()
    assert p.heading() == "Reset link missing"
    assert p.link("Ask for a new link")


@case("AUTH-035", M, "New passwords must match", "Medium", "Signed out", ["Open /reset-password?token=x", "Type two different passwords", "Save"], "'Passwords do not match'")
def test_reset_mismatch(guest):
    p = ResetPasswordPage(guest).open("reset-password?token=abc")
    p.type(p.find(By.ID, "pw"), "Passw0rd-one").type(p.find(By.ID, "pw2"), "Passw0rd-two")
    p.click(p.button("Save new password"))
    p.wait_field_error("Passwords do not match")


@case("AUTH-036", M, "A made-up reset token is refused", "High", "API reachable", ["Open /reset-password?token=<random>", "Enter a valid new password twice", "Save"], "'This reset link is invalid or has expired'")
def test_reset_bad_token(guest, api_ready):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")
    p = ResetPasswordPage(guest).open("reset-password?token=" + uuid.uuid4().hex * 2)
    p.type(p.find(By.ID, "pw"), "Passw0rd-new1").type(p.find(By.ID, "pw2"), "Passw0rd-new1")
    p.click(p.button("Save new password"))
    assert p.has_text("This reset link is invalid or has expired", settings.API_WAIT)


# ---------------------------------------------------------------- onboarding and sign out
@case("AUTH-037", M, "New user can finish profile set-up", "High", "API reachable", ["Sign up", "Skip through the set-up steps", "Press Finish setup"], "The overview opens")
def test_onboarding_finish(guest, api_ready, registered):
    if not api_ready:
        pytest.skip("BLOCKED: API_URL is not set")
    email = new_email()
    registered(email, "Passw0rd-ok")
    p = RegisterPage(guest).open()
    p.fill("Onboard Tester", email, "Passw0rd-ok").submit()
    assert p.wait_path("onboarding")
    for _ in range(3):
        p.click(p.button("Continue"))
    p.click(p.button("Finish setup"))
    assert p.wait_path("app")


@case("AUTH-038", M, "Enter key submits the sign-in form", "Medium", "Test account exists", ["Type email and password", "Press Enter"], "Sign-in succeeds")
def test_login_enter_key(guest, account):
    p = LoginPage(guest).open()
    p.login(account.email, account.password, submit=False)
    guest.find_element(By.ID, "password").send_keys(Keys.ENTER)
    assert p.wait_path("app")


@case("AUTH-039", M, "Sign out ends the session", "Critical", "Signed in", ["Open the account menu", "Press Sign out", "Open /app"], "The user is sent to /login")
def test_sign_out(fresh_user):
    d, _ = fresh_user
    shell = AppShell(d).open()
    shell.sign_out()
    shell.wait_path("login")
    d.get(settings.url("app"))
    assert shell.wait_path("login")


@case("AUTH-040", M, "Back button after sign out does not show private pages", "High", "Signed in", ["Sign out", "Press the browser back button"], "The dashboard is not shown again; the user lands on /login")
def test_back_after_sign_out(fresh_user):
    d, _ = fresh_user
    shell = AppShell(d).open("app/meals")
    shell.sign_out()
    shell.wait_path("login")
    d.back()
    assert shell.wait_path("login")
