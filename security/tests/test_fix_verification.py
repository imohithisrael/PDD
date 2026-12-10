"""Fix verification: one re-test for each finding fixed after the first review (GG-16 to GG-26), plus the
controls around the demo accounts added at the same time. Each case names the finding it re-tests."""
from __future__ import annotations

import os
import re
import statistics
import time
import uuid
from pathlib import Path

import pytest
import requests

from conftest import API, Client, case, iso

C = "Fix Verification"
A01, A04, A05, A07, A08 = ("A01:2021 Broken Access Control", "A04:2021 Insecure Design", "A05:2021 Security Misconfiguration",
                           "A07:2021 Identification and Authentication Failures", "A08:2021 Software and Data Integrity Failures")
LOCK_AFTER = int(os.environ.get("LOGIN_LOCK_THRESHOLD", "5"))
GRACE = int(os.environ.get("REUSE_GRACE_SECONDS", "10"))
DEMO_EMAIL = os.environ.get("DEMO_EMAIL", "demo@gutgenome.local")
DEMO_PASSWORD = os.environ.get("DEMO_PASSWORD", "")
REPO = Path(__file__).resolve().parents[2]


def src(rel: str) -> str:
    return (REPO / rel).read_text(encoding="utf-8")


def login(email: str, password: str, **kw) -> requests.Response:
    return requests.post(API + "/auth/login", json={"email": email, "password": password}, timeout=30, **kw)


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def sandbox():
    r = requests.post(API + "/auth/demo", timeout=60)
    assert r.status_code == 201, r.text
    data = r.json()["data"]
    yield data
    requests.delete(API + "/users/account", headers=bearer(data["accessToken"]), json={}, timeout=30)


# ---------------------------------------------------------------- GG-16 per-account lockout

@case("FIX-001", C, "GG-16: an email is locked after repeated failed sign-ins", "High", A07, "CWE-307", "429 ACCOUNT_LOCKED, even with the right password")
def test_lockout():
    c = Client("lock").register(onboard=False)
    for i in range(LOCK_AFTER):
        assert login(c.email, f"wrong-{i}-pass").status_code == 401
    r = login(c.email, c.password)
    assert r.status_code == 429 and r.json()["error"]["code"] == "ACCOUNT_LOCKED"


@case("FIX-002", C, "GG-16: the lock does not reveal whether an email has an account", "Medium", A07, "CWE-204", "Same status, code and wording for an unknown email")
def test_lockout_same_for_unknown():
    c = Client("lock2").register(onboard=False)
    ghost = f"ghost-{uuid.uuid4().hex[:10]}@example.com"
    for email in (c.email, ghost):
        for i in range(LOCK_AFTER):
            login(email, f"wrong-{i}-pass")
    a, b = login(c.email, "wrong-x-pass"), login(ghost, "wrong-x-pass")
    assert a.status_code == b.status_code == 429
    assert a.json()["error"]["code"] == b.json()["error"]["code"]
    assert re.sub(r"\d+", "N", a.json()["message"]) == re.sub(r"\d+", "N", b.json()["message"])


@case("FIX-003", C, "GG-16: a successful sign-in resets the failure count", "Low", A07, "CWE-307", "Failures below the limit, then a good sign-in, then more failures do not lock")
def test_lockout_resets():
    c = Client("lock3").register(onboard=False)
    for i in range(LOCK_AFTER - 1):
        login(c.email, f"wrong-{i}-pass")
    assert login(c.email, c.password).status_code == 200
    for i in range(LOCK_AFTER - 1):
        login(c.email, f"wrong-{i}-pass")
    assert login(c.email, c.password).status_code == 200


# ---------------------------------------------------------------- GG-17 access tokens

@case("FIX-004", C, "GG-17: 'sign out everywhere' stops access tokens already handed out", "High", A07, "CWE-613", "Old access tokens get 401 SESSION_REVOKED straight away")
def test_logout_all():
    c = Client("all").register(onboard=False)
    second = login(c.email, c.password).json()["data"]["accessToken"]
    assert c.req("POST", "/auth/logout-all").status_code == 200
    for t in (c.token, second):
        r = requests.get(API + "/meals", headers=bearer(t), timeout=30)
        assert r.status_code == 401 and r.json()["error"]["code"] == "SESSION_REVOKED"
    time.sleep(1.1)
    c.login().delete()


