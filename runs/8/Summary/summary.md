# Live GitHub Pages E2E Execution Summary

**Deployment URL:** https://gutgenome.in/  
**Execution Date:** 2026-12-11 06:36 UTC  
**Build Status:** PASS  
**Deployment Status:** PASS  
**Quality Gate:** FAIL (86.96% of critical tests failed (limit 5%))

| Total Test Cases | Executed | Passed | Failed | Skipped | Blocked | Pass Percentage | Execution Duration |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 486 | 486 | 137 | 349 | 0 | 0 | 28.19% | 399 s |

## Top Failed Modules

- CRUD Operations: 51 failed
- UI Validation: 50 failed
- Forms: 46 failed
- Regression: 37 failed
- Input Validation: 33 failed

## Failed Tests

| Test ID | Test Name | Failure Reason |
|---|---|---|
| AUTH-011 | Sign in with valid details | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-012 | Wrong password is refused | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-014 | Email is not case sensitive | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-015 | Spaces around the email are ignored | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-016 | Welcome message after sign-in | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-017 | Returns to the requested page after sign-in | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-018 | Credentials never appear in the address bar | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-026 | An email can only be registered once | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-027 | Sign in link on the sign-up page | selenium.common.exceptions.NoSuchElementException: Message: no such element: Unable to locate element: {"method":"xpath","selector":"//main//a[normalize-space(. |
| AUTH-038 | Enter key submits the sign-in form | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-039 | Sign out ends the session | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTH-040 | Back button after sign out does not show private pages | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-023 | Signed-in user opening /login goes to the overview | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-024 | Signed-in user opening /register goes to the overview | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-025 | Signed-in user opening /forgot-password goes to the overview | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-026 | Meals page shows only the user's own meals | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-027 | Symptoms page shows only the user's own symptoms | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-028 | Water page shows only the user's own entries | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-029 | My foods lists only the user's saved foods | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-030 | Overview activity lists only the user's records | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-031 | Sleep page shows only the user's own sleep | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-032 | Stool page shows only the user's own records | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-033 | Food guide search does not find another user's saved food | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-034 | Meal food search does not offer another user's saved food | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-035 | New account must finish set-up before the dashboard | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-036 | Access token is not kept in browser storage | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-037 | Refresh cookie cannot be read by page scripts | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-038 | Settings shows the signed-in user's own details | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| AUTHZ-040 | Overview greets the signed-in user, not someone else | requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-013 | Sidebar link 'Meals' opens its page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-014 | Sidebar link 'Symptoms' opens its page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-015 | Sidebar link 'Water' opens its page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-016 | Sidebar link 'Analytics' opens its page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-017 | Sidebar link 'Food guide' opens its page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-018 | Sidebar link 'My foods' opens its page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-019 | Sidebar link 'Reports' opens its page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-020 | Sidebar link 'Profile and settings' opens its page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-027 | Browser back and forward work inside the app | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-028 | Reloading a deep link keeps the page | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |
| NAV-029 | Current page is marked in the sidebar | requests.exceptions.HTTPError: 429 Client Error: Too Many Requests for url: https://api.gutgenome.in/api/v1/auth/register |

## Top Passing Modules

| Module Name | Pass Rate |
|---|---:|
| Authentication | 71.4% |
| Navigation | 60.0% |
| Authorization | 57.5% |
| Performance Smoke Tests | 52.4% |
| Error Handling | 40.9% |

## Artifacts Generated

- Excel reports
- HTML reports
- Screenshots (taken for failed tests only)
- Logs
- JSON results
