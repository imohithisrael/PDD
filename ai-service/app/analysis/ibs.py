"""Experimental symptom-pattern indicator. Rule-based points from the last three days of the user's own
records. It is NOT a prediction of medically confirmed IBS flares."""
import numpy as np
import pandas as pd

from app.analysis.common import daily_frame, need_list
from app.config import DISCLAIMER

RULES_VERSION = "ibs-indicator-1.0"
TRIGGER_TAGS = {"spicy", "fried", "high-fat", "legume"}
ABNORMAL_BRISTOL = {1, 2, 6, 7}


def _level(v):
    return "elevated" if v >= 50 else "moderate" if v >= 25 else "low"


def _insufficient(days):
    return {
        "available": False, "rulesVersion": RULES_VERSION, "daysWithRecords": days,
        "dataSufficiency": {"level": "insufficient", "daysWithRecords": days, "note": "At least 7 days with records are needed before an indicator is shown."},
        "disclaimer": DISCLAIMER,
    }


def ibs_risk(payload):
    df = daily_frame(payload)
    if df.empty:
        return _insufficient(0)

    stool = pd.DataFrame(need_list(payload, "stool"))
    meals = need_list(payload, "meals")
    idx = pd.date_range(df.index.min(), df.index.max(), freq="D")
    full = df.reindex(idx)
    observed = full["meals"].notna() | full["symptom_burden"].notna()

    full["abn_stool"] = 0.0
    full["stool_n"] = 0.0
    if not stool.empty:
        stool["d"] = pd.to_datetime(stool["day"])
        stool["abn"] = stool["bristolType"].isin(ABNORMAL_BRISTOL).astype(float)
        g = stool.groupby("d").agg(abn=("abn", "sum"), n=("abn", "count"))
        g = g[g.index.isin(full.index)]
        full.loc[g.index, "abn_stool"] = g["abn"]
        full.loc[g.index, "stool_n"] = g["n"]

    full["trigger_meals"] = 0.0
    for m in meals:
        tags = {t for f in m.get("foods", []) for t in f.get("tags", [])}
        d = pd.Timestamp(m["day"])
        if tags & TRIGGER_TAGS and d in full.index:
            full.loc[d, "trigger_meals"] += 1

    days_n = int(observed.sum())
    if days_n < 7:
        return _insufficient(days_n)

    timeline = []
    for i, day in enumerate(full.index):
        w = full.iloc[max(0, i - 2): i + 1]
        w_obs = observed.iloc[max(0, i - 2): i + 1]
        if not w_obs.any():
            continue
        burden = float(w["symptom_burden"].fillna(0).mean())
        stress = float(w["stress"].mean()) if w["stress"].notna().any() else None
        sleep = float(w["sleep_hours"].mean()) if w["sleep_hours"].notna().any() else None
        stool_n = float(w["stool_n"].sum())
        abn_share = float(w["abn_stool"].sum() / stool_n) if stool_n else None
        trig = float(w["trigger_meals"].sum())
        parts = {
            "Recent symptoms": min(35.0, burden * 3.5),
            "Stress": min(20.0, max(0.0, (stress - 3)) * 4) if stress is not None else 0.0,
            "Short sleep": min(15.0, max(0.0, (7 - sleep)) * 5) if sleep is not None else 0.0,
            "Irregular stool pattern": min(15.0, abn_share * 15) if abn_share is not None else 0.0,
            "Spicy, fried, fatty or legume meals": min(15.0, trig * 2.5),
        }
        total = round(sum(parts.values()), 1)
        nxt = full["symptom_burden"].iloc[i + 1] if i + 1 < len(full) else np.nan
        timeline.append({
            "day": day.date().isoformat(), "indicator": total, "level": _level(total),
            "parts": {k: round(v, 1) for k, v in parts.items()},
            "nextDaySymptomBurden": None if pd.isna(nxt) else float(nxt),
        })

    latest = timeline[-1]
    factors = sorted(({"label": k, "points": v} for k, v in latest["parts"].items() if v > 0), key=lambda x: -x["points"])

    # Does the indicator line up with this user's own bad days? Each day is compared with the next day only.
    paired = [(t["indicator"], t["nextDaySymptomBurden"]) for t in timeline if t["nextDaySymptomBurden"] is not None]
    comparison = {"available": False, "note": "Needs more days with a recorded next day to compare."}
    nonzero = [b for _, b in paired if b > 0]
    if len(paired) >= 10 and len(nonzero) >= 4:
        cut = float(np.percentile(nonzero, 50))
        hi = [i for i, b in paired if b >= cut and b > 0]
        lo = [i for i, b in paired if b < cut or b == 0]
        if len(hi) >= 3 and len(lo) >= 3:
            diff = float(np.mean(hi) - np.mean(lo))
            comparison = {
                "available": True, "symptomaticNextDays": len(hi), "otherNextDays": len(lo),
                "meanIndicatorBeforeSymptomaticDays": round(float(np.mean(hi)), 1),
                "meanIndicatorBeforeOtherDays": round(float(np.mean(lo)), 1), "difference": round(diff, 1),
                "note": ("In your records the indicator was higher before symptomatic days." if diff >= 10
                         else "In your records the indicator did not clearly separate symptomatic days from other days. Treat it with caution."),
            }

    return {
        "available": True, "rulesVersion": RULES_VERSION,
        "latest": {"day": latest["day"], "indicator": latest["indicator"], "level": latest["level"], "contributingFactors": factors},
        "timeline": timeline[-60:], "historicalComparison": comparison,
        "dataSufficiency": {
            "level": "adequate" if days_n >= 14 else "limited", "daysWithRecords": days_n,
            "note": "At least two weeks of records." if days_n >= 14 else "Under two weeks of records. The indicator is a rough guide only.",
        },
        "method": "Points from symptoms, stress, sleep, stool pattern and trigger-type meals over the last three days.",
        "limitations": ["This is not a diagnosis and does not predict medically confirmed IBS flares.", "It only sees what you record."],
        "disclaimer": DISCLAIMER,
    }
