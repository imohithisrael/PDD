"""Builds the Android (Appium) reports from reports/raw/results.json.

    python reports/generate_reports.py

Output in "Test Results/" (or RESULTS_DIR):
    Excel/Automation_Test_Report.xlsx (7 sheets), Passed_Test_Cases.xlsx, Failed_Test_Cases.xlsx, Execution_Summary.xlsx
    HTML/execution-report.html, dashboard.html, trends.html
    JSON/execution-results.json
    Summary/summary.md
    Screenshots/, Logs/
    Pages/  the same HTML, summary, screenshots and logs laid out for GitHub Pages (reports/latest)
It appends the run to the history file, writes the GitHub Actions job summary and exits with 1 when
the infrastructure failed or more than 5% of critical tests failed.

The table, chart and Excel helpers are shared with the website's Selenium reports.
"""
from __future__ import annotations

import importlib.util
import json
import os
import shutil
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import Workbook

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("web_reports", ROOT.parent / "automation" / "reports" / "generate_reports.py")
web = importlib.util.module_from_spec(spec)
spec.loader.exec_module(web)

RAW = ROOT / "reports" / "raw"
OUT = Path(os.environ.get("RESULTS_DIR", ROOT.parent / "Test Results"))
HISTORY = Path(os.environ.get("HISTORY_FILE", OUT / "history.json"))

web.RAW = RAW
web.MODULE_ORDER = ["Authentication", "Authorization", "Registration", "Profile Management", "Navigation", "Dashboard", "Forms",
                    "CRUD Operations", "Search", "Filters", "Input Validation", "Error Handling", "Session Management", "Notifications",
                    "File Upload", "Offline Handling", "Accessibility", "Responsive UI", "Performance Smoke Tests", "Regression"]
web.PREFIX_ORDER = ["TC_AUTH", "TC_AUTHZ", "TC_REG", "TC_PROFILE", "TC_NAV", "TC_DASH", "TC_FORM", "TC_CRUD", "TC_SEARCH", "TC_FILTER",
                    "TC_INPUT", "TC_ERR", "TC_SESSION", "TC_NOTIFY", "TC_FILE", "TC_OFFLINE", "TC_A11Y", "TC_RESP", "TC_PERF", "TC_REGR"]
web.COLUMNS = [("Test ID", 15), ("Module", 20), ("Test Name", 50), ("Priority", 10), ("Preconditions", 30), ("Test Steps", 50),
               ("Test Data", 24), ("Expected Result", 45), ("Actual Result", 45), ("Status", 10), ("Pass/Fail", 9), ("Execution Time (s)", 12)]
STATUS_COL = 9


def load() -> list[dict]:
    rows = []
    for f in sorted(RAW.glob("results*.json")):
        rows.extend(json.loads(f.read_text(encoding="utf-8")))

    def key(r):
        prefix, _, num = r["id"].rpartition("_")
        return (web.PREFIX_ORDER.index(prefix) if prefix in web.PREFIX_ORDER else 99, int(num) if num.isdigit() else 0)

    return sorted(rows, key=key)


def case_row(r: dict) -> list:
    steps = "\n".join(f"{i}. {s}" for i, s in enumerate(r.get("steps") or [], start=1))
    pf = "PASS" if r["status"] == "Passed" else "FAIL" if r["status"] == "Failed" else "-"
    return [r["id"], r["module"], r["title"], r["priority"], r.get("pre", ""), steps, r.get("data", ""), r.get("expected", ""),
            r.get("actual", ""), r["status"], pf, r["duration"]]


def infra_problems() -> list[str]:
    f = ROOT / "infra-status.txt"
    return [x for x in f.read_text().splitlines() if x.strip()] if f.exists() else []


def gate(m: dict, infra: list[str]) -> tuple[bool, str]:
    if infra:
        return False, "; ".join(infra)
    if m["executed"] == 0:
        return False, "No test could run"
    if m["critical_fail_rate"] > 5:
        return False, f"{m['critical_fail_rate']}% of critical tests failed (limit 5%)"
    if m["pass_rate"] < 95:
        return False, f"Pass rate {m['pass_rate']}% is below 95%"
    return True, f"Pass rate {m['pass_rate']}%, critical failures {m['critical_fail_rate']}%"


