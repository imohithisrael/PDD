# GutGenome

AI digestive and microbiome intelligence platform, built around Indian food.

GutGenome is a full-stack web and phone app where a user logs meals, symptoms, water, sleep, mood, stool and cravings. It works out a gut score, finds which foods and habits line up with that person's bad days, and explains every result: where it came from, how much data it used, and what it cannot tell you. It is an undergraduate bioinformatics project (PPD final product) at SIMATS Engineering.

> GutGenome is an educational and experimental digestive wellness tracking platform. Its calculations, recommendations and predictions are not clinically validated and must not be used to diagnose, treat or prevent medical conditions. Consult a qualified healthcare professional for medical advice.

## Contents

1. [Introduction](#1-introduction)
2. [Problem statement](#2-problem-statement)
3. [Objectives](#3-objectives)
4. [Main features](#4-main-features)
5. [Technology stack](#5-technology-stack)
6. [System architecture](#6-system-architecture)
7. [Folder structure](#7-folder-structure)
8. [Database design](#8-database-design)
9. [API documentation](#9-api-documentation)
10. [AI and ML architecture](#10-ai-and-ml-architecture)
11. [Installation](#11-installation)
12. [Environment setup](#12-environment-setup)
13. [Running the frontend](#13-running-the-frontend)
14. [Running the backend](#14-running-the-backend)
15. [Running the AI service](#15-running-the-ai-service)
16. [Running MongoDB](#16-running-mongodb)
17. [Docker](#17-docker)
18. [Phone app (React Native and Expo)](#18-phone-app-react-native-and-expo)
19. [Running everything from VS Code](#19-running-everything-from-vs-code)
20. [Testing](#20-testing)
21. [Deployment and CI/CD](#21-deployment-and-cicd)
22. [Known limitations](#22-known-limitations)
23. [Future enhancements](#23-future-enhancements)
24. [Explaining the AI features in a viva](#24-explaining-the-ai-features-in-a-viva)

## 1. Introduction

Most digestion apps are built around Western food lists. GutGenome starts from Indian meals: idli, dosa, sambar, curd rice, chapati, rajma, millets, fermented drinks. It has a catalogue of 376 foods and drinks (meals from every region, snacks, street food, sweets, fruit, dairy, tea and coffee, juices, soft drinks and alcohol) with Tamil and Hindi names, search aliases, serving sizes, estimated nutrition and an estimated FODMAP level. Anything missing can be saved as your own food.

The app does not measure gut bacteria. It only works with what the user records. Everything that looks like "AI" is one of three things, and every result says which:

- written rules with points you can read,
- trained scikit-learn models (on a labelled synthetic dataset),
- statistics on the user's own records.

## 2. Problem statement

Digestive complaints like bloating and acidity are common, and people usually guess at the cause. Two things make this harder in India. First, very few Indian dishes have lab-tested FODMAP data, and Rajole and colleagues (2022) found most traditional Indian regional recipes they analysed were high in FODMAPs. Second, a 2023 survey of 604 people in India (Abraham et al., JGH Open) found that food intolerances varied widely between people and argued for individual diets instead of one fixed list.

So the useful question is "what does this person react to", and that needs the person's own records, analysed carefully and explained honestly.

## 3. Objectives

- Build a complete three-service web app (React, Express with MongoDB, Flask with scikit-learn).
- Let users record digestive health data quickly, with full edit and delete.
- Calculate a transparent, versioned gut score from those records.
- Find personal food associations and gut-brain correlations, with data sufficiency labels.
- Train, evaluate and serve three ML models, and report their results against simple baselines.
- Keep every user's data private to them, and test that it is.
- Avoid claims the data cannot support.

## 4. Main features

Tracking
- Meal tracker with ranked search in English, Tamil or Hindi (aliases such as dahi, thayir, chai, coke), keyboard selection, servings or grams, portion, eating speed and one-click "log again"
- My foods: save family recipes and packaged items with their own nutrition, then use them like catalogue foods
- Symptom tracker (bloating, gas, acidity, discomfort, constipation, diarrhoea, nausea or custom) with severity 1 to 10 and an optional link to a meal
- Stool tracker with the seven Bristol types, drawings, colour and frequency
- Water tracker with a personal goal, quick-add buttons and a daily schedule
- Sleep, mood and stress logs
- Craving log with a summary of types, triggers and time of day

Understanding
- Gut score from 0 to 100 (seven weighted factors, versioned, deterministic)
- Meal score for every meal and a weekly plant diversity counter
- Food reaction simulator that runs three models plus acidity rules on a meal before you eat it
- AI centre: digestion analysis, bloating triggers, IBS pattern explorer, prediction history
- Personal food badges (safe, watch, likely trigger) shown wherever a food appears
- Gut-brain correlations with sample size and 95% confidence range, plus a breathing exercise
- Best days versus worst days comparison
- Digital Gut Twin: frequent foods, food responses, symptom pattern, meal timing, stool pattern, recent changes, data completeness
- Nutrient estimates against ICMR-NIN 2020 and WHO reference values, and food group diversity

Planning
- Meal planner that respects diet type (including Jain), can leave out personal triggers, and has a low-FODMAP mode
- Three-day reintroduction challenge with a personal verdict
- Probiotic and fermented food suggestions with reasons, filtered by diet and personal reactions
- Food guide with a picture for every one of the 376 foods, card and table views, type, region, diet and FODMAP filters, paging, and a side-by-side comparison of up to three foods

Records
- Nine report types (daily, weekly, monthly, meal history, symptom history, water and sleep, gut score, personal patterns, doctor summary) as PDF or CSV
- Model card page with dataset, test metrics, baselines, confusion matrices and feature importance
- Profile, BMI with WHO and Asian cut-offs, preferences, dark mode, account deletion
- CSV import of older water, sleep, mood and symptom records (checked row by row, all or nothing) and a one-file JSON export of everything
- Logging calendar with a streak on the overview, and an offline notice that holds saves until the connection returns

Use anywhere
- Works in any browser on phones and laptops, and installs as an app (its own icon, full-screen window, opens without a connection after the first visit) from Chrome, Edge or Safari's "Add to Home Screen"

Demo and security
- "Try the demo" on the home and sign-in pages: a private copy of 90 days of synthetic records for each visitor, with no sign-up, deleted after a day
- A shared demo login for the presenter that rebuilds itself once a day, so its dates always end today
- Sign out everywhere, a per-email lock after repeated failed sign-ins, password reset links by email when a mail server is set, and a spam guard on the contact form

## 5. Technology stack

| Part | Tools |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, Framer Motion, Recharts, Axios, React Router, React Hook Form, Zod, Lucide, TanStack Query |
| Backend | Node.js 22, Express 4, TypeScript, MongoDB, Mongoose 8, JWT, bcrypt, Zod, Helmet, express-rate-limit, PDFKit |
| AI service | Python 3.12, Flask, scikit-learn, NumPy, pandas, joblib, Matplotlib |
| Phone app | React Native 0.88, Expo SDK 58, Expo Router, TypeScript, TanStack Query, Axios, react-native-svg |
| Testing | Vitest, Supertest, React Testing Library, Pytest |
| Deployment | Docker, Docker Compose, nginx |

Two additions to the original plan, with reasons:
- TanStack Query handles caching and refetching. When a meal is saved, everything calculated from records is refetched, so the dashboard updates without a reload. The plan asks for exactly this.
- PDFKit builds the PDF reports on the server from saved records.

## 6. System architecture

```
Browser (React)
   |  HTTPS, JSON, access token in the Authorization header,
   |  refresh token in an HttpOnly cookie
   v
Express API  ---- Mongoose ---->  MongoDB
   |
   |  HTTP + X-Service-Key, plain JSON summaries of records
   v
Flask AI service  (rules, trained models, statistics; no database access)
```

The frontend never talks to MongoDB or the model files. The AI service never touches the database: the API sends it a summary of the user's records (local calendar day, food tags, severities), and saves what comes back as a prediction record. More detail is in [docs/architecture.md](docs/architecture.md).

## 7. Folder structure

```
gutgenome/
  frontend/              React app
    public/food-art/     one SVG picture per food (made by scripts/food-art from the catalogue)
    scripts/food-art/    the drawing kit and the build script for those pictures
    src/
      components/        common, layout, charts, forms, dashboard
      context/           auth, theme, toasts
      features/          shared tracker table, record forms, AI result views
      hooks/             data hooks (catalogue, badges, refresh after change)
      pages/             public, auth, dashboard (20 app pages)
      routes/            router and route guards
      services/          API client with silent token refresh
      test/              frontend tests
  backend/               Express API
    src/
      config/            environment and database
      data/              catalogue loader (the foods themselves are in backend/data/foods.csv)
      middleware/        auth, validation, errors
      models/            Mongoose schemas
      routes/            auth, users, tracking, gut score, ai, dashboard, wellness, reports, contact
      services/          gut score, meal score, reports, planner, AI client, demo accounts, session checks
      seed/              command-line builder for the shared demo login
      utils/             CRUD factory, dates, HTTP helpers
      validators/        Zod schemas
    tests/unit/          tests that need no database
    tests/db/            tests against a real MongoDB
  ai-service/            Flask service
    app/                 routes, features, rules, prediction, statistics
    training/            dataset generator and training script
    datasets/            synthetic CSV datasets
    saved_models/        trained models, metadata, evaluation plots
    tests/               pytest suite
  mobile/                React Native (Expo) phone app, every screen of the website built natively
    app/                 screens, one file per route (Expo Router)
    src/                 API client, sign-in, theme, shared components, forms, charts
    assets/food-art/     the same food pictures as PNG files
  automation/            live Selenium E2E suite (486 cases), page objects, report generator
  security/              API security, functional and load tests, findings, report builder
  database/              seed and documentation notes
  docs/                  architecture, schema, API, models, testing, deployment
  scripts/               one-step Docker setup for Windows
  .vscode/               tasks for starting each part from VS Code
  .github/workflows/     deploy-and-test.yml (Pages + live E2E), security-review.yml, mobile.yml (phone app)
  docker-compose.yml
  render.yaml            Render blueprint for the API and the AI service
  .env.example
```

Third-party licences, including the Fluent Emoji artwork used in some of the food pictures, are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## 8. Database design

MongoDB with Mongoose. Every private collection has a `userId` reference and an index on `userId` plus its date field. Every query in the API filters by the signed-in user's id.

| Collection | Holds |
|---|---|
| users | name, email, password hash (never returned), age, body, preferences, dietary profile, settings, demo flag |
| meals | food items (catalogue id, name, quantity, unit, servings, tags, plants, FODMAP, fat, spice, nutrition), category, portion, time, speed, nutrition totals, meal score, notes |
| symptoms | type, severity, date, duration, linked meal, notes |
| hydrationlogs | quantity, unit, quantity in ml, time |
| sleeplogs | hours, quality, bedtime, wake time, day |
| moodlogs | mood, stress, notes, time |
| stoollogs | Bristol type, frequency, colour, notes, time |
| cravinglogs | craving, intensity, trigger, whether eaten, time |
| gutscores | score, category, factor scores, inputs, recommendations, version, window, coverage, date, day (one snapshot per day per version) |
| predictions | type, input snapshot, output, contributing factors, model version, method, time |
| userinsights | type, description, evidence, observation period |
| reports | type, format, date range, metadata (files are rebuilt on download) |
| userpreferences | theme, units, notification and dashboard preferences |
| challenges | reintroduction challenge days, verdict |
| refreshtokens, passwordresets | SHA-256 hashes only, expiry, revoked or used time |
| contactmessages | messages from the contact page |

Full field lists are in [docs/database-schema.md](docs/database-schema.md).

## 9. API documentation

Base URL `/api/v1`. Every response has the same shape:

```json
{ "success": true, "message": "Meal recorded", "data": {} }
{ "success": false, "message": "Some fields are not valid", "error": { "code": "VALIDATION_ERROR", "details": {} } }
```

Main groups (all except auth and contact need a signed-in user):

| Group | Endpoints |
|---|---|
| Auth | POST register, login, logout, refresh, forgot-password, reset-password; GET me |
| Users | GET/PUT profile, PUT preferences, DELETE account |
| Trackers | CRUD on /meals, /symptoms, /hydration, /wellness/sleep, /wellness/mood, /stool, /cravings, with paging, date filters, search and sorting |
| Foods | GET /foods (search, region, diet, tag, FODMAP light), GET /foods/:id |
| Gut score | POST /gut-score/calculate, GET /gut-score/latest, GET /gut-score/history |
| AI | POST /ai/food-reaction, digestion-analysis, bloating-analysis, ibs-risk-explorer, personalised-insights; GET best-worst-days, food-badges, insights, predictions/history, predictions/:id, model-card; DELETE predictions/:id |
| Dashboard | GET /dashboard/overview, analytics, recent-activity, digital-gut-twin |
| Wellness | GET /nutrients, /recommendations/probiotic, /meal-plan, /water-schedule, /cravings-summary, /body; challenges CRUD and day logging |
| Reports | POST /reports/generate, GET /reports, GET /reports/:id/preview, GET /reports/:id/download, DELETE /reports/:id |

Every endpoint with request and response examples is in [docs/api-documentation.md](docs/api-documentation.md).

## 10. AI and ML architecture

| Model | Algorithm | Output | Test F1 (macro) | Rules-only F1 | ROC-AUC |
|---|---|---|---|---|---|
| Digestive symptom pattern | Random Forest | settled, mild discomfort, marked discomfort | 0.543 | 0.441 | 0.756 |
| Food reaction | Logistic Regression | no reaction, reaction | 0.746 | 0.688 | 0.803 |
| Bloating pattern | Random Forest | no bloating, bloating | 0.647 | 0.448 | 0.713 |
| Personal patterns | pandas and NumPy statistics | food associations, correlations, best and worst days | | | |

Each trained model has a synthetic dataset of 4000 rows, a stratified 80/20 split with seed 42, 5-fold cross-validation on the training part, a saved pipeline, a JSON metadata file and confusion matrix and ROC plots. Every API answer keeps the rule result, the model result, statistics, data sufficiency, model confidence and a plain explanation in separate fields.

The models beat both baselines (always guessing the most common class, and the rule layer alone), but the scores are moderate on purpose. Each synthetic person has a hidden personal sensitivity the models cannot see. That is also how real people work, and it is why the app builds personal food badges from each user's own records.

Details: [docs/ai-model-documentation.md](docs/ai-model-documentation.md).

## 11. Installation

You need Node.js 20 or newer, Python 3.10 or newer, MongoDB 7 (local or Atlas) and Git. Docker is optional.

```powershell
git clone <your-repo-url> gutgenome
cd gutgenome
cd backend;    npm install; cd ..
cd frontend;   npm install; cd ..
cd ai-service; python -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements.txt; cd ..
```

On macOS or Linux, activate the virtual environment with `source .venv/bin/activate`.

## 12. Environment setup

Copy the template and fill in real values. Never commit the real file.

```powershell
Copy-Item .env.example backend\.env
```

Set at least `JWT_ACCESS_SECRET` (a long random string). This makes one:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

If you set `AI_SERVICE_KEY` for the backend, set the same value for the AI service (see step 15).

## 13. Running the frontend

```powershell
cd frontend
npm run dev
```

Open http://localhost:5173. In development, Vite forwards `/api` to the backend on port 5000.

## 14. Running the backend

```powershell
cd backend
npm run dev
```

The API listens on http://localhost:5000. `GET /health` reports whether the database is connected.

### Demo accounts

There are two kinds, both filled with 90 days of synthetic records that are labelled as such on every page and report.

- The "Try the demo" button needs no setup. Each visitor gets a private copy that signs in straight away and is deleted, with all its records, after 24 hours (or sooner with "End the demo now" in Settings).
- The shared presenter login is `DEMO_EMAIL` with the password in `DEMO_PASSWORD`. Set `DEMO_AUTO_SEED=true` and the API builds it on start-up and rebuilds it once a day when nobody is signed in to it. It cannot be deleted and cannot ask for a password reset.

To build the shared login by hand instead:

```powershell
cd backend
$env:DEMO_PASSWORD="ChooseAPassword123"; npm run seed:demo
```

Run it again any time to reset it. It never touches real accounts.

## 15. Running the AI service

```powershell
cd ai-service
.\.venv\Scripts\Activate.ps1
$env:AI_SERVICE_KEY="same-value-as-backend"   # skip if the backend has no key set
python app.py
```

It listens on http://localhost:8000. The trained models are already in `saved_models/`. To regenerate the data and retrain:

```powershell
python -m training.generate_datasets
python -m training.train_models
```

## 16. Running MongoDB

Any of these works:

- Install MongoDB Community Server and start the "MongoDB" Windows service. The default `MONGO_URI` (`mongodb://127.0.0.1:27017/gutgenome`) then works as it is.
- Use a free MongoDB Atlas cluster and put its connection string in `MONGO_URI`.
- Run only the database in Docker: `docker run -d --name gutgenome-mongo -p 27017:27017 -v gutgenome-data:/data/db mongo:7`

## 17. Docker

The quickest way to run everything on Windows. Start Docker Desktop, then in the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\docker-setup.ps1
```

The script creates `.env` with new random secrets (including a demo password), builds and starts all four containers, waits until they are healthy, prints the demo login and opens http://localhost:8080.

To do the same by hand:

```powershell
Copy-Item .env.example .env      # then set JWT_ACCESS_SECRET, AI_SERVICE_KEY, MONGO_ROOT_PASSWORD, CLIENT_ORIGIN=http://localhost:8080, COOKIE_SECURE=false
docker compose up --build
```

Open http://localhost:8080. Compose starts MongoDB (password protected, not published to the host, with a persistent volume), the AI service, the API and nginx serving the web app, each with a health check and a restart policy. The API waits for a healthy database and AI service before starting.

With `DEMO_AUTO_SEED=true` and a `DEMO_PASSWORD` in `.env` (the setup script adds both), the API builds the demo login by itself. To rebuild it by hand inside Docker (the container runs in production mode, so the seeder needs an explicit go-ahead):

```powershell
docker compose exec -e DEMO_PASSWORD=ChooseAPassword123 -e ALLOW_DEMO_SEED=yes backend node dist/src/seed/seedDemo.js
```

The web container now runs nginx as a normal user on port 8080 inside the container as well, so an older `.env` or compose override that maps `8080:80` needs changing to `8080:8080`.

Production notes (https, secrets, backups) are in [docs/deployment.md](docs/deployment.md).

## 18. Phone app (React Native and Expo)

The `mobile/` folder is the same app for Android and iPhone, written in React Native with Expo. Every page of the website has a native screen: logging, the dashboard, insights, the simulator, AI predictions, reports and settings. It talks to the same API, so an account works on both, and the demo button works here too.

You only need the Expo Go app on the phone (free on the Play Store and App Store). There is no APK to install.

### Open it from a QR code on your laptop

```powershell
cd mobile
npm install
npx expo start
```

A QR code appears in the terminal. On Android, scan it inside Expo Go. On iPhone, scan it with the Camera app. The phone and the laptop need to be on the same Wi-Fi. If they are not (college Wi-Fi often blocks this), use `npx expo start --tunnel` instead.

By default the app uses the live API at `https://api.gutgenome.in`. To point it at an API running on your laptop, start it with `$env:EXPO_PUBLIC_API_URL="http://<laptop IP>:5000/api/v1"; npx expo start`.

### Open it any time, with the laptop off

The `Phone app` workflow publishes the app to Expo's servers on every push to `main` and puts a QR code in the run's summary page. That QR code keeps working whether or not the laptop is on. It needs a free Expo account once:

1. Sign up at expo.dev, then go to Account settings > Access tokens > Create token.
2. In GitHub: Settings > Secrets and variables > Actions > New repository secret. Name it `EXPO_TOKEN` and paste the token.
3. Push to `main` (or run the `Phone app` workflow by hand from the Actions tab). Open the run and scan the QR code in its summary.

Without the secret, the workflow still type-checks the app and builds the Android and iPhone bundles. It just skips publishing.

The Expo Go version on the phone has to support SDK 58. If Expo Go says the project is incompatible, update Expo Go from the store.

## 19. Running everything from VS Code

Open the project folder in VS Code and accept the recommended extensions when it asks. Then use Terminal > Run Task:

| Task | What it does |
|---|---|
| 1. Install everything (first time) | Installs packages for the API, website, phone app and AI service |
| 2. Website + API + AI + database (Docker) | Starts the full stack on http://localhost:8080 |
| 3. Phone app: show QR code (same Wi-Fi) | Runs `npx expo start` and shows the QR code |
| 4. Phone app: show QR code (any network, tunnel) | Same, through a tunnel |
| Dev: everything without Docker | Starts the API, the website and the AI service side by side (MongoDB must already be running) |
| Test: all unit tests | Website, API and AI service tests |
| Check: phone app types | TypeScript check for the phone app |

## 20. Testing

```powershell
cd backend;    npm run test:unit      # 28 tests, no database needed
cd backend;    npm run test:db        # 77 tests, needs MongoDB at 127.0.0.1:27017
cd frontend;   npm test               # 20 tests
cd ai-service; python -m pytest       # 25 tests
```

The database tests use their own throwaway databases (`gutgenome_test_*`) and drop them afterwards. Point them at another server with `TEST_MONGO_BASE`. They include the full 19-step user journey from the project plan, user isolation checks on every collection, saved foods, CSV import and export, the demo accounts, sign-out everywhere, the sign-in lock and the shared rate-limit store.

Two larger suites run against deployed copies of the app:

- Live E2E (Selenium), 486 cases in [automation/](automation/README.md): authentication, authorization, navigation, UI, forms, CRUD, input validation, error handling, sessions, file upload, accessibility, responsive layouts, page speed, regression, the demo, the food pictures and the installable app. Reports come out as Excel, HTML, JSON and Markdown in `Test Results/`.
- API security review, 589 cases in [security/](security/README.md): authentication, authorization on every route, input validation, injection, cryptography and data handling checks in the code, business rules, configuration, a functional test per route, response times, dynamic checks and a re-test of every fixed finding, plus k6 load tests. Reports come out in `Vulnerability Test Results/`.

See [docs/testing-report.md](docs/testing-report.md) for what was run and the results.

## 21. Deployment and CI/CD

The web app is a static site, so it goes on **GitHub Pages**. The API and the AI service go on **Render** (free tier) with **MongoDB Atlas** (free M0 cluster).

1. Create the Atlas cluster and copy its connection string.
2. In Render choose New > Blueprint and pick this repository. `render.yaml` creates `gutgenome-api` and `gutgenome-ai`. Fill in `MONGO_URI`, `CLIENT_ORIGIN` (`https://<your-user>.github.io`), `AI_SERVICE_URL` (the AI service's address), `APP_URL` (the full web app address) and `DEMO_PASSWORD` (the presenter's demo password). `SMTP_URL` is optional and turns on password reset emails.
3. In GitHub: Settings > Pages > Source: GitHub Actions; Settings > Actions > General > Workflow permissions: Read and write; Settings > Secrets and variables > Actions > Variables: `API_URL` = the API's Render address.
4. Push to `main`. The `Deploy and test` workflow builds the site with the right base path and API address, deploys it, checks it is live, runs the Selenium suite against it, uploads the reports (kept 30 days), writes a job summary and keeps a history on the `test-history` branch. The latest report is also published at `<site>/reports/HTML/dashboard.html`.
5. The `Phone app` workflow type-checks and bundles the phone app, then publishes it for Expo Go when `EXPO_TOKEN` is set (see section 18).
6. The `Security review` workflow runs on every push and every Monday: Semgrep, Gitleaks, Trivy, npm audit, pip-audit, dependency review on pull requests, unit tests, the API security suite and k6 load tests against a fresh Docker Compose stack. It fails only when something Critical is open.

More detail, including troubleshooting, is in [automation/README.md](automation/README.md) and [docs/deployment.md](docs/deployment.md).

## 22. Known limitations

- Nutrition values and FODMAP levels are hand-entered estimates. Nutrition should be checked against IFCT 2017 before any serious use.
- The trained models learned from synthetic data. They show that the pipeline works; they say nothing about real biology.
- Password reset emails need a mail server (`SMTP_URL`). Without one, reset links are only printed in the API console in development.
- Sign-up has no CAPTCHA and there is no two-step sign-in yet (GG-27 and GG-28 in the security review).
- The free Render tier sleeps when idle, so the first request after a quiet spell can take up to a minute.
- Reminders show inside the app only. There are no push notifications.
- Correlations and food associations need weeks of records before they mean much, and they show association, not cause.
- The app does not measure gut bacteria, absorption, inflammation or "gut age", and does not try to.

## 23. Future enhancements

- Real microbiome data: import a stool sequencing report (for example 16S results) and show measured diversity next to the habit data.
- Lab-tested FODMAP values for Indian dishes as that research appears.
- Meal photo logging, and real photographs for the food guide (the current pictures are drawn).
- Wearable sleep and activity import.
- Dietitian sharing with permission controls.
- Retraining the models on consented, anonymised real records, with a proper ethics review.

## 24. Explaining the AI features in a viva

A short script for each feature is in [docs/ai-model-documentation.md](docs/ai-model-documentation.md#viva-notes). The one-line versions:

- Gut score: a weighted average of seven factors from the last week. Missing factors are left out and the rest rescaled. Same records and version, same score.
- Food badges: for each food, the share of meals followed by a symptom within 6 hours, compared with all other meals. "Likely trigger" needs at least 3 reactions and a clear lift.
- Simulator: builds features from the catalogue and the user's recent records, then asks three trained models and two rule sets. Each answer is shown separately.
- Gut-brain page: Pearson correlation per pair of daily values, with a Fisher z 95% interval, hidden below 10 paired days.
- IBS pattern explorer: rule points over a 3-day window, plus a check of whether the indicator actually ran higher before the user's own bad days.
- Digital Gut Twin: plain aggregation of 60 days of records, with each observation naming its source.
