"""Model 4: statistics on the user's own records (pandas and NumPy, no machine learning)."""
import math

import numpy as np
import pandas as pd

from app.analysis.common import daily_frame, need_list, to_time
from app.config import DISCLAIMER
from app.utils.errors import ApiError

DEFAULT_REACTION_TYPES = {"bloating", "gas", "abdominal-discomfort", "acidity", "nausea", "diarrhoea", "constipation"}
TAG_GROUPS = ["lactose", "gluten", "spicy", "fried", "high-fat", "legume", "fermented", "dairy"]
STRENGTH_RANK = {"insufficient": 0, "weak": 1, "moderate": 2, "strong": 3}


def _meal_outcomes(payload, window_h, reaction_types, min_severity):
    meals = need_list(payload, "meals")
    try:
        symptoms = [s for s in need_list(payload, "symptoms") if s.get("type") in reaction_types and float(s["severity"]) >= min_severity]
        sym_times = [(to_time(s["time"]), s.get("mealId")) for s in symptoms]
        meal_times = [to_time(m["time"]) for m in meals]
    except (KeyError, TypeError, ValueError) as e:
        raise ApiError(400, "VALIDATION_ERROR", f"A record is missing a field or has a bad value: {e}")
    out = []
    for m, t in zip(meals, meal_times):
        delays, reacted = [], False
        for st, mid in sym_times:
            gap = (st - t).total_seconds() / 3600
            if 0 <= gap <= window_h or (mid is not None and mid == m.get("id")):
                reacted = True
                delays.append(max(gap, 0))
        out.append({**m, "reacted": reacted, "delay": min(delays) if delays else None})
    return out


def _strength(exposures, rate, lift, base, reactions):
    if exposures < 3:
        return "insufficient"
    if lift is None:
        # No comparison group (lift stays 1), or other meals never caused symptoms (any rate is a big lift).
        lift = float("inf") if base == 0 and rate > 0 else 1.0
    # A pattern needs repeated evidence: at least 3 reactions, and clearly more often than other meals.
    if exposures >= 5 and reactions >= 4 and rate >= 0.6 and lift >= 1.5:
        return "strong"
    if reactions >= 3 and rate >= 0.5 and lift >= 1.3:
        return "moderate"
    return "weak"


def _badge(exposures, reactions, rate, base, strength):
    """Personal food badge. 'trigger' and 'watch' need repeated evidence, 'safe' needs at least 3 calm exposures."""
    if strength in ("strong", "moderate"):
        return "trigger"
    if exposures < 3:
        return "watch" if reactions else "not-enough-data"
    if base is not None and rate > base and reactions >= 2:
        return "watch"
    if rate <= 0.25 and (base is None or rate <= base):
        return "safe"
    return "watch"


def _stats(label, key, with_idx, outcomes):
    idx = set(with_idx)
    exposed = [outcomes[i] for i in with_idx]
    others = [o for i, o in enumerate(outcomes) if i not in idx]
    exposures = len(exposed)
    reactions = sum(o["reacted"] for o in exposed)
    rate = reactions / exposures if exposures else 0.0
    base = (sum(o["reacted"] for o in others) / len(others)) if others else None
    lift = (rate / base) if base else None
    delays = [o["delay"] for o in exposed if o["delay"] is not None]
    strength = _strength(exposures, rate, lift, base, reactions)
    return {
        "key": key, "label": label, "exposures": exposures, "reactions": reactions, "reactionRate": round(rate, 3),
        "baselineRate": None if base is None else round(base, 3), "lift": None if lift is None else round(lift, 2),
        "medianHoursToSymptom": round(float(np.median(delays)), 1) if delays else None,
        "patternStrength": strength, "badge": _badge(exposures, reactions, rate, base, strength),
    }


def food_associations(payload, window_h=6, reaction_types=None, min_severity=1):
    reaction_types = set(reaction_types or DEFAULT_REACTION_TYPES)
    outcomes = _meal_outcomes(payload, window_h, reaction_types, min_severity)
    n = len(outcomes)

    foods, groups = {}, {g: [] for g in TAG_GROUPS}
    for i, m in enumerate(outcomes):
        seen_foods, seen_tags = set(), set()
        for f in m.get("foods", []):
            key = (f.get("id") or f["name"]).lower()
            if key not in seen_foods:
                foods.setdefault(key, {"label": f["name"], "idx": []})["idx"].append(i)
                seen_foods.add(key)
            for t in f.get("tags", []):
                if t in groups and t not in seen_tags:
                    groups[t].append(i)
                    seen_tags.add(t)

    food_rows = [_stats(v["label"], k, v["idx"], outcomes) for k, v in foods.items()]
    group_rows = [_stats(g.replace("-", " "), g, idx, outcomes) for g, idx in groups.items() if idx]
    sort_key = lambda r: (-STRENGTH_RANK[r["patternStrength"]], -r["reactionRate"], -r["exposures"])
    food_rows.sort(key=sort_key)
    group_rows.sort(key=sort_key)

    sufficiency = "insufficient" if n < 10 else "limited" if n < 30 else "adequate"
    reacted = sum(o["reacted"] for o in outcomes)
    return {
        "reactionWindowHours": window_h,
        "reactionSymptoms": sorted(reaction_types),
        "overall": {"meals": n, "mealsFollowedBySymptoms": reacted, "baselineRate": round(reacted / n, 3) if n else None},
        "foods": food_rows,
        "tagGroups": group_rows,
        "dataSufficiency": {
            "level": sufficiency,
            "note": {
                "insufficient": "Fewer than 10 meals recorded. No pattern is reliable yet.",
                "limited": "Between 10 and 30 meals. Patterns here can easily be chance.",
                "adequate": "30 or more meals recorded. Patterns are still associations, not proof.",
            }[sufficiency],
        },
        "method": "For each food, the share of meals containing it that were followed by a matching symptom within the window, compared with meals without it.",
    }


