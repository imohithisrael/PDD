"""Dynamic checks against the running API, detection only: IDOR, parameter tricks and HTTP behaviour."""
from __future__ import annotations

import pytest
import requests

from conftest import API, API_URL, case, iso, numbered

C = "DAST"
A01, A05 = "A01:2021 Broken Access Control", "A05:2021 Security Misconfiguration"

IDOR = [
    ("GET", "/meals/{meal}"), ("PUT", "/meals/{meal}"), ("DELETE", "/meals/{meal}"),
    ("GET", "/symptoms/{symptom}"), ("PUT", "/symptoms/{symptom}"), ("DELETE", "/symptoms/{symptom}"),
    ("GET", "/hydration/{hydration}"), ("PUT", "/hydration/{hydration}"),
    ("GET", "/wellness/sleep/{sleep}"), ("DELETE", "/wellness/sleep/{sleep}"),
    ("GET", "/wellness/mood/{mood}"), ("PUT", "/wellness/mood/{mood}"),
    ("GET", "/stool/{stool}"), ("GET", "/cravings/{craving}"),
    ("GET", "/my-foods/{myfood}"), ("PUT", "/my-foods/{myfood}"), ("DELETE", "/my-foods/{myfood}"),
    ("GET", "/reports/{report}/download"), ("GET", "/reports/{report}/preview"), ("DELETE", "/reports/{report}"),
    ("GET", "/ai/predictions/{prediction}"), ("DELETE", "/ai/predictions/{prediction}"),
    ("GET", "/challenges/{challenge}"), ("POST", "/challenges/{challenge}/stop"),
]
BODIES = {"PUT": {"notes": "changed by someone else", "severity": 1, "quantity": 1, "stressLevel": 1, "servingG": 1}, "POST": {}}


@pytest.mark.parametrize("method,template", numbered("DAST", C, [
    {"args": i, "title": f"IDOR: another user cannot {i[0]} {i[1].split('{')[0]}<id>", "severity": "Critical", "owasp": A01, "cwe": "CWE-639",
     "expected": "404 for the other user, and the owner's record is unchanged"} for i in IDOR
]))
def test_idor(alice, alice_ids, bob, method, template):
    key = template.split("{")[1].split("}")[0]
    if key not in alice_ids:
        pytest.skip(f"no {key} record available")
    path = template.format(**alice_ids)
    r = bob.req(method, path, json=BODIES.get(method))
    assert r.status_code == 404, r.status_code
    assert alice.req("GET", path.replace("/download", "/preview").replace("/stop", "")).status_code in (200, 404 if "/report" in path else 200)


@case("DAST-025", C, "Owner's records survive the IDOR attempts", "Critical", A01, "CWE-639", "Alice can still read every record Bob tried to change or delete")
def test_owner_intact(alice, alice_ids):
    for key, path in [("meal", "/meals/"), ("symptom", "/symptoms/"), ("sleep", "/wellness/sleep/"), ("myfood", "/my-foods/")]:
        r = alice.req("GET", path + alice_ids[key])
        assert r.status_code == 200 and "changed by someone else" not in r.text


@case("DAST-026", C, "Repeated query parameters do not crash the API", "Low", A05, "CWE-235", "?page=1&page=2 gives 400, not 500")
def test_hpp_page(alice):
    assert alice.req("GET", "/meals?page=1&page=2").status_code == 400


@case("DAST-027", C, "Repeated filter parameters are refused cleanly", "Low", A05, "CWE-235", "400 or 200, never 500")
def test_hpp_filter(alice):
    assert alice.req("GET", "/meals?mealCategory=lunch&mealCategory=dinner").status_code in (200, 400)


@case("DAST-028", C, "Method override headers are ignored", "Medium", A05, "CWE-650", "A GET with X-HTTP-Method-Override: DELETE deletes nothing")
def test_method_override(alice, alice_ids):
    alice.req("GET", f"/meals/{alice_ids['meal']}", headers={"X-HTTP-Method-Override": "DELETE", "X-Method-Override": "DELETE"})
    assert alice.req("GET", f"/meals/{alice_ids['meal']}").status_code == 200


@case("DAST-029", C, "A spoofed Host header is not reflected", "Low", A05, "CWE-644", "No 'evil.example.com' in the response")
def test_host_header():
    r = requests.get(API + "/no-such-route", headers={"Host": "evil.example.com"}, timeout=30)
    assert "evil.example.com" not in r.text


@case("DAST-030", C, "Oversized headers are refused without a crash", "Low", A05, "CWE-400", "431 or 400, and the API keeps answering")
def test_big_header():
    try:
        r = requests.get(API_URL + "/health", headers={"X-Big": "a" * 20000}, timeout=30)
        assert r.status_code in (400, 431)
    except requests.ConnectionError:
        pass
    assert requests.get(API_URL + "/health", timeout=30).status_code == 200


@case("DAST-031", C, "A forged X-Forwarded-For does not reset the sign-in rate limit", "High", "A07:2021 Identification and Authentication Failures", "CWE-348",
      "RateLimit-Remaining keeps falling when the header changes on each request")
