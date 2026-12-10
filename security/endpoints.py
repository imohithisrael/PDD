"""Every route the API serves, read from routes.json, which is produced from the Express router itself:

    cd backend && npx tsx scripts/list-routes.ts  (then mark the public ones)

Public routes need no token. Everything else must answer 401 without one.
"""
from __future__ import annotations

import json
from pathlib import Path

ROUTES: list[dict] = json.loads((Path(__file__).parent / "routes.json").read_text())
PROTECTED = [r for r in ROUTES if not r["public"]]
PUBLIC = [r for r in ROUTES if r["public"]]

# The AI service is internal: only the API calls it, with a shared key.
AI_ROUTES = [
    {"method": "GET", "path": "/health", "public": True},
    {"method": "GET", "path": "/models", "public": False},
    {"method": "POST", "path": "/predict/digestion", "public": False},
    {"method": "POST", "path": "/predict/food_reaction", "public": False},
    {"method": "POST", "path": "/predict/bloating", "public": False},
    {"method": "POST", "path": "/analyze/patterns", "public": False},
    {"method": "POST", "path": "/analyze/bloating-triggers", "public": False},
    {"method": "POST", "path": "/analyze/ibs-risk", "public": False},
    {"method": "POST", "path": "/analyze/best-worst-days", "public": False},
]


def concrete(path: str, rid: str = "64b000000000000000000000") -> str:
    """Fills path parameters with a well-formed id that belongs to nobody."""
    return path.replace(":id", rid).replace(":kind", "water")
