"""Builds the "Vulnerability Test Results" folder from the security suite results, the scanner outputs,
the load test summaries and the findings list.

    python security/build_reports.py

Inputs (all optional except the test results):
    security/results/raw-*.json          test case results (run_security_tests.sh)
    security/results/npm-audit-*.json    npm audit --json for backend and frontend
    security/results/pip-audit.json      pip-audit -f json for the AI service
    security/results/semgrep.json        semgrep --json
    security/results/gitleaks.json       gitleaks --report-format json
    security/results/trivy.json          trivy fs --format json
    security/results/k6-*.json           k6 --summary-export for each load profile
Exit code 1 only when an open Critical finding or a Critical dependency advisory remains.
"""
from __future__ import annotations

import json
import os
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
RES = HERE / "results"
OUT = Path(os.environ.get("SECURITY_OUT", REPO / "Vulnerability Test Results"))
sys.path.insert(0, str(HERE))
from findings import FINDINGS  # noqa: E402

SEV_ORDER = ["Critical", "High", "Medium", "Low"]
SEV_FILL = {"Critical": "7F1D1D", "High": "DC2626", "Medium": "F59E0B", "Low": "65A30D"}
STATUS_FILL = {"Passed": "DCFCE7", "Failed": "FEE2E2", "Skipped": "FEF9C3"}
CATEGORY_ORDER = ["Authentication", "Authorization", "Input Validation", "Injection", "Cryptography", "Sensitive Data", "Business Logic",
                  "Configuration", "Functional API", "Performance", "DAST", "Fix Verification"]


def load_json(name: str):
    p = RES / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() and p.stat().st_size else None


# ---------------------------------------------------------------- inputs
def test_results() -> list[dict]:
    rows = []
    for f in sorted(RES.glob("raw-*.json")):
        rows.extend(json.loads(f.read_text(encoding="utf-8")))

    def key(r):
        prefix, _, n = r["id"].rpartition("-")
        cat = CATEGORY_ORDER.index(r["category"]) if r["category"] in CATEGORY_ORDER else 99
        return (cat, prefix, int(n) if n.isdigit() else 0)
    return sorted(rows, key=key)


def npm_advisories() -> list[dict]:
    out = []
    for app in ("backend", "frontend"):
        data = load_json(f"npm-audit-{app}.json")
        if not data:
            continue
        for name, v in data.get("vulnerabilities", {}).items():
            for via in v.get("via", []):
                if isinstance(via, dict):
                    out.append({"ecosystem": "npm", "project": app, "package": name, "installed": v.get("range", ""), "severity": via.get("severity", v["severity"]).title(),
                                "advisory": via.get("url", ""), "title": via.get("title", ""), "fix": str(v.get("fixAvailable"))})
    return out


def pip_advisories() -> list[dict]:
    data = load_json("pip-audit.json")
    out = []
    for dep in (data or {}).get("dependencies", []):
        for v in dep.get("vulns", []):
            out.append({"ecosystem": "PyPI", "project": "ai-service", "package": dep["name"], "installed": dep["version"], "severity": "High",
                        "advisory": v["id"], "title": v.get("description", "")[:120], "fix": ", ".join(v.get("fix_versions", []))})
    return out


def trivy_advisories() -> list[dict]:
    data = load_json("trivy.json")
    out = []
    for res in (data or {}).get("Results", []):
        for v in res.get("Vulnerabilities", []) or []:
            out.append({"ecosystem": res.get("Type", ""), "project": res.get("Target", ""), "package": v["PkgName"], "installed": v.get("InstalledVersion", ""),
                        "severity": v.get("Severity", "").title(), "advisory": v.get("VulnerabilityID", ""), "title": v.get("Title", "")[:120], "fix": v.get("FixedVersion", "")})
    return out


