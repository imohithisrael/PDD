import pytest

from app import create_app


@pytest.fixture()
def client():
    return create_app({"TESTING": True, "SERVICE_KEY": ""}).test_client()


def features(**overrides):
    base = {
        "fodmap": 1, "fat": 1, "spice": 1, "lactose": 0, "gluten": 0, "fermented": 0, "fibre_g": 6, "portion": 2,
        "meal_hour": 13, "sleep_hours": 7, "stress": 4, "prev_symptom_score": 2, "prev_reaction_rate": 0.2,
        "exposures": 5, "eating_speed": 2, "bloating_history_rate": 0.1,
    }
    base.update(overrides)
    return base
