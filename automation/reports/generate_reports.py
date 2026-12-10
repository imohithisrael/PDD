"""Builds every report from the raw results the test workers wrote.

    python reports/generate_reports.py

Output (in "Test Results/" next to the automation folder, or RESULTS_DIR):
    Excel/Automation_Test_Report.xlsx, Failed_Test_Cases.xlsx, Passed_Test_Cases.xlsx, Summary_Report.xlsx
    HTML/execution-report.html, HTML/dashboard.html
    JSON/execution-results.json
    Summary/summary.md
    Screenshots/, Logs/
It also appends this run to the history file, writes the GitHub Actions job summary when
GITHUB_STEP_SUMMARY is set, and exits with code 1 when the quality gate fails.
"""
from __future__ import annotations

import html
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

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "reports" / "raw"
OUT = Path(os.environ.get("RESULTS_DIR", ROOT.parent / "Test Results"))
HISTORY = Path(os.environ.get("HISTORY_FILE", OUT / "history.json"))

MODULE_ORDER = ["Authentication", "Authorization", "Navigation", "UI Validation", "Forms", "CRUD Operations", "Input Validation",
                "Error Handling", "Session Management", "File Upload", "Accessibility", "Responsive Design", "Performance Smoke Tests", "Regression"]
PREFIX_ORDER = ["AUTH", "AUTHZ", "NAV", "UI", "FORM", "CRUD", "INPUT", "ERR", "SES", "FILE", "A11Y", "RESP", "PERF", "REG"]
STATUS_COLOURS = {"Passed": "DCFCE7", "Failed": "FEE2E2", "Skipped": "FEF9C3", "Blocked": "E5E7EB"}


# ---------------------------------------------------------------- data
def load() -> list[dict]:
    rows = []
    for f in sorted(RAW.glob("results-*.json")):
        rows.extend(json.loads(f.read_text(encoding="utf-8")))

    def key(r):
        prefix, _, num = r["id"].rpartition("-")
        return (PREFIX_ORDER.index(prefix) if prefix in PREFIX_ORDER else 99, int(num) if num.isdigit() else 0)

    return sorted(rows, key=key)


def metrics(rows: list[dict]) -> dict:
    c = Counter(r["status"] for r in rows)
    executed = c["Passed"] + c["Failed"]
    critical = [r for r in rows if r["priority"] == "Critical" and r["status"] in ("Passed", "Failed")]
    crit_failed = sum(r["status"] == "Failed" for r in critical)
    by_module = defaultdict(Counter)
    for r in rows:
        by_module[r["module"]][r["status"]] += 1
    modules = []
    for m in sorted(by_module, key=lambda x: MODULE_ORDER.index(x) if x in MODULE_ORDER else 99):
        mc = by_module[m]
        ex = mc["Passed"] + mc["Failed"]
        modules.append({"module": m, "total": sum(mc.values()), "passed": mc["Passed"], "failed": mc["Failed"], "skipped": mc["Skipped"],
                        "blocked": mc["Blocked"], "pass_rate": round(100 * mc["Passed"] / ex, 1) if ex else None})
    duration = sum(r["duration"] for r in rows)
    return {
        "total": len(rows), "executed": executed, "passed": c["Passed"], "failed": c["Failed"], "skipped": c["Skipped"], "blocked": c["Blocked"],
        "pass_rate": round(100 * c["Passed"] / executed, 2) if executed else 0.0,
        "critical_executed": len(critical), "critical_failed": crit_failed,
        "critical_fail_rate": round(100 * crit_failed / len(critical), 2) if critical else 0.0,
        "test_time_s": round(duration, 1), "wall_time_s": float(os.environ.get("E2E_WALL_SECONDS", "0") or 0) or None,
        "modules": modules,
    }


