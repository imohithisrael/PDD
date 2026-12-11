"""File upload: importing CSV files through the system file picker, and the files the app hands out (sample, export, reports)."""
import time

import pytest

from config import settings
from pages.screens import ReportsPage, SettingsPage
from utils import files
from utils.case import case

M = "File Upload"


def f(i, title, prio, steps, expected, pre="Signed in, test CSV files on the phone", data=""):
    return case(f"TC_FILE_{i:03d}", M, title, prio, pre, steps, expected, data)


@pytest.fixture(scope="module", autouse=True)
def on_device():
    files.push_all()


def import_area(driver, kind: str | None = None):
    p = SettingsPage(driver).open()
    p.element("Import older records from a CSV file")
    if kind:
        p.select("What the file contains", kind)
    return p


def choose(p, name: str) -> bool:
    p.tap("Choose a CSV file", contains=False)
    ok = files.pick(p, name)
    time.sleep(1.5)
    return ok


def leave_picker(driver):
    for _ in range(3):
        if driver.current_package == settings.APP_PACKAGE:
            return
        driver.back()
        time.sleep(1)


def back_to_app(p, driver):
    time.sleep(3)
    for _ in range(3):
        if driver.current_package == settings.APP_PACKAGE and not p.has("Share", timeout=1, scroll=False):
            return
        driver.back()
        time.sleep(1)


@f(1, "Import section is offered", "High", ["Settings", "Your data"], "'Import older records from a CSV file'")
def test_section(user, driver):
    assert import_area(driver).has("Choose a CSV file")


@f(2, "Import kinds are listed", "Medium", ["Open 'What the file contains'"], "Water, Sleep, Mood and stress, Symptoms")
def test_kinds(user, driver):
    p = import_area(driver)
    p.element("What the file contains: ", contains=True).click()
    p.wait_text("Close")
    ok = all(p.has(x) for x in ("Water", "Sleep", "Mood and stress", "Symptoms"))
    p.by_desc("Close").click()
    assert ok


@f(3, "Column help follows the chosen kind", "Low", ["Pick Sleep"], "'Columns: date, hours, quality (1-5)'")
def test_columns(user, driver):
    p = import_area(driver, "Sleep")
    ok = p.has("date, hours, quality (1-5)", contains=True)
    p.select("What the file contains", "Water")
    assert ok


@f(4, "Import button is off until a file is chosen", "High", ["Look at 'Import file'"], "Button disabled")
def test_disabled(user, driver):
    p = import_area(driver)
    p.element("Import file").click()
    assert not p.toast("imported", timeout=3) and p.has("Choose a CSV file", scroll=False)


@f(5, "'Choose a CSV file' opens the phone's file picker", "Critical", ["Tap 'Choose a CSV file'"], "The system document picker opens")
def test_picker_opens(user, driver):
    p = import_area(driver)
    p.tap("Choose a CSV file")
    ok = files.picker_open(driver)
    leave_picker(driver)
    assert ok


@f(6, "Backing out of the picker changes nothing", "Medium", ["Open the picker", "Press Back"], "Back in settings, still 'Choose a CSV file'")
def test_picker_cancel(user, driver):
    p = import_area(driver)
    p.tap("Choose a CSV file")
    files.picker_open(driver)
    leave_picker(driver)
    assert p.has("Choose a CSV file", timeout=10)


@f(7, "Chosen file's name shows on the button", "High", ["Choose water_ok.csv"], "Button shows 'water_ok.csv'", data="water_ok.csv")
def test_file_name(user, driver):
    p = import_area(driver, "Water")
    assert choose(p, "water_ok.csv")
    assert p.has("water_ok.csv", timeout=10)


@f(8, "Valid water file imports", "Critical", ["Kind Water", "Choose water_ok.csv", "Import file"], "'3 water records imported'", data="water_ok.csv (3 rows)")
def test_import_water(user, driver):
    before = user.count("/hydration")
    p = import_area(driver, "Water")
    assert choose(p, "water_ok.csv")
    p.tap("Import file")
    assert p.toast("3 water records imported", timeout=40)
    assert user.count("/hydration") == before + 3


@f(9, "Valid symptoms file imports", "High", ["Kind Symptoms", "Choose symptoms_ok.csv", "Import file"], "'2 symptoms records imported'", data="symptoms_ok.csv")
def test_import_symptoms(user, driver):
    p = import_area(driver, "Symptoms")
    assert choose(p, "symptoms_ok.csv")
    p.tap("Import file")
    assert p.toast("records imported", timeout=40)


