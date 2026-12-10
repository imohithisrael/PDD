"""Authentication: registration rules, sign-in, tokens, refresh rotation and sign-out."""
from __future__ import annotations

import base64
import json
import statistics
import time
import uuid

import os

import jwt
import pytest
import requests

from conftest import API, Client, case, numbered

C = "Authentication"
GRACE = int(os.environ.get("REUSE_GRACE_SECONDS", "10"))
A07, A02 = "A07:2021 Identification and Authentication Failures", "A02:2021 Cryptographic Failures"


def post(path, body, **kw):
    return requests.post(API + path, json=body, timeout=30, **kw)


def b64(o) -> str:
    return base64.urlsafe_b64encode(json.dumps(o).encode()).rstrip(b"=").decode()


WEAK = [("short1A", "fewer than 8 characters"), ("12345678", "no letter"), ("abcdefgh", "no number"), ("", "empty"), ("a" * 200 + "1", "longer than the maximum")]


@pytest.mark.parametrize("pw,why", numbered("AUTHN", C, [
    {"args": w, "title": f"Registration refuses a password with {w[1]}", "severity": "Medium", "owasp": A07, "cwe": "CWE-521", "expected": "400 VALIDATION_ERROR"} for w in WEAK
]))
def test_weak_password(pw, why):
    r = post("/auth/register", {"name": "x", "email": f"w{uuid.uuid4().hex[:8]}@example.com", "password": pw})
    assert r.status_code == 400 and r.json()["error"]["code"] == "VALIDATION_ERROR"