def gate(m: dict) -> tuple[bool, str]:
    deploy_ok = os.environ.get("DEPLOY_STATUS", "success") == "success"
    if not deploy_ok:
        return False, "Deployment failed"
    if m["executed"] == 0:
        return False, "No test could run"
    if m["critical_fail_rate"] > 5:
        return False, f"{m['critical_fail_rate']}% of critical tests failed (limit 5%)"
    if m["pass_rate"] < 95:
        return False, f"Pass rate {m['pass_rate']}% is below 95%"
    return True, f"Pass rate {m['pass_rate']}%, critical failures {m['critical_fail_rate']}%"


# ---------------------------------------------------------------- Excel
THIN = Side(style="thin", color="D1D5DB")
HEAD_FILL = PatternFill("solid", fgColor="14532D")
COLUMNS = [("Test ID", 11), ("Module", 20), ("Test Name", 50), ("Priority", 10), ("Preconditions", 30), ("Test Steps", 50),
           ("Expected Result", 45), ("Actual Result", 45), ("Status", 10), ("Execution Time (s)", 12)]


def sheet(ws, headers: list[tuple[str, int]], data: list[list], status_col: int | None = None):
    ws.append([h for h, _ in headers])
    for i, (_, w) in enumerate(headers, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
        cell = ws.cell(row=1, column=i)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = HEAD_FILL
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    for row in data:
        ws.append(row)
    for r in ws.iter_rows(min_row=2):
        for cell in r:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            cell.border = Border(top=THIN, bottom=THIN, left=THIN, right=THIN)
        if status_col is not None:
            st = r[status_col].value
            if st in STATUS_COLOURS:
                r[status_col].fill = PatternFill("solid", fgColor=STATUS_COLOURS[st])
    ws.freeze_panes = "A2"
    if data:
        ws.auto_filter.ref = ws.dimensions


def case_row(r: dict) -> list:
    steps = "\n".join(f"{i}. {s}" for i, s in enumerate(r.get("steps") or [], start=1))
    return [r["id"], r["module"], r["title"], r["priority"], r.get("pre", ""), steps, r.get("expected", ""), r.get("actual", ""), r["status"], r["duration"]]


def metric_rows(m: dict, ok: bool, why: str, meta: dict) -> list[list]:
    return [
        ["Deployment URL", meta["base_url"]], ["Execution date (UTC)", meta["date"]], ["Commit", meta["commit"]],
        ["Total test cases", m["total"]], ["Executed", m["executed"]], ["Passed", m["passed"]], ["Failed", m["failed"]],
        ["Skipped", m["skipped"]], ["Blocked", m["blocked"]], ["Pass percentage", f"{m['pass_rate']}%"],
        ["Critical tests executed", m["critical_executed"]], ["Critical tests failed", m["critical_failed"]],
        ["Critical failure rate", f"{m['critical_fail_rate']}%"], ["Summed test time (s)", m["test_time_s"]],
        ["Wall-clock duration (s)", m["wall_time_s"] or "n/a"], ["Quality gate", "PASS" if ok else "FAIL"], ["Gate reason", why],
    ]


def module_rows(m: dict) -> list[list]:
    return [[x["module"], x["total"], x["passed"], x["failed"], x["skipped"], x["blocked"], f"{x['pass_rate']}%" if x["pass_rate"] is not None else "n/a"] for x in m["modules"]]


MODULE_HEAD = [("Module", 26), ("Total", 9), ("Passed", 9), ("Failed", 9), ("Skipped", 9), ("Blocked", 9), ("Pass rate", 11)]


def write_excel(rows: list[dict], m: dict, ok: bool, why: str, meta: dict, folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    passed = [r for r in rows if r["status"] == "Passed"]
    failed = [r for r in rows if r["status"] == "Failed"]
    skipped = [r for r in rows if r["status"] in ("Skipped", "Blocked")]
    fail_head = COLUMNS + [("Failure Reason", 60), ("Screenshot", 18), ("Page URL", 40)]
    fail_data = [case_row(r) + [r.get("reason", ""), r.get("screenshot", ""), r.get("url", "")] for r in failed]

    wb = Workbook()
    ws = wb.active
    ws.title = "Executed Test Cases"
    sheet(ws, COLUMNS, [case_row(r) for r in rows], status_col=8)
    sheet(wb.create_sheet("Passed Tests"), COLUMNS, [case_row(r) for r in passed], status_col=8)
    sheet(wb.create_sheet("Failed Tests"), fail_head, fail_data, status_col=8)
    sheet(wb.create_sheet("Skipped Tests"), COLUMNS + [("Reason", 60)], [case_row(r) + [r.get("reason", "")] for r in skipped], status_col=8)
    ws = wb.create_sheet("Execution Metrics")
    sheet(ws, [("Metric", 30), ("Value", 60)], metric_rows(m, ok, why, meta))
    ws.append([])
    start = ws.max_row + 1
    ws.append([h for h, _ in MODULE_HEAD])
    for c in ws[start]:
        c.font, c.fill = Font(bold=True, color="FFFFFF"), HEAD_FILL
    for row in module_rows(m):
        ws.append(row)
    defects = defaultdict(list)
    for r in failed:
        defects[r["module"]].append(r)
    ddata = []
    for mod, items in defects.items():
        pc = Counter(i["priority"] for i in items)
        for i in items:
            ddata.append([f"DEF-{i['id']}", mod, i["id"], i["title"], i["priority"], i.get("reason", ""), "Open",
                          ", ".join(f"{k}: {v}" for k, v in pc.items())])
    sheet(wb.create_sheet("Defect Summary"), [("Defect ID", 16), ("Module", 22), ("Test ID", 11), ("Test Name", 45), ("Severity", 10),
                                              ("Observed", 60), ("State", 8), ("Module totals", 28)], ddata)
    wb.save(folder / "Automation_Test_Report.xlsx")

    wb = Workbook()
    sheet(wb.active, fail_head, fail_data, status_col=8)
    wb.active.title = "Failed Test Cases"
    wb.save(folder / "Failed_Test_Cases.xlsx")

    wb = Workbook()
    sheet(wb.active, COLUMNS, [case_row(r) for r in passed], status_col=8)
    wb.active.title = "Passed Test Cases"
    wb.save(folder / "Passed_Test_Cases.xlsx")

    wb = Workbook()
    wb.active.title = "Summary"
    sheet(wb.active, [("Metric", 30), ("Value", 60)], metric_rows(m, ok, why, meta))
    sheet(wb.create_sheet("By Module"), MODULE_HEAD, module_rows(m))
    wb.save(folder / "Summary_Report.xlsx")


# ---------------------------------------------------------------- HTML
CSS = """
:root{--bg:#f8faf8;--surface:#fff;--ink:#16201b;--muted:#5d6b64;--line:#e3e8e5;--good:#15803d;--bad:#b91c1c;--warn:#a16207;--grey:#6b7280;--accent:#14532d}
@media (prefers-color-scheme:dark){:root{--bg:#0f1512;--surface:#161e1a;--ink:#e7efe9;--muted:#9aa9a1;--line:#26302b;--good:#4ade80;--bad:#f87171;--warn:#facc15;--grey:#9ca3af;--accent:#86efac}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:24px 16px 60px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:32px 0 10px}
.muted{color:var(--muted)}.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:8px;overflow:hidden;margin-top:18px}
.kpi{background:var(--surface);padding:12px 14px}.kpi b{display:block;font-size:22px;font-variant-numeric:tabular-nums}.kpi span{color:var(--muted);font-size:12px}
.pass{color:var(--good)}.fail{color:var(--bad)}.skip{color:var(--warn)}.block{color:var(--grey)}
table{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--line);border-radius:8px;overflow:hidden}
th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:12px;color:var(--muted);font-weight:600}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}.badge{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;font-weight:600}
.b-Passed{background:#dcfce7;color:#14532d}.b-Failed{background:#fee2e2;color:#7f1d1d}.b-Skipped{background:#fef9c3;color:#713f12}.b-Blocked{background:#e5e7eb;color:#374151}
.bar{height:8px;background:var(--line);border-radius:4px;overflow:hidden;min-width:80px}.bar i{display:block;height:100%;background:var(--good)}
details{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:10px 14px;margin:8px 0}summary{cursor:pointer;font-weight:600}
pre{white-space:pre-wrap;font-size:12px;background:var(--bg);padding:10px;border-radius:6px;overflow:auto;max-height:320px}
img.shot{max-width:100%;border:1px solid var(--line);border-radius:6px;margin-top:8px}.filters{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
.filters input,.filters select{padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink)}
.gate{display:inline-block;margin-top:8px;padding:4px 10px;border-radius:6px;font-weight:600}.gate.ok{background:#dcfce7;color:#14532d}.gate.no{background:#fee2e2;color:#7f1d1d}
.wrap{overflow-x:auto}svg text{fill:var(--muted);font-size:11px}
"""


def esc(v) -> str:
    return html.escape(str(v if v is not None else ""))


def kpis(m: dict, wall: str) -> str:
    items = [("Total", m["total"], ""), ("Executed", m["executed"], ""), ("Passed", m["passed"], "pass"), ("Failed", m["failed"], "fail"),
             ("Skipped", m["skipped"], "skip"), ("Blocked", m["blocked"], "block"), ("Pass rate", f"{m['pass_rate']}%", "pass" if m["pass_rate"] >= 95 else "fail"),
             ("Duration", wall, "")]
    return '<div class="kpis">' + "".join(f'<div class="kpi"><b class="{c}">{esc(v)}</b><span>{esc(k)}</span></div>' for k, v, c in items) + "</div>"


def module_table(m: dict) -> str:
    body = "".join(
        f"<tr><td>{esc(x['module'])}</td><td class=num>{x['total']}</td><td class='num pass'>{x['passed']}</td><td class='num fail'>{x['failed']}</td>"
        f"<td class='num skip'>{x['skipped']}</td><td class='num block'>{x['blocked']}</td><td class=num>{'n/a' if x['pass_rate'] is None else str(x['pass_rate']) + '%'}</td>"
        f"<td><div class=bar><i style='width:{x['pass_rate'] or 0}%'></i></div></td></tr>" for x in m["modules"])
    return ("<div class=wrap><table><thead><tr><th>Module</th><th class=num>Total</th><th class=num>Passed</th><th class=num>Failed</th><th class=num>Skipped</th>"
            f"<th class=num>Blocked</th><th class=num>Pass rate</th><th></th></tr></thead><tbody>{body}</tbody></table></div>")


def module_chart(m: dict) -> str:
    """Horizontal stacked bars per module, drawn as inline SVG so the file needs no scripts from the web."""
    mods = m["modules"]
    width, label_w, row_h = 760, 190, 24
    height = row_h * len(mods) + 30
    parts = [f'<svg viewBox="0 0 {width} {height}" width="100%" role="img" aria-label="Results by module">']
    for i, x in enumerate(mods):
        y = 10 + i * row_h
        total = max(x["total"], 1)
        scale = (width - label_w - 60) / total
        parts.append(f'<text x="{label_w - 8}" y="{y + 13}" text-anchor="end">{esc(x["module"])}</text>')
        cx = label_w
        for key, colour in (("passed", "#16a34a"), ("failed", "#dc2626"), ("skipped", "#ca8a04"), ("blocked", "#9ca3af")):
            w = x[key] * scale
            if w:
                parts.append(f'<rect x="{cx:.1f}" y="{y}" width="{w:.1f}" height="16" rx="2" fill="{colour}"><title>{key}: {x[key]}</title></rect>')
                cx += w
        parts.append(f'<text x="{cx + 6:.1f}" y="{y + 13}">{x["passed"]}/{x["total"]}</text>')
    parts.append("</svg>")
    return "".join(parts)


def trend_chart(history: list[dict]) -> str:
    runs = history[-20:]
    if len(runs) < 2:
        return '<p class="muted">The trend appears once there are two or more runs in the history.</p>'
    width, height, pad = 760, 220, 36
    xs = [pad + i * (width - 2 * pad) / (len(runs) - 1) for i in range(len(runs))]
    lo = min(80.0, min(r["pass_rate"] for r in runs))
    ys = [height - pad - (r["pass_rate"] - lo) / (100 - lo) * (height - 2 * pad) for r in runs]
    pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in zip(xs, ys))
    grid = "".join(f'<line x1="{pad}" x2="{width - pad}" y1="{height - pad - (v - lo) / (100 - lo) * (height - 2 * pad):.1f}" y2="{height - pad - (v - lo) / (100 - lo) * (height - 2 * pad):.1f}" stroke="currentColor" stroke-opacity=".12"/>'
                   f'<text x="4" y="{height - pad - (v - lo) / (100 - lo) * (height - 2 * pad) + 4:.1f}">{v:.0f}%</text>' for v in (lo, (lo + 100) / 2, 100))
    dots = "".join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.5" fill="{"#16a34a" if r["gate"] else "#dc2626"}"><title>{esc(r["date"])}: {r["pass_rate"]}% ({r["passed"]}/{r["executed"]})</title></circle>'
                   for x, y, r in zip(xs, ys, runs))
    labels = "".join(f'<text x="{x:.1f}" y="{height - 10}" text-anchor="middle">{esc(r["date"][5:10])}</text>' for x, r in zip(xs, runs) if len(runs) <= 10 or runs.index(r) % 2 == 0)
    return f'<svg viewBox="0 0 {width} {height}" width="100%" role="img" aria-label="Pass rate across runs">{grid}<polyline points="{pts}" fill="none" stroke="#16a34a" stroke-width="2"/>{dots}{labels}</svg>'


