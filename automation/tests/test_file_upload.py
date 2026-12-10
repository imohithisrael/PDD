"""File upload: importing older records from CSV files on the settings page."""
from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from config import settings
from pages.base_page import BasePage
from utils.case import case, params

M = "File Upload"


def day(offset: int = 1) -> str:
    return (datetime.now() - timedelta(days=offset)).strftime("%Y-%m-%d")


@pytest.fixture
def files(tmp_path: Path):
    def make(name: str, content: str | bytes) -> str:
        f = tmp_path / name
        f.write_bytes(content if isinstance(content, bytes) else content.encode("utf-8"))
        return str(f)
    return make


class ImportPanel(BasePage):
    path = "app/settings"

    def choose(self, kind: str, path: str):
        Select(self.by_label("What the file contains")).select_by_value(kind)
        self.find(By.CSS_SELECTOR, "input[type='file'][aria-label='CSV file']").send_keys(path)
        return self

    def run(self):
        self.click(self.button("Import file"))
        return self

    def row_errors(self) -> list[str]:
        self.visible(By.XPATH, "//*[@role='alert'][contains(., 'Rows to fix')]", settings.API_WAIT)
        return [li.text for li in self.d.find_elements(By.XPATH, "//*[@role='alert'][contains(., 'Rows to fix')]//li")]


GOOD = [
    ("water", f"date,amount_ml\n{day(3)} 08:00,250\n{day(2)},500\n", "2 water records imported"),
    ("sleep", f"date,hours,quality\n{day(3)},7.5,4\n{day(2)},6,3\n", "2 sleep records imported"),
    ("mood", f"date,mood,stress\n{day(2)} 21:00,4,3\n", "1 mood and stress record imported"),
    ("symptoms", f"date,symptom,severity\n{day(2)} 14:10,bloating,5\n{day(1)} 22:40,acidity,4\n", "2 symptoms records imported"),
]


@pytest.mark.parametrize("kind,content,message", params("FILE", M, [
    {"args": g, "title": f"Import a valid {g[0]} CSV", "priority": "Critical" if g[0] == "water" else "High", "pre": "Signed in",
     "steps": ["Open Settings", f"Choose '{g[0]}'", "Pick the CSV", "Press Import file"], "expected": f"'{g[2]}'"}
    for g in GOOD
]))
def test_import_valid(user, files, kind, content, message):
    p = ImportPanel(user).open().choose(kind, files(f"{kind}.csv", content)).run()
    assert p.wait_toast(message)


