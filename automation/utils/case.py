"""Test case metadata. Every test carries an ID, module, priority, preconditions, steps and expected
result, so the Excel and HTML reports list proper test cases rather than bare function names.

    @case("AUTH-001", "Authentication", "Sign in with valid details", priority="Critical",
          pre="A registered account", steps=["Open /login", "Enter email and password", "Press Sign in"],
          expected="The overview page opens")
    def test_x(...): ...

For parametrised tests, pass a list of case(...) marks through pytest.param(..., marks=case(...)).
"""
from __future__ import annotations

from typing import Iterable

import pytest

PRIORITIES = ("Critical", "High", "Medium", "Low")


def case(case_id: str, module: str, title: str, priority: str = "Medium", pre: str = "", steps: Iterable[str] = (), expected: str = ""):
    assert priority in PRIORITIES, priority
    return pytest.mark.case(id=case_id, module=module, title=title, priority=priority, pre=pre, steps=list(steps), expected=expected)


def params(prefix: str, module: str, rows: list[dict], start: int = 1):
    """Builds pytest.param entries with numbered case IDs from a list of dicts.

    Each row needs 'args' (tuple), 'title', and may set priority, pre, steps, expected.
    """
    out = []
    for i, r in enumerate(rows, start=start):
        cid = f"{prefix}-{i:03d}"
        out.append(pytest.param(*r["args"], id=cid, marks=case(cid, module, r["title"], r.get("priority", "Medium"), r.get("pre", ""), r.get("steps", ()), r.get("expected", ""))))
    return out


class Blocked(Exception):
    """Raised when a test cannot run because something it depends on is missing (for example the API)."""