def meta_rows(m: dict, ok: bool, why: str, meta: dict) -> list[list]:
    return [["Build number", meta["build"]], ["Execution date (UTC)", meta["date"]], ["Git commit", meta["commit"]], ["Branch", meta["branch"]],
            ["APK version", meta["app_version"]], ["Device", meta["device"]], ["Android version", meta["android_version"]],
            ["API level", meta["api_level"]], ["API under test", meta["api"]]] + web.metric_rows(m, ok, why, {**meta, "base_url": meta["api"]})[3:] + [
        ["Fail percentage", f"{round(100 - m['pass_rate'], 2) if m['executed'] else 0}%"]]


def write_excel(rows: list[dict], m: dict, ok: bool, why: str, meta: dict, folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    passed = [r for r in rows if r["status"] == "Passed"]
    failed = [r for r in rows if r["status"] == "Failed"]
    skipped = [r for r in rows if r["status"] in ("Skipped", "Blocked")]
    cols = web.COLUMNS
    fail_head = cols + [("Failure Reason", 60), ("Screenshot", 18), ("Screen (activity)", 30)]
    fail_data = [case_row(r) + [r.get("reason", ""), r.get("screenshot", ""), r.get("activity", "")] for r in failed]

    wb = Workbook()
    ws = wb.active
    ws.title = "Executed Test Cases"
    web.sheet(ws, cols, [case_row(r) for r in rows], status_col=STATUS_COL)
    web.sheet(wb.create_sheet("Passed Tests"), cols, [case_row(r) for r in passed], status_col=STATUS_COL)
    web.sheet(wb.create_sheet("Failed Tests"), fail_head, fail_data, status_col=STATUS_COL)
    web.sheet(wb.create_sheet("Skipped Tests"), cols + [("Reason", 60)], [case_row(r) + [r.get("reason", "")] for r in skipped], status_col=STATUS_COL)
    web.sheet(wb.create_sheet("Execution Metrics"), [("Metric", 30), ("Value", 60)], meta_rows(m, ok, why, meta))
    ddata = [[f"DEF-{r['id']}", r["module"], r["id"], r["title"], r["priority"], r.get("reason", ""), "Open"] for r in failed]
    web.sheet(wb.create_sheet("Defect Summary"), [("Defect ID", 18), ("Module", 22), ("Test ID", 15), ("Test Name", 45), ("Severity", 10),
                                                  ("Observed", 60), ("State", 8)], ddata)
    web.sheet(wb.create_sheet("Pass Rate Summary"), web.MODULE_HEAD, web.module_rows(m))
    wb.save(folder / "Automation_Test_Report.xlsx")

    wb = Workbook()
    wb.active.title = "Passed Test Cases"
    web.sheet(wb.active, cols, [case_row(r) for r in passed], status_col=STATUS_COL)
    wb.save(folder / "Passed_Test_Cases.xlsx")

    wb = Workbook()
    wb.active.title = "Failed Test Cases"
    web.sheet(wb.active, fail_head, fail_data, status_col=STATUS_COL)
    wb.save(folder / "Failed_Test_Cases.xlsx")

    wb = Workbook()
    wb.active.title = "Summary"
    web.sheet(wb.active, [("Metric", 30), ("Value", 60)], meta_rows(m, ok, why, meta))
    web.sheet(wb.create_sheet("By Module"), web.MODULE_HEAD, web.module_rows(m))
    wb.save(folder / "Execution_Summary.xlsx")


def page(title: str, body: str) -> str:
    return (f'<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">'
            f"<title>{web.esc(title)}</title><style>{web.CSS}</style></head><body><main>{body}</main></body></html>")


def device_block(meta: dict) -> str:
    items = [("Device", meta["device"]), ("Android version", f"{meta['android_version']} (API {meta['api_level']})"),
             ("App version", meta["app_version"]), ("Build", meta["build"]), ("Commit", meta["commit"]), ("Branch", meta["branch"])]
    return '<div class="kpis">' + "".join(f'<div class="kpi"><b style="font-size:15px">{web.esc(v)}</b><span>{web.esc(k)}</span></div>' for k, v in items) + "</div>"


def write_html(rows: list[dict], m: dict, ok: bool, why: str, meta: dict, history: list[dict], folder: Path, shots: str):
    folder.mkdir(parents=True, exist_ok=True)
    wall = f"{m['wall_time_s']:.0f} s" if m["wall_time_s"] else f"{m['test_time_s']:.0f} s summed"
    gate_html = f"<span class='gate {'ok' if ok else 'no'}'>Quality gate {'PASS' if ok else 'FAIL'}: {web.esc(why)}</span>"
    head = (f"<h1>GutGenome Android app: Appium E2E execution report</h1><p class=muted>{web.esc(meta['date'])} UTC · "
            f"live API {web.esc(meta['api'])}</p>{gate_html}{device_block(meta)}")
    failures = "".join(
        f"<details><summary><span class='badge b-Failed'>Failed</span> {web.esc(r['id'])} · {web.esc(r['title'])} <span class=muted>({web.esc(r['module'])}, {web.esc(r['priority'])})</span></summary>"
        f"<p><b>Reason:</b> {web.esc(r.get('reason'))}</p>"
        + (f"<img class=shot loading=lazy alt='Device screenshot of {web.esc(r['id'])}' src='{shots}/{web.esc(r['screenshot'])}'>" if r.get("screenshot") else "")
        + (f"<p><b>Device log</b></p><pre>{web.esc(r.get('device_log', ''))}</pre>" if r.get("device_log") else "")
        + f"<p><b>Stack trace</b></p><pre>{web.esc(r.get('trace', ''))}</pre></details>"
        for r in rows if r["status"] == "Failed") or "<p class=muted>No failed tests in this run.</p>"
    trs = "".join(
        f"<tr data-status='{r['status']}' data-module='{web.esc(r['module'])}'><td>{web.esc(r['id'])}</td><td>{web.esc(r['module'])}</td><td>{web.esc(r['title'])}"
        f"<div class=muted style='font-size:12px'>{web.esc(r.get('expected'))}</div></td><td>{web.esc(r['priority'])}</td>"
        f"<td><span class='badge b-{r['status']}'>{r['status']}</span></td><td class=num>{r['duration']:.2f}</td><td class=muted>{web.esc(r.get('reason', '') if r['status'] != 'Passed' else '')}</td></tr>"
        for r in rows)
    options = "".join(f"<option>{web.esc(x['module'])}</option>" for x in m["modules"])
    script = """<script>
const q=document.getElementById('q'),s=document.getElementById('s'),mo=document.getElementById('m');
function f(){const t=q.value.toLowerCase();for(const r of document.querySelectorAll('#cases tbody tr')){r.hidden=!((!s.value||r.dataset.status===s.value)&&(!mo.value||r.dataset.module===mo.value)&&r.textContent.toLowerCase().includes(t));}}
[q,s,mo].forEach(e=>e.addEventListener('input',f));
</script>"""
    body = f"""{head}{web.kpis(m, wall)}
<p class=muted><a href="dashboard.html">Dashboard</a> · <a href="trends.html">Trends</a></p>
<h2>Results by module</h2>{web.module_chart(m)}{web.module_table(m)}
<h2>Historical trend</h2>{web.trend_chart(history)}
<h2>Failure details</h2>{failures}
<h2>All test cases</h2>
<div class=filters><input id=q placeholder="Filter by text" aria-label="Filter by text"><select id=s aria-label="Status"><option value="">All statuses</option><option>Passed</option><option>Failed</option><option>Skipped</option><option>Blocked</option></select>
<select id=m aria-label="Module"><option value="">All modules</option>{options}</select></div>
<div class=wrap><table id=cases><thead><tr><th>ID</th><th>Module</th><th>Test case</th><th>Priority</th><th>Status</th><th class=num>Time (s)</th><th>Reason</th></tr></thead><tbody>{trs}</tbody></table></div>{script}"""
    (folder / "execution-report.html").write_text(page("Android E2E execution report", body), encoding="utf-8")

    top_fail = sorted((x for x in m["modules"] if x["failed"]), key=lambda x: -x["failed"])[:5]
    dash = f"""<h1>GutGenome Android quality dashboard</h1><p class=muted>Latest run {web.esc(meta['date'])} UTC</p>{gate_html}{device_block(meta)}{web.kpis(m, wall)}
<h2>Modules</h2>{web.module_chart(m)}
<h2>Modules with failures</h2>{"".join(f"<p>{web.esc(x['module'])}: {x['failed']} failed of {x['total']}</p>" for x in top_fail) or "<p class=muted>None.</p>"}
<h2>Pass rate across runs</h2>{web.trend_chart(history)}
<p class=muted><a href="execution-report.html">Full execution report</a> · <a href="trends.html">Trends</a></p>"""
    (folder / "dashboard.html").write_text(page("Android E2E dashboard", dash), encoding="utf-8")

    hist_rows = "".join(
        f"<tr><td>{web.esc(h.get('build', ''))}</td><td>{web.esc(h['date'])}</td><td>{web.esc(h.get('commit', ''))}</td><td class=num>{h['executed']}</td>"
        f"<td class=num>{h['passed']}</td><td class=num>{h['failed']}</td><td class=num>{h['pass_rate']}%</td>"
        f"<td><span class='badge b-{'Passed' if h['gate'] else 'Failed'}'>{'PASS' if h['gate'] else 'FAIL'}</span></td>"
        + (f"<td><a href='../history/{web.esc(h['build'])}/execution-report.html'>report</a></td>" if h.get("build") else "<td></td>") + "</tr>"
        for h in reversed(history[-30:]))
    trends = f"""<h1>Android E2E trends</h1><p class=muted>Every run of the Appium suite, newest first.</p>
<h2>Pass rate</h2>{web.trend_chart(history)}
<h2>Runs</h2><div class=wrap><table><thead><tr><th>Build</th><th>Date (UTC)</th><th>Commit</th><th class=num>Executed</th><th class=num>Passed</th><th class=num>Failed</th><th class=num>Pass rate</th><th>Gate</th><th></th></tr></thead><tbody>{hist_rows}</tbody></table></div>
<p class=muted><a href="execution-report.html">Latest execution report</a></p>"""
    (folder / "trends.html").write_text(page("Android E2E trends", trends), encoding="utf-8")


def summary_md(rows: list[dict], m: dict, ok: bool, why: str, meta: dict) -> str:
    wall = f"{m['wall_time_s']:.0f} s" if m["wall_time_s"] else f"{m['test_time_s']:.0f} s (summed test time)"
    fail_pct = round(100 - m["pass_rate"], 2) if m["executed"] else 0
    lines = [
        "# Android Appium E2E Execution Summary", "",
        f"**Build Number:** {meta['build']}  ", f"**Execution Date:** {meta['date']} UTC  ", f"**Git Commit:** {meta['commit']}  ",
        f"**Branch:** {meta['branch']}  ", "", f"**APK Version:** {meta['app_version']}  ", "",
        f"**Device:** {meta['device']}  ", f"**Android Version:** {meta['android_version']} (API {meta['api_level']})  ", "",
        f"**Quality Gate:** {'PASS' if ok else 'FAIL'} ({why})", "",
        "## Execution Metrics", "",
        "| Total Test Cases | Executed | Passed | Failed | Skipped | Blocked | Pass Percentage | Fail Percentage | Execution Duration |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        f"| {m['total']} | {m['executed']} | {m['passed']} | {m['failed']} | {m['skipped']} | {m['blocked']} | {m['pass_rate']}% | {fail_pct}% | {wall} |", "",
        "## Pass rate by module", "", "| Module | Total | Passed | Failed | Pass rate |", "|---|---:|---:|---:|---:|",
    ]
    lines += [f"| {x['module']} | {x['total']} | {x['passed']} | {x['failed']} | {x['pass_rate'] if x['pass_rate'] is not None else 'n/a'}% |" for x in m["modules"]]
    failed = [r for r in rows if r["status"] == "Failed"]
    skipped = [r for r in rows if r["status"] in ("Skipped", "Blocked")]
    passed = [r for r in rows if r["status"] == "Passed"]
    lines += ["", "## Failed tests", ""]
    lines += [f"✗ {r['id']} - {r['title']}  \nReason: {r.get('reason', '')[:200]}" for r in failed] or ["None"]
    lines += ["", "## Skipped and blocked tests", ""]
    lines += [f"- {r['id']} - {r['title']}  \n  Reason: {r.get('reason', '')[:200]}" for r in skipped] or ["None"]
    lines += ["", f"<details><summary>Passed tests ({len(passed)})</summary>", ""]
    lines += [f"✓ {r['id']} - {r['title']}  " for r in passed]
    lines += ["", "</details>", "", "## Artifacts", "", "- Excel reports (Automation_Test_Report, Passed, Failed, Execution_Summary)",
              "- HTML reports (execution report, dashboard, trends)", "- JSON results", "- Device screenshots of failed tests", "- Appium, device and test logs", ""]
    return "\n".join(lines)


def main() -> int:
    infra = infra_problems()
    rows = load()
    info = {}
    f = ROOT / "device-info.json"
    if f.exists():
        try:
            info = json.loads(f.read_text() or "{}")
        except json.JSONDecodeError:
            pass
    run = os.environ.get("GITHUB_RUN_NUMBER", "local")
    meta = {
        "build": f"build-{int(run):03d}" if run.isdigit() else run,
        "date": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M"),
        "commit": (os.environ.get("GITHUB_SHA") or "local")[:7],
        "branch": os.environ.get("GITHUB_HEAD_REF") or os.environ.get("GITHUB_REF_NAME", "local"),
        "app_version": info.get("app_version") or os.environ.get("APP_VERSION", ""),
        "device": info.get("device") or "Android emulator",
        "android_version": info.get("android_version", ""), "api_level": info.get("api_level", ""),
        "api": os.environ.get("API_URL", "https://api.gutgenome.in"),
    }
    m = web.metrics(rows)
    ok, why = gate(m, infra)

    try:
        history = json.loads(HISTORY.read_text()) if HISTORY.exists() else []
    except json.JSONDecodeError:
        history = []
    history.append({"build": meta["build"], "date": meta["date"], "commit": meta["commit"], "executed": m["executed"], "passed": m["passed"],
                    "failed": m["failed"], "blocked": m["blocked"], "pass_rate": m["pass_rate"], "gate": ok})
    history = history[-200:]

    for sub in ("Excel", "HTML", "JSON", "Summary", "Screenshots", "Logs", "Pages"):
        (OUT / sub).mkdir(parents=True, exist_ok=True)
    write_excel(rows, m, ok, why, meta, OUT / "Excel")
    write_html(rows, m, ok, why, meta, history, OUT / "HTML", "../Screenshots")
    write_html(rows, m, ok, why, meta, history, OUT / "Pages", "screenshots")
    (OUT / "JSON" / "execution-results.json").write_text(json.dumps({"meta": meta, "metrics": m, "gate": {"passed": ok, "reason": why}, "results": rows},
                                                                    indent=2, ensure_ascii=False), encoding="utf-8")
    md = summary_md(rows, m, ok, why, meta)
    (OUT / "Summary" / "summary.md").write_text(md, encoding="utf-8")
    shutil.copy2(OUT / "Summary" / "summary.md", OUT / "Pages" / "summary.md")
    shutil.copy2(OUT / "JSON" / "execution-results.json", OUT / "Pages" / "execution-results.json")
    for dst in (OUT / "Screenshots", OUT / "Pages" / "screenshots"):
        dst.mkdir(parents=True, exist_ok=True)
        for s in (ROOT / "screenshots").glob("*.png"):
            shutil.copy2(s, dst / s.name)
    for dst in (OUT / "Logs", OUT / "Pages" / "logs"):
        dst.mkdir(parents=True, exist_ok=True)
        for s in (ROOT / "logs").glob("*.log"):
            shutil.copy2(s, dst / s.name)
    HISTORY.parent.mkdir(parents=True, exist_ok=True)
    HISTORY.write_text(json.dumps(history, indent=1), encoding="utf-8")

    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(md + "\n")
    c = Counter(r["status"] for r in rows)
    print(f"{c['Passed']}/{m['executed']} passed ({m['pass_rate']}%), {c['Failed']} failed, {c['Blocked']} blocked, {c['Skipped']} skipped")
    print("Quality gate:", "PASS" if ok else "FAIL", "-", why)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
