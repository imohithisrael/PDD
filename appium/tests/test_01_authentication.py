"""Authentication: welcome screen, sign-in, the demo, password reset, sign-out."""
import time

from config import settings
from conftest import STATE, new_account
from pages.screens import ForgotPage, LoginPage, MorePage, TodayPage
from utils.case import case

M = "Authentication"


def login_screen(driver):
    p = LoginPage(driver)
    p.deep_link("login")
    p.wait_text("Forgot your password?")
    return p


@case("TC_AUTH_001", M, "Welcome screen offers the demo", "Critical", "App installed, signed out", ["Launch the app"], "'Try the demo' button is shown")
def test_welcome_demo_button(signed_out):
    assert signed_out.has("Try the demo")


@case("TC_AUTH_002", M, "Welcome screen offers sign in", "High", "Signed out", ["Launch the app"], "'Sign in' button is shown")
def test_welcome_sign_in(signed_out):
    assert signed_out.has("Sign in")


@case("TC_AUTH_003", M, "Welcome screen offers sign up", "High", "Signed out", ["Launch the app"], "'Create a free account' button is shown")
def test_welcome_sign_up(signed_out):
    assert signed_out.has("Create a free account")


@case("TC_AUTH_004", M, "Welcome screen explains the app", "Low", "Signed out", ["Launch the app"], "Headline about finding which foods sit well")
def test_welcome_headline(signed_out):
    assert signed_out.has("Find out which foods sit well with you.")


@case("TC_AUTH_005", M, "Sign in button opens the sign-in screen", "Critical", "Signed out", ["Tap 'Sign in' on the welcome screen"], "Sign-in form with Email and Password")
def test_open_login(signed_out, driver):
    signed_out.tap("Sign in")
    p = LoginPage(driver)
    assert p.field("Email", 15) and p.field("Password")


@case("TC_AUTH_006", M, "Sign-in screen has an email field", "High", "Signed out", ["Open the sign-in screen"], "Email input present")
def test_login_email_field(signed_out, driver):
    assert login_screen(driver).field("Email")


@case("TC_AUTH_007", M, "Sign-in screen has a password field", "High", "Signed out", ["Open the sign-in screen"], "Password input present")
def test_login_password_field(signed_out, driver):
    assert login_screen(driver).field("Password")


@case("TC_AUTH_008", M, "Password input hides what is typed", "Critical", "Signed out", ["Open sign-in", "Type a password"], "Password field is a masked input")
def test_password_masked(signed_out, driver):
    p = login_screen(driver)
    p.type("Password", "Secret123")
    assert p.field("Password").get_attribute("password") == "true"


@case("TC_AUTH_009", M, "Empty form shows an email error", "High", "Signed out", ["Open sign-in", "Tap Sign in with empty fields"], "'Enter a valid email'")
def test_empty_email_error(signed_out, driver):
    p = login_screen(driver)
    p.submit()
    assert p.has("Enter a valid email")


@case("TC_AUTH_010", M, "Empty form shows a password error", "High", "Signed out", ["Open sign-in", "Tap Sign in with empty fields"], "'Enter your password'")
def test_empty_password_error(signed_out, driver):
    p = login_screen(driver)
    p.submit()
    assert p.has("Enter your password")


@case("TC_AUTH_011", M, "Badly formed email is rejected before sending", "High", "Signed out", ["Enter 'not-an-email'", "Tap Sign in"], "'Enter a valid email'",
      data="not-an-email / Passw0rd-ok")
def test_bad_email_format(signed_out, driver):
    p = login_screen(driver)
    p.fill("not-an-email", "Passw0rd-ok").submit()
    assert p.has("Enter a valid email")


@case("TC_AUTH_012", M, "Wrong password is refused", "Critical", "A registered account", ["Enter the right email and a wrong password", "Tap Sign in"],
      "'Email or password is incorrect' and still on sign-in")