@f(10, "Valid sleep file imports", "High", ["Kind Sleep", "Choose sleep_ok.csv", "Import file"], "'2 sleep records imported'", data="sleep_ok.csv")
def test_import_sleep(user, driver):
    p = import_area(driver, "Sleep")
    assert choose(p, "sleep_ok.csv")
    p.tap("Import file")
    assert p.toast("sleep records imported", timeout=40)


@f(11, "Valid mood file imports", "Medium", ["Kind Mood and stress", "Choose mood_ok.csv", "Import file"], "'1 mood and stress record imported'", data="mood_ok.csv")
def test_import_mood(user, driver):
    p = import_area(driver, "Mood and stress")
    assert choose(p, "mood_ok.csv")
    p.tap("Import file")
    assert p.toast("record imported", timeout=40)


@f(12, "File with bad rows is refused as a whole", "Critical", ["Kind Water", "Choose water_bad.csv", "Import file"],
   "'2 rows need fixing. Nothing was imported.'", data="water_bad.csv")
def test_bad_rows(user, driver):
    before = user.count("/hydration")
    p = import_area(driver, "Water")
    assert choose(p, "water_bad.csv")
    p.tap("Import file")
    assert p.toast("Nothing was imported", timeout=40)
    assert user.count("/hydration") == before


@f(13, "Each bad row is listed with its line number", "High", ["Import water_bad.csv"], "'Rows to fix' with 'Line 2' and 'Line 3'", data="water_bad.csv")
def test_rows_listed(user, driver):
    p = import_area(driver, "Water")
    assert choose(p, "water_bad.csv")
    p.tap("Import file")
    assert p.wait_text("Rows to fix") and p.has("Line 2", contains=True)


@f(14, "Header-only file is refused", "Medium", ["Choose water_empty.csv", "Import file"], "'The file has a header but no rows'", data="water_empty.csv")
def test_empty(user, driver):
    p = import_area(driver, "Water")
    assert choose(p, "water_empty.csv")
    p.tap("Import file")
    assert p.has("The file has a header but no rows", contains=True, timeout=30)


@f(15, "File of the wrong kind is refused", "High", ["Kind Sleep", "Choose water_ok.csv", "Import file"], "'The first row must be exactly: date,hours,quality'",
   data="water_ok.csv as Sleep")
def test_wrong_kind(user, driver):
    p = import_area(driver, "Sleep")
    assert choose(p, "water_ok.csv")
    p.tap("Import file")
    assert p.has("The first row must be exactly", contains=True, timeout=30)
    p.select("What the file contains", "Water")


@f(16, "Changing the kind clears old row errors", "Low", ["Show row errors", "Pick another kind"], "'Rows to fix' gone")
def test_errors_clear(user, driver):
    p = import_area(driver, "Water")
    assert choose(p, "water_bad.csv")
    p.tap("Import file")
    p.wait_text("Rows to fix")
    p.select("What the file contains", "Sleep")
    assert not p.has("Rows to fix", timeout=2)
    p.select("What the file contains", "Water")


@f(17, "Sample file can be downloaded", "Medium", ["Tap 'Get a sample file'"], "The share sheet opens with the CSV", pre="Signed in")
def test_sample(user, driver):
    p = import_area(driver)
    p.tap("Get a sample file")
    time.sleep(4)
    opened = driver.current_package != settings.APP_PACKAGE or p.has("Share", timeout=3, scroll=False) or p.has("gutgenome", contains=True, timeout=2)
    back_to_app(p, driver)
    assert opened


@f(18, "All data can be exported as JSON", "High", ["Tap 'Download my data (JSON)'"], "The share sheet opens", pre="Signed in")
def test_export(user, driver):
    p = import_area(driver)
    p.tap("Download my data (JSON)")
    time.sleep(5)
    opened = driver.current_package != settings.APP_PACKAGE or p.has("gutgenome-export", contains=True, timeout=3)
    back_to_app(p, driver)
    assert opened


@f(19, "A PDF report can be opened or shared", "High", ["Reports", "Generate (PDF)"], "Share sheet opens with the PDF", pre="Signed in")
def test_report_pdf(user, driver):
    p = ReportsPage(driver).open()
    p.radio("PDF")
    p.tap("Generate and open")
    p.toast("Report generated", timeout=60)
    time.sleep(4)
    opened = driver.current_package != settings.APP_PACKAGE or p.has("gutgenome", contains=True, timeout=3)
    back_to_app(p, driver)
    assert opened


@f(20, "A CSV report can be generated", "Medium", ["Reports", "Format CSV", "Generate and open"], "'Report generated'", pre="Signed in")
def test_report_csv(user, driver):
    p = ReportsPage(driver).open()
    p.radio("CSV")
    p.tap("Generate and open")
    ok = p.toast("Report generated", timeout=60)
    back_to_app(p, driver)
    p.deep_link("reports")
    assert ok
