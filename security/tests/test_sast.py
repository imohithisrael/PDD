"""Static checks of the source code (SAST) for cryptography and sensitive data handling.
Each case reads the repository and confirms one property; it needs no running server."""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

import pytest

from conftest import case

REPO = Path(__file__).resolve().parents[2]
A02, A04, A09 = "A02:2021 Cryptographic Failures", "A04:2021 Insecure Design", "A09:2021 Security Logging and Monitoring Failures"


def src(rel: str) -> str:
    return (REPO / rel).read_text(encoding="utf-8")


def tracked(pattern: str = "") -> list[Path]:
    out = subprocess.run(["git", "ls-files", pattern] if pattern else ["git", "ls-files"], cwd=REPO, capture_output=True, text=True).stdout.split()
    return [REPO / p for p in out]


def code_files(folder: str, exts=(".ts", ".tsx", ".py")) -> list[Path]:
    return [p for p in tracked(folder) if p.suffix in exts and "/tests/" not in str(p) and "/test/" not in str(p)]


AUTH = "backend/src/services/auth.ts"

CRYPTO = [
    ("Passwords are hashed with bcrypt", lambda: "bcrypt.hash(pw, COST)" in src(AUTH), "CWE-916"),
    ("bcrypt cost is 12 outside tests", lambda: re.search(r"COST = env\.NODE_ENV === 'test' \? 4 : 12", src(AUTH)), "CWE-916"),
    ("Refresh tokens come from a cryptographic random source (48 bytes)", lambda: "crypto.randomBytes(48)" in src(AUTH), "CWE-338"),
    ("Refresh tokens are stored only as SHA-256 hashes", lambda: "tokenHash: sha256(raw)" in src(AUTH), "CWE-256"),
    ("Reset tokens are random and hashed", lambda: "crypto.randomBytes(32)" in src(AUTH) and "tokenHash: sha256(raw), expiresAt" in src(AUTH), "CWE-640"),
    ("Reset links expire within an hour", lambda: "30 * 60 * 1000" in src(AUTH), "CWE-640"),
    ("JWTs are signed and verified with HS256 only", lambda: "algorithm: 'HS256'" in src("backend/src/middleware/auth.ts") and "algorithms: ['HS256']" in src("backend/src/middleware/auth.ts"), "CWE-327"),
    ("The JWT secret comes from the environment", lambda: "env.JWT_ACCESS_SECRET" in src("backend/src/middleware/auth.ts") and "JWT_ACCESS_SECRET:" in src("backend/src/config/env.ts"), "CWE-798"),
    ("A weak JWT secret stops the server from starting in production", lambda: "at least 32 random characters in production" in src("backend/src/config/env.ts"), "CWE-326"),
    ("The test-only JWT secret is used only when NODE_ENV is test", lambda: "process.env.NODE_ENV === 'test' && !process.env.JWT_ACCESS_SECRET" in src("backend/src/config/env.ts"), "CWE-1188"),
    ("The AI service key is compared in constant time", lambda: "hmac.compare_digest" in src("ai-service/app/routes/api.py"), "CWE-208"),
    ("Sign-in compares against a dummy hash when the email is unknown", lambda: "DUMMY_HASH" in src(AUTH), "CWE-208"),
    ("No Math.random in security code", lambda: not any("Math.random" in p.read_text() for p in code_files("backend/src")), "CWE-338"),
    ("No MD5 or SHA-1 anywhere in the API", lambda: not any(re.search(r"createHash\('(md5|sha1)'\)", p.read_text()) for p in code_files("backend/src")), "CWE-328"),
    ("Cookies are Secure by default in production", lambda: "COOKIE_SECURE: z.enum(['true', 'false']).default('true')" in src("backend/src/config/env.ts"), "CWE-614"),
    ("Helmet adds HSTS and other headers", lambda: "app.use(helmet())" in src("backend/src/app.ts"), "CWE-319"),
    ("Password hashes are never selected by default", lambda: "passwordHash: { type: String, required: true, select: false }" in src("backend/src/models/User.ts"), "CWE-200"),
    ("The demo seed has no built-in password", lambda: "DEMO_PASSWORD" in src("backend/src/seed/seedDemo.ts") and not re.search(r"DEMO_PASSWORD\s*\?\?\s*['\"]", src("backend/src/seed/seedDemo.ts")), "CWE-798"),
    ("Node's crypto module is used, not a home-made one", lambda: "import crypto from 'node:crypto'" in src(AUTH) or "from 'crypto'" in src(AUTH), "CWE-327"),
    ("Refresh token lifetime is bounded by a setting", lambda: "REFRESH_TOKEN_DAYS" in src(AUTH), "CWE-613"),
]