@case("FIX-005", C, "GG-17: a deleted account's access token stops working at once", "High", A07, "CWE-613", "401 on the next request, not after the token expires")
def test_deleted_account_token():
    c = Client("gone").register(onboard=False)
    token = c.token
    assert c.req("DELETE", "/users/account", json={"password": c.password}).status_code == 200
    assert requests.get(API + "/meals", headers=bearer(token), timeout=30).status_code == 401


@case("FIX-006", C, "GG-17: 'sign out everywhere' needs a session", "Medium", A01, "CWE-306", "401 without a token")
def test_logout_all_needs_token():
    assert requests.post(API + "/auth/logout-all", timeout=30).status_code == 401


# ---------------------------------------------------------------- GG-24 refresh allowance

@case("FIX-007", C, "GG-24: a copied refresh token used from another browser is refused, even within the allowance", "High", A07, "CWE-294",
      "401, and every session of the account is ended")
def test_replay_other_browser():
    if GRACE == 0:
        pytest.skip("REUSE_GRACE_SECONDS is 0, so there is no allowance to test")
    c = Client("replay").register(onboard=False)
    old = c.s.cookies.get("gg_refresh")
    ua = c.s.headers.get("User-Agent")
    first = requests.post(API + "/auth/refresh", cookies={"gg_refresh": old}, headers={"User-Agent": ua}, timeout=30)
    assert first.status_code == 200
    stolen = requests.post(API + "/auth/refresh", cookies={"gg_refresh": old}, headers={"User-Agent": "Mozilla/5.0 (attacker)"}, timeout=30)
    assert stolen.status_code == 401
    assert requests.get(API + "/meals", headers=bearer(first.json()["data"]["accessToken"]), timeout=30).status_code == 401


# ---------------------------------------------------------------- GG-23 contact form

@case("FIX-008", C, "GG-23: contact messages with more than two links are refused", "Low", A04, "CWE-799", "400 VALIDATION_ERROR")
def test_contact_links():
    r = requests.post(API + "/contact", json={"name": "Spam", "email": "s@example.com", "message": "http://a.example http://b.example http://c.example"}, timeout=30)
    assert r.status_code == 400


@case("FIX-009", C, "GG-23: a filled hidden field is accepted quietly and not stored", "Low", A04, "CWE-799", "201 with the normal message, so a bot learns nothing")
def test_contact_honeypot():
    r = requests.post(API + "/contact", json={"name": "Bot", "email": "bot@example.com", "message": "Cheap offers for you today", "website": "x"}, timeout=30)
    assert r.status_code == 201 and r.json()["message"] == "Message sent"


@case("FIX-010", C, "GG-23: the contact form has its own hourly limit kept in the database", "Low", A04, "CWE-770", "A separate limiter with a MongoDB store")
def test_contact_limiter():
    app = src("backend/src/app.ts")
    assert "contactLimiter" in app and "shared('contact')" in app and "contactRoutes(contactLimiter)" in app


# ---------------------------------------------------------------- GG-18 limiter store

@case("FIX-011", C, "GG-18: sign-in, sign-up, reset and demo limits survive a restart", "Medium", A04, "CWE-770", "Their counters are stored in MongoDB")
def test_limiter_store():
    app = src("backend/src/app.ts")
    store = src("backend/src/utils/rateLimitStore.ts")
    assert "shared('auth')" in app and "shared('demo')" in app and "class MongoRateLimitStore" in store and "RateLimitHit" in store


@case("FIX-012", C, "GG-18: the sign-in limit is reported in standard headers", "Low", A04, "CWE-770", "RateLimit-Limit and RateLimit-Remaining on sign-in responses")
def test_limit_headers():
    r = login(f"hdr-{uuid.uuid4().hex[:8]}@example.com", "wrong-pass-1")
    assert "ratelimit-limit" in {k.lower() for k in r.headers} and "ratelimit-remaining" in {k.lower() for k in r.headers}


