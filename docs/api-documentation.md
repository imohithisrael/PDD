# API documentation

Base URL: `/api/v1`. JSON in and out. Protected routes need `Authorization: Bearer <accessToken>`.

## Response shape

```json
{ "success": true, "message": "Meal recorded", "data": { }, "meta": { "pagination": { "page": 1, "limit": 20, "total": 51, "pages": 3 } } }
```

```json
{ "success": false, "message": "Some fields are not valid", "error": { "code": "VALIDATION_ERROR", "details": { "severity": ["Number must be less than or equal to 10"] } } }
```

Error codes: `VALIDATION_ERROR` 400, `INVALID_ID` 400, `BAD_JSON` 400, `UNAUTHENTICATED` 401, `TOKEN_EXPIRED` 401, `SESSION_REVOKED` 401, `DEMO_EXPIRED` 401, `INVALID_CREDENTIALS` 401, `DEMO_LOCKED` 403, `NOT_FOUND` 404, `EMAIL_TAKEN` 409, `CHALLENGE_ACTIVE` 409, `CHALLENGE_CLOSED` 409, `PAYLOAD_TOO_LARGE` 413, `RATE_LIMITED` 429, `ACCOUNT_LOCKED` 429, `AI_UNAVAILABLE` 503, `DEMO_BUSY` 503, `INTERNAL_ERROR` 500.

## Auth

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | /auth/register | name, email, password | password: 8+ characters with a letter and a number. Sets the refresh cookie, returns accessToken and user |
| POST | /auth/login | email, password | same error for unknown email and wrong password. After 5 failures for one email it answers 429 `ACCOUNT_LOCKED` for 1 minute, doubling up to 15; unknown emails are treated the same way |
| POST | /auth/refresh | (cookie) | rotates the refresh token, returns a new accessToken |
| POST | /auth/logout | (cookie) | revokes the refresh token, clears the cookie |
| POST | /auth/logout-all | (signed in) | ends every session of the account: refresh tokens are revoked and access tokens issued so far get 401 `SESSION_REVOKED` |
| POST | /auth/demo | | "Try the demo". Makes a private account with 90 days of synthetic records, signs it in and returns accessToken and user (`isDemo`, `demoKind: "sandbox"`, `demoExpiresAt`). 503 `DEMO_BUSY` when `DEMO_SANDBOX_MAX` sandboxes are active, 404 when `DEMO_SANDBOX=off` |
| POST | /auth/forgot-password | email | same answer whether or not the email exists. Emails the link when `SMTP_URL` is set; demo accounts never get a link |
| POST | /auth/reset-password | token, password | token works once, for 30 minutes; revokes all sessions |
| GET | /auth/me | | user and preferences |

Register, sign-in, forgot and reset share a limit of 30 requests per 15 minutes per IP (`AUTH_RATE_LIMIT`). The demo is limited to 5 new sandboxes per IP per hour (`DEMO_RATE_LIMIT`) and the contact form to 5 messages per IP per hour. These counters are kept in MongoDB, so they survive restarts.

Every signed-in request also checks the account itself (cached for 30 seconds per user): a deleted account, an ended demo or a session ended by "sign out everywhere" gets 401 straight away.

## Users

| Method | Path | Body |
|---|---|---|
| GET | /users/profile | |
| PUT | /users/profile | any of name, age, body {heightCm, weightKg, activityLevel}, preferences {...}, dietaryProfile {...}, settings {onboardingComplete}. Nested fields update without wiping their siblings; `null` removes a field |
| PUT | /users/preferences | theme, units, notificationPreferences, dashboardPreferences |
| DELETE | /users/account | password. Deletes the user and every record they own. A demo sandbox needs no password; the shared demo login answers 403 `DEMO_LOCKED` |

## Trackers

The same five routes exist for `/meals`, `/symptoms`, `/hydration`, `/wellness/sleep`, `/wellness/mood`, `/stool` and `/cravings`:

| Method | Path | Notes |
|---|---|---|
| GET | /{tracker} | `page`, `limit` (max 100), `sort` (asc, desc), `from`, `to`, plus `q` (meals: food name, symptoms: type) and filters (`mealCategory`, `symptomType`, `bristolType`, `colour`, `craving`, `trigger`) |
| POST | /{tracker} | create |
| GET | /{tracker}/:id | |
| PUT | /{tracker}/:id | partial update |
| DELETE | /{tracker}/:id | |

Example, `POST /meals`:

```json
{
  "mealCategory": "breakfast",
  "mealTime": "2026-12-09T02:40:00.000Z",
  "portionSize": "medium",
  "eatingSpeed": "normal",
  "foodItems": [{ "foodId": "idli", "quantity": 2 }, { "foodId": "sambar", "quantity": 1 }, { "name": "Podi", "quantity": 1 }]
}
```

The API fills in names, tags, plants, FODMAP and nutrition from the catalogue, sums nutrition and works out the meal score. The day's gut score is recalculated just after the answer is sent (once per burst of edits), so saving stays fast.

