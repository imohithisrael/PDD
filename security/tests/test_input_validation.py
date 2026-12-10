"""Input validation: malformed and out-of-range input is refused with 400 before it reaches the database."""
from __future__ import annotations

import pytest
import requests

from conftest import API, case, iso, numbered

C = "Input Validation"
A03, A04 = "A03:2021 Injection", "A04:2021 Insecure Design"

BAD = [
    ("POST", "/meals", {"mealCategory": "brunch", "mealTime": iso(), "foodItems": [{"foodId": "idli", "quantity": 1}]}, "unknown meal category"),
    ("POST", "/meals", {"mealCategory": "lunch", "mealTime": "yesterday", "foodItems": [{"foodId": "idli", "quantity": 1}]}, "unreadable date"),
    ("POST", "/meals", {"mealCategory": "lunch", "mealTime": iso(), "foodItems": []}, "empty food list"),
    ("POST", "/meals", {"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"foodId": "idli", "quantity": -1}]}, "negative quantity"),
    ("POST", "/meals", {"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"foodId": "idli", "quantity": "two"}]}, "quantity as text"),
    ("POST", "/meals", {"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"foodId": "idli", "quantity": 1}] * 41}, "too many foods"),
    ("POST", "/meals", {"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"foodId": "idli", "quantity": 1}], "notes": "x" * 2001}, "notes too long"),
    ("POST", "/symptoms", {"symptomType": "gas", "severity": 11, "date": iso()}, "severity above 10"),
    ("POST", "/symptoms", {"symptomType": "gas", "severity": 0, "date": iso()}, "severity below 1"),
    ("POST", "/symptoms", {"symptomType": "gas", "severity": 4.5, "date": iso()}, "fractional severity"),
    ("POST", "/symptoms", {"symptomType": "", "severity": 4, "date": iso()}, "empty symptom name"),
    ("POST", "/symptoms", {"symptomType": "gas", "severity": 4, "date": iso(), "associatedMealId": "123"}, "malformed meal id"),
    ("POST", "/hydration", {"quantity": 0, "unit": "ml", "recordedAt": iso()}, "zero water"),
    ("POST", "/hydration", {"quantity": 6, "unit": "l", "recordedAt": iso()}, "six litres in one entry"),
    ("POST", "/hydration", {"quantity": 250, "unit": "cups", "recordedAt": iso()}, "unknown unit"),
    ("POST", "/wellness/sleep", {"sleepDuration": 25, "sleepQuality": 3, "recordedAt": iso()}, "25 hours of sleep"),
    ("POST", "/wellness/sleep", {"sleepDuration": 7, "sleepQuality": 6, "recordedAt": iso()}, "sleep quality 6"),
    ("POST", "/wellness/mood", {"mood": 0, "stressLevel": 5, "recordedAt": iso()}, "mood 0"),
    ("POST", "/wellness/mood", {"mood": 3, "stressLevel": 11, "recordedAt": iso()}, "stress 11"),
    ("POST", "/stool", {"bristolType": 8, "recordedAt": iso()}, "Bristol type 8"),
    ("POST", "/stool", {"bristolType": 4, "colour": "blue", "recordedAt": iso()}, "unknown stool colour"),
    ("POST", "/cravings", {"craving": "pizza", "intensity": 3, "recordedAt": iso()}, "unknown craving type"),
    ("POST", "/cravings", {"craving": "sweet", "intensity": 9, "recordedAt": iso()}, "craving intensity 9"),
    ("POST", "/my-foods", {"name": "x", "category": "snack", "diet": "vegan", "serving": "1", "servingG": 10, "nutrition": {}}, "one-letter food name"),
    ("POST", "/my-foods", {"name": "Dish", "category": "potion", "diet": "vegan", "serving": "1", "servingG": 10, "nutrition": {}}, "unknown food category"),
    ("POST", "/my-foods", {"name": "Dish", "category": "snack", "diet": "vegan", "serving": "1", "servingG": 10, "nutrition": {"kcal": -5}}, "negative calories"),
    ("POST", "/my-foods", {"name": "Dish", "category": "snack", "diet": "vegan", "serving": "1", "servingG": 10, "nutrition": {}, "tags": ["magic"]}, "unknown tag"),
    ("PUT", "/users/profile", {"age": 300}, "age 300"),
    ("PUT", "/users/profile", {"name": ""}, "empty name"),
    ("PUT", "/users/profile", {"body": {"heightCm": 10}}, "height 10 cm"),
    ("PUT", "/users/profile", {"preferences": {"language": "fr"}}, "unsupported language"),
    ("PUT", "/users/preferences", {"theme": "neon"}, "unknown theme"),
    ("POST", "/reports/generate", {"reportType": "everything", "format": "pdf"}, "unknown report type"),
    ("POST", "/reports/generate", {"reportType": "weekly", "format": "docx"}, "unknown report format"),
    ("POST", "/reports/generate", {"reportType": "weekly", "format": "csv", "from": "2026-10-10", "to": "2026-01-01"}, "start after end"),
    ("POST", "/ai/food-reaction", {"foods": [], "mealHour": 12}, "simulator with no foods"),
    ("POST", "/ai/food-reaction", {"foods": [{"foodId": "idli", "servings": 1}], "mealHour": 25}, "meal hour 25"),
    ("POST", "/ai/food-reaction", {"foods": [{"foodId": "idli", "servings": 50}], "mealHour": 12}, "50 servings"),
    ("POST", "/challenges/64b000000000000000000000/days", {"day": 5, "eatenAt": iso(), "symptomScore": 2}, "challenge day 5"),
    ("POST", "/meals", {"mealCategory": "lunch", "mealTime": iso(), "foodItems": [{"foodId": "idli", "quantity": 1}], "portionSize": "huge"}, "unknown portion size"),
]


@pytest.mark.parametrize("method,path,body", numbered("VAL", C, [
    {"args": (m, p, b), "title": f"{m} {p} refuses {why}", "severity": "Medium", "owasp": A04, "cwe": "CWE-20", "expected": "400 or 404 with a clear message, nothing stored"}
    for m, p, b, why in BAD
]))
def test_bad_input(alice, method, path, body):
    r = alice.req(method, path, json=body)
    assert r.status_code in (400, 404), (r.status_code, r.text[:200])
    assert r.json()["success"] is False


@pytest.mark.parametrize("path", numbered("VAL", C, [
    {"args": (p,), "title": f"Malformed id in {p} gives 400, not a database error", "severity": "Low", "owasp": A04, "cwe": "CWE-20", "expected": "400"}
    for p in ("/meals/not-an-id", "/symptoms/123", "/hydration/%00", "/ai/predictions/zz", "/challenges/abc", "/reports/1/download")
], start=len(BAD) + 1))
def test_bad_ids(alice, path):
    assert alice.req("GET", path).status_code == 400


N = len(BAD) + 7


@case(f"VAL-{N:03d}", C, "Invalid JSON is refused cleanly", "Low", A04, "CWE-20", "400 BAD_JSON")
def test_bad_json(alice):
    r = alice.req("POST", "/meals", data="{not json", headers={"Content-Type": "application/json"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "BAD_JSON"


@case(f"VAL-{N + 1:03d}", C, "Bodies over 200 KB are refused", "Medium", A04, "CWE-400", "413 PAYLOAD_TOO_LARGE")
def test_big_body(alice):
    r = alice.req("POST", "/meals", data='{"notes":"' + "x" * 300_000 + '"}', headers={"Content-Type": "application/json"})
    assert r.status_code == 413


@case(f"VAL-{N + 2:03d}", C, "Page size is capped", "Low", A04, "CWE-770", "limit=100000 gives 400 instead of a huge response")
def test_limit_cap(alice):
    assert alice.req("GET", "/meals?limit=100000").status_code == 400


@case(f"VAL-{N + 3:03d}", C, "Unknown fields are dropped, not stored", "Medium", A04, "CWE-915", "An extra 'isAdmin' field is not saved on a record")
def test_unknown_fields(alice):
    r = alice.req("POST", "/hydration", json={"quantity": 200, "unit": "ml", "recordedAt": iso(), "isAdmin": True, "userId": "64b000000000000000000000"})
    assert r.status_code == 201 and "isAdmin" not in r.text and r.json()["data"]["userId"] == alice.id


@case(f"VAL-{N + 4:03d}", C, "Form-encoded bodies are not accepted as JSON", "Low", A04, "CWE-20", "400; nothing is created")
def test_form_encoded(alice):
    r = alice.req("POST", "/hydration", data={"quantity": 200, "unit": "ml"})
    assert r.status_code == 400


@case(f"VAL-{N + 5:03d}", C, "Very long email addresses are refused", "Low", A04, "CWE-20", "400")
def test_long_email():
    r = requests.post(API + "/auth/register", json={"name": "x", "email": "a" * 300 + "@example.com", "password": "Passw0rd-x1"}, timeout=30)
    assert r.status_code == 400