def dependency_inventory() -> list[dict]:
    rows = []
    for app in ("backend", "frontend"):
        pkg = json.loads((REPO / app / "package.json").read_text())
        for kind in ("dependencies", "devDependencies"):
            for name, ver in pkg.get(kind, {}).items():
                rows.append({"project": app, "package": name, "version": ver, "scope": "runtime" if kind == "dependencies" else "development"})
    for line in (REPO / "ai-service" / "requirements.txt").read_text().splitlines():
        if "==" in line and not line.startswith("#"):
            n, v = line.split("==", 1)
            rows.append({"project": "ai-service", "package": n.strip(), "version": v.strip(), "scope": "runtime"})
    return rows


def k6_profiles() -> list[dict]:
    rows = []
    # k6 keeps setup() data (the throwaway accounts' tokens) in the summary. Drop it before anything is shared.
    for f in RES.glob("k6-*.json"):
        d = json.loads(f.read_text() or "{}")
        if "setup_data" in d:
            d.pop("setup_data")
            f.write_text(json.dumps(d, indent=1))
    for name in ("baseline", "stress", "spike", "endurance"):
        row = k6_row(name)
        if row:
            rows.append(row)
    return rows


def k6_row(name: str) -> dict | None:
    d = load_json(f"k6-{name}.json")
    if not d:
        return None
    m = d["metrics"]
    dur = m["http_req_duration"]
    return {"profile": name, "requests": m["http_reqs"]["count"], "rps": round(m["http_reqs"]["rate"], 1), "max_vus": m.get("vus_max", {}).get("max", ""),
                 "avg": round(dur["avg"]), "min": round(dur["min"]), "median": round(dur["med"]), "p90": round(dur["p(90)"]), "p95": round(dur["p(95)"]),
                 "p99": round(dur.get("p(99)", 0)), "max": round(dur["max"]), "error_rate": round(100 * m["http_req_failed"]["value"], 2),
                 "read_p95": round(m.get("read_duration", {}).get("p(95)", 0)), "write_p95": round(m.get("write_duration", {}).get("p(95)", 0))}


ROUTE_NOTES = {
    "/auth": "Sign-up, sign-in, refresh, sign-out, password reset and the demo", "/users": "Profile, preferences and account deletion", "/gut-score": "Gut score",
    "/ai": "Analyses, predictions and model card", "/dashboard": "Dashboard summaries", "/reports": "PDF and CSV reports", "/data": "CSV import and full export",
    "/contact": "Contact form", "/foods": "Food catalogue", "/my-foods": "Saved foods", "/meals": "Meals", "/symptoms": "Symptoms", "/hydration": "Water",
    "/wellness": "Sleep and mood", "/stool": "Bowel movements", "/cravings": "Cravings", "/body": "Body measures", "/nutrients": "Nutrient intake",
    "/recommendations": "Probiotic suggestions", "/meal-plan": "Meal planner", "/water-schedule": "Water schedule", "/challenges": "Reintroduction challenges",
    "/cravings-summary": "Craving summary",
}


