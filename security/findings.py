"""Findings from the manual code review and the automated runs.

Status is either Fixed (changed during this review, with the change named) or Open (still true of the
code, with a recommendation). Severity follows the brief: Critical, High, Medium, Low.
Evidence names the test cases that show the current behaviour.
"""

FINDINGS = [
    # ------------------------------------------------------------------ fixed during the review
    {
        "id": "GG-01", "title": "Vulnerable MongoDB driver pulled in by Mongoose 8", "severity": "Critical", "status": "Fixed",
        "owasp": "A06:2021 Vulnerable and Outdated Components", "cwe": "CWE-1395", "component": "backend/package.json (mongoose, mongodb)",
        "description": "npm audit reported GHSA-qmhq-mh7j-xr7c (SRV record validation can send database traffic to another domain) and "
                       "GHSA-77w5-j825-v4qm (a timeout can hand one user's query result to another) in the mongodb driver used by mongoose 8.",
        "impact": "With an Atlas mongodb+srv connection string a DNS attacker could redirect the database connection; under load, one user could receive another user's records.",
        "evidence": "npm audit before the change: 2 critical, 1 high. After: 0 vulnerabilities. All 59 database tests pass on the new version.",
        "fix": "Upgraded mongoose 8.24 to 9.13.3 (driver 7.8+).", "cvss": 9.1,
    },
    {
        "id": "GG-02", "title": "Zod versions before 4.6.6 can exhaust memory on oversized arrays", "severity": "High", "status": "Fixed",
        "owasp": "A06:2021 Vulnerable and Outdated Components", "cwe": "CWE-400", "component": "backend and frontend (zod 3.25)",
        "description": "GHSA-mrhx-c7xc-m3w5 affects every zod 3 release. The 200 KB body limit already reduced the exposure.",
        "impact": "A crafted request could tie up the API process.", "evidence": "npm audit; VAL-048 (413 for bodies over 200 KB).",
        "fix": "Upgraded to zod 4.6.7 in both apps. Update schemas now drop defaults explicitly (forUpdate) because zod 4 fills defaults inside .partial().", "cvss": 7.5,
    },
    {
        "id": "GG-03", "title": "React Router 6 open-redirect advisories", "severity": "High", "status": "Fixed",
        "owasp": "A06:2021 Vulnerable and Outdated Components", "cwe": "CWE-601", "component": "frontend/package.json (react-router-dom 6.30)",
        "description": "GHSA-wrjc-x8rr-h8h6 and GHSA-7m2v-44vx-v55w: crafted paths with backslashes or tabs could redirect off-site. GutGenome only "
                       "navigates to paths it builds itself, so it was not exploitable here, but the audit flagged it.",
        "impact": "Phishing redirect if user-controlled paths were ever passed to navigate().", "evidence": "npm audit before and after.",
        "fix": "Upgraded react-router-dom to 7.18.7. All 17 component tests and 470 browser tests pass.", "cvss": 6.1,
    },
    {
        "id": "GG-04", "title": "JWT verification did not pin the algorithm", "severity": "High", "status": "Fixed",
        "owasp": "A02:2021 Cryptographic Failures", "cwe": "CWE-347", "component": "backend/src/middleware/auth.ts",
        "description": "jwt.verify was called without an algorithms list, so the library chose the algorithm from the token header.",
        "impact": "Algorithm confusion attacks depend on this pattern. The jsonwebtoken library blocks 'none' by default, which limited the risk.",
        "evidence": "AUTHN-012 to AUTHN-020 (unsigned, re-signed, tampered and malformed tokens all get 401); SAST-007; Semgrep rule jwt-verify-no-algorithms.",
        "fix": "Sign and verify with HS256 only, and check that the subject is a 24-character id.", "cvss": 7.4,
    },
    {
        "id": "GG-05", "title": "Sign-in time revealed whether an email was registered", "severity": "Medium", "status": "Fixed",
        "owasp": "A07:2021 Identification and Authentication Failures", "cwe": "CWE-208", "component": "backend/src/routes/auth.ts",
        "description": "For an unknown email the API answered at once; for a known email it ran bcrypt (about 250 ms). The messages were identical but the timing was not.",
        "impact": "Account enumeration for targeted password guessing or phishing.", "evidence": "AUTHN-009, AUTHN-010 (timing within a factor of 3).",
        "fix": "verifyLogin compares against a dummy bcrypt hash when the user does not exist.", "cvss": 5.3,
    },
    {
        "id": "GG-06", "title": "Rate limiter trusted X-Forwarded-For from any client", "severity": "Medium", "status": "Fixed",
        "owasp": "A07:2021 Identification and Authentication Failures", "cwe": "CWE-348", "component": "backend/src/app.ts",
        "description": "app.set('trust proxy', 1) was always on, so a client calling the API directly could send its own X-Forwarded-For and get a fresh rate-limit bucket per request.",
        "impact": "Unlimited password guessing when the API is reachable without a proxy.", "evidence": "DAST-031.",
        "fix": "TRUST_PROXY setting, default 0; set to 1 only behind nginx or Render.", "cvss": 5.9,
    },
    {
        "id": "GG-07", "title": "No Content-Security-Policy on the web app", "severity": "Medium", "status": "Fixed",
        "owasp": "A05:2021 Security Misconfiguration", "cwe": "CWE-1021", "component": "frontend/nginx.conf, frontend/index.html",
        "description": "nginx sent only two headers, and index.html had an inline script, which a strict CSP would block.",
        "impact": "No second line of defence if a script injection bug appeared later.", "evidence": "CFG-031; A11Y and E2E suites run with the policy in place.",
        "fix": "Moved the theme script to /theme-init.js and added CSP, X-Frame-Options, Referrer-Policy and Permissions-Policy in nginx.", "cvss": 4.7,
    },
    {
        "id": "GG-08", "title": "MongoDB in Docker Compose had no password", "severity": "Medium", "status": "Fixed",
        "owasp": "A05:2021 Security Misconfiguration", "cwe": "CWE-306", "component": "docker-compose.yml",
        "description": "The database was only reachable inside the compose network, but any container there could read every record.",
        "impact": "A compromised neighbouring container would have full database access.", "evidence": "CFG-022, CFG-023.",
        "fix": "MONGO_INITDB_ROOT_USERNAME/PASSWORD with a generated password; the setup script adds it to older .env files.", "cvss": 5.5,
    },
    {
        "id": "GG-09", "title": "Production accepted a 16-character JWT secret", "severity": "Medium", "status": "Fixed",
        "owasp": "A02:2021 Cryptographic Failures", "cwe": "CWE-326", "component": "backend/src/config/env.ts",
        "description": "The minimum length was the same in development and production.", "impact": "Short secrets can be brute forced offline from one token.",
        "evidence": "SAST-009, CFG-025.", "fix": "Production now needs 32 or more characters and refuses to start otherwise.", "cvss": 5.9,
    },
    {
        "id": "GG-10", "title": "Two tabs refreshing together signed the user out", "severity": "Medium", "status": "Fixed",
        "owasp": "A04:2021 Insecure Design", "cwe": "CWE-362", "component": "backend/src/services/auth.ts",
        "description": "Refresh-token reuse detection treated a second refresh with the same token as theft. This happened in normal use when two tabs opened "
                       "together or a page was left before the new cookie arrived. Found by the live browser suite.",
        "impact": "Random sign-outs (availability), which push users towards weaker habits.", "evidence": "AUTHN-024, AUTHN-025, AUTHN-035; E2E SES-010 to SES-012.",
        "fix": "A token rotated in the last 10 seconds (REFRESH_REUSE_GRACE_SECONDS) gets a fresh session; later reuse still revokes every session.", "cvss": 4.3,
    },
    {
        "id": "GG-11", "title": "Oversized JSON bodies returned 500", "severity": "Low", "status": "Fixed",
        "owasp": "A05:2021 Security Misconfiguration", "cwe": "CWE-755", "component": "backend/src/middleware/error.ts",
        "description": "The body-size error fell through to the generic handler.", "impact": "Noise in logs and an unhelpful answer.",
        "evidence": "VAL-048.", "fix": "Answers 413 PAYLOAD_TOO_LARGE.", "cvss": 3.1,
    },
    {
        "id": "GG-12", "title": "CSV formula guard missed tab and carriage return", "severity": "Low", "status": "Fixed",
        "owasp": "A03:2021 Injection", "cwe": "CWE-1236", "component": "backend/src/services/reports.ts",
        "description": "Cells starting with = + - @ were neutralised, but OWASP also lists tab and carriage return.",
        "impact": "A note starting with a tab could run as a formula when a report is opened in a spreadsheet.", "evidence": "INJ-061 to INJ-065.",
        "fix": "The guard now covers all six characters.", "cvss": 3.5,
    },
    {
        "id": "GG-13", "title": "Email length was not limited", "severity": "Low", "status": "Fixed",
        "owasp": "A04:2021 Insecure Design", "cwe": "CWE-20", "component": "backend/src/validators/index.ts",
        "description": "A 300-character local part was accepted at registration.", "impact": "Junk accounts and oversized log lines.",
        "evidence": "VAL-052.", "fix": "Emails are limited to 254 characters.", "cvss": 2.7,
    },
    {
        "id": "GG-14", "title": "No security event logging", "severity": "Low", "status": "Fixed",
        "owasp": "A09:2021 Security Logging and Monitoring Failures", "cwe": "CWE-778", "component": "backend/src/utils/securityLog.ts",
        "description": "Failed sign-ins, token reuse and rate-limit hits were not recorded anywhere.", "impact": "An attack would go unnoticed.",
        "evidence": "SAST-051.", "fix": "One JSON log line per event; emails are written as a short hash.", "cvss": 3.7,
    },
    {
        "id": "GG-15", "title": "Placeholder password in a code comment flagged by the secret scanner", "severity": "Low", "status": "Fixed",
        "owasp": "A07:2021 Identification and Authentication Failures", "cwe": "CWE-798", "component": "backend/src/seed/seedDemo.ts",
        "description": "Gitleaks matched an example password value in a usage comment. It was an example, not a real password, but looked like one.",
        "impact": "None in practice; it trains people to ignore scanner output.", "evidence": "gitleaks: 1 finding before, 0 after.",
        "fix": "Comment now reads <pick a password>; the old commit is listed in .gitleaksignore with a reason.", "cvss": 0.0,
    },
    # ------------------------------------------------------------------ still open
    {
        "id": "GG-16", "title": "No per-account lockout, only a per-address limit", "severity": "Medium", "status": "Fixed",
        "owasp": "A07:2021 Identification and Authentication Failures", "cwe": "CWE-307", "component": "backend/src/app.ts (auth limiter)",
        "description": "Sign-in attempts are limited to 30 per IP address every 15 minutes. Someone with many addresses can keep guessing one account's password.",
        "impact": "Slow, distributed password guessing. bcrypt and the 8-character rule make this expensive but not impossible.",
        "evidence": "FIX-001 to FIX-003 pass: after 5 failed sign-ins the email gets 429 ACCOUNT_LOCKED, unknown emails get the same answer, and a good sign-in clears the count.",
        "fix": "Failed sign-ins are counted per email (stored as a hash in MongoDB). After LOGIN_LOCK_THRESHOLD (5) failures the email is locked for 1 minute, doubling up to 15 minutes. Unknown emails are treated the same so the lock reveals nothing (backend/src/services/sessionGuard.ts).", "cvss": 5.3,
    },
    {
        "id": "GG-17", "title": "Access tokens stay valid until they expire", "severity": "Low", "status": "Fixed",
        "owasp": "A07:2021 Identification and Authentication Failures", "cwe": "CWE-613", "component": "backend/src/middleware/auth.ts",
        "description": "Signing out revokes the refresh token, but an access token already issued works for up to 15 minutes.",
        "impact": "A stolen access token outlives sign-out by up to 15 minutes.", "evidence": "FIX-004 to FIX-006 pass: after 'sign out everywhere' or account deletion, earlier access tokens get 401 on the next request.",
        "fix": "Every signed-in request now checks the account (cached for 30 s per user): it must still exist and the token must be newer than tokensValidAfter, which is set by 'sign out everywhere', password reset and refresh-token theft detection. A 'Sign out everywhere' button was added to Settings.", "cvss": 3.1,
    },
    {
        "id": "GG-18", "title": "Rate-limit counters live in process memory", "severity": "Low", "status": "Fixed",
        "owasp": "A04:2021 Insecure Design", "cwe": "CWE-770", "component": "backend/src/app.ts",
        "description": "Counters reset when the server restarts and are not shared if more than one instance runs.",
        "impact": "Limits are weaker when the service is scaled out or restarted often.", "evidence": "FIX-011 and FIX-012 pass.",
        "fix": "The sign-in, sign-up, password reset, contact and demo limits now keep their counters in MongoDB (utils/rateLimitStore.ts), so they survive restarts and are shared by every instance. The general request limit stays in memory on purpose, because a database write on every request would slow the whole API.", "cvss": 3.1,
    },
    {
        "id": "GG-19", "title": "Password reset has no email delivery yet", "severity": "Low", "status": "Fixed",
        "owasp": "A04:2021 Insecure Design", "cwe": "CWE-640", "component": "backend/src/routes/auth.ts",
        "description": "Reset tokens are created and stored safely, but the link is only printed in the server console in development. In production a user cannot reset a forgotten password.",
        "impact": "Availability: locked-out users need manual help.", "evidence": "FIX-013 passes. API-007 stays skipped on the local stack because no mail server is configured there.",
        "fix": "Reset links are sent by email through nodemailer when SMTP_URL is set (any SMTP provider), with the same neutral response either way. Demo accounts never receive reset tokens. Set SMTP_URL and APP_URL on the server to switch it on.", "cvss": 2.0,
    },
    {
        "id": "GG-20", "title": "AI service accepts requests without a key when none is configured", "severity": "Low", "status": "Fixed",
        "owasp": "A05:2021 Security Misconfiguration", "cwe": "CWE-306", "component": "ai-service/app/routes/api.py",
        "description": "This keeps local development simple. Docker Compose and render.yaml always set AI_SERVICE_KEY, so deployed copies are protected.",
        "impact": "A deployment made by hand without the key would expose the internal model endpoints.", "evidence": "FIX-014 passes; the AI service test test_refuses_to_start_without_key_when_required passes.",
        "fix": "The AI service image sets AI_REQUIRE_KEY=true and the app refuses to start without AI_SERVICE_KEY. Running python app.py locally still works without a key.", "cvss": 3.7,
    },
    {
        "id": "GG-21", "title": "Web container runs nginx as root", "severity": "Low", "status": "Fixed",
        "owasp": "A05:2021 Security Misconfiguration", "cwe": "CWE-250", "component": "frontend/Dockerfile",
        "description": "The API and AI containers run as non-root users; the nginx image starts as root and drops worker privileges.",
        "impact": "A web server exploit would land with more rights inside the container.", "evidence": "FIX-015 passes.",
        "fix": "The web image is now nginxinc/nginx-unprivileged and nginx listens on 8080 as user 101. docker-compose maps 8080:8080.", "cvss": 2.5,
    },
    {
        "id": "GG-22", "title": "Food simulator is slower than the 1.5 s budget under parallel use", "severity": "Medium", "status": "Fixed",
        "owasp": "", "cwe": "CWE-400", "component": "backend/src/routes/ai.ts (POST /ai/food-reaction)",
        "description": "Each request rebuilds the user's history and calls the AI service three times. With four clients at once, p95 was about 2.1 s on the test machine.",
        "impact": "Slow responses during busy periods; a cheap way to load the server.", "evidence": "FIX-018 passes; see PERF-030 and performance-report.md for the timing after the change.",
        "fix": "The history used by the simulator and the analysis pages is cached for a minute per user and cleared whenever a record changes, which removes six queries from each repeat run.", "cvss": 3.7,
    },
    {
        "id": "GG-23", "title": "Contact form can be used for spam", "severity": "Low", "status": "Fixed",
        "owasp": "A04:2021 Insecure Design", "cwe": "CWE-799", "component": "backend/src/routes/contact.ts",
        "description": "Anyone can post a message; the only limit is the per-address auth limiter.", "impact": "Junk messages in the database.",
        "evidence": "FIX-008 to FIX-010 pass.", "fix": "Added a hidden honeypot field (filled-in messages are answered normally but not stored), a limit of two links per message, and a separate limit of 5 messages per address per hour kept in MongoDB.", "cvss": 2.0,
    },
    {
        "id": "GG-24", "title": "Short window in which a copied refresh token is accepted", "severity": "Low", "status": "Fixed",
        "owasp": "A07:2021 Identification and Authentication Failures", "cwe": "CWE-294", "component": "backend/src/services/auth.ts",
        "description": "Accepted risk that comes with GG-10: a refresh token copied and replayed within 10 seconds of its rotation gets a session instead of triggering revocation.",
        "impact": "An attacker would need the cookie (HttpOnly, path-limited) and act within 10 seconds.", "evidence": "FIX-007 passes: a copied token replayed from another browser inside the window is refused and every session of the account is ended.",
        "fix": "Each refresh token now stores a hash of the browser's User-Agent. The 10-second allowance only applies to the same browser; a replay from anywhere else is treated as theft.", "cvss": 2.6,
    },
    {
        "id": "GG-25", "title": "Model files are loaded with joblib (pickle)", "severity": "Low", "status": "Fixed",
        "owasp": "A08:2021 Software and Data Integrity Failures", "cwe": "CWE-502", "component": "ai-service/app/prediction/registry.py",
        "description": "joblib files can run code when loaded. They come only from the repository's own training script and are never uploaded.",
        "impact": "Only matters if someone could replace files in saved_models/.", "evidence": "FIX-016 passes; the AI service tests test_model_with_wrong_hash_is_not_loaded and test_shipped_models_pass_their_hash_check pass.",
        "fix": "The training script writes each model file's SHA-256 into its metadata, and the service refuses to load a file whose hash does not match. Files still ship read-only inside the image and are never uploaded.", "cvss": 2.2,
    },
    {
        "id": "GG-26", "title": "Every record write recalculates the gut score before answering", "severity": "Medium", "status": "Fixed",
        "owasp": "", "cwe": "CWE-400", "component": "backend/src/routes/tracking.ts (afterWrite: refreshGutScoreSafely)",
        "description": "Saving a meal, symptom, glass of water or sleep record triggers a full gut score recalculation for that user inside the same request.",
        "impact": "Writes are the slowest calls under load (see Write p95 in performance-report.md), and a burst of writes multiplies database work.",
        "evidence": "FIX-017 passes (median write well under 400 ms); see the write timings in performance-report.md.",
        "fix": "Writes now answer straight away. The gut score is recalculated 0.4 s later, once per burst of edits, and the calculation itself was reworked to fetch the records once instead of sixteen times. The web app refreshes the score views a moment after each save.", "cvss": 3.7,
    },
    {
        "id": "GG-27", "title": "Sign-up has no check against automated accounts", "severity": "Low", "status": "Open",
        "owasp": "A04:2021 Insecure Design", "cwe": "CWE-799", "component": "backend/src/routes/auth.ts (POST /auth/register)",
        "description": "Found in the second review. Sign-up is limited per address (AUTH_RATE_LIMIT) but has no CAPTCHA, so a bot with many addresses could create many empty accounts.",
        "impact": "Junk accounts and wasted database space on the free tier. No access to anyone else's data.",
        "evidence": "Code review; AUTHN cases confirm the per-address limit.",
        "fix": "Add a privacy-friendly CAPTCHA (for example Cloudflare Turnstile) to sign-up before a public launch, and delete accounts that never log a record within 30 days.", "cvss": 2.7,
    },
    {
        "id": "GG-28", "title": "No two-step sign-in", "severity": "Low", "status": "Open",
        "owasp": "A07:2021 Identification and Authentication Failures", "cwe": "CWE-308", "component": "backend/src/routes/auth.ts",
        "description": "Found in the second review. Accounts are protected by a password only. The lockout (GG-16) and bcrypt slow down guessing, but a reused password leaked elsewhere would still work.",
        "impact": "Account takeover if the user reuses a leaked password.",
        "evidence": "Code review.",
        "fix": "Offer optional app-based one-time codes (TOTP) in Settings, with recovery codes.", "cvss": 3.1,
    },
    {
        "id": "GG-29", "title": "A revoked access token can work for up to 30 seconds on another API instance", "severity": "Low", "status": "Open",
        "owasp": "A07:2021 Identification and Authentication Failures", "cwe": "CWE-613", "component": "backend/src/services/sessionGuard.ts",
        "description": "Found in the second review. The account check behind GG-17 is cached for SESSION_CHECK_SECONDS (30) per instance. The instance that handles the sign-out clears its cache at once, but a second instance keeps the old answer until its cache entry runs out.",
        "impact": "Only matters when more than one API instance runs; the free Render plan runs one.",
        "evidence": "Code review.",
        "fix": "Accept for one instance. With several, lower SESSION_CHECK_SECONDS or publish revocations through a shared channel.", "cvss": 2.0,
    },
]
