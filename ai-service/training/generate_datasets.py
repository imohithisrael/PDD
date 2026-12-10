"""Generates the three SYNTHETIC educational datasets used to train GutGenome's models.

These rows are not real people. Each label comes from a hand-written formula plus random noise, so the
models learn a pattern that we chose on purpose. That lets the project show a complete, honest ML
pipeline (data, split, training, evaluation, saved model, prediction API) without pretending to have
clinical data. A model trained on this cannot be called medically accurate.

The formulas loosely follow commonly reported triggers: FODMAP load, fat, spice, lactose, gluten, large
portions, late meals, short sleep and stress. Each row also gets a random personal sensitivity, so two
people eating the same meal can get different labels, which is closer to real life.

Run: python -m training.generate_datasets   (from the ai-service folder)
"""
import numpy as np
import pandas as pd

from app.config import DATASETS_DIR

SEED = 42
N = 4000


def _food_block(rng, n):
    """Meal characteristics. Sampled so the mix roughly matches the GutGenome food catalogue."""
    return pd.DataFrame({
        "fodmap": rng.choice([0, 0.5, 1, 1.5, 2], n, p=[0.3, 0.2, 0.25, 0.15, 0.1]),
        "fat": rng.choice([0, 0.5, 1, 1.5, 2], n, p=[0.2, 0.2, 0.3, 0.15, 0.15]),
        "spice": rng.choice([0, 1, 2, 3], n, p=[0.3, 0.35, 0.25, 0.1]),
        "lactose": rng.binomial(1, 0.3, n),
        "gluten": rng.binomial(1, 0.35, n),
        "fermented": rng.binomial(1, 0.35, n),
        "fibre_g": np.clip(rng.gamma(2.2, 3.2, n), 0, 40).round(1),
        "portion": rng.choice([1, 2, 3], n, p=[0.25, 0.5, 0.25]),
    })


def _sensitivity(rng, n):
    # How strongly each synthetic person reacts to each trigger (0 = not at all).
    return {
        "fodmap": rng.gamma(2, 0.5, n),
        "lactose": rng.binomial(1, 0.35, n) * rng.uniform(0.8, 2.0, n),
        "gluten": rng.binomial(1, 0.15, n) * rng.uniform(0.5, 1.5, n),
        "spice": rng.gamma(1.5, 0.4, n),
    }


def digestion(rng):
    df = _food_block(rng, N)
    df["meal_hour"] = rng.choice(np.arange(6, 24), N)
    df["sleep_hours"] = np.clip(rng.normal(6.8, 1.2, N), 3, 11).round(1)
    df["stress"] = np.clip(rng.normal(5, 2.2, N), 1, 10).round(0)
    df["prev_symptom_score"] = np.clip(rng.gamma(1.6, 1.6, N), 0, 10).round(1)
    s = _sensitivity(rng, N)
    latent = (
        0.9 * df.fodmap * s["fodmap"] + 0.6 * df.fat + 0.45 * df.spice * s["spice"] + 0.9 * df.lactose * s["lactose"]
        + 0.8 * df.gluten * s["gluten"] + 0.45 * (df.portion - 2) + 0.7 * (df.meal_hour >= 21)
        + 0.25 * np.clip(7 - df.sleep_hours, 0, None) + 0.18 * (df.stress - 5) + 0.28 * df.prev_symptom_score
        - 0.03 * np.clip(df.fibre_g - 12, 0, None) + rng.normal(0, 0.9, N)
    )
    lo, hi = np.quantile(latent, [0.5, 0.82])
    df["label"] = np.where(latent < lo, "settled", np.where(latent < hi, "mild-discomfort", "marked-discomfort"))
    return df


def food_reaction(rng):
    df = _food_block(rng, N)
    df["exposures"] = rng.poisson(6, N).clip(0, 60)
    s = _sensitivity(rng, N)
    # The true personal tendency drives both the past reaction rate and today's reaction.
    tendency = 1 / (1 + np.exp(-(0.8 * df.fodmap * s["fodmap"] + 0.9 * df.lactose * s["lactose"] + 0.7 * df.gluten * s["gluten"]
                                  + 0.4 * df.spice * s["spice"] + 0.4 * df.fat - 1.6)))
    seen = df.exposures > 0
    past = rng.binomial(df.exposures, tendency)
    df["prev_reaction_rate"] = np.where(seen, past / np.maximum(df.exposures, 1), 0).round(3)
    reliability = np.minimum(df.exposures / 8, 1)  # a rate from 2 meals means less than a rate from 20
    logit = (-1.9 + 1.2 * df.fodmap * s["fodmap"] + 0.9 * df.lactose * s["lactose"] + 0.8 * df.gluten * s["gluten"]
             + 0.5 * df.spice * s["spice"] + 0.45 * df.fat + 0.5 * (df.portion - 2) - 0.25 * df.fermented
             + 2.6 * reliability * (df.prev_reaction_rate - 0.3) + rng.normal(0, 0.6, N))
    df["label"] = np.where(rng.uniform(size=N) < 1 / (1 + np.exp(-logit)), "reaction", "no-reaction")
    return df


def bloating(rng):
    df = _food_block(rng, N)[["fodmap", "fibre_g", "fat", "fermented", "portion"]]
    df["eating_speed"] = rng.choice([1, 2, 3], N, p=[0.2, 0.55, 0.25])
    df["sleep_hours"] = np.clip(rng.normal(6.8, 1.2, N), 3, 11).round(1)
    df["stress"] = np.clip(rng.normal(5, 2.2, N), 1, 10).round(0)
    df["bloating_history_rate"] = np.clip(rng.beta(1.5, 4, N), 0, 1).round(3)
    df["meal_hour"] = rng.choice(np.arange(6, 24), N)
    s = _sensitivity(rng, N)
    logit = (-2.4 + 1.1 * df.fodmap * s["fodmap"] + 0.06 * np.clip(df.fibre_g - 8, 0, None) + 0.35 * df.fat
             + 0.55 * (df.eating_speed - 2) + 0.5 * (df.portion - 2) + 0.12 * (df.stress - 5)
             + 0.18 * np.clip(7 - df.sleep_hours, 0, None) + 2.8 * df.bloating_history_rate + 0.4 * (df.meal_hour >= 21)
             + rng.normal(0, 0.7, N))
    df["label"] = np.where(rng.uniform(size=N) < 1 / (1 + np.exp(-logit)), "bloating", "no-bloating")
    return df


GENERATORS = {"digestion": digestion, "food_reaction": food_reaction, "bloating": bloating}


def main():
    DATASETS_DIR.mkdir(parents=True, exist_ok=True)
    for i, (name, gen) in enumerate(GENERATORS.items()):
        df = gen(np.random.default_rng(SEED + i))
        path = DATASETS_DIR / f"{name}_synthetic.csv"
        df.to_csv(path, index=False)
        print(f"{name}: {len(df)} rows -> {path.name}  label counts: {df['label'].value_counts().to_dict()}")


if __name__ == "__main__":
    main()