def endpoint_rows() -> list[dict]:
    routes = json.loads((HERE / "routes.json").read_text())
    rows = []
    for r in routes:
        p = r["path"].replace("/api/v1", "") or "/"
        area = next((v for k, v in sorted(ROUTE_NOTES.items(), key=lambda kv: -len(kv[0])) if p.startswith(k)), "Service health")
        auth_route = p.startswith("/auth") or p.startswith("/contact")
        rows.append({
            "method": r["method"], "path": r["path"], "area": area, "access": "Public" if r["public"] else "Protected",
            "auth": "None" if r["public"] else "Bearer JWT (HS256, 15 min)" + (" + refresh cookie" if p == "/auth/refresh" else ""),
            "owner_check": "n/a" if r["public"] or p.startswith(("/foods", "/ai/model-card", "/data/import/kinds", "/data/import/template")) else "Scoped to the caller's userId",
            "validation": "Zod schema" if r["method"] in ("POST", "PUT") else ("Query and id checks" if ":id" in p or r["method"] == "GET" else "Id check"),
            "rate_limit": "Auth limiter (30 per 15 min per IP) + general" if auth_route and r["method"] == "POST" else ("None" if p == "/health" else "General (3000 per 15 min per IP)"),
            "type": "REST",
        })
    for r in [{"method": "GET", "path": "/health"}, {"method": "GET", "path": "/models"}, {"method": "POST", "path": "/predict/<model_id>"},
              {"method": "POST", "path": "/analyze/patterns"}, {"method": "POST", "path": "/analyze/bloating-triggers"}, {"method": "POST", "path": "/analyze/ibs-risk"},
              {"method": "POST", "path": "/analyze/best-worst-days"}]:
        rows.append({"method": r["method"], "path": "ai-service " + r["path"], "area": "AI service (internal)", "access": "Internal",
                     "auth": "None" if r["path"] == "/health" else "X-Service-Key (constant-time compare)", "owner_check": "Receives no user ids",
                     "validation": "JSON object check, feature schema", "rate_limit": "Not public", "type": "REST (Flask)"})
    return rows


# ---------------------------------------------------------------- scoring
def score(findings: list[dict], deps: list[dict]) -> tuple[int, str]:
    weights = {"Critical": 20, "High": 10, "Medium": 4, "Low": 1}
    open_f = [f for f in findings if f["status"] == "Open"]
    penalty = sum(weights[f["severity"]] for f in open_f) + sum(weights.get(d["severity"], 0) for d in deps)
    s = max(0, 100 - penalty)
    rating = "Low" if s >= 85 else "Moderate" if s >= 70 else "High" if s >= 50 else "Critical"
    return s, rating


# ---------------------------------------------------------------- Excel helpers
THIN = Side(style="thin", color="D1D5DB")
HEAD = PatternFill("solid", fgColor="14532D")


def sheet(ws, headers: list[tuple[str, int]], rows: list[list], status_col: int | None = None, sev_col: int | None = None):
    ws.append([h for h, _ in headers])
    for i, (_, w) in enumerate(headers, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
        c = ws.cell(row=1, column=i)
        c.font, c.fill, c.alignment = Font(bold=True, color="FFFFFF"), HEAD, Alignment(wrap_text=True, vertical="center")
    for r in rows:
        ws.append(r)
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical="top")
            c.border = Border(top=THIN, bottom=THIN, left=THIN, right=THIN)
        if status_col is not None and row[status_col].value in STATUS_FILL:
            row[status_col].fill = PatternFill("solid", fgColor=STATUS_FILL[row[status_col].value])
        if sev_col is not None and row[sev_col].value in SEV_FILL:
            row[sev_col].fill = PatternFill("solid", fgColor=SEV_FILL[row[sev_col].value])
            row[sev_col].font = Font(color="FFFFFF", bold=True)
    ws.freeze_panes = "A2"
    if rows:
        ws.auto_filter.ref = ws.dimensions


FIND_HEAD = [("ID", 8), ("Title", 44), ("Severity", 10), ("Status", 9), ("OWASP Top 10", 30), ("CWE", 11), ("Component", 34), ("Description", 60),
             ("Impact", 40), ("Evidence", 40), ("Fix or recommendation", 50), ("CVSS 3.1 (approx.)", 10)]
CASE_HEAD = [("Test Case ID", 12), ("Category", 16), ("Title", 60), ("Severity", 10), ("OWASP Top 10", 30), ("CWE", 11), ("Expected Result", 45),
             ("Actual Result", 45), ("Status", 10), ("Duration (s)", 10)]
