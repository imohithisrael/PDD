# API security review

The automated part of the GutGenome backend assessment. It produces the **Vulnerability Test Results** folder: inventory, findings, dependency, performance and summary reports, three spreadsheets and the load test scripts.

## What is here

```
security/
├── tests/                     588 cases, one file per category (589 with the rate-limit check)
│   ├── test_authentication.py   sign-up rules, tokens, refresh rotation and reuse, sign-out, reset
│   ├── test_authorization.py    every protected route without a token, private lists, export
│   ├── test_input_validation.py bad bodies, ids, JSON, sizes, unknown fields
│   ├── test_injection.py        NoSQL operators, regex, prototype pollution, stored scripts, CSV formulas, paths
│   ├── test_sast.py             cryptography and sensitive-data checks of the source code
│   ├── test_business_logic.py   rules the server must enforce itself
│   ├── test_configuration.py    headers, CORS, errors, cookies, repository and Docker settings
│   ├── test_functional_api.py   one normal request per route (API and AI service)
│   ├── test_performance.py      single-user response times
│   ├── test_dast.py             IDOR, parameter tricks, method override, headers
│   └── test_fix_verification.py one re-test per fixed finding, plus the demo account controls
├── tests_last/test_rate_limit.py  runs last, because it uses up the sign-in allowance
├── load/                      k6, Artillery and JMeter load tests
├── findings.py                review findings: fixed and open, with evidence
├── semgrep-rules.yml          project rules for Semgrep
├── routes.json, endpoints.py  every route, generated from the Express router
├── backend-inventory.md
├── build_reports.py           builds "Vulnerability Test Results/"
└── run_security_tests.sh
```

## Rules the suite follows

Detection only. It never changes or deletes data it did not create: every write uses throwaway `sec-...@example.com` accounts made at the start and deleted at the end. The contact form test, which stores a message, runs only with `WRITE_PUBLIC=1`.

## Running it

Against a local stack (Docker Compose or the dev servers):

```bash
pip install -r security/requirements.txt
export API_URL=http://localhost:5000          # PowerShell: $env:API_URL = "http://localhost:5000"
export AI_URL=http://localhost:8000 AI_KEY=<AI_SERVICE_KEY from .env>   # optional, for the internal routes
export DEMO_PASSWORD=<the shared demo password>   # optional, for the shared demo checks
bash security/run_security_tests.sh
k6 run -e API_URL=$API_URL -e SCENARIO=baseline --summary-export security/results/k6-baseline.json security/load/k6-load-test.js
python security/build_reports.py
```

Raise `AUTH_RATE_LIMIT` (500), `API_RATE_LIMIT` (1000000) and `DEMO_RATE_LIMIT` (500) on the stack you test, or the suite and the load tests mostly measure the rate limiter. The `Security review` workflow does all of this on every push, including Semgrep, Gitleaks, Trivy, npm audit and pip-audit, and fails only on Critical findings.

## Regenerating the route list

```bash
cd backend && npx tsx scripts/list-routes.ts > /tmp/routes.json
```

Then copy it into `security/routes.json`, marking the public routes with `"public": true`.