@case("AUTHN-006", C, "Duplicate registration gives 409, not account details", "Medium", A07, "CWE-204", "409 EMAIL_TAKEN with a fixed message")
def test_duplicate(alice):
    r = post("/auth/register", {"name": "x", "email": alice.email, "password": "Passw0rd-xx"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "EMAIL_TAKEN" and "data" not in r.json()


@case("AUTHN-007", C, "Passwords are never returned by the API", "Critical", A02, "CWE-200", "No password or hash fields in register, login or profile responses")
def test_no_password_in_responses(alice):
    bodies = [post("/auth/login", {"email": alice.email, "password": alice.password}).text, alice.req("GET", "/users/profile").text, alice.req("GET", "/auth/me").text]
    for b in bodies:
        assert "passwordHash" not in b and alice.password not in b


@case("AUTHN-008", C, "Login with correct details returns an access token and a cookie", "Critical", A07, "", "200, a JWT and an HttpOnly refresh cookie")
def test_login_ok(alice):
    r = post("/auth/login", {"email": alice.email, "password": alice.password})
    assert r.status_code == 200 and r.json()["data"]["accessToken"].count(".") == 2
    cookie = r.headers.get("set-cookie", "")
    assert "gg_refresh=" in cookie and "HttpOnly" in cookie and "Path=/api/v1/auth" in cookie


@case("AUTHN-009", C, "Wrong password and unknown email give the same answer", "High", A07, "CWE-204", "Same status, code and message")
def test_enumeration(fresh):
    # A throwaway account: failed sign-ins now count towards the per-account lock (GG-16).
    a = post("/auth/login", {"email": fresh.email, "password": "Wrong-pass-1"})
    b = post("/auth/login", {"email": f"none{uuid.uuid4().hex[:6]}@example.com", "password": "Wrong-pass-1"})
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


@case("AUTHN-010", C, "Login time does not reveal whether an email exists", "Medium", A07, "CWE-208", "Median times for unknown and known emails within a factor of 3")
def test_timing(fresh):
    def median(email):
        t = []
        for _ in range(5):
            s = time.perf_counter()
            post("/auth/login", {"email": email, "password": "Wrong-pass-1"})
            t.append(time.perf_counter() - s)
        return statistics.median(t)
    known, unknown = median(fresh.email), median(f"none{uuid.uuid4().hex[:6]}@example.com")
    assert max(known, unknown) / min(known, unknown) < 3, (known, unknown)


@case("AUTHN-011", C, "Login refuses an empty body", "Low", A07, "CWE-20", "400")
def test_login_empty():
    assert post("/auth/login", {}).status_code == 400


TOKENS = [
    ("none-alg", "Unsigned token (alg none)"), ("hs512", "Token signed with a different algorithm"), ("other-secret", "Token signed with another secret"),
    ("expired", "Expired token"), ("bad-sub", "Token whose subject is an object"), ("garbage", "Malformed token"), ("no-bearer", "Token without the Bearer prefix"),
    ("empty", "Empty Authorization header"), ("tampered", "Valid token with a changed payload"),
]


def make_token(kind: str, user_id: str, good: str) -> dict:
    exp = int(time.time()) + 600
    if kind == "none-alg":
        return {"Authorization": f"Bearer {b64({'alg': 'none', 'typ': 'JWT'})}.{b64({'sub': user_id, 'exp': exp})}."}
    if kind == "hs512":
        return {"Authorization": "Bearer " + jwt.encode({"sub": user_id, "exp": exp}, "x" * 40, algorithm="HS512")}
    if kind == "other-secret":
        return {"Authorization": "Bearer " + jwt.encode({"sub": user_id, "exp": exp}, "a-different-secret-of-good-length", algorithm="HS256")}
    if kind == "expired":
        return {"Authorization": "Bearer " + jwt.encode({"sub": user_id, "exp": int(time.time()) - 60}, "x" * 40, algorithm="HS256")}
    if kind == "bad-sub":
        return {"Authorization": f"Bearer {b64({'alg': 'HS256', 'typ': 'JWT'})}.{b64({'sub': {'$ne': None}, 'exp': exp})}.sig"}
    if kind == "garbage":
        return {"Authorization": "Bearer not.a.jwt"}
    if kind == "no-bearer":
        return {"Authorization": good}
    if kind == "empty":
        return {"Authorization": ""}
    head, _, sig = good.split(".")
    return {"Authorization": f"Bearer {head}.{b64({'sub': '64b000000000000000000000', 'exp': exp})}.{sig}"}


@pytest.mark.parametrize("kind", numbered("AUTHN", C, [
    {"args": (k,), "title": f"Protected routes refuse: {t}", "severity": "Critical", "owasp": A07, "cwe": "CWE-347", "expected": "401"} for k, t in TOKENS
], start=12))
def test_bad_tokens(alice, kind):
    r = requests.get(API + "/users/profile", headers=make_token(kind, alice.id, alice.token), timeout=30)
    assert r.status_code == 401


@case("AUTHN-021", C, "Access tokens expire after a short time", "Medium", A07, "CWE-613", "exp minus iat is 15 minutes or less")
def test_token_lifetime(alice):
    claims = jwt.decode(alice.token, options={"verify_signature": False})
    assert claims["exp"] - claims["iat"] <= 15 * 60


@case("AUTHN-022", C, "Access tokens carry no personal data", "Medium", A02, "CWE-359", "Only sub, iat and exp in the payload")
def test_token_claims(alice):
    assert set(jwt.decode(alice.token, options={"verify_signature": False})) <= {"sub", "iat", "exp"}


@case("AUTHN-023", C, "Refresh rotates the token", "High", A07, "CWE-613", "A new cookie value and a new access token")
def test_refresh_rotates(fresh):
    first = fresh.s.cookies.get("gg_refresh")
    r = fresh.req("POST", "/auth/refresh", auth=False)
    assert r.status_code == 200 and fresh.s.cookies.get("gg_refresh") != first


@case("AUTHN-024", C, "A refresh token can be used only once", "Critical", A07, "CWE-294", "Replaying the old token after the 10 s race allowance gives 401")
def test_refresh_once(fresh):
    old = fresh.s.cookies.get("gg_refresh")
    fresh.req("POST", "/auth/refresh", auth=False)
    time.sleep(GRACE + 1)  # replays inside the race allowance are accepted on purpose
    r = requests.post(API + "/auth/refresh", cookies={"gg_refresh": old}, timeout=30)
    assert r.status_code == 401


@case("AUTHN-025", C, "Reuse of an old refresh token revokes the whole session", "Critical", A07, "CWE-294", "After the replay, the newest token is refused too")
def test_reuse_revokes(fresh):
    old = fresh.s.cookies.get("gg_refresh")
    fresh.req("POST", "/auth/refresh", auth=False)
    newest = fresh.s.cookies.get("gg_refresh")
    time.sleep(GRACE + 1)
    requests.post(API + "/auth/refresh", cookies={"gg_refresh": old}, timeout=30)
    assert requests.post(API + "/auth/refresh", cookies={"gg_refresh": newest}, timeout=30).status_code == 401


@case("AUTHN-026", C, "Refresh without a cookie is refused", "High", A07, "", "401")
def test_refresh_no_cookie():
    assert requests.post(API + "/auth/refresh", timeout=30).status_code == 401


@case("AUTHN-027", C, "A made-up refresh token is refused", "High", A07, "CWE-330", "401")
def test_refresh_random():
    assert requests.post(API + "/auth/refresh", cookies={"gg_refresh": uuid.uuid4().hex * 2}, timeout=30).status_code == 401


@case("AUTHN-028", C, "Logout revokes the refresh token", "Critical", A07, "CWE-613", "Refresh after logout gives 401 and the cookie is cleared")
def test_logout_revokes(fresh):
    token = fresh.s.cookies.get("gg_refresh")
    r = fresh.req("POST", "/auth/logout", auth=False)
    assert r.status_code == 200 and "gg_refresh=;" in r.headers.get("set-cookie", "")
    assert requests.post(API + "/auth/refresh", cookies={"gg_refresh": token}, timeout=30).status_code == 401


@case("AUTHN-029", C, "Password reset request does not reveal registered emails", "High", A07, "CWE-204", "Same message for known and unknown emails, and no token in the response")
def test_forgot_neutral(alice):
    a = post("/auth/forgot-password", {"email": alice.email})
    b = post("/auth/forgot-password", {"email": f"none{uuid.uuid4().hex[:6]}@example.com"})
    assert a.status_code == b.status_code == 200 and a.json()["message"] == b.json()["message"]
    assert "testToken" not in a.text


@case("AUTHN-030", C, "A made-up reset token is refused", "High", A07, "CWE-640", "400 INVALID_RESET_TOKEN")
def test_reset_random():
    r = post("/auth/reset-password", {"token": uuid.uuid4().hex * 2, "password": "Passw0rd-new"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_RESET_TOKEN"


@case("AUTHN-031", C, "Deleting the account needs the current password", "High", A07, "CWE-306", "401 with a wrong password; the account still works")
def test_delete_needs_password(fresh):
    assert fresh.req("DELETE", "/users/account", json={"password": "Wrong-pass-1"}).status_code == 401
    assert fresh.req("GET", "/users/profile").status_code == 200


@case("AUTHN-032", C, "A deleted account cannot sign in again", "High", A07, "", "401 after deletion")
def test_deleted_cannot_login(fresh):
    assert fresh.req("DELETE", "/users/account", json={"password": fresh.password}).status_code == 200
    assert post("/auth/login", {"email": fresh.email, "password": fresh.password}).status_code == 401


@case("AUTHN-033", C, "Email addresses are compared without case", "Low", A07, "CWE-178", "Upper-case email signs in to the same account")
def test_email_case(alice):
    r = post("/auth/login", {"email": alice.email.upper(), "password": alice.password})
    assert r.status_code == 200 and r.json()["data"]["user"]["id"] == alice.id


@case("AUTHN-034", C, "Registration cannot create an admin or demo account", "High", "A04:2021 Insecure Design", "CWE-915", "Extra fields such as isDemo or role are ignored")
def test_register_mass_assignment():
    c = Client("mass")
    r = requests.post(API + "/auth/register", json={"name": "x", "email": c.email, "password": c.password, "isDemo": True, "role": "admin"}, timeout=30)
    assert r.status_code == 201
    c.token = r.json()["data"]["accessToken"]
    user = c.req("GET", "/users/profile").json()["data"]
    assert not user.get("isDemo") and "role" not in user
    c.delete()


@case("AUTHN-035", C, "Two refreshes racing each other do not end the session", "Medium", A07, "CWE-613", "The same token used twice within the allowance gives two sessions, not a revocation")
def test_refresh_race(fresh):
    old = fresh.s.cookies.get("gg_refresh")
    a = requests.post(API + "/auth/refresh", cookies={"gg_refresh": old}, timeout=30)
    b = requests.post(API + "/auth/refresh", cookies={"gg_refresh": old}, timeout=30)
    if GRACE == 0:
        assert b.status_code == 401
    else:
        assert a.status_code == 200 and b.status_code == 200
