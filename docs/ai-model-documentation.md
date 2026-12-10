# AI, scoring and statistics

Everything in GutGenome that produces a number about the user falls into one of five groups. The API keeps them apart in every response.

| Group | Where it lives | Learned from data? |
|---|---|---|
| User-recorded information | MongoDB | No |
| Calculated wellness indicators (gut score, meal score, nutrients) | backend/src/services | No, fixed formulas |
| Rule-based insights | ai-service/app/prediction/rules.py, analysis/ibs.py, backend acidity rules | No, written rules |
| Machine learning predictions | ai-service/saved_models | Yes, from synthetic data |
| Statistics on the user's own records | ai-service/app/analysis/patterns.py | No, descriptive statistics |
| Lab microbiome data | not used | Future work |

## Gut score (v1.0)

Seven factors from the last 7 days, each turned into a value between 0 and 1, then weighted.

| Factor | Weight | How the 0 to 1 value is made |
|---|---|---|
| Sleep | 15 | 7 to 9 hours = 1, falling off linearly below 7 (0 at 4 h) and above 9; blended 70/30 with quality |
| Hydration | 15 | average ml on logged days divided by the user's own goal, capped at 1 |
| Meal quality | 20 | average meal quality from food tags (see meal score) |
| Dietary diversity | 10 | distinct foods divided by 12, capped at 1 |
| Symptom load | 25 | 1 minus (total severity / (days x 20)); only scored with 3 or more days of records |
| Stress | 10 | 1 minus (average stress - 1) / 9 |
| Recent history | 5 | symptom load over the 21 days before the window |

Score = 100 x (sum of value x weight over available factors) / (sum of available weights). A factor with no data is left out instead of counted as zero, so missing data neither helps nor hurts. No score is given unless at least three factors covering half the total weight are available.

Changing anything here means a new version string. Saved snapshots keep their version and inputs.

## Meal score (meal-1.0)

| Part | Points | Rule |
|---|---|---|
| Food quality | 40 | each food scores +1 if tagged vegetable, fruit, high-fibre, millet, whole-grain, fermented or legume, -1 if fried, high-fat or refined, 0 for both or neither; the average is mapped from -1..1 to 0..40 |
| Plant variety | 20 | distinct plant ingredients, 5 or more = full |
| Fibre | 20 | 8 g or more = full |
| Protein | 10 | 15 g or more = full |
| Portion | 10 | large portions get 5 |

FODMAP level is not part of the meal score, because whether FODMAPs matter is personal.

## Trained models

### Data

`training/generate_datasets.py` makes three synthetic datasets of 4000 rows each (seeds 42, 43, 44). Labels come from written formulas plus noise. Every synthetic person also gets a random personal sensitivity to FODMAPs, lactose, gluten and spice that the model never sees. Generating again with the same seed gives exactly the same files (tested).

### Features

| Feature | Range | Source in the app |
|---|---|---|
| fodmap, fat | 0 to 2 | 60% of the highest item plus 40% of the serving-weighted average |
| spice | 0 to 3 | highest item |
| lactose, gluten, fermented | 0 or 1 | any item tagged |
| fibre_g | 0 to 80 | catalogue fibre x servings |
| portion | 1 to 3 | total servings: up to 1.5 small, up to 3 medium, more large |
| meal_hour | 0 to 24 | chosen time |
| sleep_hours, stress | | last sleep record (36 h), last stress rating (24 h), else 7 h and 5 |
| prev_symptom_score | 0 to 10 | average severity of the last 7 days |
| prev_reaction_rate, exposures | | past meals with these foods, and the share followed by a symptom within 6 h |
| eating_speed | 1 to 3 | slow, normal, fast |
| bloating_history_rate | 0 to 1 | share of the last 14 days with bloating |

### Training and evaluation

`training/train_models.py`:

1. Stratified 80/20 split, seed 42. The test set is only used once, at the end.
2. 5-fold stratified cross-validation (macro F1) on the training part.
3. Fit. Scaling for logistic regression sits inside the pipeline, so it only learns from training data.
4. On the test set: accuracy, macro precision, recall and F1, per-class scores, confusion matrix, ROC-AUC (macro one-vs-rest for three classes).
5. Two baselines on the same test set: always predicting the most common class, and the rule layer alone.
6. Save the pipeline (joblib), metadata (json) and plots (confusion matrix, ROC).

### Results (test set, 800 rows each)

