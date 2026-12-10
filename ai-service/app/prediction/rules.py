"""Transparent rule-based layer. Every point comes from a named rule, so any result can be explained
line by line. This runs alongside the trained models and is reported separately from them."""

RULES_VERSION = "rules-1.0"


def _add(factors, feature, label, points, note):
    if points > 0:
        factors.append({"feature": feature, "label": label, "points": points, "note": note})


def _food_points(f, factors):
    fodmap, fat, spice = f.get("fodmap", 0), f.get("fat", 0), f.get("spice", 0)
    _add(factors, "fodmap", "High FODMAP foods", 2 if fodmap >= 1.5 else 1 if fodmap >= 0.75 else 0, f"FODMAP level {fodmap:.1f} of 2")
    _add(factors, "fat", "Fatty meal", 2 if fat >= 1.5 else 1 if fat >= 0.75 else 0, f"Fat level {fat:.1f} of 2")
    _add(factors, "spice", "Spicy meal", 2 if spice >= 2 else 1 if spice >= 1 else 0, f"Spice level {spice:.1f} of 3")
    _add(factors, "lactose", "Contains lactose", 1 if f.get("lactose", 0) >= 0.5 else 0, "Dairy with lactose is a commonly reported trigger")
    _add(factors, "gluten", "Contains gluten", 1 if f.get("gluten", 0) >= 0.5 else 0, "Wheat-based foods are a commonly reported trigger")
    _add(factors, "portion", "Large portion", 1 if f.get("portion", 2) >= 3 else 0, "Large meals stretch digestion")


def digestion_rules(f):
    factors = []
    _food_points(f, factors)
    late = f["meal_hour"] >= 21 or f["meal_hour"] < 4
    _add(factors, "meal_hour", "Late meal", 1 if late else 0, f"Eaten around {int(f['meal_hour']) % 24}:00")
    _add(factors, "sleep_hours", "Short sleep", 1 if f["sleep_hours"] < 6 else 0, f"{f['sleep_hours']:.1f} hours of sleep")
    _add(factors, "stress", "High stress", 1 if f["stress"] >= 7 else 0, f"Stress {f['stress']:.0f} of 10")
    p = f["prev_symptom_score"]
    _add(factors, "prev_symptom_score", "Recent symptoms", 2 if p >= 6 else 1 if p >= 4 else 0, f"Recent average severity {p:.1f}")
    score = sum(x["points"] for x in factors)
    level = "elevated" if score >= 6 else "moderate" if score >= 3 else "low"
    return {"version": RULES_VERSION, "level": level, "score": score, "maxScore": 14, "factors": factors}


def food_reaction_rules(f):
    factors = []
    _food_points(f, factors)
    rate, n = f["prev_reaction_rate"], f["exposures"]
    if n >= 3:
        _add(factors, "prev_reaction_rate", "Past reactions to these foods", 3 if rate >= 0.5 else 1 if rate >= 0.3 else 0,
             f"{rate*100:.0f}% of {int(n)} earlier exposures were followed by symptoms")
    score = sum(x["points"] for x in factors)
    level = "likely" if score >= 5 else "possible" if score >= 3 else "unlikely"
    return {"version": RULES_VERSION, "level": level, "score": score, "maxScore": 12, "factors": factors}


def bloating_rules(f):
    factors = []
    _add(factors, "fodmap", "High FODMAP foods", 2 if f["fodmap"] >= 1.5 else 1 if f["fodmap"] >= 0.75 else 0, f"FODMAP level {f['fodmap']:.1f} of 2")
    _add(factors, "fibre_g", "Large fibre load", 1 if f["fibre_g"] >= 15 else 0, f"{f['fibre_g']:.0f} g of fibre in one meal")
    _add(factors, "fat", "Fatty meal", 1 if f["fat"] >= 1.5 else 0, f"Fat level {f['fat']:.1f} of 2")
    _add(factors, "eating_speed", "Fast eating", 1 if f["eating_speed"] >= 2.5 else 0, "Eating fast means swallowing more air")
    _add(factors, "portion", "Large portion", 1 if f["portion"] >= 3 else 0, "Large meals stretch digestion")
    _add(factors, "sleep_hours", "Short sleep", 1 if f["sleep_hours"] < 6 else 0, f"{f['sleep_hours']:.1f} hours of sleep")
    _add(factors, "stress", "High stress", 1 if f["stress"] >= 7 else 0, f"Stress {f['stress']:.0f} of 10")
    h = f["bloating_history_rate"]
    _add(factors, "bloating_history_rate", "Frequent recent bloating", 3 if h >= 0.5 else 1 if h >= 0.25 else 0, f"Bloating on {h*100:.0f}% of recent days")
    score = sum(x["points"] for x in factors)
    level = "likely" if score >= 6 else "possible" if score >= 3 else "unlikely"
    return {"version": RULES_VERSION, "level": level, "score": score, "maxScore": 11, "factors": factors}


RULES = {"digestion": digestion_rules, "food_reaction": food_reaction_rules, "bloating": bloating_rules}
