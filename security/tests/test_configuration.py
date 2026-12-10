"""Configuration: security headers, CORS, error handling, cookies, and the settings in the repository."""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

import pytest
import requests

from conftest import API, API_URL, case, numbered

C = "Configuration"
A05 = "A05:2021 Security Misconfiguration"
REPO = Path(__file__).resolve().parents[2]
EVIL = "https://evil.example.com"


def head():
    return requests.get(API_URL + "/health", timeout=30)


HEADERS = [
    ("x-content-type-options", "nosniff", "Stops browsers guessing content types"),
    ("x-frame-options", "SAMEORIGIN", "Stops the API being framed"),
    ("referrer-policy", "no-referrer", "Sends no referrer from API responses"),
    ("cross-origin-opener-policy", "same-origin", "Isolates the browsing context"),
    ("cross-origin-resource-policy", "same-origin", "Blocks cross-site reads of raw responses"),
    ("content-security-policy", "default-src 'self'", "Has a restrictive CSP"),
    ("strict-transport-security", "max-age=", "Tells browsers to use HTTPS"),
    ("x-dns-prefetch-control", "off", "Turns off DNS prefetching"),
    ("x-permitted-cross-domain-policies", "none", "Blocks Flash/PDF cross-domain policies"),
]


@pytest.mark.parametrize("name,value", numbered("CFG", C, [
    {"args": (n, v), "title": f"Header {n}: {why.lower()}", "severity": "Low", "owasp": A05, "cwe": "CWE-693", "expected": f"{n} contains {v}"} for n, v, why in HEADERS
]))
def test_header(name, value):
    assert value in head().headers.get(name, "")


@case("CFG-010", C, "The server does not announce its framework", "Low", A05, "CWE-200", "No X-Powered-By header")
def test_no_powered_by():
    assert "x-powered-by" not in head().headers


@case("CFG-011", C, "CORS refuses unknown websites", "High", A05, "CWE-942", "No Access-Control-Allow-Origin for https://evil.example.com")
def test_cors_evil():
    r = requests.options(API + "/auth/login", headers={"Origin": EVIL, "Access-Control-Request-Method": "POST"}, timeout=30)
    assert r.headers.get("access-control-allow-origin") != EVIL and r.headers.get("access-control-allow-origin") != "*"


@case("CFG-012", C, "CORS never uses a wildcard with credentials", "High", A05, "CWE-942", "Allow-Origin is never '*'")
def test_cors_wildcard():
    r = requests.get(API_URL + "/health", headers={"Origin": "null"}, timeout=30)
    assert r.headers.get("access-control-allow-origin") not in ("*", "null")


@case("CFG-013", C, "Unknown routes answer with a plain JSON 404", "Low", A05, "CWE-209", "404 NOT_FOUND without stack traces")
def test_404():
    r = requests.get(API + "/no-such-route", timeout=30)
    assert r.status_code == 404 and r.json()["error"]["code"] == "NOT_FOUND" and "stack" not in r.text


@case("CFG-014", C, "Server errors do not leak internals", "Medium", A05, "CWE-209", "Error bodies never contain file paths or stack traces")
def test_no_stack(alice):
    bodies = [alice.req("GET", "/meals/%E0%A4%A").text, alice.req("POST", "/meals", data="{", headers={"Content-Type": "application/json"}).text,
              alice.req("GET", "/reports/64b000000000000000000000/download").text]
    for b in bodies:
        assert not re.search(r"at \w+ \(|node_modules|/src/|\.ts:\d+", b), b[:200]


@case("CFG-015", C, "Health check exposes no versions or secrets", "Low", A05, "CWE-200", "Only status and database state")
def test_health_minimal():
    assert set(head().json()) == {"status", "database"}


@case("CFG-016", C, "Rate limit headers are sent", "Low", "A04:2021 Insecure Design", "CWE-770", "RateLimit-Limit and RateLimit-Remaining on API responses")
def test_rate_headers(alice):
    h = alice.req("GET", "/meals").headers
    assert "ratelimit-limit" in h and "ratelimit-remaining" in h