def _strength_word(r):
    a = abs(r)
    return "negligible" if a < 0.2 else "weak" if a < 0.4 else "moderate" if a < 0.6 else "strong"


PAIRS = [
    ("stress", "symptom_burden", 0, "stress", "symptom load"),
    ("mood", "symptom_burden", 0, "mood", "symptom load"),
    ("sleep_hours", "symptom_burden", 0, "sleep duration", "symptom load"),
    ("sleep_hours", "symptom_burden", 1, "sleep duration the night before", "next-day symptom load"),
    ("sleep_quality", "symptom_burden", 0, "sleep quality", "symptom load"),
    ("stress", "bloating_burden", 0, "stress", "bloating severity"),
    ("stress", "sleep_hours", 0, "stress", "sleep duration"),
    ("water_ml", "symptom_burden", 0, "water intake", "symptom load"),
    ("meal_score", "symptom_burden", 0, "average meal score", "symptom load"),
]
MIN_PAIRS = 10


def correlations(df):
    results = []
    if df.empty:
        return results
    full = df.reindex(pd.date_range(df.index.min(), df.index.max(), freq="D"))  # keeps lags honest
    for a, b, lag, la, lb in PAIRS:
        x = full[a]
        y = full[b].shift(-lag)
        # Symptom columns are 0 on observed days, so unobserved days stay NaN and drop out here.
        pair = pd.concat([x, y], axis=1).dropna()
        n = len(pair)
        item = {"x": a, "y": b, "lagDays": lag, "xLabel": la, "yLabel": lb, "n": n}
        if n < MIN_PAIRS:
            item.update(available=False, reason=f"Needs at least {MIN_PAIRS} days with both values (you have {n}).")
        elif pair.iloc[:, 0].std() == 0 or pair.iloc[:, 1].std() == 0:
            item.update(available=False, reason="One of the two values never changed, so no correlation can be calculated.")
        else:
            r = float(np.corrcoef(pair.iloc[:, 0], pair.iloc[:, 1])[0, 1])
            r_c = max(min(r, 0.999999), -0.999999)
            z, se = math.atanh(r_c), 1 / math.sqrt(n - 3)
            lo, hi = math.tanh(z - 1.96 * se), math.tanh(z + 1.96 * se)
            direction = "higher" if r > 0 else "lower"
            if abs(r) < 0.2 or (lo < 0 < hi):
                meaning = f"No clear link between {la} and {lb} in your records (r = {r:.2f}, n = {n})."
            else:
                meaning = f"On days with higher {la}, {lb} tended to be {direction} (r = {r:.2f}, {_strength_word(r)}, n = {n})."
            item.update(
                available=True, r=round(r, 3), ci95=[round(lo, 3), round(hi, 3)], strength=_strength_word(r),
                direction="positive" if r > 0 else "negative",
                interpretation=meaning + " This is a correlation. It does not show that one causes the other.",
                points=[{"x": round(float(p[0]), 2), "y": round(float(p[1]), 2)} for p in pair.values.tolist()][-120:],
            )
        results.append(item)
    return results


def patterns(payload):
    df = daily_frame(payload)
    window_h = float(payload.get("windowHours", 6))
    return {
        "observation": {
            "daysWithRecords": int(len(df)),
            "from": df.index.min().date().isoformat() if len(df) else None,
            "to": df.index.max().date().isoformat() if len(df) else None,
        },
        "foodAssociations": food_associations(payload, window_h),
        "correlations": correlations(df),
        "method": "statistical",
        "disclaimer": DISCLAIMER,
    }


def _compare(label, a_label, b_label, a, b):
    def pack(lbl, g):
        n = len(g)
        r = sum(x["reacted"] for x in g)
        return {"label": lbl, "meals": n, "withBloating": r, "rate": round(r / n, 3) if n else None}

    A, B = pack(a_label, a), pack(b_label, b)
    enough = A["meals"] >= 5 and B["meals"] >= 5
    return {
        "factor": label, "groupA": A, "groupB": B, "available": enough,
        "difference": round(A["rate"] - B["rate"], 3) if enough else None,
        "note": None if enough else "Needs at least 5 meals in each group to compare.",
    }


