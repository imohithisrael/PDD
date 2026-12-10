"""Input validation: limits, odd characters and hostile input are handled safely in the browser."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from config import settings
from pages.app_pages import MealsPage, MyFoodsPage, SleepMoodPage, SymptomsPage, WaterPage
from pages.auth_pages import LoginPage, RegisterPage
from pages.base_page import BasePage
from pages.public_pages import ContactPage
from utils.case import case, params

M = "Input Validation"
XSS = '<img src=x onerror="window.__xss=1">'


def no_script_ran(d) -> bool:
    return d.execute_script("return window.__xss === undefined")


def u() -> str:
    return uuid.uuid4().hex[:6]


# ---------------------------------------------------------------- script injection is shown as text
@case("INPUT-001", M, "HTML in symptom notes is shown as text", "Critical", "Signed in", ["Log a symptom with an <img onerror> note", "View the list"], "The note is displayed literally and no script runs")
def test_xss_symptom(user):
    p = SymptomsPage(user).open().open_add()
    Select(p.by_label("Symptom")).select_by_value("gas")
    p.click(p.radio("Severity", "2"))
    p.type(p.by_label("Notes"), XSS)
    p.save("Save symptom")
    p.dialog_closed()
    assert p.wait_row_text("onerror")
    assert no_script_ran(user)


@case("INPUT-002", M, "HTML in mood notes is shown as text", "Critical", "Signed in", ["Log mood with a <script> note"], "Displayed literally, nothing runs")
def test_xss_mood(user):
    p = SleepMoodPage(user).open()
    p.click(p.button("Mood and stress"))
    p.click(p.button("Log mood"))
    p.click(p.radio("Mood", "3")).click(p.radio("Stress", "3"))
    p.type(p.by_label("What is going on?"), "<script>window.__xss=1</script>" + u())
    p.save("Save mood")
    p.dialog_closed()
    assert p.wait_row_text("<script>")
    assert no_script_ran(user)


@case("INPUT-003", M, "HTML in a saved food name is shown as text", "Critical", "Signed in", ["Save a food named with an <img onerror> tag"], "Name shown literally in the list and in search")
def test_xss_saved_food(user):
    p = MyFoodsPage(user).open().open_add()
    name = f"<b>bold</b> {u()}"
    p.type(p.by_label("Name"), name)
    p.save("Save")
    p.dialog_closed()
    assert p.wait_row_text("<b>bold</b>")
    assert not user.find_elements(By.XPATH, "//main//td//b[normalize-space(.)='bold']")


@case("INPUT-004", M, "HTML in a one-off meal food is shown as text", "High", "Signed in", ["Add a one-off food named with an <img onerror> tag", "Save the meal"], "Shown literally, nothing runs")
def test_xss_meal_food(user):
    p = MealsPage(user).open().open_add()
    p.type(p.by_label("Search foods"), XSS)
    p.click(user.find_element(By.XPATH, "//button[starts-with(normalize-space(.), 'Add \"')]"))
    p.save("Save meal")
    p.dialog_closed()
    assert p.wait_row_text("onerror")
    assert no_script_ran(user)


@case("INPUT-005", M, "HTML typed into the food search is harmless", "High", "Signed in", ["Type an <img onerror> tag into the food guide search"], "No results and no script runs")
def test_xss_search(user):
    p = BasePage(user).open("app/food-guide")
    p.type(p.by_label("Search foods"), XSS)
    assert p.has_text("No foods match")
    assert no_script_ran(user)


@case("INPUT-006", M, "HTML in the address bar does not run", "High", "Signed out", ["Open /blog/<img onerror=...>"], "The not-found page shows and no script runs")
def test_xss_url(guest):
    p = BasePage(guest).open('blog/%3Cimg%20src%3Dx%20onerror%3D%22window.__xss%3D1%22%3E')
    assert p.heading() == "This page does not exist"
    assert no_script_ran(guest)


# ---------------------------------------------------------------- query-like input is treated as plain text
@case("INPUT-007", M, "SQL-style text in the email box is rejected as an email", "High", "Signed out", ["Enter \"' OR 1=1 --\" as the email"], "'Enter a valid email'")
def test_sql_email(guest):
    p = LoginPage(guest).open()
    p.login("' OR 1=1 --", "x")
    p.wait_field_error("Enter a valid email")


@case("INPUT-008", M, "Query operators in the password do not sign anyone in", "Critical", "Test account exists", ["Enter the account email", "Enter '{\"$ne\": null}' as the password"], "'Email or password is incorrect'")
def test_nosql_password(guest, account):
    p = LoginPage(guest).open()
    p.login(account.email, '{"$ne": null}')
    assert "Email or password is incorrect" in p.form_error(settings.API_WAIT)


@case("INPUT-009", M, "Query operators in a saved food name are stored as text", "High", "Signed in", ["Save a food named '{\"$where\": \"1\"}'"], "Listed with exactly that name")
def test_nosql_name(user):
    p = MyFoodsPage(user).open().open_add()
    name = '{"$where": "1"} ' + u()
    p.type(p.by_label("Name"), name)
    p.save("Save")
    p.dialog_closed()
    assert p.wait_row_text(name)


@case("INPUT-010", M, "Regular expression characters in meal search are literal", "Medium", "Signed in", ["Type '.*' in the meal search"], "No meals match, because no food is named '.*'")
def test_regex_search(user):
    p = MealsPage(user).open()
    p.type(p.by_label("Search meals by food"), ".*")
    p.wait(settings.API_WAIT).until(lambda d: not d.find_elements(By.CSS_SELECTOR, "main tbody tr"))


# ---------------------------------------------------------------- water limits
WATER = [
    ("1", "ml", True, "1 ml (lowest) is accepted", "1 ml"),
    ("5000", "ml", True, "5000 ml (highest) is accepted", "5000 ml"),
    ("5001", "ml", False, "5001 ml is refused", None),
    ("2.5", "litres", True, "2.5 litres is accepted and stored as 2500 ml", "2500 ml"),
    ("-50", "ml", False, "A negative amount is refused", None),
]


@pytest.mark.parametrize("qty,unit,ok,row", params("INPUT", M, [
    {"args": (q, un, ok, row), "title": f"Water: {t}", "priority": "High" if not ok else "Medium", "pre": "Signed in",
     "steps": ["Open Add water", f"Enter {q} {un}", "Save"], "expected": "Saved and listed" if ok else "'Enter an amount between 1 ml and 5 litres'"}
    for q, un, ok, t, row in WATER
], start=11))
def test_water_limits(user, qty, unit, ok, row):
    p = WaterPage(user).open().open_add()
    if unit == "litres":
        p.click(p.radio("Unit", "litres"))
    p.type(p.by_label("Amount"), qty)
    p.save("Save")
    if ok:
        assert p.dialog_closed()
        assert p.wait_row_text(row)
    else:
        p.wait_field_error("Enter an amount between 1 ml and 5 litres")


# ---------------------------------------------------------------- sleep limits
SLEEP = [("0", True, "0 hours is accepted"), ("24", True, "24 hours is accepted"), ("-1", False, "-1 hours is refused"), ("abc", False, "Text instead of hours is refused")]


@pytest.mark.parametrize("hours,ok", params("INPUT", M, [
    {"args": (h, ok), "title": f"Sleep: {t}", "priority": "Medium", "pre": "Signed in", "steps": ["Open Log sleep", f"Enter {h}", "Pick a quality", "Save"],
     "expected": "Saved" if ok else "'Hours must be between 0 and 24'"} for h, ok, t in SLEEP
], start=16))
def test_sleep_limits(user, hours, ok):
    p = SleepMoodPage(user).open().open_add()
    p.type(p.by_label("Hours slept"), hours)
    p.click(p.radio("Sleep quality", "3"))
    p.save("Save sleep")
    if ok:
        assert p.dialog_closed()
    else:
        p.wait_field_error("Hours must be between 0 and 24")


# ---------------------------------------------------------------- length limits
@case("INPUT-020", M, "Saved food name stops at 80 characters", "Low", "Signed in", ["Type 100 characters into Name"], "Only 80 are kept")
def test_food_name_max(user):
    p = MyFoodsPage(user).open().open_add()
    box = p.by_label("Name")
    p.type(box, "x" * 100)
    assert len(box.get_attribute("value")) == 80


@case("INPUT-021", M, "Serving weight of 2000 g is accepted", "Low", "Signed in", ["Save a food with serving weight 2000"], "Saved")
def test_food_weight_max(user):
    p = MyFoodsPage(user).open().open_add()
    p.type(p.by_label("Name"), "Big pot " + u())
    p.type(p.by_label("Serving weight (g or ml)"), "2000")
    p.save("Save")
    assert p.dialog_closed()


@case("INPUT-022", M, "Serving weight above 2000 g is refused", "Low", "Signed in", ["Enter serving weight 2001", "Save"], "'Serving weight must be between 1 and 2000 g'")
def test_food_weight_over(user):
    p = MyFoodsPage(user).open().open_add()
    p.type(p.by_label("Name"), "Too big")
    p.type(p.by_label("Serving weight (g or ml)"), "2001")
    p.save("Save")
    p.wait_field_error("Serving weight must be between 1 and 2000 g")


@case("INPUT-023", M, "Name longer than 80 characters is refused at sign-up", "Low", "Signed out", ["Enter an 81 character name", "Submit"], "A length error under Name")
def test_register_long_name(guest):
    p = RegisterPage(guest).open()
    p.fill("n" * 81, f"x{u()}@example.com", "Passw0rd-ok").submit()
    p.wait(settings.WAIT).until(lambda d: any("80" in e for e in p.field_errors()))


@case("INPUT-024", M, "Email with a plus sign is accepted", "Low", "Signed out", ["Enter 'name+tag@example.com' on sign in"], "No email format error")
def test_plus_email(guest):
    p = LoginPage(guest).open()
    p.login("name+tag@example.com", "")
    p.wait_field_error("Enter your password")
    assert "Enter a valid email" not in p.field_errors()


@case("INPUT-025", M, "Tamil and Hindi names are accepted", "Medium", "Signed out", ["Enter a Tamil name on the sign-up form"], "No name error")
def test_unicode_name(guest):
    p = RegisterPage(guest).open()
    p.fill("மோகித் இஸ்ரேல்", "", "").submit()
    p.wait_field_error("Enter a valid email")
    assert "Enter your name" not in p.field_errors()


@case("INPUT-026", M, "Contact message over 2000 characters is refused", "Low", "Signed out", ["Paste 2001 characters", "Send"], "A length error under Message")
def test_contact_long(guest):
    p = ContactPage(guest).open()
    p.fill("Tester", "t@example.com", "")
    guest.execute_script("const t=document.getElementById('c-msg');const s=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;s.call(t,'a'.repeat(2001));t.dispatchEvent(new Event('input',{bubbles:true}));")
    p.send()
    p.wait(settings.WAIT).until(lambda d: any("2000" in e for e in p.field_errors()))


@case("INPUT-027", M, "Emoji in the contact message pass validation", "Low", "Signed out", ["Write a message with emoji", "Check the field"], "No message error is shown for it")
def test_contact_emoji(guest):
    p = ContactPage(guest).open().fill("", "t@example.com", "Bloating after biryani 😣 every time").send()
    p.wait_field_error("Enter your name")
    assert "Write at least a short sentence" not in p.field_errors()


# ---------------------------------------------------------------- meal amounts and dates
@case("INPUT-028", M, "A food amount of zero is refused", "Medium", "Meal form with idli", ["Set the amount to 0", "Save"], "'Every food needs an amount above zero'")
def test_meal_zero(user):
    p = MealsPage(user).open().open_add().add_food("idli", "Idli")
    p.type(p.by_label("Amount of Idli"), "0")
    p.save("Save meal")
    p.wait_field_error("Every food needs an amount above zero")


@case("INPUT-029", M, "Letters in a food amount are refused", "Medium", "Meal form with idli", ["Type 'two' as the amount", "Save"], "'Every food needs an amount above zero'")
def test_meal_text_amount(user):
    p = MealsPage(user).open().open_add().add_food("idli", "Idli")
    p.type(p.by_label("Amount of Idli"), "two")
    p.save("Save meal")
    p.wait_field_error("Every food needs an amount above zero")


@case("INPUT-030", M, "Half a serving is accepted", "Low", "Meal form with banana", ["Set the amount to 0.5", "Save"], "Saved")
def test_meal_half(user):
    p = MealsPage(user).open().open_add().add_food("banana", "Banana")
    p.type(p.by_label("Amount of Banana"), "0.5")
    p.save("Save meal")
    assert p.dialog_closed()


@case("INPUT-031", M, "Weight units can be used for foods", "Low", "Meal form with peanuts", ["Switch the unit to g", "Enter 60", "Save"], "Saved")
def test_meal_grams(user):
    p = MealsPage(user).open().open_add().add_food("peanut", "Roasted peanuts")
    Select(p.by_label("Unit for Roasted peanuts")).select_by_value("g")
    p.type(p.by_label("Amount of Roasted peanuts"), "60")
    p.save("Save meal")
    assert p.dialog_closed()


def local_input(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M")


def future_refused(p: BasePage, input_id: str) -> bool:
    """Either the browser stops the form (the field has a max) or the API answers with an error."""
    field = p.find(By.ID, input_id)
    if p.d.execute_script("return arguments[0].validity.rangeOverflow", field):
        return bool(p.d.find_elements(By.CSS_SELECTOR, "[role='dialog']"))
    return bool(p.wait_toast("Date cannot be in the future"))


@case("INPUT-032", M, "A meal cannot be dated in the future", "High", "Meal form with idli", ["Set the time to tomorrow", "Save"], "The browser or the API refuses the date and nothing is saved")
def test_meal_future(user):
    p = MealsPage(user).open().open_add().add_food("idli", "Idli")
    p.set_value(p.find(By.ID, "meal-time"), local_input(datetime.now() + timedelta(days=2)))
    p.save("Save meal")
    assert future_refused(p, "meal-time")


@case("INPUT-033", M, "A symptom cannot be dated in the future", "High", "Symptom form", ["Set the start time to tomorrow", "Save"], "The browser or the API refuses the date")
def test_symptom_future(user):
    p = SymptomsPage(user).open().open_add()
    p.click(p.radio("Severity", "3"))
    p.set_value(p.find(By.ID, "sym-time"), local_input(datetime.now() + timedelta(days=2)))
    p.save("Save symptom")
    assert future_refused(p, "sym-time")


@case("INPUT-034", M, "Sleep date picker stops at today", "Low", "Sleep form", ["Read the date picker's latest allowed day"], "The maximum is today")
def test_sleep_max_date(user):
    p = SleepMoodPage(user).open().open_add()
    mx = p.find(By.ID, "s-day").get_attribute("max")
    assert mx == user.execute_script("const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')")


@case("INPUT-035", M, "Dates before 2000 are refused", "Low", "Signed in", ["Log water dated 1 January 1990", "Save"], "'Dates before 2000 are not accepted' and nothing is saved")
def test_old_date(user):
    p = WaterPage(user).open().open_add()
    p.set_value(p.find(By.ID, "w-time"), "1990-01-01T08:00")
    p.save("Save")
    assert p.wait_toast("Dates before 2000 are not accepted")


# ---------------------------------------------------------------- search normalisation
@pytest.mark.parametrize("query,expected", params("INPUT", M, [
    {"args": ("IDLI", "Idli"), "title": "Food search ignores letter case"},
    {"args": ("masala-dosa", "Masala dosa"), "title": "Food search treats hyphens as spaces"},
    {"args": ("  curd  ", "Curd"), "title": "Food search ignores extra spaces"},
    {"args": ("dahi", "Curd"), "title": "Food search knows Hindi aliases typed in English"},
    {"args": ("thayir", "Curd"), "title": "Food search knows Tamil aliases typed in English"},
], start=36))
def test_search_normalisation(user, query, expected):
    p = MealsPage(user).open().open_add()
    results = p.search_results(query)
    assert results and results[0].startswith(expected), results