@case("FILE-005", M, "A sample file can be downloaded for each type", "Medium", "Signed in", ["Choose Sleep", "Press 'Download a sample file'"], "A CSV with the right header is saved")
def test_template_download(user, tmp_path):
    user.execute_cdp_cmd("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(tmp_path), "eventsEnabled": False})
    p = ImportPanel(user).open()
    Select(p.by_label("What the file contains")).select_by_value("sleep")
    p.click(p.button("Download a sample file"))
    p.wait(settings.API_WAIT).until(lambda d: list(tmp_path.glob("*.csv")))
    assert next(tmp_path.glob("*.csv")).read_text().splitlines()[0] == "date,hours,quality"


@case("FILE-006", M, "Bad rows are listed by line and nothing is imported", "Critical", "Signed in", ["Import a sleep CSV with three bad rows"], "'Rows to fix' lists lines 3, 4 and 5")
def test_bad_rows(user, files):
    content = f"date,hours,quality\n{day(1)},7,4\n{day(2)},30,4\nyesterday,7,4\n{day(3)},7,9\n"
    p = ImportPanel(user).open().choose("sleep", files("bad.csv", content)).run()
    errs = p.row_errors()
    assert [e.split(":")[0] for e in errs] == ["Line 3", "Line 4", "Line 5"]
    assert p.wait_toast("Nothing was imported")


@case("FILE-007", M, "A wrong header row is explained", "High", "Signed in", ["Import a water CSV whose header is 'when,ml'"], "Line 1 must be 'date,amount_ml'")
def test_wrong_header(user, files):
    p = ImportPanel(user).open().choose("water", files("hdr.csv", "when,ml\n2026-01-01,250\n")).run()
    assert "date,amount_ml" in p.row_errors()[0]


@case("FILE-008", M, "Only .csv files are accepted", "High", "Signed in", ["Pick a .txt file", "Import"], "'Only .csv files can be imported'")
def test_txt_rejected(user, files):
    p = ImportPanel(user).open().choose("water", files("notes.txt", "date,amount_ml\n")).run()
    assert p.wait_toast("Only .csv files can be imported")


@case("FILE-009", M, "A binary file renamed to .csv is refused", "High", "Signed in", ["Pick a file with binary content named data.csv", "Import"], "'The file is not a text CSV file'")
def test_binary_rejected(user, files):
    p = ImportPanel(user).open().choose("water", files("data.csv", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")).run()
    assert p.wait_toast("not a text CSV file")


@case("FILE-010", M, "A file with only a header is refused", "Medium", "Signed in", ["Import a water CSV with no rows"], "'The file has a header but no rows'")
def test_header_only(user, files):
    p = ImportPanel(user).open().choose("water", files("empty.csv", "date,amount_ml\n")).run()
    assert "header but no rows" in p.row_errors()[0]


@case("FILE-011", M, "Files over 256 KB are refused", "High", "Signed in", ["Import a 300 KB CSV"], "'The file is larger than 256 KB'")
def test_too_big(user, files):
    p = ImportPanel(user).open().choose("water", files("big.csv", "date,amount_ml\n" + f"{day(1)},250\n" * 22000)).run()
    assert p.wait_toast("larger than 256 KB")


@case("FILE-012", M, "More than 1000 rows are refused", "Medium", "Signed in", ["Import 1001 water rows"], "'Import at most 1000 rows at a time'")
def test_too_many_rows(user, files):
    p = ImportPanel(user).open().choose("water", files("many.csv", "date,amount_ml\n" + f"{day(1)},250\n" * 1001)).run()
    assert "at most 1000" in p.row_errors()[0]


@case("FILE-013", M, "Rows dated in the future are refused", "Medium", "Signed in", ["Import a water row dated 2099"], "Line 2 says the date cannot be in the future")
def test_future_row(user, files):
    p = ImportPanel(user).open().choose("water", files("future.csv", "date,amount_ml\n2099-01-01,250\n")).run()
    assert "future" in p.row_errors()[0]


@case("FILE-014", M, "Windows line endings are accepted", "Medium", "Signed in", ["Import a mood CSV saved with CRLF endings"], "Imported")
def test_crlf(user, files):
    p = ImportPanel(user).open().choose("mood", files("crlf.csv", f"date,mood,stress\r\n{day(4)},3,5\r\n")).run()
    assert p.wait_toast("imported")


@case("FILE-015", M, "Excel 'CSV UTF-8' files with a byte-order mark are accepted", "Medium", "Signed in", ["Import a CSV that starts with a BOM"], "Imported")
def test_bom(user, files):
    p = ImportPanel(user).open().choose("water", files("bom.csv", "﻿date,amount_ml\n" + f"{day(5)},300\n")).run()
    assert p.wait_toast("imported")


@case("FILE-016", M, "Choosing a file enables the import button", "Low", "Signed in", ["Pick any CSV"], "'Import file' becomes clickable")
def test_button_enables(user, files):
    p = ImportPanel(user).open()
    btn = user.find_element(By.XPATH, "//button[contains(., 'Import file')]")
    assert not btn.is_enabled()
    p.choose("water", files("x.csv", "date,amount_ml\n"))
    assert btn.is_enabled()


@case("FILE-017", M, "Changing the record type clears old row errors", "Low", "Row errors shown", ["Import a bad file", "Change the type"], "The 'Rows to fix' box disappears")
def test_errors_clear(user, files):
    p = ImportPanel(user).open().choose("water", files("bad2.csv", "date,amount_ml\nnope,1\n")).run()
    p.row_errors()
    Select(p.by_label("What the file contains")).select_by_value("sleep")
    assert not user.find_elements(By.XPATH, "//*[@role='alert'][contains(., 'Rows to fix')]")


@case("FILE-018", M, "Imported records appear on their page", "High", "Signed in", ["Import a 1111 ml water row", "Open the water page"], "A 1111 ml row is listed")
def test_imported_visible(user, files):
    p = ImportPanel(user).open().choose("water", files("w.csv", f"date,amount_ml\n{day(1)} 09:15,1111\n")).run()
    assert p.wait_toast("imported")
    w = BasePage(user).open("app/water")
    w.wait(settings.API_WAIT).until(lambda d: any("1111 ml" in r.text for r in d.find_elements(By.CSS_SELECTOR, "main tbody tr")))


@case("FILE-019", M, "Symptom names are matched without caring about case", "Low", "Signed in", ["Import 'Bloating' and 'GAS'"], "Imported")
def test_symptom_case(user, files):
    p = ImportPanel(user).open().choose("symptoms", files("s.csv", f"date,symptom,severity\n{day(6)},Bloating,3\n{day(6)} 20:00,GAS,2\n")).run()
    assert p.wait_toast("2 symptoms records imported")


@case("FILE-020", M, "Spreadsheet formulas are refused as symptom names", "High", "Signed in", ["Import a symptom row whose name is '=HYPERLINK(\"x\")'"], "Line 2 is rejected")
def test_formula_rejected(user, files):
    p = ImportPanel(user).open().choose("symptoms", files("f.csv", f'date,symptom,severity\n{day(1)},=HYPERLINK("x"),5\n')).run()
    assert p.row_errors()[0].startswith("Line 2")
