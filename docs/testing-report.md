# Testing report

Date of these runs: 10 December 2026. Environment: Linux, Node.js 22, Python 3.13, Chrome 158 (headless) with ChromeDriver 158.

## Summary

| Suite | Command | Cases | Result |
|---|---|---:|---|
| Backend unit (no database) | `cd backend && npm run test:unit` | 28 | 28 passed |
| Backend database | `cd backend && npm run test:db` | 77 | 77 passed |
| AI service | `cd ai-service && python -m pytest` | 25 | 25 passed |
| Frontend components | `cd frontend && npm test` | 20 | 20 passed |
| Live browser suite (Selenium) | `cd automation && python -m pytest -n 4` | 486 | 486 passed (6 passed on their one allowed retry) |
| API security suite | `bash security/run_security_tests.sh` | 589 | 588 passed, 1 skipped |
| Load tests (k6) | `security/load/k6-load-test.js` | 4 profiles | none met its thresholds on the two-core test machine; see below |
| Type checks and production builds | `npm run typecheck`, `npm run build` (both apps) | | passed |
| Static analysis | Semgrep (project rules), Gitleaks, npm audit, pip-audit | | 0 results, 0 secrets in history, 0 advisories |

## Where these ran

The database suite ran against FerretDB 1.24, a MongoDB-compatible server, because MongoDB itself could not be installed in the build machine. Everything the tests use (CRUD, indexes, unique keys, aggregation-free queries) behaves the same on both. The CI security workflow runs against `mongo:7` in Docker Compose.

The browser suite and the API security suite ran against a local copy built exactly like the hosted one: the production web build served under a `/gutgenome/` sub-path with a 404.html fallback (as GitHub Pages does), calling the API on another origin with CORS and the refresh cookie, the API in production mode, and the real Flask AI service. The suite refuses `localhost` unless told otherwise (`ALLOW_LOCAL_TARGET=1`); in CI it only ever runs against the live GitHub Pages address.

## What the browser suite found and what changed

Running the browser cases against the real build turned up real problems, all fixed in the code:

- Two tabs refreshing at the same moment, or leaving a page while the session was refreshing, made the server think a token had been stolen and signed the user out. A token rotated in the last 10 seconds is now accepted once more.
- The account-deletion dialog moved focus back to Cancel after every key press, so only one character of the password could be typed. The same pattern in the side panel could pull focus back to the first field. Both fixed.
- Logging sleep before 7 am was refused as a future date.
- Saving while offline gave no feedback at all. There is now an offline notice and the save goes through when the connection returns.
- Screen-reader-only text inside tables made phone screens scroll sideways.
- Signing in after following a link to a private page sometimes landed on the overview instead of that page, and deleting an account sometimes ended on the sign-in page instead of the home page. Both were redirect races, fixed.
- Pages had no individual browser tab titles; buttons read "Edit this water entrie record"; the phone menu was not announced as a dialog. Fixed.
- A general rate limit of 1000 requests per 15 minutes was too low for normal heavy use. It is now a setting (`API_RATE_LIMIT`, default 3000).

The second round (demo accounts and food pictures) added 14 browser cases and found two more problems, both fixed: the home page made 30 requests once it had pictures (now one combined picture file, 9 requests in total), and the food simulator took over a second because each random-forest prediction started a pool of threads and explained itself with sixteen separate predictions (now one thread and one batched prediction, about 0.3 s).

## What the security review found

29 findings: 1 Critical, 3 High, 9 Medium and 16 Low. The first review found 26 and fixed 15 of them. The second round fixed the other 11, among them a per-email sign-in lock, access tokens that stop working at once after "sign out everywhere" or account deletion, rate-limit counters kept in MongoDB, password reset emails, a key the AI service cannot start without, nginx running as a normal user, a hash check on the model files, a spam guard on the contact form, a faster simulator and writes that no longer wait for the gut score. Each fix has its own re-test (FIX-001 to FIX-018), and FIX-019 to FIX-028 cover the new demo accounts.

Three Low findings stay open, all found in the second round: no CAPTCHA on sign-up (GG-27), no two-step sign-in (GG-28), and a 30-second window on a second API instance after a session is ended (GG-29). They are listed with recommendations in `Vulnerability Test Results/remediation-guide.md`. Security score: 97/100.

The skipped case is the password reset itself, which needs the link from the email; the local test stack has no mail server.

## Load tests in short

| Profile | Users | Requests per second | p95 | Errors |
|---|---:|---:|---:|---:|
| Baseline | 100 | 124.8 | 3.3 s | 0.06% |
| Stress | up to 300 | 31.5 | 60 s (timeouts) | 11.9% |
| Spike | up to 400 | 32.0 | 10.2 s | 2.1% |
| Endurance (3 min) | 50 | 79.3 | 3.1 s | 0.03% |

