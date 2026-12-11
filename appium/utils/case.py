"""Test case metadata, so the reports list proper test cases (ID, module, priority, steps, expected result)."""
from __future__ import annotations

from typing import Iterable

import pytest

PRIORITIES = ("Critical", "High", "Medium", "Low")


def case(case_id: str, module: str, title: str, priority: str = "Medium", pre: str = "", steps: Iterable[str] = (),
         expected: str = "", data: str = ""):
    assert priority in PRIORITIES, priority
    return pytest.mark.case(id=case_id, module=module, title=title, priority=priority, pre=pre, steps=list(steps),
                            expected=expected, data=data)


def params(prefix: str, module: str, rows: list[dict], start: int = 1):
    """pytest.param entries with numbered IDs (TC_<PREFIX>_001 ...) from a list of dicts.

    Each row needs 'args' (tuple) and 'title', and may set priority, pre, steps, expected, data.
    """
    out = []
    for i, r in enumerate(rows, start=start):
        cid = f"TC_{prefix}_{i:03d}"
        out.append(pytest.param(*r["args"], id=cid, marks=case(cid, module, r["title"], r.get("priority", "Medium"), r.get("pre", ""),
                                                                 r.get("steps", ()), r.get("expected", ""), r.get("data", ""))))
    return out


class Blocked(Exception):
    """The test could not run because something outside the app is missing (for example the API is down)."""