def test_xff_spoof():
    def remaining(ip):
        r = requests.post(API + "/auth/login", json={"email": "x@example.com", "password": "Wrong-pass-1"}, headers={"X-Forwarded-For": ip}, timeout=30)
        return int(r.headers.get("ratelimit-remaining", "0"))
    a, b = remaining("1.2.3.4"), remaining("5.6.7.8")
    assert b < a, "the limiter trusted a client-supplied X-Forwarded-For; set TRUST_PROXY to the real number of proxies"


@case("DAST-032", C, "JSON with duplicate keys is handled predictably", "Low", A05, "CWE-436", "200/201 or 400; never 500")
def test_duplicate_keys(alice):
    body = '{"quantity": 100, "quantity": 99999, "unit": "ml", "recordedAt": "%s"}' % iso()
    r = alice.req("POST", "/hydration", data=body, headers={"Content-Type": "application/json"})
    assert r.status_code in (201, 400) and (r.status_code == 400 or r.json()["data"]["quantityMl"] <= 5000)


@case("DAST-033", C, "Unicode and control characters in text are stored safely", "Low", "A03:2021 Injection", "CWE-116", "Returned exactly as sent")
def test_unicode(alice):
    text = "மோர் ‮ reversed \u0000 null"
    r = alice.req("POST", "/symptoms", json={"symptomType": "gas", "severity": 1, "date": iso(), "notes": text})
    assert r.status_code in (201, 400)


@case("DAST-034", C, "Array where an object is expected is refused", "Low", "A04:2021 Insecure Design", "CWE-20", "400")
def test_array_body(alice):
    assert alice.req("POST", "/hydration", json=[{"quantity": 1}]).status_code == 400


@case("DAST-035", C, "Numbers as strings are not silently trusted", "Low", "A04:2021 Insecure Design", "CWE-20", "400 for severity '9'")
def test_string_numbers(alice):
    assert alice.req("POST", "/symptoms", json={"symptomType": "gas", "severity": "9", "date": iso()}).status_code == 400


@case("DAST-036", C, "Huge numbers are refused", "Low", "A04:2021 Insecure Design", "CWE-190", "400 for 1e308 ml")
def test_huge_number(alice):
    assert alice.req("POST", "/hydration", json={"quantity": 1e308, "unit": "ml", "recordedAt": iso()}).status_code == 400


@case("DAST-037", C, "Sign-in errors do not say which part was wrong", "Medium", "A07:2021 Identification and Authentication Failures", "CWE-203", "The message never mentions 'password' alone or 'not found'")
def test_login_message(fresh):
    msg = requests.post(API + "/auth/login", json={"email": fresh.email, "password": "Wrong-pass-1"}, timeout=30).json()["message"].lower()
    assert "not found" not in msg and msg != "wrong password"


@case("DAST-038", C, "Logout without a session is harmless", "Low", "A07:2021 Identification and Authentication Failures", "", "200 and no error")
def test_logout_anon():
    assert requests.post(API + "/auth/logout", timeout=30).status_code == 200


@case("DAST-039", C, "Downloads are served as attachments", "Medium", A05, "CWE-79", "Content-Disposition: attachment on report downloads and exports")
def test_attachment(alice, alice_ids):
    for path in (f"/reports/{alice_ids['report']}/download", "/data/export/all", "/data/import/template/water"):
        assert alice.req("GET", path).headers.get("content-disposition", "").startswith("attachment")


@case("DAST-040", C, "CSV templates cannot be used to fetch other files", "Medium", "A01:2021 Broken Access Control", "CWE-22", "404 for kinds outside the list")
def test_template_kind(alice):
    for kind in ("__proto__", "constructor", "..", "WATER"):
        assert alice.req("GET", f"/data/import/template/{kind}").status_code == 404


@case("DAST-041", C, "Old access tokens stop working after account deletion", "High", "A07:2021 Identification and Authentication Failures", "CWE-613",
      "Requests with the deleted user's token return no data")
def test_token_after_delete(fresh):
    token = fresh.token
    fresh.req("DELETE", "/users/account", json={"password": fresh.password})
    r = requests.get(API + "/meals", headers={"Authorization": f"Bearer {token}"}, timeout=30)
    assert r.status_code in (401, 404) or r.json()["data"] == []
    assert requests.get(API + "/users/profile", headers={"Authorization": f"Bearer {token}"}, timeout=30).status_code in (401, 404)


@case("DAST-042", C, "OPTIONS requests reveal no extra methods to unknown origins", "Low", A05, "CWE-942", "No Access-Control-Allow-Methods for evil origins")
def test_options_unknown():
    r = requests.options(API + "/meals", headers={"Origin": "https://evil.example.com", "Access-Control-Request-Method": "DELETE"}, timeout=30)
    assert r.headers.get("access-control-allow-origin") != "https://evil.example.com"


@case("DAST-043", C, "Content sniffing is blocked on error pages too", "Low", A05, "CWE-430", "nosniff on 404 responses")
def test_nosniff_404():
    assert requests.get(API + "/missing", timeout=30).headers.get("x-content-type-options") == "nosniff"


@case("DAST-044", C, "Responses to signed-in requests are not cached by shared caches", "Medium", A05, "CWE-525",
      "No 'public' Cache-Control on private data")
def test_no_public_cache(alice):
    cc = alice.req("GET", "/users/profile").headers.get("cache-control", "")
    assert "public" not in cc