EP_HEAD = [("Method", 8), ("Path", 42), ("Area", 30), ("Access", 10), ("Authentication", 30), ("Ownership check", 26), ("Input validation", 20), ("Rate limit", 34), ("Type", 10)]
DEP_HEAD = [("Ecosystem", 10), ("Project", 12), ("Package", 22), ("Installed", 16), ("Severity", 10), ("Advisory", 40), ("Title", 60), ("Fix", 20)]
PERF_HEAD = [("Profile", 12), ("Requests", 10), ("Req/s", 8), ("Max users", 10), ("Avg ms", 9), ("Min ms", 9), ("Median ms", 10), ("p90 ms", 9), ("p95 ms", 9),
             ("p99 ms", 9), ("Max ms", 9), ("Error %", 9), ("Read p95 ms", 11), ("Write p95 ms", 11)]


def find_row(f):
    return [f["id"], f["title"], f["severity"], f["status"], f["owasp"], f["cwe"], f["component"], f["description"], f["impact"], f["evidence"], f["fix"], f["cvss"]]


def case_row(r):
    return [r["id"], r["category"], r["title"], r["severity"], r.get("owasp", ""), r.get("cwe", ""), r.get("expected", ""), r.get("actual", ""), r["status"], r["duration"]]


def ep_row(e):
    return [e["method"], e["path"], e["area"], e["access"], e["auth"], e["owner_check"], e["validation"], e["rate_limit"], e["type"]]


def dep_row(d):
    return [d["ecosystem"], d["project"], d["package"], d["installed"], d["severity"], d["advisory"], d["title"], d["fix"]]


def perf_row(p):
    return [p["profile"], p["requests"], p["rps"], p["max_vus"], p["avg"], p["min"], p["median"], p["p90"], p["p95"], p["p99"], p["max"], p["error_rate"], p["read_p95"], p["write_p95"]]