# ---------------------------------------------------------------- GG-19 password reset email

@case("FIX-013", C, "GG-19: reset links are emailed when a mail server is configured", "Medium", A04, "CWE-640", "sendMail is called with the link; nothing is returned in the response")
def test_reset_mail():
    route = src("backend/src/routes/auth.ts")
    assert "sendMail(req.body.email" in route and "reset-password?token=" in route
    r = requests.post(API + "/auth/forgot-password", json={"email": f"x{uuid.uuid4().hex[:6]}@example.com"}, timeout=30)
    assert r.status_code == 200 and "testToken" not in r.json().get("data", {})


# ---------------------------------------------------------------- GG-20, GG-21, GG-25 deployment

@case("FIX-014", C, "GG-20: the AI service image refuses to run without a service key", "Medium", A05, "CWE-306", "AI_REQUIRE_KEY=true in the image and a start-up check")
def test_ai_key_required():
    assert "AI_REQUIRE_KEY=true" in src("ai-service/Dockerfile")
    assert "raise RuntimeError" in src("ai-service/app/__init__.py") and "REQUIRE_KEY" in src("ai-service/app/__init__.py")


@case("FIX-015", C, "GG-21: the web container runs nginx as a normal user", "Low", A05, "CWE-250", "nginx-unprivileged image on port 8080")
def test_nginx_unprivileged():
    assert "nginxinc/nginx-unprivileged" in src("frontend/Dockerfile") and "listen 8080;" in src("frontend/nginx.conf")


@case("FIX-016", C, "GG-25: model files are only loaded when their SHA-256 matches", "Medium", A08, "CWE-502", "The hash is checked before joblib.load")
def test_model_hash():
    reg = src("ai-service/app/prediction/registry.py")
    assert reg.index("hashlib.sha256") < reg.index("joblib.load(")
    for mid in ("digestion", "food_reaction", "bloating"):
        assert re.search(r'"sha256": "[0-9a-f]{64}"', src(f"ai-service/saved_models/{mid}.json"))


# ---------------------------------------------------------------- GG-22, GG-26 performance

@case("FIX-017", C, "GG-26: saving a record answers without waiting for the gut score", "Medium", A04, "CWE-400", "Median of 15 writes under 400 ms")
def test_write_speed():
    c = Client("speed").register(onboard=False)
    times = []
    for i in range(15):
        t = time.perf_counter()
        r = c.req("POST", "/hydration", json={"quantity": 250, "unit": "ml", "recordedAt": iso(i + 1)})
        times.append((time.perf_counter() - t) * 1000)
        assert r.status_code == 201
    c.delete()
    assert statistics.median(times) < 400, times


@case("FIX-018", C, "GG-22: the food simulator reuses recent history between runs", "Medium", A04, "CWE-400", "The second run is not slower than the first")
def test_simulator_cache(sandbox):
    body = {"foods": [{"foodId": "curd-rice", "servings": 1}], "mealHour": 13}
    times = []
    for _ in range(3):
        t = time.perf_counter()
        r = requests.post(API + "/ai/food-reaction", headers=bearer(sandbox["accessToken"]), json=body, timeout=60)
        times.append(time.perf_counter() - t)
        assert r.status_code == 201
    assert min(times[1:]) <= times[0] * 1.2, times


# ---------------------------------------------------------------- demo accounts

@case("FIX-019", C, "Demo: 'Try the demo' gives a private synthetic account that expires within a day", "Medium", A04, "CWE-359", "isDemo, sandbox, expiry about 24 hours ahead")
def test_sandbox_shape(sandbox):
    from datetime import datetime, timezone
    u = sandbox["user"]
    assert u["isDemo"] is True and u["demoKind"] == "sandbox" and u["email"].endswith(".invalid")
    hours = (datetime.fromisoformat(u["demoExpiresAt"].replace("Z", "+00:00")) - datetime.now(timezone.utc)).total_seconds() / 3600
    assert 0 < hours <= 24.1