def bloating_triggers(payload):
    """Possible bloating triggers from history: foods and tag groups followed by bloating, plus
    context comparisons (eating speed, portion, stress, sleep)."""
    window_h = float(payload.get("windowHours", 4))
    assoc = food_associations(payload, window_h, reaction_types={"bloating"}, min_severity=1)
    outcomes = _meal_outcomes(payload, window_h, {"bloating"}, 1)
    df = daily_frame(payload)

    stress_day = df["stress"] if "stress" in df else pd.Series(dtype=float)
    sleep_day = df["sleep_hours"] if "sleep_hours" in df else pd.Series(dtype=float)
    at = lambda s, o: s.get(pd.Timestamp(o["day"]), np.nan)
    # Sleep is attributed to the morning it ends, so the same day's meals follow that night.
    groups = [
        ("Eating speed", "Fast eating", "Normal or slow eating", [o for o in outcomes if o.get("speed") == "fast"], [o for o in outcomes if o.get("speed") in ("normal", "slow")]),
        ("Portion size", "Large portions", "Small or medium portions", [o for o in outcomes if o.get("portion") == "large"], [o for o in outcomes if o.get("portion") in ("small", "medium")]),
        ("Stress on the day", "Stress 7 or higher", "Stress under 7", [o for o in outcomes if at(stress_day, o) >= 7], [o for o in outcomes if at(stress_day, o) < 7]),
        ("Sleep the night before", "Under 6.5 hours", "6.5 hours or more", [o for o in outcomes if at(sleep_day, o) < 6.5], [o for o in outcomes if at(sleep_day, o) >= 6.5]),
    ]
    return {
        "windowHours": window_h,
        "symptom": "bloating",
        "foodAssociations": assoc,
        "contextFactors": [_compare(*g) for g in groups],
        "method": "statistical",
        "disclaimer": DISCLAIMER,
    }


def best_worst_days(payload):
    """Splits days with records into the calmest quarter and the most symptomatic quarter and compares them.
    Same idea as the best and worst days view in Cara Care, done on the user's own data."""
    df = daily_frame(payload)
    observed = df.dropna(how="all") if not df.empty else df
    n = len(observed)
    if n < 8:
        return {"available": False, "daysWithRecords": n, "note": "Needs at least 8 days with records to compare best and worst days.", "disclaimer": DISCLAIMER}

    k = max(2, n // 4)
    ranked = observed.sort_values(["symptom_burden"], kind="mergesort")
    best, worst = ranked.head(k), ranked.tail(k)
    if worst["symptom_burden"].min() <= best["symptom_burden"].max():
        worst = ranked[ranked["symptom_burden"] > best["symptom_burden"].max()].tail(k)
    if len(worst) < 2:
        return {"available": False, "daysWithRecords": n, "note": "Your symptom levels barely changed across days, so there is nothing to compare.", "disclaimer": DISCLAIMER}

    def summary(frame):
        m = lambda c: None if frame[c].isna().all() else round(float(frame[c].mean()), 1)
        return {"days": int(len(frame)), "symptomBurden": m("symptom_burden"), "sleepHours": m("sleep_hours"), "stress": m("stress"),
                "mood": m("mood"), "waterMl": m("water_ml"), "mealScore": m("meal_score"), "meals": m("meals")}

    best_days = {d.date().isoformat() for d in best.index}
    worst_days = {d.date().isoformat() for d in worst.index}
    counts = {}
    for meal in need_list(payload, "meals"):
        bucket = "best" if meal["day"] in best_days else "worst" if meal["day"] in worst_days else None
        if not bucket:
            continue
        for f in meal.get("foods", []):
            key = (f.get("id") or f["name"]).lower()
            c = counts.setdefault(key, {"label": f["name"], "best": 0, "worst": 0})
            c[bucket] += 1
    food_rows = []
    for key, c in counts.items():
        best_share = c["best"] / len(best_days)
        worst_share = c["worst"] / len(worst_days)
        if c["best"] + c["worst"] >= 2:
            food_rows.append({"key": key, "label": c["label"], "onBestDays": c["best"], "onWorstDays": c["worst"],
                              "perBestDay": round(best_share, 2), "perWorstDay": round(worst_share, 2), "difference": round(worst_share - best_share, 2)})
    food_rows.sort(key=lambda r: -r["difference"])
    return {
        "available": True, "daysWithRecords": n,
        "best": {**summary(best), "dates": sorted(best_days)},
        "worst": {**summary(worst), "dates": sorted(worst_days)},
        "moreOnWorstDays": [r for r in food_rows if r["difference"] > 0][:6],
        "moreOnBestDays": sorted([r for r in food_rows if r["difference"] < 0], key=lambda r: r["difference"])[:6],
        "note": "Foods and habits that show up more on bad days are worth a closer look. With this few days, differences can easily be chance.",
        "method": "Days are ranked by total symptom severity. The calmest quarter is compared with the most symptomatic quarter.",
        "disclaimer": DISCLAIMER,
    }