| Model | Algorithm | Accuracy | F1 macro | ROC-AUC | CV F1 | Rules F1 | Majority F1 |
|---|---|---|---|---|---|---|---|
| Digestion | Random Forest (300 trees, depth 10) | 0.578 | 0.543 | 0.756 | 0.503 | 0.441 | 0.222 |
| Food reaction | Logistic Regression | 0.746 | 0.746 | 0.803 | 0.717 | 0.688 | 0.335 |
| Bloating | Random Forest (300 trees, depth 8) | 0.649 | 0.647 | 0.713 | 0.633 | 0.448 | 0.350 |

A test checks that these saved numbers match a fresh evaluation of the saved model, so they cannot drift from the real files.

### Explanations

For each prediction the service swaps one feature at a time for its training median and measures how much the probability of the predicted class drops. Features with the biggest drop are shown as "what moved the model most". This is a simple occlusion method, easy to explain and model-agnostic.

### Confidence

Model confidence is the probability the model gives its chosen class. It says how strongly the model leans, not how likely the user is to have any condition. The app says this next to every model result.

## Statistics on the user's own records

### Food associations and badges

For each food: exposures (meals containing it), reactions (those followed by a matching symptom within 6 hours, or explicitly linked to the meal), reaction rate, the rate for all other meals (baseline), lift (rate / baseline) and the median delay.

| Strength | Rule |
|---|---|
| insufficient | fewer than 3 exposures |
| strong | 5+ exposures, 4+ reactions, rate 60%+, lift 1.5+ |
| moderate | 3+ reactions, rate 50%+, lift 1.3+ |
| weak | anything else |

Badges: strong or moderate = likely trigger. Safe needs 3+ exposures and a rate of 25% or less, no higher than baseline. The same is done for tag groups (lactose, gluten, spicy, fried, high-fat, legume, fermented, dairy).

### Correlations

Pearson r for pairs of daily values (stress, mood, sleep, sleep quality, water, meal score against symptom load; also sleep the night before against next-day symptoms). Only days where the user logged both values count. Below 10 paired days nothing is shown. The 95% interval uses the Fisher z transform. If the interval crosses zero or |r| < 0.2, the page says there is no clear link. Every interpretation ends by saying a correlation is not a cause.

### Best and worst days

Days with records are ranked by total symptom severity. The calmest quarter is compared with the most symptomatic quarter on sleep, stress, mood, water, meal score and foods eaten. Needs 8 days.

### IBS pattern indicator (ibs-indicator-1.0)

Points over a 3-day window: recent symptoms (up to 35), stress above 3 (up to 20), sleep under 7 h (up to 15), share of Bristol types 1, 2, 6, 7 (up to 15) and spicy, fried, fatty or legume meals (up to 15). Under 25 is low, 25 to 49 moderate, 50 or more elevated. The service also checks, using only the next day each time, whether the indicator ran higher before the user's own symptomatic days, and says so either way. Needs 7 days.

### Acidity rules (acidity-rules-1.0, in the API)

Spice, fat, caffeine, fried food, large portion, a meal at 9 pm or later, and days with acidity in the last 14. Under 3 low, 3 to 5 moderate, 6 or more elevated.

## Viva notes

### Why not train on real data?

No labelled dataset of Indian meals and digestive symptoms was available, and collecting one needs ethics approval. The synthetic data lets the full pipeline be built and tested honestly. The app says "synthetic" next to every model result.

### Why are the model scores only 0.54 to 0.75?

The labels depend on a hidden personal sensitivity, just like real people. A model that only sees the meal cannot know it. That limit is the reason the app also works out personal food badges from each user's own history.

### Why does the rule layer sometimes beat the model on one metric?

On the digestion model, the rules have slightly higher macro precision. The model card shows this rather than hiding it. Overall the model has higher recall, F1 and accuracy.

### Why did chapati get flagged in the demo account?

In the demo data, chapati is usually eaten with paneer dishes, which contain lactose. The association pointed at chapati, and the demo's reintroduction challenge on chapati came back "tolerated". The real pattern is in the lactose and dairy tag groups. This is a direct example of association versus cause.

### How do you stop one user seeing another's data?

Every query includes the signed-in user's id from the verified JWT. A userId in the request body is ignored. Tests try to read, edit, delete and list another user's records for every tracker and expect 404 or an empty list.

### What happens if the AI service is down?

AI endpoints return 503 and save nothing. The dashboard, trackers, gut score, nutrients and reports still work.