def test_wrong_password(signed_out, driver, api_up):
    acc = new_account()
    p = login_screen(driver)
    p.fill(acc.email, "Wrong-Passw0rd").submit()
    assert p.wait_text("Email or password is incorrect", contains=True)
    assert p.has("Forgot your password?", scroll=False)


@case("TC_AUTH_013", M, "Unknown email gets the same message as a wrong password", "High", "Signed out",
      ["Enter an email with no account", "Tap Sign in"], "Same generic message, no hint that the account does not exist")
def test_unknown_email(signed_out, driver, api_up):
    p = login_screen(driver)
    p.fill("nobody-here-12345@example.com", "Passw0rd-ok").submit()
    assert p.wait_text("Email or password is incorrect", contains=True)


@case("TC_AUTH_014", M, "Valid details sign in and open Today", "Critical", "A registered account", ["Enter email and password", "Tap Sign in"], "Today screen opens")
def test_valid_login(signed_out, driver, api_up):
    acc = new_account()
    login_screen(driver).sign_in(acc.email, acc.password)
    STATE["who"], STATE["account"] = "user", acc
    assert TodayPage(driver).has("Today")


@case("TC_AUTH_015", M, "Signing in greets the user by first name", "Medium", "A registered account", ["Sign in"], "Toast 'Welcome back, Appium'")
def test_welcome_toast(signed_out, driver, api_up):
    acc = new_account()
    p = login_screen(driver)
    p.fill(acc.email, acc.password).submit()
    STATE["who"], STATE["account"] = "user", acc
    assert p.toast("Welcome back, Appium")


@case("TC_AUTH_016", M, "Email with spaces around it still signs in", "Medium", "A registered account", ["Type the email with leading and trailing spaces", "Sign in"],
      "Today screen opens")
def test_email_trimmed(signed_out, driver, api_up):
    acc = new_account()
    login_screen(driver).sign_in(f"  {acc.email}  ", acc.password)
    STATE["who"], STATE["account"] = "user", acc
    assert TodayPage(driver).has("Today")


@case("TC_AUTH_017", M, "Email in capitals still signs in", "Medium", "A registered account", ["Type the email in upper case", "Sign in"], "Today screen opens")
def test_email_case_insensitive(signed_out, driver, api_up):
    acc = new_account()
    login_screen(driver).sign_in(acc.email.upper(), acc.password)
    STATE["who"], STATE["account"] = "user", acc
    assert TodayPage(driver).has("Today")


@case("TC_AUTH_018", M, "Password is case sensitive", "High", "A registered account", ["Type the password in lower case", "Sign in"], "Refused")
def test_password_case_sensitive(signed_out, driver, api_up):
    acc = new_account()
    p = login_screen(driver)
    p.fill(acc.email, acc.password.lower()).submit()
    assert p.wait_text("Email or password is incorrect", contains=True)


@case("TC_AUTH_019", M, "Injection text in the email field is treated as a bad email", "High", "Signed out", ["Type ' OR 1=1 -- as the email", "Sign in"],
      "'Enter a valid email', the app keeps running", data="' OR 1=1 --")
def test_injection_email(signed_out, driver):
    p = login_screen(driver)
    p.fill("' OR 1=1 --", "x").submit()
    assert p.has("Enter a valid email") and p.app_running()


@case("TC_AUTH_020", M, "Only spaces in the email is an error", "Medium", "Signed out", ["Type spaces as the email", "Sign in"], "'Enter a valid email'")
def test_spaces_email(signed_out, driver):
    p = login_screen(driver)
    p.fill("     ", "Passw0rd-ok").submit()
    assert p.has("Enter a valid email")


@case("TC_AUTH_021", M, "Fixing the email clears its error", "Low", "Signed out", ["Submit a bad email", "Correct it", "Submit again with no password"],
      "The email error is gone; only the password error remains")
