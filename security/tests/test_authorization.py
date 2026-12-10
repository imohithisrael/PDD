"""Authorization: every private route needs a valid session, and lists only ever hold the caller's data."""
from __future__ import annotations

import pytest
import requests

from conftest import API_URL, case, numbered
from endpoints import PROTECTED, concrete

C = "Authorization"
A01 = "A01:2021 Broken Access Control"


@pytest.mark.parametrize("method,path", numbered("AUTHZ", C, [
    {"args": (r["method"], r["path"]), "title": f"{r['method']} {r['path']} refuses a request without a token", "severity": "Critical", "owasp": A01, "cwe": "CWE-306",
     "expected": "401 UNAUTHENTICATED and no data"} for r in PROTECTED
]))
def test_needs_token(method, path):
    r = requests.request(method, API_URL + concrete(path), json={}, timeout=30)
    assert r.status_code == 401, r.status_code
    assert r.json()["success"] is False and "data" not in r.json()


LISTS = [("/meals", "meal"), ("/symptoms", "symptom"), ("/hydration", "hydration"), ("/wellness/sleep", "sleep"), ("/wellness/mood", "mood"),
         ("/stool", "stool"), ("/cravings", "craving"), ("/my-foods", "myfood"), ("/reports", "report"), ("/ai/predictions/history", "prediction"), ("/challenges", "challenge")]


@pytest.mark.parametrize("path,key", numbered("AUTHZ", C, [
    {"args": (p, k), "title": f"GET {p} never lists another user's records", "severity": "Critical", "owasp": A01, "cwe": "CWE-639",
     "expected": "The other account's record id is not in the list"} for p, k in LISTS
], start=len(PROTECTED) + 1))
def test_lists_are_private(alice, alice_ids, bob, path, key):
    if key not in alice_ids:
        pytest.skip(f"no {key} record could be created for the check")
    r = bob.req("GET", path + ("?limit=100" if "?" not in path else "&limit=100"))
    assert r.status_code == 200
    assert alice_ids[key] not in r.text


@case(f"AUTHZ-{len(PROTECTED) + len(LISTS) + 1:03d}", C, "Data export contains only the caller's data", "Critical", A01, "CWE-639", "Bob's export holds none of Alice's record ids")
def test_export_private(alice_ids, bob):
    body = bob.req("GET", "/data/export/all").text
    assert not any(v in body for v in alice_ids.values())


@case(f"AUTHZ-{len(PROTECTED) + len(LISTS) + 2:03d}", C, "Food badges and insights use only the caller's meals", "High", A01, "CWE-639", "A new account has no badges even though others have meals")
def test_badges_private(fresh, alice_ids):
    r = fresh.req("GET", "/ai/food-badges")
    assert r.status_code == 200 and r.json()["data"]["badges"] == {}
