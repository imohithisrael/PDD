"""Registration: the sign-up form, its checks, and the first-run profile setup."""
import uuid

from conftest import STATE, new_account
from data.test_data import WEAK_PASSWORDS
from pages.screens import OnboardingPage, RegisterPage, TodayPage
from utils.case import case

M = "Registration"


def register_screen(driver):
    p = RegisterPage(driver)
    p.deep_link("register")
    p.wait_text("Create account")
    return p


def email():
    return f"apm-reg-{uuid.uuid4().hex[:10]}@example.com"


@case("TC_REG_001", M, "Sign-up opens from the welcome screen", "Critical", "Signed out", ["Tap 'Create a free account'"], "'Create your account' form")
def test_open(signed_out, driver):
    signed_out.tap("Create a free account")
    assert RegisterPage(driver).wait_text("Create account")


@case("TC_REG_002", M, "Sign-up form has name, email and password", "High", "Signed out", ["Open sign-up"], "Three labelled inputs")
def test_fields(signed_out, driver):
    p = register_screen(driver)
    assert p.field("Name") and p.field("Email") and p.field("Password")


@case("TC_REG_003", M, "Terms switch starts off", "High", "Signed out", ["Open sign-up"], "The agreement switch is not on")
def test_terms_off(signed_out, driver):
    assert register_screen(driver).switch().get_attribute("checked") == "false"


@case("TC_REG_004", M, "Empty form shows every error", "High", "Signed out", ["Open sign-up", "Tap Create account"],
      "Name, email, password and terms errors")
def test_empty(signed_out, driver):
    p = register_screen(driver).submit()
    for msg in ("Enter your name", "Enter a valid email", "Use at least 8 characters", "Please read and accept the terms"):
        assert p.has(msg), msg


@case("TC_REG_005", M, "Terms must be accepted", "Critical", "Signed out", ["Fill every field", "Leave the switch off", "Create account"],
      "'Please read and accept the terms'")
def test_terms_required(signed_out, driver):
    p = register_screen(driver)
    p.fill("Reg Tester", email(), "Passw0rd-ok", agree=False).submit()
    assert p.has("Please read and accept the terms")


@case("TC_REG_006", M, "Short password is refused", "High", "Signed out", ["Password 'short1'", "Create account"], "'Use at least 8 characters'", data="short1")
def test_short_password(signed_out, driver):
    p = register_screen(driver)
    p.fill("Reg Tester", email(), WEAK_PASSWORDS[0][0]).submit()
    assert p.has(WEAK_PASSWORDS[0][1])


@case("TC_REG_007", M, "Password without a number is refused", "High", "Signed out", ["Password 'onlyletters'", "Create account"], "'Include at least one number'",
      data="onlyletters")
def test_no_number(signed_out, driver):
    p = register_screen(driver)
    p.fill("Reg Tester", email(), WEAK_PASSWORDS[1][0]).submit()
    assert p.has(WEAK_PASSWORDS[1][1])


@case("TC_REG_008", M, "Password without a letter is refused", "High", "Signed out", ["Password '12345678'", "Create account"], "'Include at least one letter'",
      data="12345678")
def test_no_letter(signed_out, driver):
    p = register_screen(driver)
    p.fill("Reg Tester", email(), WEAK_PASSWORDS[2][0]).submit()
    assert p.has(WEAK_PASSWORDS[2][1])


@case("TC_REG_009", M, "Badly formed email is refused", "High", "Signed out", ["Email 'reg@bad'", "Create account"], "'Enter a valid email'", data="reg@bad")
def test_bad_email(signed_out, driver):
    p = register_screen(driver)
    p.fill("Reg Tester", "reg@bad", "Passw0rd-ok").submit()
    assert p.has("Enter a valid email")


@case("TC_REG_010", M, "Name of only spaces is refused", "Medium", "Signed out", ["Name '   '", "Create account"], "'Enter your name'")
def test_blank_name(signed_out, driver):
    p = register_screen(driver)
    p.fill("   ", email(), "Passw0rd-ok").submit()
    assert p.has("Enter your name")


@case("TC_REG_011", M, "Password hint is shown", "Low", "Signed out", ["Open sign-up"], "'At least 8 characters, with a letter and a number.'")
def test_hint(signed_out, driver):
    assert register_screen(driver).has("At least 8 characters, with a letter and a number.")


@case("TC_REG_012", M, "Email already in use is refused", "Critical", "An account exists", ["Sign up with that account's email"],
      "'An account with this email already exists'")
def test_duplicate(signed_out, driver, api_up):
    acc = new_account()
    p = register_screen(driver)
    p.fill("Copy", acc.email, "Passw0rd-ok").submit()
    assert p.wait_text("An account with this email already exists", contains=True)


@case("TC_REG_013", M, "Valid sign-up opens the profile setup", "Critical", "Signed out", ["Fill name, email, password", "Accept terms", "Create account"],
      "'Set up your profile' step 1")
def test_register_ok(signed_out, driver, api_up):
    p = register_screen(driver)
    p.fill("Reg Tester", email(), "Passw0rd-ok").submit()
    STATE["who"] = "new"
    assert OnboardingPage(driver).wait_text("A little about you")


@case("TC_REG_014", M, "Profile setup is prefilled with the name", "Medium", "Just signed up", ["Look at 'Display name'"], "The name typed at sign-up")
def test_onboarding_name(driver):
    p = OnboardingPage(driver)
    assert p.has("A little about you", timeout=5)
    assert "Reg Tester" in p.value("Display name")


@case("TC_REG_015", M, "Continue moves to the eating step", "High", "Profile setup step 1", ["Tap Continue"], "'How you eat'")
def test_onboarding_next(driver):
    p = OnboardingPage(driver)
    p.hide_keyboard().tap("Continue")
    assert p.wait_text("How you eat")


@case("TC_REG_016", M, "Skip moves on without answering", "Medium", "Profile setup step 2", ["Tap Skip"], "'Your usual day'")
def test_onboarding_skip(driver):
    p = OnboardingPage(driver)
    p.tap("Skip")
    assert p.wait_text("Your usual day")


@case("TC_REG_017", M, "Back returns to the previous step", "Medium", "Profile setup step 3", ["Tap Back"], "'How you eat' again")
def test_onboarding_back(driver):
    p = OnboardingPage(driver)
    p.tap("Back")
    assert p.wait_text("How you eat")


@case("TC_REG_018", M, "Finishing setup opens Today", "Critical", "Profile setup", ["Continue through the steps", "Finish setup"], "Today screen and a toast")
def test_onboarding_finish(driver):
    p = OnboardingPage(driver)
    for _ in range(3):
        if p.has("Finish setup", timeout=1, scroll=True):
            break
        p.tap("Continue")
    p.tap("Finish setup")
    assert p.toast("Profile saved", timeout=30) or TodayPage(driver).has("Mood and stress", timeout=30)
    STATE["who"] = "new"


@case("TC_REG_019", M, "'Read the terms' opens the terms", "Medium", "Signed out", ["Open sign-up", "Tap 'Read the terms'"], "'Terms and conditions'")
def test_read_terms(signed_out, driver):
    p = register_screen(driver)
    p.tap("Read the terms")
    assert p.wait_text("Terms and conditions")


@case("TC_REG_020", M, "Sign-up links back to sign-in", "Medium", "Signed out", ["Open sign-up", "Tap 'Already have an account? Sign in'"], "Sign-in form")
def test_to_login(signed_out, driver):
    p = register_screen(driver)
    p.tap("Already have an account? Sign in")
    assert p.wait_text("Forgot your password?")
