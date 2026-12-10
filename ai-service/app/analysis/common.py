import numpy as np
import pandas as pd

from app.utils.errors import ApiError


def to_time(value):
    try:
        t = pd.Timestamp(value)
    except Exception:
        raise ApiError(400, "VALIDATION_ERROR", f"Not a valid timestamp: {value!r}")
    return t.tz_localize("UTC") if t.tzinfo is None else t.tz_convert("UTC")


def need_list(payload, key):
    v = payload.get(key, [])
    if not isinstance(v, list):
        raise ApiError(400, "VALIDATION_ERROR", f"'{key}' must be a list")
    if len(v) > 5000:
        raise ApiError(400, "VALIDATION_ERROR", f"'{key}' has too many records")
    return v


def daily_frame(payload):
    """One row per calendar day (the API sends each record's local day) with that day's summary values.
    A day only counts as observed if the user recorded something on it, so days with no records are
    never treated as symptom-free days."""
    rows = {}

    def row(day):
        return rows.setdefault(day, {"stress": [], "mood": [], "sleep_h": [], "sleep_q": [], "sym": [], "bloat": [], "meals": 0, "water": 0.0, "mscore": []})

    try:
        for m in need_list(payload, "meals"):
            r = row(m["day"])
            r["meals"] += 1
            if m.get("score") is not None:
                r["mscore"].append(float(m["score"]))
        for s in need_list(payload, "symptoms"):
            r = row(s["day"])
            r["sym"].append(float(s["severity"]))
            if s.get("type") == "bloating":
                r["bloat"].append(float(s["severity"]))
        for s in need_list(payload, "sleep"):
            r = row(s["day"])
            r["sleep_h"].append(float(s["hours"]))
            if s.get("quality") is not None:
                r["sleep_q"].append(float(s["quality"]))
        for s in need_list(payload, "mood"):
            r = row(s["day"])
            r["mood"].append(float(s["mood"]))
            r["stress"].append(float(s["stress"]))
        for w in need_list(payload, "water"):
            row(w["day"])["water"] += float(w["ml"])
        for s in need_list(payload, "stool"):
            row(s["day"])  # a stool record also shows the user was logging that day
    except (KeyError, TypeError, ValueError) as e:
        raise ApiError(400, "VALIDATION_ERROR", f"A record is missing a field or has a bad value: {e}")

    if not rows:
        return pd.DataFrame()
    mean = lambda xs: float(np.mean(xs)) if xs else np.nan
    data = {
        day: {
            "stress": mean(r["stress"]), "mood": mean(r["mood"]), "sleep_hours": mean(r["sleep_h"]), "sleep_quality": mean(r["sleep_q"]),
            "symptom_burden": float(np.sum(r["sym"])), "bloating_burden": float(np.sum(r["bloat"])), "meals": r["meals"],
            "water_ml": r["water"] if r["water"] > 0 else np.nan, "meal_score": mean(r["mscore"]),
        }
        for day, r in rows.items()
    }
    df = pd.DataFrame.from_dict(data, orient="index")
    df.index = pd.to_datetime(df.index)
    return df.sort_index()