def test_error_clears(signed_out, driver):
    p = login_screen(driver)
    p.fill("bad", "").submit()
    assert p.has("Enter a valid email")
    p.type("Email", "someone@example.com")
    p.submit()
    assert p.has("Enter your password") and not p.has("Enter a valid email", timeout=1, scroll=False)


@case("TC_AUTH_022", M, "Sign-in screen links to password reset", "High", "Signed out", ["Open sign-in", "Tap 'Forgot your password?'"], "'Reset your password' screen")
def test_login_to_forgot(signed_out, driver):
    p = login_screen(driver)
    p.tap("Forgot your password?")
    assert p.wait_text("Send reset link")


@case("TC_AUTH_023", M, "Sign-in screen links to sign-up", "High", "Signed out", ["Open sign-in", "Tap 'No account yet? Create one'"], "Sign-up form")
def test_login_to_register(signed_out, driver):
    p = login_screen(driver)
    p.tap("No account yet? Create one")
    assert p.wait_text("Create account")


@case("TC_AUTH_024", M, "Sign-in screen offers the demo too", "Medium", "Signed out", ["Open sign-in", "Scroll down"], "'Just looking around?' with a demo button")
def test_login_demo_offer(signed_out, driver):
    p = login_screen(driver)
    assert p.has("Just looking around?") and p.has("Try the demo")


@case("TC_AUTH_025", M, "Back from sign-in returns to welcome", "Medium", "Signed out", ["Tap Sign in on welcome", "Press Back"], "Welcome screen")
def test_back_from_login(signed_out, driver):
    signed_out.tap("Sign in")
    LoginPage(driver).wait_text("Forgot your password?")
    LoginPage(driver).back()
    assert signed_out.has("Try the demo", timeout=10)


@case("TC_AUTH_026", M, "Reset screen has an email field and button", "High", "Signed out", ["Open 'Reset your password'"], "Email input and 'Send reset link'")
def test_forgot_form(signed_out, driver):
    p = ForgotPage(driver)
    p.deep_link("forgot-password")
    assert p.wait_text("Send reset link") and p.field("Email")


@case("TC_AUTH_027", M, "Reset with a bad email shows an error", "Medium", "Signed out", ["Open reset", "Type 'abc'", "Send"], "'Enter a valid email'", data="abc")
def test_forgot_bad_email(signed_out, driver):
    p = ForgotPage(driver)
    p.deep_link("forgot-password")
    p.wait_text("Send reset link")
    p.type("Email", "abc").hide_keyboard().tap("Send reset link")
    assert p.has("Enter a valid email")


@case("TC_AUTH_028", M, "Reset with a valid email confirms without revealing accounts", "High", "Signed out", ["Open reset", "Type an email", "Send"],
      "'If that email has an account, a reset link has been sent'")
def test_forgot_sent(signed_out, driver, api_up):
    p = ForgotPage(driver)
    p.deep_link("forgot-password")
    p.wait_text("Send reset link")
    p.type("Email", "nobody-reset@example.com").hide_keyboard().tap("Send reset link")
    assert p.wait_text("If that email has an account", contains=True)


@case("TC_AUTH_029", M, "Demo button opens a demo with records", "Critical", "Signed out", ["Tap 'Try the demo'"], "Today screen with the demo's records")
def test_demo_start(signed_out, driver, api_up):
    t = signed_out.start_demo()
    STATE["who"] = "demo"
    assert t.has("Mood and stress", timeout=20)


@case("TC_AUTH_030", M, "Signed-in user is sent past the sign-in screen", "High", "Signed in", ["Open the sign-in screen by link"], "Today screen instead")
def test_signed_in_skips_login(user, driver):
    p = LoginPage(driver)
    p.deep_link("login")
    assert TodayPage(driver).wait_text("Mood and stress")


@case("TC_AUTH_031", M, "Signed-in user is sent past the welcome screen", "High", "Signed in", ["Open the welcome screen by link"], "Today screen instead")
def test_signed_in_skips_welcome(user, driver):
    p = LoginPage(driver)
    p.deep_link("welcome")
    assert TodayPage(driver).wait_text("Mood and stress")


