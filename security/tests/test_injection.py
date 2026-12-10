"""Injection: NoSQL operators, regular expressions, prototype pollution, stored scripts, CSV formulas
and path tricks. Every probe is read-only or touches only the suite's own records."""
from __future__ import annotations

import time

import pytest
import requests

from conftest import API, Client, iso, numbered

C = "Injection"
A03 = "A03:2021 Injection"
NOSQL = [{"$ne": None}, {"$gt": ""}, {"$regex": ".*"}, {"$where": "sleep(1000) || true"}]
NAMES = ["$ne null", "$gt empty", "$regex any", "$where sleep"]


def never_success(r: requests.Response):
    assert r.status_code in (400, 401, 404), r.status_code
    assert r.status_code != 500


@pytest.fixture(scope="module")
def victim() -> Client:
    """A separate account for sign-in payloads, so the attempts that count as failed sign-ins lock
    this account and not the shared one the other modules use."""
    return Client("victim").register(onboard=False)


BODY_TARGETS = [
    ("/auth/login", "email", lambda v, a: {"email": v, "password": a.password}),
    ("/auth/login", "password", lambda v, a: {"email": a.email, "password": v}),
    ("/auth/forgot-password", "email", lambda v, a: {"email": v}),
    ("/auth/reset-password", "token", lambda v, a: {"token": v, "password": "Passw0rd-new"}),
    ("/auth/register", "email", lambda v, a: {"name": "x", "email": v, "password": "Passw0rd-x1"}),
]


@pytest.mark.parametrize("path,field,build,payload", numbered("INJ", C, [
    {"args": (p, f, b, v), "title": f"NoSQL operator ({n}) in {p} {f} is refused", "severity": "Critical", "owasp": A03, "cwe": "CWE-943",
     "expected": "400 or 401, never a sign-in and never 500"} for p, f, b in BODY_TARGETS for v, n in zip(NOSQL, NAMES)
]))
def test_nosql_body(victim, path, field, build, payload):
    r = requests.post(API + path, json=build(payload, victim), timeout=30)
    never_success(r)
    assert "accessToken" not in r.text


QUERY_TARGETS = [("/meals", "q"), ("/meals", "mealCategory"), ("/symptoms", "symptomType"), ("/hydration", "from"), ("/my-foods", "q")]
QUERY_PAYLOADS = [("[$ne]", "x"), ("[$gt]", ""), ("[$regex]", ".*"), ("[$where]", "1")]


@pytest.mark.parametrize("path,param,op,val", numbered("INJ", C, [
    {"args": (p, q, op, v), "title": f"Operator {op} in ?{q} on {p} does not widen the query", "severity": "High", "owasp": A03, "cwe": "CWE-943",
     "expected": "400, or 200 with only the caller's records; never 500"} for p, q in QUERY_TARGETS for op, v in QUERY_PAYLOADS
], start=21))
def test_nosql_query(alice, bob, path, param, op, val):
    r = alice.req("GET", f"{path}?{param}{op}={val}")
    assert r.status_code in (200, 400), r.status_code
    if r.status_code == 200:
        assert bob.id not in r.text


REGEXES = ["(a+)+$", ".*", "[", "\\", "a{1,100000}", "(.*a){20}", "^(([a-z])+.)+[A-Z]([a-z])+$", "*", "+", "?"]


@pytest.mark.parametrize("pattern", numbered("INJ", C, [
    {"args": (p,), "title": f"Search text '{p}' is treated literally and answers fast", "severity": "High", "owasp": A03, "cwe": "CWE-1333",
     "expected": "200 within 2 seconds, no 500"} for p in REGEXES
], start=41))
def test_regex_literal(alice, pattern):
    t = time.perf_counter()
    r = alice.req("GET", "/meals", params={"q": pattern})
    assert r.status_code == 200 and time.perf_counter() - t < 2