@pytest.mark.parametrize("check", [pytest.param(fn, id=f"SAST-{i:03d}", marks=case(f"SAST-{i:03d}", "Cryptography", t, "High", A02, cwe, "Confirmed in the source"))
                                   for i, (t, fn, cwe) in enumerate(CRYPTO, start=1)])
def test_crypto(check):
    assert check()


def owned_models() -> tuple[set, set]:
    """Models whose schema has a userId field, and the models the account deletion clears."""
    with_user = set()
    for f in ("Tracking.ts", "Intelligence.ts", "AuthTokens.ts", "CustomFood.ts"):
        text = src(f"backend/src/models/{f}")
        for name, schema in re.findall(r"mongoose\.model\('(\w+)',\s*(\w+)", text):
            body = re.search(rf"const {schema} = new Schema\(\s*\{{([\s\S]{{0,400}})", text)
            if body and "userId:" in body.group(1):
                with_user.add(name)
    listed = set(re.search(r"OWNED_MODELS = \[([^\]]+)\]", src("backend/src/services/accountData.ts")).group(1).replace(" ", "").split(","))
    return with_user, listed


FRONT = code_files("frontend/src")

DATA = [
    ("public user objects leave out the password hash", lambda: "passwordHash" not in re.search(r"export const publicUser = [\s\S]+?\n\}\);", src("backend/src/routes/auth.ts")).group(0), "CWE-200"),
    ("account deletion covers every collection that stores a userId", lambda: owned_models()[0] and owned_models()[0] <= owned_models()[1], "CWE-212"),
    ("the data export strips userId and internal fields", lambda: "const strip = ({ userId: _u, __v, ...rest }" in src("backend/src/routes/dataTransfer.ts"), "CWE-359"),
    ("the data export needs a signed-in user", lambda: "r.use(requireAuth)" in src("backend/src/routes/dataTransfer.ts"), "CWE-306"),
    ("report downloads need a signed-in user", lambda: "requireAuth" in src("backend/src/routes/reports.ts"), "CWE-306"),
    ("stack traces are not sent to clients", lambda: "stack" not in re.search(r"export const errorHandler[\s\S]+", src("backend/src/middleware/error.ts")).group(0).split("console.error")[0], "CWE-209"),
    ("request bodies are never logged by the API", lambda: not any(re.search(r"console\.\w+\([^)]*req\.body", p.read_text()) for p in code_files("backend/src")), "CWE-532"),
    ("passwords are never logged (the reset link is printed only in development)", lambda: not any(re.search(r"console\.\w+\([^)]*password", line, re.I) and "NODE_ENV === 'development'" not in line for p in code_files("backend/src") for line in p.read_text().splitlines()), "CWE-532"),
    ("the AI service does not log request bodies", lambda: not any("request.get_json" in line and "log" in line for p in code_files("ai-service/app") for line in p.read_text().splitlines()), "CWE-532"),
    (".env files are ignored by git", lambda: re.search(r"^\.env$", src(".gitignore"), re.M), "CWE-312"),
    (".env.example holds only placeholders", lambda: all(v.strip() in ("", "development", "true", "false", "on", "off") or "replace" in v or v.strip().isdigit() or v.startswith(("http", "mongodb", "15m", "demo@", "5000", "8000", "GutGenome <no-reply@")) for k, v in (l.split("=", 1) for l in src(".env.example").splitlines() if "=" in l and not l.startswith("#"))), "CWE-798"),
    ("Docker images never copy .env files", lambda: ".env" in src("backend/.dockerignore"), "CWE-312"),
    ("the access token is kept in memory, not in browser storage", lambda: not any(re.search(r"(local|session)Storage\.setItem\([^)]*(token|access)", p.read_text(), re.I) for p in FRONT), "CWE-922"),
    ("the refresh cookie is HttpOnly", lambda: "httpOnly: true" in src(AUTH), "CWE-1004"),
    ("JWT payload carries only the user id", lambda: "jwt.sign({ sub: userId }" in src("backend/src/middleware/auth.ts"), "CWE-359"),
    ("the web app loads no third-party trackers", lambda: not any(re.search(r"googletagmanager|google-analytics|gtag\(|facebook\.net|hotjar", p.read_text()) for p in FRONT), "CWE-359"),
    ("the web app loads no external scripts or fonts", lambda: not re.search(r"(src|href)=\"https?://", src("frontend/index.html")), "CWE-829"),
    ("the CSP restricts where the page may connect", lambda: "connect-src 'self'" in src("frontend/nginx.conf"), "CWE-1021"),
    ("the reset endpoint never returns the token outside tests", lambda: "env.NODE_ENV === 'test' && token ? { testToken: token }" in src("backend/src/routes/auth.ts"), "CWE-640"),
    ("the AI service is sent no names or emails", lambda: "email" not in src("backend/src/services/history.ts") and "name:" not in src("backend/src/services/history.ts").split("symptoms")[0].lower().replace("foodname", ""), "CWE-359"),
    ("contact messages store only name, email and message", lambda: re.search(r"new Schema\(\{ name: .*, email: .*, message: .* \}", src("backend/src/routes/contact.ts")), "CWE-359"),
    ("CSV exports neutralise spreadsheet formulas", lambda: "/^[=+\\-@\\t\\r]/" in src("backend/src/services/reports.ts"), "CWE-1236"),
    ("a privacy policy page explains deletion", lambda: "delete" in src("frontend/src/pages/public/InfoPages.tsx").lower(), "CWE-359"),
    ("demo data is flagged as synthetic", lambda: "isDemo" in src("backend/src/models/User.ts") and src("backend/src/services/demo.ts").count("isDemo: true") >= 2, "CWE-359"),
    ("E2E screenshots and logs are not committed", lambda: "automation/screenshots/*.png" in src(".gitignore") and "automation/logs/" in src(".gitignore"), "CWE-532"),
    ("security results are not committed", lambda: "security/results/" in src(".gitignore"), "CWE-532"),
    ("test accounts use example.com addresses", lambda: "@example.com" in src("automation/utils/api_client.py") and "@example.com" in src("security/conftest.py"), "CWE-359"),
    ("uploaded CSV files are kept in memory only", lambda: "multer.memoryStorage()" in src("backend/src/routes/dataTransfer.ts"), "CWE-434"),
    ("uploads are limited in size and type", lambda: "fileSize: MAX_IMPORT_BYTES" in src("backend/src/routes/dataTransfer.ts") and "'.csv'" in src("backend/src/routes/dataTransfer.ts"), "CWE-434"),
    ("health checks reveal only status", lambda: "res.status(dbUp ? 200 : 503).json({ status:" in src("backend/src/app.ts"), "CWE-200"),
]


@pytest.mark.parametrize("check", [pytest.param(fn, id=f"SAST-{i:03d}", marks=case(f"SAST-{i:03d}", "Sensitive Data", "Code check: " + t, "High", A04, cwe, "Confirmed in the source"))
                                   for i, (t, fn, cwe) in enumerate(DATA, start=len(CRYPTO) + 1)])
def test_sensitive_data(check):
    assert check()


@case(f"SAST-{len(CRYPTO) + len(DATA) + 1:03d}", "Sensitive Data", "Code check: security events are logged for monitoring", "Medium", A09, "CWE-778",
      "Failed sign-ins and token reuse are written to the server log")
def test_security_logging():
    assert "auth.reuse_detected" in src(AUTH) and "auth.login_failed" in src("backend/src/routes/auth.ts")