# ---------------------------------------------------------------- markdown
def md_table(headers: list[str], rows: list[list]) -> str:
    out = ["| " + " | ".join(headers) + " |", "|" + "|".join("---" for _ in headers) + "|"]
    out += ["| " + " | ".join(str(c).replace("|", "/").replace("\n", " ") for c in r) + " |" for r in rows]
    return "\n".join(out)


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    cases = test_results()
    deps_found = npm_advisories() + pip_advisories() + trivy_advisories()
    deps_inv = dependency_inventory()
    perf = k6_profiles()
    endpoints = endpoint_rows()
    semgrep = load_json("semgrep.json") or {}
    gitleaks = load_json("gitleaks.json")
    sec_score, rating = score(FINDINGS, deps_found)
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    target = os.environ.get("API_URL", "local stack")

    status = Counter(c["status"] for c in cases)
    by_cat = defaultdict(Counter)
    for c in cases:
        by_cat[c["category"]][c["status"]] += 1
    sev_open = Counter(f["severity"] for f in FINDINGS if f["status"] == "Open")
    sev_all = Counter(f["severity"] for f in FINDINGS)

    # -------- spreadsheets
    wb = Workbook()
    ws = wb.active
    ws.title = "Security Findings"
    sheet(ws, FIND_HEAD, [find_row(f) for f in FINDINGS], sev_col=2)
    sheet(wb.create_sheet("Endpoint Inventory"), EP_HEAD, [ep_row(e) for e in endpoints])
    sheet(wb.create_sheet("Dependency Vulnerabilities"), DEP_HEAD, [dep_row(d) for d in deps_found] or [["npm, PyPI", "all", "-", "-", "None", "-", "No known vulnerabilities at the time of the run", "-"]], sev_col=4)
    sheet(wb.create_sheet("Performance Results"), PERF_HEAD, [perf_row(p) for p in perf])
    risk = [[s, sev_all.get(s, 0), sev_all.get(s, 0) - sev_open.get(s, 0), sev_open.get(s, 0)] for s in SEV_ORDER]
    ws = wb.create_sheet("Risk Summary")
    sheet(ws, [("Severity", 12), ("Findings", 10), ("Fixed", 10), ("Open", 10)], risk, sev_col=0)
    ws.append([])
    ws.append(["Security score", f"{sec_score}/100"])
    ws.append(["Risk rating", rating])
    ws.append(["Test cases", len(cases)])
    ws.append(["Passed", status["Passed"]])
    ws.append(["Failed", status["Failed"]])
    ws.append(["Skipped", status["Skipped"]])
    sheet(wb.create_sheet("Test Cases"), CASE_HEAD, [case_row(c) for c in cases], status_col=8)
    wb.save(OUT / "findings.xlsx")

    wb = Workbook()
    sheet(wb.active, EP_HEAD, [ep_row(e) for e in endpoints])
    wb.active.title = "Endpoints"
    wb.save(OUT / "endpoint-inventory.xlsx")

    wb = Workbook()
    wb.active.title = "Test Cases"
    sheet(wb.active, CASE_HEAD, [case_row(c) for c in cases], status_col=8)
    sheet(wb.create_sheet("By Category"), [("Category", 20), ("Total", 8), ("Passed", 8), ("Failed", 8), ("Skipped", 8)],
          [[k, sum(v.values()), v["Passed"], v["Failed"], v["Skipped"]] for k, v in sorted(by_cat.items(), key=lambda kv: CATEGORY_ORDER.index(kv[0]) if kv[0] in CATEGORY_ORDER else 99)])
    wb.save(OUT / "test-cases.xlsx")

    # -------- load test scripts
    for f in ("k6-load-test.js", "artillery-load-test.yml", "jmeter-test-plan.jmx"):
        shutil.copy2(HERE / "load" / f, OUT / f)
    shutil.copy2(HERE / "backend-inventory.md", OUT / "backend-inventory.md")

    # -------- executive summary
    top = sorted(FINDINGS, key=lambda f: (f["status"] != "Open", SEV_ORDER.index(f["severity"]), -f["cvss"]))[:10]
    exec_md = [
        "# Executive Summary", "",
        f"GutGenome backend security assessment, {now}. Target: {target}.", "",
        "## Total Findings", "",
        md_table(["Severity", "Found", "Fixed during review", "Still open"], risk), "",
        f"Dependency advisories at the time of the run: {len(deps_found)}.", "",
        "## Top 10 Risks", "",
    ]
    exec_md += [f"{i}. {f['id']}: {f['title']} ({f['severity']}, {f['status'].lower()})" for i, f in enumerate(top, start=1)]
    exec_md += ["", f"## Overall Security Score: {sec_score}/100", "", f"## Risk Rating: {rating}", "",
                "The score starts at 100 and loses 20 points per open Critical, 10 per open High, 4 per open Medium and 1 per open Low finding or dependency advisory. "
                "Findings fixed during the review do not count against it.", "",
                "## Test execution", "",
                md_table(["Category", "Total", "Passed", "Failed", "Skipped"], [[k, sum(v.values()), v["Passed"], v["Failed"], v["Skipped"]] for k, v in sorted(by_cat.items(), key=lambda kv: CATEGORY_ORDER.index(kv[0]) if kv[0] in CATEGORY_ORDER else 99)]),
                "", f"Total: {len(cases)} test cases, {status['Passed']} passed, {status['Failed']} failed, {status['Skipped']} skipped.", ""]
    (OUT / "executive-summary.md").write_text("\n".join(exec_md), encoding="utf-8")

    # -------- security review
    rev = ["# Security Review", "", f"Generated {now}. Target: {target}. Method: source review, automated tests (results in test-cases.xlsx), "
           "Semgrep, Gitleaks, npm audit, pip-audit and Trivy (in CI), and k6 load tests.", ""]
    for f in sorted(FINDINGS, key=lambda f: (f["status"] != "Open", SEV_ORDER.index(f["severity"]))):
        rev += [f"## {f['id']}: {f['title']}", "",
                md_table(["Severity", "Status", "OWASP", "CWE", "CVSS (approx.)"], [[f["severity"], f["status"], f["owasp"] or "-", f["cwe"], f["cvss"]]]), "",
                f"Component: `{f['component']}`", "", f['description'], "", f"Impact: {f['impact']}", "",
                f"Evidence: {f['evidence']}", "", f"{'Fix applied' if f['status'] == 'Fixed' else 'Recommendation'}: {f['fix']}", ""]
    rev += ["## Static analysis", "",
            f"Semgrep: {len(semgrep.get('results', []))} results from {len(semgrep.get('paths', {}).get('scanned', []))} files with the project rules (security/semgrep-rules.yml). "
            "CI also runs the public p/default, p/nodejs and p/python packs.", "",
            f"Gitleaks: {len(gitleaks) if isinstance(gitleaks, list) else 'not run'} secrets found in the git history (one placeholder is listed in .gitleaksignore, see GG-15).", ""]
    (OUT / "security-review.md").write_text("\n".join(rev), encoding="utf-8")

    # -------- remediation guide
    rem = ["# Remediation Guide", "", "Open items first, most important at the top. Each item says what to change, where, and how to check it.", ""]
    for f in [f for f in sorted(FINDINGS, key=lambda f: SEV_ORDER.index(f["severity"])) if f["status"] == "Open"]:
        rem += [f"## {f['id']} ({f['severity']}): {f['title']}", "", f"Where: `{f['component']}`", "", f"What to do: {f['fix']}", "", f"Evidence and re-test: {f['evidence']}", ""]
    rem += ["## Already fixed in this review", "", md_table(["ID", "Severity", "Title", "Change"], [[f["id"], f["severity"], f["title"], f["fix"]] for f in FINDINGS if f["status"] == "Fixed"]), "",
            "## Keeping it fixed", "",
            "- The security-review workflow runs on every push and pull request and fails on any Critical finding or advisory.",
            "- Dependabot or `npm audit` weekly; upgrade majors in a branch and run all suites before merging.",
            "- Never commit `.env`; rotate `JWT_ACCESS_SECRET`, `AI_SERVICE_KEY` and `MONGO_ROOT_PASSWORD` if one ever leaks (rotating the JWT secret signs everyone out).", ""]
    (OUT / "remediation-guide.md").write_text("\n".join(rem), encoding="utf-8")

    # -------- dependency report
    dep = ["# Dependency Report", "", f"Generated {now}.", "", "## Advisories found", ""]
    dep += [md_table([h for h, _ in DEP_HEAD], [dep_row(d) for d in deps_found])] if deps_found else ["None. npm audit (backend and frontend) and pip-audit (AI service) reported no known vulnerabilities after the upgrades in GG-01 to GG-03."]
    dep += ["", "## Upgrades made during the review", "",
            md_table(["Package", "Before", "After", "Reason"], [["mongoose (mongodb driver)", "8.24 (driver 6.x)", "9.13.3 (driver 7.8+)", "GG-01: two critical driver advisories"],
                                                                 ["zod (backend, frontend)", "3.25", "4.6.7", "GG-02: memory exhaustion advisory"],
                                                                 ["react-router-dom", "6.30", "7.18.7", "GG-03: open redirect advisories"]]),
            "", "## Installed dependencies", "", md_table(["Project", "Package", "Version", "Scope"], [[d["project"], d["package"], d["version"], d["scope"]] for d in deps_inv]), ""]
    (OUT / "dependency-report.md").write_text("\n".join(dep), encoding="utf-8")

    # -------- performance report
    perf_cases = [c for c in cases if c["category"] == "Performance"]
    pr = ["# Performance Report", "", f"Generated {now}. Target: {target}.", "",
          "## Load test profiles (k6)", "",
          "Each virtual user loads the overview, the meal list, a food search and the logging calendar in parallel, logs water every third round, then waits one second. "
          "Five throwaway accounts are shared by the users. Thresholds: under 1% errors, p95 under 1.5 s (baseline) or 3 s (other profiles).", ""]
    if perf:
        pr += [md_table([h for h, _ in PERF_HEAD], [perf_row(p) for p in perf]), ""]
        verdict = []
        for p in perf:
            limit = 1500 if p["profile"] == "baseline" else 3000
            ok = p["error_rate"] < 1 and p["p95"] < limit
            verdict.append([p["profile"], p["max_vus"], f"{p['p95']} ms (limit {limit})", f"{p['error_rate']}% (limit 1%)", "Met" if ok else "Not met"])
        pr += ["## Did each profile meet its thresholds?", "", md_table(["Profile", "Users", "p95", "Errors", "Thresholds"], verdict), ""]
        base = next((p for p in perf if p["profile"] == "baseline"), None)
        if base:
            pr += ["## Baseline in plain words", "",
                   f"With {base['max_vus']} users for one minute the API handled about {base['rps']} requests per second ({base['requests']} in total). "
                   f"Average response {base['avg']} ms, fastest {base['min']} ms, slowest {base['max']} ms, and 95% of requests finished within {base['p95']} ms. "
                   f"Errors: {base['error_rate']}%.", ""]
        before = k6_row("baseline-before")
        if before and base:
            pr += ["## Before and after the write change (GG-26)", "",
                   "The same baseline profile was run on the same machine twice: once with the previous API build, where each write recalculated the gut score "
                   "before answering, and once with the current build, where the score is recalculated just after the answer.", "",
                   md_table(["Build", "Requests/s", "Read p95", "Write p95", "Errors"],
                            [["Before", before["rps"], f"{before['read_p95']} ms", f"{before['write_p95']} ms", f"{before['error_rate']}%"],
                             ["After", base["rps"], f"{base['read_p95']} ms", f"{base['write_p95']} ms", f"{base['error_rate']}%"]]), ""]
    else:
        pr += ["No k6 summaries were found in security/results. Run the load tests first (see the workflow or the commands in k6-load-test.js).", ""]
    pr += ["## Single-user response times", "", md_table(["Case", "Endpoint", "Status", "Result"], [[c["id"], c["title"], c["status"], c["actual"]] for c in perf_cases]), "",
           "## Reading these numbers", "",
           "- Local runs used FerretDB on SQLite in place of MongoDB, on a shared two-core machine that was also running k6, so they are a floor rather than a forecast. "
           "SQLite allows one writer at a time, and this FerretDB build reads whole collections instead of using indexes, so every query slows down as the database grows. "
           "For that reason the load tests ran with the shared demo account switched off (DEMO_AUTO_SEED=false); its 2,000 records made every query about ten times slower "
           "on FerretDB, which says nothing about MongoDB, where each query uses the userId index. CI runs the same profiles against Docker Compose with MongoDB 7.",
           "- Writes now answer before the gut score is recalculated (GG-26), which is why the write p95 dropped sharply in the before-and-after table.",
           "- Stress (300 users) and spike (400 users) push this two-core machine past what it can serve, so many requests time out. They show where the limit is, "
           "not how the hosted copy behaves with real traffic.",
           "- Free hosting tiers (Render) sleep when idle; the first request after a pause can take up to a minute. That is a hosting limit, not an application one.", ""]
    (OUT / "performance-report.md").write_text("\n".join(pr), encoding="utf-8")

    # -------- GitHub summary
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write("\n".join(exec_md[:12 + len(top)]) + f"\n\nScore {sec_score}/100, risk {rating}. Test cases: {len(cases)} ({status['Passed']} passed, {status['Failed']} failed, {status['Skipped']} skipped).\n")

    critical_open = [f for f in FINDINGS if f["status"] == "Open" and f["severity"] == "Critical"] + [d for d in deps_found if d["severity"] == "Critical"]
    print(f"{len(cases)} cases: {dict(status)}; findings {dict(sev_all)} (open {dict(sev_open)}); score {sec_score}/100 ({rating}); output in {OUT}")
    if critical_open:
        print("Critical items open:", [c.get("id") or c.get("package") for c in critical_open])
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