POLLUTION = [
    ("PUT", "/users/profile", {"__proto__": {"isDemo": True, "polluted": True}}),
    ("PUT", "/users/profile", {"constructor": {"prototype": {"polluted": True}}}),
    ("PUT", "/users/preferences", {"__proto__": {"polluted": True}}),
    ("POST", "/hydration", {"quantity": 100, "unit": "ml", "recordedAt": None, "__proto__": {"polluted": True}}),
    ("POST", "/my-foods", {"__proto__": {"polluted": True}, "name": "Proto dish", "category": "snack", "diet": "vegan", "serving": "1", "servingG": 50, "nutrition": {}}),
    ("PUT", "/users/profile", {"settings": {"__proto__": {"polluted": True}}}),
]


@pytest.mark.parametrize("method,path,body", numbered("INJ", C, [
    {"args": p, "title": f"Prototype pollution through {p[0]} {p[1]} has no effect", "severity": "High", "owasp": A03, "cwe": "CWE-1321",
     "expected": "No 500, and no 'polluted' property appears anywhere afterwards"} for p in POLLUTION
], start=51))
def test_prototype_pollution(fresh, method, path, body):
    if body.get("recordedAt", "x") is None:
        body = {**body, "recordedAt": iso(1)}
    r = fresh.req(method, path, data=__import__("json").dumps(body), headers={"Content-Type": "application/json"})
    assert r.status_code != 500
    assert "polluted" not in fresh.req("GET", "/users/profile").text
    assert "polluted" not in fresh.req("GET", "/foods/idli").text


XSS = ["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "javascript:alert(1)", "\"><svg onload=alert(1)>"]


@pytest.mark.parametrize("payload", numbered("INJ", C, [
    {"args": (p,), "title": f"Stored text {p[:24]!r} comes back as JSON data, not markup", "severity": "High", "owasp": A03, "cwe": "CWE-79",
     "expected": "application/json with nosniff; the text is returned unchanged as a string"} for p in XSS
], start=57))
def test_stored_xss(alice, payload):
    r = alice.req("POST", "/symptoms", json={"symptomType": "gas", "severity": 2, "date": iso(1), "notes": payload})
    assert r.status_code == 201
    g = alice.req("GET", f"/symptoms/{r.json()['data']['_id']}")
    assert g.headers["content-type"].startswith("application/json") and g.headers.get("x-content-type-options") == "nosniff"
    assert g.json()["data"]["notes"] == payload


FORMULAS = ["=HYPERLINK(\"http://x\",\"y\")", "+SUM(1,1)", "-2+3", "@SUM(1)", "\t=1+1"]


@pytest.mark.parametrize("payload", numbered("INJ", C, [
    {"args": (p,), "title": f"CSV export neutralises a cell starting with {p[:1]!r}", "severity": "Medium", "owasp": A03, "cwe": "CWE-1236",
     "expected": "The cell in the downloaded CSV starts with an apostrophe"} for p in FORMULAS
], start=61))
def test_csv_formula(fresh, payload):
    assert fresh.req("POST", "/symptoms", json={"symptomType": "gas", "severity": 2, "date": iso(1), "notes": payload}).status_code == 201
    rep = fresh.req("POST", "/reports/generate", json={"reportType": "symptom-history", "format": "csv"})
    assert rep.status_code == 201
    csv = fresh.req("GET", f"/reports/{rep.json()['data']['_id']}/download").text
    assert ",'" + payload.strip()[:1] in csv.replace('"', "") or ",'\t" in csv


PATHS = [("GET", "/data/import/template/..%2F..%2Fetc%2Fpasswd"), ("GET", "/foods/..%2F..%2Fpackage.json"), ("GET", "/reports/..%2Fadmin/download"),
         ("POST", "/data/import/..%2Fwater"), ("GET", "/ai/predictions/%24where")]


@pytest.mark.parametrize("method,path", numbered("INJ", C, [
    {"args": p, "title": f"Path trick {p[1]} reaches nothing it should not", "severity": "High", "owasp": A03, "cwe": "CWE-22",
     "expected": "400 or 404, no file content"} for p in PATHS
], start=66))
def test_path_traversal(alice, method, path):
    r = alice.req(method, path)
    assert r.status_code in (400, 404)
    assert "root:" not in r.text and "dependencies" not in r.text