def write_html(rows: list[dict], m: dict, ok: bool, why: str, meta: dict, history: list[dict], folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    wall = f"{m['wall_time_s']:.0f} s" if m["wall_time_s"] else f"{m['test_time_s']:.0f} s summed"
    head = (f"<h1>GutGenome live E2E execution report</h1><p class=muted>Target: <a href='{esc(meta['base_url'])}'>{esc(meta['base_url'])}</a> · "
            f"{esc(meta['date'])} UTC · commit {esc(meta['commit'])}</p><span class='gate {'ok' if ok else 'no'}'>Quality gate {'PASS' if ok else 'FAIL'}: {esc(why)}</span>")
    failures = "".join(
        f"<details><summary><span class='badge b-Failed'>Failed</span> {esc(r['id'])} · {esc(r['title'])} <span class=muted>({esc(r['module'])}, {esc(r['priority'])})</span></summary>"
        f"<p><b>Reason:</b> {esc(r.get('reason'))}</p><p class=muted>Page: {esc(r.get('url', ''))}</p>"
        + (f"<img class=shot loading=lazy alt='Screenshot of {esc(r['id'])}' src='../Screenshots/{esc(r['screenshot'])}'>" if r.get("screenshot") else "")
        + (f"<p><b>Browser console</b></p><pre>{esc(chr(10).join(r.get('console', [])))}</pre>" if r.get("console") else "")
        + f"<p><b>Stack trace</b></p><pre>{esc(r.get('trace', ''))}</pre></details>"
        for r in rows if r["status"] == "Failed") or "<p class=muted>No failed tests in this run.</p>"
    trs = "".join(
        f"<tr data-status='{r['status']}' data-module='{esc(r['module'])}'><td>{esc(r['id'])}</td><td>{esc(r['module'])}</td><td>{esc(r['title'])}"
        f"<div class=muted style='font-size:12px'>{esc(r.get('expected'))}</div></td><td>{esc(r['priority'])}</td>"
        f"<td><span class='badge b-{r['status']}'>{r['status']}</span></td><td class=num>{r['duration']:.2f}</td><td class=muted>{esc(r.get('reason', '') if r['status'] != 'Passed' else '')}</td></tr>"
        for r in rows)
    options = "".join(f"<option>{esc(x['module'])}</option>" for x in m["modules"])
    script = """<script>
const q=document.getElementById('q'),s=document.getElementById('s'),mo=document.getElementById('m');
function f(){const t=q.value.toLowerCase();for(const r of document.querySelectorAll('#cases tbody tr')){r.hidden=!((!s.value||r.dataset.status===s.value)&&(!mo.value||r.dataset.module===mo.value)&&r.textContent.toLowerCase().includes(t));}}
[q,s,mo].forEach(e=>e.addEventListener('input',f));
</script>"""
    page = f"""<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>E2E execution report</title><style>{CSS}</style></head><body><main>
{head}{kpis(m, wall)}
<h2>Results by module</h2>{module_chart(m)}{module_table(m)}
<h2>Pass rate across runs</h2>{trend_chart(history)}
<h2>Failure details</h2>{failures}
<h2>All test cases</h2>
<div class=filters><input id=q placeholder="Filter by text" aria-label="Filter by text"><select id=s aria-label="Status"><option value="">All statuses</option><option>Passed</option><option>Failed</option><option>Skipped</option><option>Blocked</option></select>
<select id=m aria-label="Module"><option value="">All modules</option>{options}</select></div>
<div class=wrap><table id=cases><thead><tr><th>ID</th><th>Module</th><th>Test case</th><th>Priority</th><th>Status</th><th class=num>Time (s)</th><th>Reason</th></tr></thead><tbody>{trs}</tbody></table></div>
</main>{script}</body></html>"""
    (folder / "execution-report.html").write_text(page, encoding="utf-8")

    top_fail = sorted((x for x in m["modules"] if x["failed"]), key=lambda x: -x["failed"])[:5]
    hist_rows = "".join(f"<tr><td>{esc(h['date'])}</td><td>{esc(h.get('commit', ''))}</td><td class=num>{h['executed']}</td><td class=num>{h['passed']}</td>"
                        f"<td class=num>{h['failed']}</td><td class=num>{h['pass_rate']}%</td><td><span class='badge b-{'Passed' if h['gate'] else 'Failed'}'>{'PASS' if h['gate'] else 'FAIL'}</span></td></tr>"
                        for h in reversed(history[-15:]))
    dash = f"""<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>E2E dashboard</title><style>{CSS}</style></head><body><main>
<h1>GutGenome quality dashboard</h1><p class=muted>Latest run {esc(meta['date'])} UTC against {esc(meta['base_url'])}</p>
<span class='gate {'ok' if ok else 'no'}'>Quality gate {'PASS' if ok else 'FAIL'}</span>{kpis(m, wall)}
<h2>Pass rate across runs</h2>{trend_chart(history)}
<h2>Modules</h2>{module_chart(m)}
<h2>Modules with failures</h2>{"".join(f"<p>{esc(x['module'])}: {x['failed']} failed of {x['total']}</p>" for x in top_fail) or "<p class=muted>None.</p>"}
<h2>Recent runs</h2><div class=wrap><table><thead><tr><th>Date (UTC)</th><th>Commit</th><th class=num>Executed</th><th class=num>Passed</th><th class=num>Failed</th><th class=num>Pass rate</th><th>Gate</th></tr></thead><tbody>{hist_rows}</tbody></table></div>
<p class=muted><a href="execution-report.html">Full execution report</a></p></main></body></html>"""
    (folder / "dashboard.html").write_text(dash, encoding="utf-8")


# ---------------------------------------------------------------- summaries
def summary_md(rows: list[dict], m: dict, ok: bool, why: str, meta: dict) -> str:
    failed = [r for r in rows if r["status"] == "Failed"]
    top_fail = sorted((x for x in m["modules"] if x["failed"]), key=lambda x: -x["failed"])[:5]
    top_pass = sorted((x for x in m["modules"] if x["pass_rate"] is not None), key=lambda x: (-x["pass_rate"], -x["passed"]))[:5]
    wall = f"{m['wall_time_s']:.0f} s" if m["wall_time_s"] else f"{m['test_time_s']:.0f} s (summed test time)"
    lines = [
        "# Live GitHub Pages E2E Execution Summary", "",
        f"**Deployment URL:** {meta['base_url']}  ",
        f"**Execution Date:** {meta['date']} UTC  ",
        f"**Build Status:** {os.environ.get('BUILD_STATUS', 'success').upper().replace('SUCCESS', 'PASS')}  ",
        f"**Deployment Status:** {'PASS' if os.environ.get('DEPLOY_STATUS', 'success') == 'success' else 'FAIL'}  ",
        f"**Quality Gate:** {'PASS' if ok else 'FAIL'} ({why})", "",
        "| Total Test Cases | Executed | Passed | Failed | Skipped | Blocked | Pass Percentage | Execution Duration |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|",
        f"| {m['total']} | {m['executed']} | {m['passed']} | {m['failed']} | {m['skipped']} | {m['blocked']} | {m['pass_rate']}% | {wall} |", "",
        "## Top Failed Modules", "",
    ]
    lines += [f"- {x['module']}: {x['failed']} failed" for x in top_fail] or ["- None"]
    lines += ["", "## Failed Tests", ""]
    if failed:
        lines += ["| Test ID | Test Name | Failure Reason |", "|---|---|---|"]
        lines += [f"| {r['id']} | {r['title']} | {r.get('reason', '').replace('|', '/')[:160]} |" for r in failed[:40]]
    else:
        lines.append("None")
    lines += ["", "## Top Passing Modules", "", "| Module Name | Pass Rate |", "|---|---:|"]
    lines += [f"| {x['module']} | {x['pass_rate']}% |" for x in top_pass]
    if m["blocked"]:
        lines += ["", f"> {m['blocked']} tests were blocked because the API was not configured or reachable. They are not counted as failures."]
    lines += ["", "## Artifacts Generated", "", "- Excel reports", "- HTML reports", "- Screenshots (taken for failed tests only)", "- Logs", "- JSON results", ""]
    return "\n".join(lines)


def main() -> int:
    rows = load()
    if not rows:
        print("No raw results found in", RAW)
        return 1
    meta = {
        "base_url": os.environ.get("BASE_URL", ""),
        "date": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M"),
        "commit": (os.environ.get("GITHUB_SHA") or os.environ.get("COMMIT", "local"))[:7],
        "run": os.environ.get("GITHUB_RUN_ID", ""),
    }
    m = metrics(rows)
    ok, why = gate(m)

    history = json.loads(HISTORY.read_text()) if HISTORY.exists() else []
    history.append({"date": meta["date"], "commit": meta["commit"], "run": meta["run"], "executed": m["executed"], "passed": m["passed"],
                    "failed": m["failed"], "blocked": m["blocked"], "pass_rate": m["pass_rate"], "gate": ok})
    history = history[-200:]

    for sub in ("Excel", "HTML", "JSON", "Summary", "Screenshots", "Logs"):
        (OUT / sub).mkdir(parents=True, exist_ok=True)
    write_excel(rows, m, ok, why, meta, OUT / "Excel")
    write_html(rows, m, ok, why, meta, history, OUT / "HTML")
    (OUT / "JSON" / "execution-results.json").write_text(json.dumps({"meta": meta, "metrics": m, "gate": {"passed": ok, "reason": why}, "results": rows},
                                                                    indent=2, ensure_ascii=False), encoding="utf-8")
    md = summary_md(rows, m, ok, why, meta)
    (OUT / "Summary" / "summary.md").write_text(md, encoding="utf-8")
    for f in (ROOT / "screenshots").glob("*.png"):
        shutil.copy2(f, OUT / "Screenshots" / f.name)
    for f in (ROOT / "logs").glob("*.log"):
        shutil.copy2(f, OUT / "Logs" / f.name)
    HISTORY.parent.mkdir(parents=True, exist_ok=True)
    HISTORY.write_text(json.dumps(history, indent=1), encoding="utf-8")

    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(md + "\n")
    print(f"{m['passed']}/{m['executed']} passed ({m['pass_rate']}%), {m['failed']} failed, {m['blocked']} blocked, {m['skipped']} skipped")
    print("Quality gate:", "PASS" if ok else "FAIL", "-", why)
    print("Reports written to", OUT)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