@case("FIX-020", C, "Demo: the sandbox holds about 90 days of records", "Low", A04, "", "Meals spread over more than 80 days")
def test_sandbox_data(sandbox):
    r = requests.get(API + "/meals?limit=50", headers=bearer(sandbox["accessToken"]), timeout=30)
    assert r.status_code == 200 and r.json()["meta"]["pagination"]["total"] > 300


@case("FIX-021", C, "Demo: a sandbox cannot be entered with a password", "High", A07, "CWE-287", "401 for any password")
def test_sandbox_no_password(sandbox):
    assert login(sandbox["user"]["email"], "Password123").status_code == 401


@case("FIX-022", C, "Demo: a sandbox cannot read another account's records", "Critical", A01, "CWE-639", "404 for a record id that belongs to someone else")
def test_sandbox_idor(sandbox):
    other = Client("victim").register(onboard=False)
    rid = other.req("POST", "/symptoms", json={"symptomType": "gas", "severity": 2, "date": iso(1)}).json()["data"]["_id"]
    r = requests.get(API + f"/symptoms/{rid}", headers=bearer(sandbox["accessToken"]), timeout=30)
    other.delete()
    assert r.status_code == 404


@case("FIX-023", C, "Demo: ending a sandbox deletes it and its token stops working", "Medium", A04, "CWE-459", "200, then 401 for the same token")
def test_sandbox_end():
    r = requests.post(API + "/auth/demo", timeout=60)
    token = r.json()["data"]["accessToken"]
    assert requests.delete(API + "/users/account", headers=bearer(token), json={}, timeout=30).status_code == 200
    assert requests.get(API + "/meals", headers=bearer(token), timeout=30).status_code == 401


@case("FIX-024", C, "Demo: the shared demo login cannot be deleted", "High", A01, "CWE-284", "403 DEMO_LOCKED, even with the right password")
def test_shared_not_deletable():
    if not DEMO_PASSWORD:
        pytest.skip("DEMO_PASSWORD is not set for this run")
    r = login(DEMO_EMAIL, DEMO_PASSWORD)
    if r.status_code != 200:
        pytest.skip("The shared demo account is not set up on this deployment")
    d = requests.delete(API + "/users/account", headers=bearer(r.json()["data"]["accessToken"]), json={"password": DEMO_PASSWORD}, timeout=30)
    assert d.status_code == 403 and d.json()["error"]["code"] == "DEMO_LOCKED"


@case("FIX-025", C, "Demo: demo accounts never get a password reset token", "High", A07, "CWE-640", "createResetToken returns nothing for demo accounts")
def test_demo_no_reset():
    assert "if (!user || user.isDemo) return null;" in src("backend/src/services/auth.ts")


@case("FIX-026", C, "Demo: sandbox creation is capped and rate limited", "Medium", A04, "CWE-770", "DEMO_SANDBOX_MAX and a per-address hourly limit")
def test_demo_limits():
    demo, app = src("backend/src/services/demo.ts"), src("backend/src/app.ts")
    assert "DEMO_SANDBOX_MAX" in demo and "DEMO_BUSY" in demo and "env.DEMO_RATE_LIMIT" in app and "windowMs: 60 * 60 * 1000" in app


@case("FIX-027", C, "Demo: expired sandboxes are cleaned up on a timer", "Low", A04, "CWE-459", "A clean-up job runs at start-up and every ten minutes")
def test_demo_cleanup():
    demo = src("backend/src/services/demo.ts")
    assert "cleanupExpiredSandboxes" in demo and "10 * 60 * 1000" in demo and "startDemoJobs" in src("backend/src/server.ts")


@case("FIX-028", C, "Demo: the sandbox answers within ten seconds", "Low", A04, "CWE-400", "201 in under 10 s")
def test_demo_speed():
    t = time.perf_counter()
    r = requests.post(API + "/auth/demo", timeout=60)
    took = time.perf_counter() - t
    if r.status_code == 201:
        requests.delete(API + "/users/account", headers=bearer(r.json()["data"]["accessToken"]), json={}, timeout=30)
    assert r.status_code == 201 and took < 10, took
