"""Checks that a deployment is really live before the browser tests start.

    python utils/verify_deployment.py            (reads BASE_URL and API_URL)

Checks: the page answers 200, its CSS and JavaScript files load, the app shell is in the HTML, a deep
link is served (the GitHub Pages 404.html fallback), and, when API_URL is set, that the API is awake
and allows the site's origin with credentials. Free hosting sleeps, so the API is given a few minutes.
Writes a diagnostics table to the GitHub job summary and exits 1 if anything essential fails.
"""
from __future__ import annotations

import os
import re
import sys
import time
from urllib.parse import urljoin, urlparse

import requests

BASE_URL = os.environ["BASE_URL"].rstrip("/") + "/"
API_URL = os.environ.get("API_URL", "").rstrip("/")
checks: list[tuple[str, bool, str, bool]] = []  # name, ok, detail, essential


def check(name: str, ok: bool, detail: str = "", essential: bool = True):
    checks.append((name, ok, detail, essential))
    print(("PASS " if ok else "FAIL ") + name + (f" ({detail})" if detail else ""))


def get(url: str, tries: int = 12, wait: int = 10, **kw) -> requests.Response | None:
    # A Response is falsy for 4xx codes, so callers compare with None. GitHub Pages answers deep links
    # with status 404 and the app shell (404.html), which is the expected result there.
    for i in range(tries):
        try:
            r = requests.get(url, timeout=30, **kw)
            if r.status_code < 500:
                return r
        except requests.RequestException:
            pass
        time.sleep(wait)
    return None


home = get(BASE_URL)
check("Home page returns HTTP 200", bool(home is not None and home.status_code == 200), f"status {home.status_code if home is not None else 'no answer'}")
if home is not None and home.status_code == 200:
    body = home.text
    check("App shell present", '<div id="root"></div>' in body)
    assets = re.findall(r'(?:src|href)="([^"]+\.(?:js|css))"', body)
    check("Page references its CSS and JavaScript", any(a.endswith(".css") for a in assets) and any(a.endswith(".js") for a in assets), ", ".join(assets))
    for a in assets:
        r = get(urljoin(BASE_URL, a), tries=3)
        kind = "text/css" if a.endswith(".css") else "javascript"
        check(f"Asset loads: {a}", bool(r is not None and r.status_code == 200 and kind in r.headers.get("content-type", "")), f"status {r.status_code if r is not None else 'none'}")
    deep = get(BASE_URL + "app/meals", tries=3)
    check("Deep links are served by the 404.html fallback", bool(deep is not None and '<div id="root"></div>' in deep.text), f"status {deep.status_code if deep is not None else 'none'}")

if API_URL:
    health = get(API_URL + "/health", tries=20, wait=10)
    check("API /health answers ok", bool(health is not None and health.status_code == 200 and health.json().get("status") == "ok"),
          f"{health.status_code if health is not None else 'no answer'} {health.text[:80] if health is not None else ''}")
    origin = "{0.scheme}://{0.netloc}".format(urlparse(BASE_URL))
    try:
        pre = requests.options(API_URL + "/api/v1/auth/login", headers={"Origin": origin, "Access-Control-Request-Method": "POST",
                                                                         "Access-Control-Request-Headers": "content-type"}, timeout=30)
        allowed = pre.headers.get("access-control-allow-origin") == origin and pre.headers.get("access-control-allow-credentials") == "true"
        check("API allows the site's origin with credentials (CORS)", allowed, f"allow-origin={pre.headers.get('access-control-allow-origin')}")
    except requests.RequestException as exc:
        check("API allows the site's origin with credentials (CORS)", False, str(exc))
else:
    check("API_URL configured", False, "tests that need an account will be reported as Blocked", essential=False)

summary = os.environ.get("GITHUB_STEP_SUMMARY")
if summary:
    with open(summary, "a", encoding="utf-8") as fh:
        fh.write(f"## Deployment verification\n\nTarget: {BASE_URL}\n\n| Check | Result | Detail |\n|---|---|---|\n")
        for name, ok, detail, essential in checks:
            fh.write(f"| {name} | {'PASS' if ok else ('FAIL' if essential else 'WARN')} | {detail.replace('|', '/')[:150]} |\n")
        fh.write("\n")

sys.exit(0 if all(ok or not essential for _, ok, _, essential in checks) else 1)
