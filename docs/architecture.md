# Architecture

GutGenome runs as three services plus MongoDB.

```
+-------------------+        +----------------------+        +-------------------+
|  React frontend   |  JSON  |  Express API         |  JSON  |  Flask AI service |
|  (Vite, nginx)    +------->+  auth, records,      +------->+  rules, models,   |
|                   |  /api  |  scores, reports     |  key   |  statistics       |
+-------------------+        +----------+-----------+        +-------------------+
                                        |
                                        | Mongoose
                                        v
                                  +-----------+
                                  |  MongoDB  |
                                  +-----------+
```

## Who does what

| Service | Owns | Never does |
|---|---|---|
| Frontend | Pages, forms, charts, theme, client-side validation | Talk to MongoDB, load model files, hold the refresh token |
| API | Accounts and sessions, every database read and write, gut score, meal score, nutrients, meal plans, reports, access control | Train models |
| AI service | Feature checks, rule layers, trained models, statistics on summaries it is sent | Store anything, read the database |

## Request flow: the food reaction simulator

1. The user picks foods and a time. The frontend posts `{ foods, mealHour, eatingSpeed }` to `/api/v1/ai/food-reaction`.
2. The API checks the access token and validates the body with Zod.
3. It looks each food up in the catalogue and builds meal features (FODMAP, fat, spice, lactose, gluten, fermented, fibre, portion).
4. It reads the user's own records for context: last night's sleep, today's stress, recent symptoms, past exposures to these foods and how many were followed by symptoms. Anything missing gets a neutral default, and the default is listed as an assumption.
5. It calls three AI service endpoints in parallel with the same features, and works out the acidity rules itself.
6. It saves the whole result as a `predictions` document and returns it.
7. The frontend shows each model and rule result separately, with assumptions, data sufficiency and limitations.

## Sessions

- Access token: a JWT signed with `JWT_ACCESS_SECRET`, valid for 15 minutes, kept in memory in the browser and sent in the `Authorization` header.
- Refresh token: 48 random bytes in an HttpOnly cookie limited to `/api/v1/auth`. Only its SHA-256 hash is stored.
- Each refresh rotates the token. If a used token is presented again, every session for that user is revoked (reuse detection).
- Logout and password reset revoke refresh tokens.

## Keeping data separate

Every private collection has a `userId` field. The shared CRUD factory (`backend/src/utils/crud.ts`) adds `userId: req.userId` to every find, update and delete, and ignores any `userId` sent in a request body. Tests in `backend/tests/db/tracking.test.ts` check read, update, delete and list across two accounts for every tracker.

## Keeping results honest

- The gut score formula has a version (`v1.0`). Snapshots store the version and the inputs, so a later formula change never rewrites history.
- Every AI response separates rule result, model result, statistics, data sufficiency and confidence.
- Statistics refuse to run on too little data (food patterns below 3 exposures, correlations below 10 paired days, the IBS indicator below 7 days of records).
- Days with no records are never counted as symptom-free days.

## Failure handling

- If the AI service is down, AI endpoints return `503 AI_UNAVAILABLE` and save nothing. Pages that only partly depend on it (Digital Gut Twin, probiotic foods, meal planner, reports) still work and say which part is missing.
- If model files are missing, the AI service still returns the rule-based result and marks the model result as unavailable.
- The error middleware returns the standard error shape and never sends stack traces.