Other body fields: symptoms `{ symptomType, severity 1-10, date, durationMinutes?, associatedMealId?, notes? }`; hydration `{ quantity, unit ml|l, recordedAt }` (1 ml to 5 litres per entry); sleep `{ sleepDuration 0-24, sleepQuality 1-5, recordedAt }`; mood `{ mood 1-5, stressLevel 1-10, recordedAt }`; stool `{ bristolType 1-7, frequency?, colour?, recordedAt }`; cravings `{ craving, intensity 1-5, trigger?, gaveIn?, recordedAt }`. Dates more than a day in the future are rejected.

## Foods

`GET /foods?q=&region=&diet=&category=&tag=&fodmap=green|amber|red&limit=` and `GET /foods/:id`. The catalogue (376 items) lives in `backend/data/foods.csv` and is checked row by row when the server starts. Search is ranked: exact names and aliases first (curd also answers to dahi, thayir and yogurt), then names that start with the text, then partial matches. It works in English, Tamil and Hindi, ignores case, hyphens and extra spaces, and treats the text literally.

`GET /foods/categories` lists the food types and the groups the food guide uses.

### Saved foods

`GET|POST /my-foods`, `GET|PUT|DELETE /my-foods/:id`. Body: name, category, diet, serving, servingG, nutrition (per serving), fodmap 0-2, fat 0-2, spice 0-3, tags, plants. Names are unique per user (409 otherwise). `GET /my-foods/as-catalogue` returns them in the catalogue's shape with ids like `my-<id>`, which meals and the simulator accept. Another user's saved food id answers 400.

## Gut score

`POST /gut-score/calculate`, `GET /gut-score/latest`, `GET /gut-score/history?limit=60`.

## AI

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /ai/food-reaction | foods [{foodId, servings}], mealHour 0-23, eatingSpeed, save | reaction, bloating and digestion results (each with ruleBased, mlModel, dataSufficiency, explanation, limitations), acidity rules, assumptions, predictionId |
| POST | /ai/digestion-analysis | mealId? (default latest) | digestion result for that meal |
| POST | /ai/bloating-analysis | windowHours? | bloating food associations and habit comparisons |
| POST | /ai/ibs-risk-explorer | | indicator timeline, latest factors, historical comparison |
| POST | /ai/personalised-insights | windowHours? | food associations and correlations; saves the strongest as insights |
| GET | /ai/best-worst-days?days=60 | | best and worst quarter of days compared |
| GET | /ai/food-badges | | badge per food id |
| GET | /ai/insights | | saved insights |
| GET | /ai/predictions/history?page&limit&type | | saved analyses |
| GET, DELETE | /ai/predictions/:id | | |
| GET | /ai/model-card | | model metadata and formula descriptions |

## Dashboard

`GET /dashboard/overview?days=7`, `GET /dashboard/analytics?days=30`, `GET /dashboard/recent-activity`, `GET /dashboard/digital-gut-twin`.

`GET /dashboard/logging-calendar?days=182` returns one cell per day (records saved, kinds of record, worst symptom), the number of active days and the current streak.

## Wellness

| Method | Path | Notes |
|---|---|---|
| GET | /nutrients?days=7 | daily averages against reference values, food group diversity |
| GET | /recommendations/probiotic | suggestions with reasons, and foods left out with reasons |
| GET | /meal-plan?lowFodmap&excludeTriggers&variant&date | reproducible one-day plan |
| GET | /water-schedule | goal, today's total, 8 time slots |
| GET | /cravings-summary?days=30 | counts by type, trigger and hour |
| GET | /body | BMI and suggested water goal |
| GET, POST | /challenges | list, start (foodId); one active at a time |
| GET, DELETE | /challenges/:id | |
| POST | /challenges/:id/days | day, eatenAt, symptomScore 0-10, notes; days in order |
| POST | /challenges/:id/stop | |

## Reports

| Method | Path | Notes |
|---|---|---|
| POST | /reports/generate | reportType, format pdf|csv, from?, to? (max one year) |
| GET | /reports | |
| GET | /reports/:id/preview | summary numbers |
| GET | /reports/:id/download | the file, rebuilt from records |
| DELETE | /reports/:id | |

## Contact

`POST /contact` with name, email, message (at most two links). A hidden `website` field catches simple bots: when it is filled, the answer is the usual 201 but nothing is stored. Limited to 5 messages per IP per hour.

## Import and export

- `GET /data/import/kinds` lists the four CSV formats: water (`date,amount_ml`), sleep (`date,hours,quality`), mood (`date,mood,stress`), symptoms (`date,symptom,severity`).
- `GET /data/import/template/:kind` downloads a sample file.
- `POST /data/import/:kind` takes one `.csv` file in a multipart field called `file` (256 KB, 1000 rows at most). The whole file is checked first; if any row is wrong the answer is 400 with up to 25 `{ line, message }` details and nothing is saved. Dates may not be in the future or before 2000.
- `GET /data/export/all` downloads every record of the signed-in user as one JSON file.

## AI service (internal)

Called only by the API, with `X-Service-Key` when `AI_SERVICE_KEY` is set: `GET /health`, `GET /models`, `POST /predict/{digestion|food-reaction|bloating}` with `{ features, context }`, `POST /analyze/{patterns|bloating-triggers|ibs-risk|best-worst-days}` with lists of meals, symptoms, sleep, mood, stool and water.