These ran on a two-core machine that was also running k6, the API, the AI service and a SQLite-backed database, so they are a floor rather than a forecast; the first round's numbers came from a bigger machine and cannot be compared with these. A fair comparison is the baseline run twice on the same machine, before and after writes stopped waiting for the gut score: requests per second went from 102 to 125 and write p95 from 6.6 s to 1.1 s. The load tests ran with the shared demo account switched off, because the SQLite-backed test database reads whole collections and the demo's records made every query about ten times slower there; MongoDB uses the userId index and is not affected. The full tables are in `Vulnerability Test Results/performance-report.md`.

## What each suite checks

### Backend unit tests (28)
- Gut score: weights add to 100; same inputs give the same score; matches a hand calculation; moves the right way when sleep, symptoms, stress or water change; no score with too little data; missing factors are rescaled.
- Meal score: tag scoring including sugary, packaged and alcoholic items (meal-1.1); parts stay within 0 to 100.
- Food catalogue: 350+ foods, unique ids, Tamil and Hindi names; every category in one filter group; ranked search (tea finds masala chai, dahi and thayir find curd, coke finds cola); CSV rows with bad numbers, tags, categories, duplicate ids or a wrong header are rejected with the line number; diet rules including Jain exclusions.
- Simulator features, acidity rules, meal planner, BMI, water goal, challenge verdicts, CSV escaping and PDF rendering.

### Backend database tests (77)
- Auth (14): registration, generic sign-in errors, refresh rotation and reuse detection, logout, reset tokens, rate limiting, headers, and tampered tokens (unsigned, other algorithm, other secret, object subject, expired).
- Trackers (12), intelligence (13), dashboard and reports (5), journey (2), demo seed (2): as before, including user isolation on every collection.
- Saved foods (5): create, duplicate names, use in meals, privacy between users, validation, edit and delete.
- Import, export and calendar (6): valid files for each type, all-or-nothing on bad rows with line numbers, header, file type, binary content, size and row limits, templates that import cleanly, export with only the caller's data, and the calendar streak.
- Demo and security (18): a sandbox gets 90 days of records and signs straight in, cannot be entered with a password, gets no reset token, can be ended without a password, is deleted once it expires, is refused past the limit or when switched off; the shared login cannot be deleted and is only rebuilt when stale and idle; sign out everywhere; the copied refresh token from another browser; the per-email lock and its reset; the contact spam guard; the MongoDB rate-limit store.

### Frontend component tests (20)
Route guards, form validation, meal logging by Tamil name, symptom warnings, confirm-before-delete, accessible FODMAP markers, theme switching, chart tables, the ranked food search, and the food pictures (right file per food, the combined file on public pages, a single fallback when a picture fails).

### Live browser suite (486)
Fourteen categories from authentication to regression, listed in `automation/README.md`. The 16 newest cases cover the installable app (a valid manifest with no installability errors, and the app opening offline after one visit), "Try the demo" from the home and sign-in pages, the demo's 90 days of records, ending a demo, sign out everywhere, a picture on every food card and table row, pictures in the meal search, decorative alt text, the home page pictures on a phone, the picture fallback, and that every catalogue food's picture is served and under 15 KB.

The six retries in the last run were all timing: two page-speed checks that took 5.4 s and 6.0 s against a 5 s budget, and four cases where a list had not finished drawing yet. The machine had two cores running four browsers, the API, the AI service and the database together. Each passed on its retry. Every case has an id, priority, steps and expected result, and the reports list the actual result.

The `Test Results/` folder in the repository holds the reports from the last local run. That run used the production build served under `/gutgenome/` on 127.0.0.1, the same way GitHub Pages serves it, with the API in production mode. The CI workflow writes a fresh copy after every deploy and keeps the history on the `test-history` branch.

### API security suite (589)
Authentication 35, authorization 104 (every protected route without a token, private lists), input validation 52, injection 70, cryptography 20 and sensitive data 31 (source checks), business logic 30, configuration 35, functional 109 (one per route, API and AI service), performance 30, dynamic checks 45 (IDOR on 24 operations and more) and fix verification 28.

## Not covered

- Real phones (layouts were tested at phone sizes in Chrome).
- A run of the browser suite against the hosted GitHub Pages and Render copies. That happens in the `Deploy and test` workflow once the repository and hosting accounts are set up.
- Load tests on MongoDB proper; the CI security workflow does this on every push.
