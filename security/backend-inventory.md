# Backend Inventory

What the GutGenome backend is made of, as found in the code. The full route list is in endpoint-inventory.xlsx.

## Technology stack

| Part | Language | Framework and runtime | Package manager |
|---|---|---|---|
| API | TypeScript (ES modules) | Express 4.22 on Node.js 22 | npm |
| AI service | Python 3.12 | Flask 3.1, served by gunicorn 23; scikit-learn 1.9, pandas, numpy, joblib | pip |
| Web app | TypeScript, React 18 | Vite 8, served by nginx 1.27 (unprivileged image) in Docker or by GitHub Pages | npm |
| Database | | MongoDB 7 (Docker Compose) or MongoDB Atlas (hosted) | |

## Architecture

A small service-based design with three deployable parts:

- Web app (static files). Talks only to the API.
- API (layered: routes, then services, then Mongoose models). Owns all user data, authentication and business rules.
- AI service (internal). Receives feature vectors and anonymous histories from the API, never names or emails, and answers with predictions and statistics. It is not meant to be reachable from the internet; it checks a shared `X-Service-Key`.

Inside the API the layers are: `routes/` (HTTP and validation), `services/` (scoring, reports, auth, imports), `models/` (Mongoose schemas), `middleware/` (auth, validation, errors) and `utils/` (shared helpers, including a generic CRUD builder that scopes every query to the caller's userId).

## API structure

- Base path `/api/v1`, JSON in and out, one response envelope: `{ success, message, data }` or `{ success: false, message, error: { code, details } }`.
- 100 routes: 9 public (health, sign-up, sign-in, refresh, sign-out, demo, reset request, reset, contact) and 91 that need a session.
- Uploads: one route (`POST /data/import/:kind`) takes a single CSV file through multer, kept in memory, 256 KB maximum.
- Downloads: PDF and CSV reports, the CSV import templates and the full JSON export are sent as attachments.

## Authentication

- Sign-up and sign-in with email and password. Passwords need 8+ characters with a letter and a number and are hashed with bcrypt (cost 12).
- Access token: JWT, HS256 only, 15 minutes, carries only the user id, sent in the `Authorization: Bearer` header and kept in memory by the web app.
- Every signed-in request also checks the account (cached 30 seconds per user): it must exist, and the token must be newer than the last "sign out everywhere", password reset or theft detection.
- Refresh token: 48 random bytes in an HttpOnly cookie limited to `/api/v1/auth`, stored only as a SHA-256 hash, rotated on every use. Reusing an old token revokes every session of that user, with a 10-second allowance for two tabs of the same browser racing each other (the User-Agent hash must match).
- Per-email lock: after 5 failed sign-ins the email is locked for 1 minute, doubling up to 15. Unknown emails are counted the same way.
- Password reset tokens: 32 random bytes, hashed, valid for 30 minutes, emailed when a mail server is configured. Demo accounts never get one.
- Sign-in, sign-up and reset share a per-address limit (30 per 15 minutes by default); the demo (5 per hour) and the contact form (5 per hour) have their own. These counters live in MongoDB. All routes also share a general in-memory limit.

## Authorization

- No roles: every account is a normal user. There are no admin routes.
- Demo accounts are normal users flagged `isDemo`. The shared presenter login cannot be deleted; visitor sandboxes have no password, expire after 24 hours and are removed by a clean-up job.
- Ownership is enforced on the server for every record: queries always include `userId` from the token, so a record id belonging to someone else answers 404.
- Saved foods are private and can only be used in the owner's meals.
- The AI service is internal and protected by a shared key.

## Database

- MongoDB, 20 collections: users, auth tokens (refresh, reset), sign-in lock counters, rate-limit counters, seven tracking collections (meals, symptoms, water, sleep, mood, stool, cravings), saved foods, gut scores, predictions, insights, reports, preferences, reintroduction challenges and contact messages.
- Indexes on `userId` and date fields; a unique index per user and day for gut scores.
- In Docker Compose the database has a root password and no published port.

## ORM / ODM

Mongoose 9 schemas with types, ranges and enums, on top of request validation with Zod 4. Update routes use schemas without defaults so an edit never resets fields it did not mention.

## Additional features

- Food catalogue: 376 foods and drinks in a CSV file loaded and checked at start-up.
- Scoring: gut score (v1.1) and meal score (meal-1.1), both rule-based and documented in the model card.
- Machine learning: three scikit-learn models trained on synthetic data, with explanations.
- Reports: PDFKit PDFs and CSV files with a spreadsheet formula guard.
- Import and export: CSV import for four record types (all-or-nothing), JSON export of everything.
- Demo accounts: a shared presenter login rebuilt daily and private visitor sandboxes, each with 90 days of synthetic records.
- Security logging: one JSON line per failed sign-in, account lock, token reuse, sign-out everywhere, rate-limit hit, account deletion, demo sandbox and dropped spam message.
- Configuration: everything comes from environment variables and is validated at start-up; production refuses weak secrets.