@case("CFG-017", C, "Refresh cookie is HttpOnly, path-limited and SameSite", "High", A05, "CWE-1004", "HttpOnly; Path=/api/v1/auth; SameSite set")
def test_cookie_flags(fresh):
    r = fresh.req("POST", "/auth/refresh", auth=False)
    c = r.headers.get("set-cookie", "")
    assert "HttpOnly" in c and "Path=/api/v1/auth" in c and "SameSite=" in c
    if API_URL.startswith("https://"):
        assert "Secure" in c


@case("CFG-018", C, "Responses are JSON with a charset", "Low", A05, "CWE-436", "application/json; charset=utf-8")
def test_json_type(alice):
    assert alice.req("GET", "/meals").headers["content-type"].lower() == "application/json; charset=utf-8"


@case("CFG-019", C, "TRACE and other unused methods are not served", "Low", A05, "CWE-749", "TRACE never echoes the request (401, 404 or 405)")
def test_trace():
    r = requests.request("TRACE", API + "/meals", headers={"X-Probe": "trace-echo"}, timeout=30)
    assert r.status_code in (401, 404, 405) and "trace-echo" not in r.text


# ---------------------------------------------------------------- repository and deployment settings
def read(rel: str) -> str:
    return (REPO / rel).read_text(encoding="utf-8")


STATIC = [
    ("CFG-020", "No real .env file is committed", "Critical", "CWE-312", lambda: not subprocess.run(["git", "ls-files", "*.env", ".env"], cwd=REPO, capture_output=True, text=True).stdout.strip()),
    ("CFG-021", ".gitignore keeps .env files out", "High", "CWE-312", lambda: ".env" in read(".gitignore")),
    ("CFG-022", "MongoDB is not published to the host in Docker Compose", "High", "CWE-668", lambda: "27017:" not in read("docker-compose.yml")),
    ("CFG-023", "MongoDB in Docker Compose requires a password", "High", "CWE-306", lambda: "MONGO_INITDB_ROOT_PASSWORD" in read("docker-compose.yml")),
    ("CFG-024", "Docker Compose refuses to start without a JWT secret", "High", "CWE-1188", lambda: "JWT_ACCESS_SECRET:?" in read("docker-compose.yml")),
    ("CFG-025", "Production needs a JWT secret of 32+ characters", "High", "CWE-326", lambda: "32" in read("backend/src/config/env.ts") and "production" in read("backend/src/config/env.ts")),
    ("CFG-026", "SameSite=None is only allowed with Secure cookies", "Medium", "CWE-1275", lambda: "SameSite=None cookies must also be Secure" in read("backend/src/config/env.ts")),
    ("CFG-027", "JWTs are pinned to HS256", "High", "CWE-327", lambda: "algorithms: ['HS256']" in read("backend/src/middleware/auth.ts")),
    ("CFG-028", "Passwords are hashed with bcrypt cost 12", "High", "CWE-916", lambda: "12" in re.search(r"const COST = .*", read("backend/src/services/auth.ts")).group(0)),
    ("CFG-029", "Refresh tokens are stored as SHA-256 hashes", "High", "CWE-256", lambda: "sha256(raw)" in read("backend/src/services/auth.ts")),
    ("CFG-030", "The AI service compares its key in constant time", "Medium", "CWE-208", lambda: "hmac.compare_digest" in read("ai-service/app/routes/api.py")),
    ("CFG-031", "Web server sends a Content-Security-Policy", "Medium", "CWE-1021", lambda: "Content-Security-Policy" in read("frontend/nginx.conf")),
    ("CFG-032", "The AI container runs as a non-root user", "Medium", "CWE-250", lambda: re.search(r"^USER (?!root)", read("ai-service/Dockerfile"), re.M) is not None),
    ("CFG-033", "The API container runs as a non-root user", "Medium", "CWE-250", lambda: re.search(r"^USER (?!root)", read("backend/Dockerfile"), re.M) is not None),
    ("CFG-034", "Trusted proxy count is configurable and off by default", "Medium", "CWE-348", lambda: "TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0)" in read("backend/src/config/env.ts")),
    ("CFG-035", "The demo seed refuses to run in production without an explicit flag", "Medium", "CWE-489", lambda: "ALLOW_DEMO_SEED" in read("backend/src/seed/seedDemo.ts")),
]


@pytest.mark.parametrize("check", [pytest.param(fn, id=cid, marks=case(cid, C, title, sev, A05, cwe, "Confirmed in the repository")) for cid, title, sev, cwe, fn in STATIC])
def test_static_setting(check):
    assert check()
