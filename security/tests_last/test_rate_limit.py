"""Rate limiting. Runs after everything else (see run_security_tests.sh), because using up the
sign-in allowance would make other tests fail with 429."""
from __future__ import annotations

import pytest
import requests

from conftest import API, case

C = "DAST"


@case("DAST-045", C, "Rate limiting stops repeated sign-in and reset attempts", "High", "A07:2021 Identification and Authentication Failures", "CWE-307",
      "A 429 RATE_LIMITED arrives once the remaining allowance is used up")
def test_rate_limit():
    url = API + "/auth/forgot-password"
    body = {"email": "rate-limit-probe@example.com"}
    first = requests.post(url, json=body, timeout=30)
    remaining = int(first.headers.get("ratelimit-remaining", "-1"))
    if remaining < 0:
        pytest.fail("no RateLimit-Remaining header on the sign-in routes")
    if remaining > 1000:
        pytest.skip(f"{remaining} attempts left; too many to use up without flooding the deployment")
    for _ in range(remaining + 2):
        r = requests.post(url, json=body, timeout=30)
        if r.status_code == 429:
            assert r.json()["error"]["code"] == "RATE_LIMITED"
            return
    pytest.fail(f"no 429 after {remaining + 2} attempts")
