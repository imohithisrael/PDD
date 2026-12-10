# GutGenome final plan

AI digestive wellness platform for Indian diets. PPD final product.

## The idea in one paragraph

Most gut apps are built around Western food lists, and there is very little FODMAP data on Indian food. A 2023 Indian study (Abraham et al., JGH Open) found that food intolerance varies a lot between people, so a fixed "avoid this list" diet doesn't work well. GutGenome lets a user log Indian meals and daily habits like sleep, water and stool. It then finds personal triggers from that user's own records. Every result shows how it was worked out and how much data went into it.

## What we are building

### Core (from the master prompt)

1. Login, register, forgot and reset password, onboarding, profile
2. Meal tracker with an Indian food catalogue (south, north, millets, fermented, veg and non-veg) and nutrition estimates
3. Symptom tracker (bloating, gas, acidity, pain, constipation, diarrhoea, nausea, custom) with severity 1 to 10
4. Hydration, sleep, mood and stress trackers
5. Stool tracker with the 7-type Bristol chart
6. Gut health score from 0 to 100, using a fixed weighted formula with a version number
7. Food reaction simulator: pick foods and quantities, get a rule-based result and an ML result side by side
8. Bloating trigger detector from past meals and symptoms
9. Food intolerance view (lactose, gluten, spicy and other groups)
10. IBS pattern indicator with a risk timeline and data sufficiency
11. Gut-brain page with correlations, sample size and confidence interval
12. Probiotic and fermented food suggestions (curd, buttermilk, idli, kanji and others) matched to diet type
13. Nutrient estimates for protein, iron, fibre, calcium and vitamin C
14. Digital Gut Twin, a profile that updates from saved records
15. Dashboard with charts, filters and recent activity
16. PDF and CSV reports with report history
17. Dark and light mode, mobile layout

### Added after checking existing apps

These come from what Cara Care, Monash FODMAP, ZOE and Gutly already do, adapted for Indian food.

1. FODMAP traffic light (green, amber, red) on every catalogue food, labelled as an estimate
2. Reintroduction challenge: test one food over 3 days with reminders, then get a personal verdict
3. Personal food badges (safe, watch, trigger) worked out from the user's own records
4. Best days vs worst days comparison
5. Score for each meal and a weekly plant diversity counter
6. Daily meal plan suggester built from the catalogue, with low-FODMAP and diet-type filters
7. Water schedule and meal timing suggestions
8. Height, weight, BMI and activity level in the profile
9. Stool colour field and a simple cravings log
10. Daily report on top of weekly and monthly
11. Short guided breathing exercise on the gut-brain page
12. Model card page with dataset, metrics and limitations for each model
13. Tamil and Hindi names for catalogue foods

### Future scope (slide only, not built)

- Meal photo scanning
- Real microbiome sequencing data
- Smart toilet and wearable sync
- Supplement guidance with a dietitian in the loop

### Left out on purpose

Gut age, microbiome diversity score, nutrient absorption score, gut inflammation or infection detection, and claims like "stress raised acidity by 35%". The app has no lab or sequencing data, so it cannot measure any of these, and showing them would be made-up numbers. This is the answer if the panel asks why.

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React, Vite, TypeScript, Tailwind, Recharts, React Router, React Hook Form, Zod |
| Backend | Node.js, Express, TypeScript, MongoDB, Mongoose, JWT, bcrypt, Helmet, rate limiting |
| AI service | Python, Flask, scikit-learn, pandas, NumPy, joblib |
| Testing | Vitest, Supertest, Pytest, React Testing Library |
| Running it | Docker Compose, with local setup steps for Windows |

## Architecture

Frontend talks only to the Express API. Express reads and writes MongoDB and calls the Flask AI service. The AI service returns results, Express saves them as predictions, and the frontend shows them. The frontend never touches the database or the model files.

## AI and ML

| Model | Method | Output |
|---|---|---|
| Digestion pattern | Random Forest | Experimental symptom-pattern class |
| Food reaction | Logistic Regression | Reaction-pattern class |
| Bloating | Random Forest | Possible bloating pattern |
| Personal patterns | pandas and NumPy statistics | Food associations, correlations, IBS indicator |

Each trained model has a synthetic dataset (clearly labelled), feature definitions, a train/test split with a fixed seed, accuracy, precision, recall, F1, confusion matrix and ROC-AUC, a saved model file and a version.

Every AI response keeps these apart: rule-based result, ML result, statistical observation, data sufficiency, model confidence and a plain explanation. A rule layer runs next to each model, so the user can see which rules added points.

## Pages

Public: landing, features, how it works, about, FAQ, privacy, terms.

Auth: register, login, forgot password, reset password.

App: overview, analytics, meals, symptoms, stool, hydration, sleep and mood, gut-brain, food simulator, AI centre, reintroduction challenge, meal planner, probiotics, Indian food guide, nutrients, Digital Gut Twin, reports, model card, profile and settings.

## Build stages and status

| Stage | Work | Status |
|---|---|---|
| 1 | Project setup, database, folder structure | Done |
| 2 | Auth, sessions, profile, onboarding | Done |
| 3 | Tracker APIs with full CRUD and user isolation | Done |
| 4 | Gut score and meal score | Done |
| 5 | AI service: rules, statistics, IBS indicator, prediction API | Done, 22 tests passing |
| 6 | Synthetic datasets, training and evaluation | Done, all models beat both baselines |
| 7 | AI, dashboard, Digital Gut Twin and report APIs | Done |
| 8 | Added features from the app research | Done |
| 9 | Frontend, all pages | Done, 14 tests passing, builds cleanly |
| 10 | Demo data, Docker, docs | Done. Database test suite (46 tests) still needs one run on a machine with MongoDB. Docker Compose not yet started anywhere |

## Demo flow for the presentation

1. Register and finish onboarding
2. Log breakfast (idli and sambar), water, a bloating symptom, sleep and stress
3. Open the dashboard and see the gut score and its factor breakdown
4. Run the food simulator on curd rice and parotta, and compare the rule and ML results
5. Open the demo account with 90 days of synthetic data and show trigger foods, best vs worst days and the gut-brain correlations
6. Start a reintroduction challenge
7. Generate and download a PDF report
8. Show the model card, then log out and show the protected page is blocked

## Points to say in the viva

- The gut score formula is fixed and versioned, so the same inputs always give the same score.
- The ML models learned from a synthetic dataset. They show the pipeline works, not medical accuracy.
- Correlations come with sample size and a confidence interval, and the app says plainly that correlation is not cause.
- With too little data, the app says "not enough data" instead of guessing.
- Every query is filtered by the logged-in user, and tests check that one user cannot read another's records.

GutGenome is an educational and experimental wellness tracker. It does not diagnose, treat or prevent any medical condition.