@case("TC_AUTH_032", M, "Signed-in user is sent past the sign-up screen", "Medium", "Signed in", ["Open the sign-up screen by link"], "Today screen instead")
def test_signed_in_skips_register(user, driver):
    p = LoginPage(driver)
    p.deep_link("register")
    assert TodayPage(driver).wait_text("Mood and stress")


@case("TC_AUTH_033", M, "More screen shows who is signed in", "Medium", "Signed in", ["Open More"], "The account's email is shown")
def test_more_shows_email(user, driver):
    p = MorePage(driver).open()
    assert p.has(user.email)


@case("TC_AUTH_034", M, "Cancelling sign-out keeps the session", "High", "Signed in", ["More", "Sign out", "Cancel"], "Still on More, still signed in")
def test_sign_out_cancel(user, driver):
    p = MorePage(driver).open()
    p.tap("Sign out")
    p.wait_text("Sign out?")
    p.tap("Cancel")
    assert p.has("Profile and settings") and p.has(user.email)


@case("TC_AUTH_035", M, "Sign out returns to the welcome screen", "Critical", "Signed in", ["More", "Sign out", "Confirm"], "Welcome screen")
def test_sign_out(user, driver):
    p = MorePage(driver).open()
    p.tap("Sign out")
    p.wait_text("Sign out?")
    btns = driver.find_elements("-android uiautomator", 'new UiSelector().description("Sign out").clickable(true)')
    btns[-1].click()
    STATE["who"] = None
    assert p.wait_text("Try the demo")


@case("TC_AUTH_036", M, "After sign-out, private screens are closed", "Critical", "Just signed out", ["Open the meals screen by link"], "Welcome screen instead")
def test_after_sign_out_redirect(signed_out, driver):
    signed_out.deep_link("meals")
    assert signed_out.wait_text("Try the demo")


@case("TC_AUTH_037", M, "Signing in again after sign-out works", "High", "Signed out, account exists", ["Sign in", "Sign out", "Sign in again"], "Today screen")
def test_sign_in_again(signed_out, driver, api_up):
    acc = new_account()
    login_screen(driver).sign_in(acc.email, acc.password)
    m = MorePage(driver).open()
    m.tap("Sign out")
    m.wait_text("Sign out?")
    driver.find_elements("-android uiautomator", 'new UiSelector().description("Sign out").clickable(true)')[-1].click()
    m.wait_text("Try the demo")
    login_screen(driver).sign_in(acc.email, acc.password)
    STATE["who"], STATE["account"] = "user", acc
    assert TodayPage(driver).has("Today")


@case("TC_AUTH_038", M, "Session survives closing and reopening the app", "Critical", "Signed in", ["Close the app", "Open it again"], "Still signed in on Today")
def test_session_survives_restart(user, driver):
    driver.terminate_app(settings.APP_PACKAGE)
    time.sleep(1)
    driver.activate_app(settings.APP_PACKAGE)
    assert TodayPage(driver).wait_text("Mood and stress", timeout=settings.API_WAIT)


@case("TC_AUTH_039", M, "Sign-in screen title", "Low", "Signed out", ["Open the sign-in screen"], "Header reads 'Sign in'")
def test_login_title(signed_out, driver):
    p = login_screen(driver)
    assert p.has("Sign in", scroll=False)


@case("TC_AUTH_040", M, "Half-written emails are rejected", "Medium", "Signed out", ["Type 'user@' then '@example.com'", "Sign in each time"], "'Enter a valid email' both times",
      data="user@ / @example.com")
def test_half_emails(signed_out, driver):
    p = login_screen(driver)
    for email in ("user@", "@example.com"):
        p.fill(email, "Passw0rd-ok").submit()
        assert p.has("Enter a valid email")
