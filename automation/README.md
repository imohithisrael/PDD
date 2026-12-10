# Live E2E test suite (Selenium)

486 browser tests that run against the deployed GutGenome site on GitHub Pages, plus the scripts that turn the results into Excel, HTML, JSON and Markdown reports. The GitHub Actions workflow `.github/workflows/deploy-and-test.yml` builds the site, deploys it, checks it is live, runs this suite against it and publishes the reports on every push to `main`.

## Folder layout

```
automation/
├── config/settings.py        every setting comes from environment variables (BASE_URL, API_URL, ...)
├── drivers/driver_factory.py headless Chrome set-up and a full browser reset between tests
├── pages/                    page objects: base, public pages, auth pages, app pages
├── tests/                    one file per category (see the table below)
├── data/                     test data notes; accounts and records are created at run time
├── utils/                    API client, test case metadata, DevTools helpers, logging,
│                             accessibility checker, deployment verification
├── reports/generate_reports.py   Excel, HTML, JSON, summary.md and the GitHub job summary
├── screenshots/              filled with a PNG for every failed test
├── logs/                     one log file per test worker
├── conftest.py               fixtures, throwaway accounts, result capture
├── pytest.ini
└── requirements.txt
```

## Test cases

| Category | Cases | File |
|---|---:|---|
| Authentication | 42 | test_authentication.py |
| Authorization | 40 | test_authorization.py |
| Navigation | 30 | test_navigation.py |
| UI Validation | 53 | test_ui_validation.py |
| Forms | 50 | test_forms.py |
| CRUD Operations | 51 | test_crud.py |
| Input Validation | 40 | test_input_validation.py |
| Error Handling | 22 | test_error_handling.py |
| Session Management | 21 | test_session.py |
| File Upload | 20 | test_file_upload.py |
| Accessibility | 21 | test_accessibility.py |
| Responsive Design | 21 | test_responsive.py |
| Performance Smoke Tests | 21 | test_performance.py |
| Regression | 54 | test_regression.py |

The 16 cases added with the demo, the food pictures and the installable app live in `test_demo_and_pictures.py` and are counted in their categories above.
| **Total** | **486** | |

Every test carries a case id (for example `AUTH-011`), module, priority, preconditions, steps and expected result through the `@case(...)` marker in `utils/case.py`. The reports fill in the actual result and the status.

Each test ends as Passed, Failed, Skipped or Blocked. A test is Blocked when something it depends on is missing, for example when `API_URL` is not set, so it cannot sign in. Blocked tests are not counted as failures.

## How the suite treats the live site

- It only ever uses accounts it creates itself (`e2e-...@example.com`) and deletes them at the end. No real user's data is opened or changed.
- Each worker signs in once and keeps the session, so the run stays inside the sign-in rate limit.
- `BASE_URL` must point at the deployed site. The suite refuses `localhost` unless `ALLOW_LOCAL_TARGET=1` is set, which is only meant for debugging the framework itself.

## Settings

| Variable | Needed | Meaning |
|---|---|---|
| `BASE_URL` | yes | The live site, for example `https://<user>.github.io/<repo>/` |
| `API_URL` | for 400+ of the tests | The deployed API root, for example `https://gutgenome-api.onrender.com` |
| `CHROME_BINARY`, `CHROMEDRIVER` | no | Paths to Chrome and ChromeDriver; Selenium Manager finds them otherwise |
| `HEADLESS` | no | `0` to watch the browser |
| `EXPLICIT_WAIT`, `API_WAIT` | no | Wait times in seconds (15 and 25 by default) |
| `PAGE_BUDGET_MS` | no | Time limit for the page-speed tests (5000) |
| `REUSE_GRACE_SECONDS` | no | Must match the API's `REFRESH_REUSE_GRACE_SECONDS` (10) |
| `E2E_PASSWORD` | no | Password for the throwaway accounts |

## Running it from your computer

```bash
cd automation
python -m venv .venv && . .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export BASE_URL="https://<user>.github.io/<repo>/"    # Windows PowerShell: $env:BASE_URL = "..."
export API_URL="https://gutgenome-api.onrender.com"
python -m pytest -n 4 --dist load --reruns 1           # about 5 minutes
python reports/generate_reports.py                     # writes ../Test Results/
```

Run one category with `python -m pytest tests/test_forms.py`, or one case with `-k FORM-016`. Open `Test Results/HTML/execution-report.html` in a browser for the full report.

## Running it in GitHub Actions

Set this up once in the repository:

1. Settings > Pages > Build and deployment > Source: GitHub Actions.
2. Settings > Actions > General > Workflow permissions: Read and write permissions.
3. Settings > Secrets and variables > Actions > Variables: add `API_URL` with the deployed API address.
4. Optional secret `E2E_PASSWORD`.
5. On the API host, `CLIENT_ORIGIN` must include `https://<user>.github.io`, `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true` (render.yaml already sets the last two).

Every push to `main` then runs: checkout, install, build, static analysis, deploy to Pages, wait and verify the deployment (page, CSS, JS, deep links, API health and CORS), the Selenium suite, report generation, artifact upload (kept 30 days) and the job summary. Results are also committed to the `test-history` branch, and the latest report is published with the site at `<BASE_URL>reports/HTML/dashboard.html`. Pull requests run the build and static checks only, because they cannot deploy to Pages.

The job fails if the deployment fails, if more than 5% of the Critical cases fail, or if fewer than 95% of the executed cases pass.

## Reports

```
Test Results/
├── Excel/   Automation_Test_Report.xlsx (6 sheets), Failed_Test_Cases.xlsx, Passed_Test_Cases.xlsx, Summary_Report.xlsx
├── HTML/    execution-report.html (filters, failure details, screenshots, trend), dashboard.html
├── JSON/    execution-results.json
├── Summary/ summary.md (also posted as the GitHub job summary)
├── Screenshots/  one PNG per failed case
├── Logs/         one log per worker
└── history.json  pass rate of every run, used for the trend chart
```

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Most tests Blocked | `API_URL` is not set, or the API did not answer `/health` within 3 minutes. Free hosting sleeps; open the API URL once, then re-run. |
| Sign-in tests fail with "Too many requests" | The API's sign-in limit is too low for a full run from one address. Set `AUTH_RATE_LIMIT=150` and `API_RATE_LIMIT=20000` on the test deployment. |
| Everything fails at sign-in, browser console shows CORS errors | `CLIENT_ORIGIN` on the API does not include `https://<user>.github.io`. |
| Signed out in the middle of a run | The refresh cookie was blocked. Check `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true` on the API. |
| `SessionNotCreatedException` | Chrome and ChromeDriver versions differ. Unset `CHROMEDRIVER` to let Selenium Manager pick one, or install matching versions. |
| Deep links give a GitHub 404 page | `404.html` is missing from the deployed site; the workflow copies it from `index.html`. |
| A test fails only in CI | Download the artifact and look at `Screenshots/<case id>.png` and the console log in `execution-report.html`. |
