"""Feature definitions shared by training, prediction and the rule-based layer.

The food features describe what is in a meal (not its name), so the models work for any food.
The Express API builds them from the food catalogue and the user's own records.
"""
import math

from app.utils.errors import ApiError

# name: (min, max, human label)
FOOD_FEATURES = {
    "fodmap": (0, 2, "FODMAP level of the meal"),
    "fat": (0, 2, "Fat level of the meal"),
    "spice": (0, 3, "Spice level of the meal"),
    "lactose": (0, 1, "Contains lactose"),
    "gluten": (0, 1, "Contains gluten"),
    "fermented": (0, 1, "Contains fermented food"),
    "fibre_g": (0, 80, "Fibre in the meal (g)"),
    "portion": (1, 3, "Portion size"),
}
CONTEXT_FEATURES = {
    "meal_hour": (0, 24, "Hour of the day the meal is eaten"),
    "sleep_hours": (0, 24, "Hours slept last night"),
    "stress": (1, 10, "Stress rating"),
    "prev_symptom_score": (0, 10, "Average symptom severity over the last 7 days"),
    "prev_reaction_rate": (0, 1, "Share of past exposures followed by a reaction"),
    "exposures": (0, 500, "Times this kind of food was eaten before"),
    "eating_speed": (1, 3, "Eating speed (1 slow, 3 fast)"),
    "bloating_history_rate": (0, 1, "Share of recent days with bloating"),
}
FEATURE_META = {**FOOD_FEATURES, **CONTEXT_FEATURES}
FEATURE_LABELS = {k: v[2] for k, v in FEATURE_META.items()}

MODEL_FEATURES = {
    "digestion": ["fodmap", "fat", "spice", "lactose", "gluten", "fibre_g", "portion", "meal_hour", "sleep_hours", "stress", "prev_symptom_score"],
    "food_reaction": ["fodmap", "fat", "spice", "lactose", "gluten", "fermented", "fibre_g", "portion", "prev_reaction_rate", "exposures"],
    "bloating": ["fodmap", "fibre_g", "fat", "fermented", "eating_speed", "portion", "sleep_hours", "stress", "bloating_history_rate", "meal_hour"],
}


def validate_features(payload, names):
    """Returns a clean {name: float} dict, or raises ApiError listing every problem."""
    if not isinstance(payload, dict):
        raise ApiError(400, "VALIDATION_ERROR", "Request body must be a JSON object")
    features = payload.get("features")
    if not isinstance(features, dict):
        raise ApiError(400, "VALIDATION_ERROR", "Send the inputs inside a 'features' object")
    problems, out = {}, {}
    for name in names:
        if name not in features or features[name] is None:
            problems[name] = "missing"
            continue
        v = features[name]
        if isinstance(v, bool) or not isinstance(v, (int, float)) or math.isnan(v) or math.isinf(v):
            problems[name] = "must be a finite number"
            continue
        lo, hi, _ = FEATURE_META[name]
        if not lo <= v <= hi:
            problems[name] = f"must be between {lo} and {hi}"
            continue
        out[name] = float(v)
    if problems:
        raise ApiError(400, "VALIDATION_ERROR", "Some inputs are missing or out of range", problems)
    return out
