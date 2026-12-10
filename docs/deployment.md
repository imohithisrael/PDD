# Deployment

Local development is covered in the README. This page is about running GutGenome somewhere other people can reach it.

## Docker Compose on a server

1. Copy `.env.example` to `.env` and set:
   - `JWT_ACCESS_SECRET` (32+ characters), `AI_SERVICE_KEY` and `MONGO_ROOT_PASSWORD` (letters and digits) to long random strings
   - `CLIENT_ORIGIN` to the public address, for example `https://gutgenome.example.org`
   - `COOKIE_SECURE=true`
   - `DEMO_PASSWORD` and `DEMO_AUTO_SEED=true` if you want the shared demo login; `SMTP_URL` and `APP_URL` if password reset emails should be sent
2. `docker compose up -d --build`
3. Put a reverse proxy with HTTPS (Caddy, Traefik, or nginx with Let's Encrypt) in front of port 8080. The web container runs nginx as a normal user and listens on 8080 inside the container too. Refresh cookies are `Secure` and `SameSite=Strict` in production, so the site must be served over HTTPS.

## Checklist

- Secrets only in `.env`, which git ignores.
- MongoDB is not published to the host in `docker-compose.yml` and needs the root password. Keep it that way.
- Back up the `gutgenome-db` volume, for example with `mongodump` on a schedule.
- Demo accounts hold synthetic data only. The shared login cannot be deleted or reset by email; give its password only to the people presenting. Visitor sandboxes are capped by `DEMO_SANDBOX_MAX`, limited per address by `DEMO_RATE_LIMIT` and deleted after `DEMO_SANDBOX_HOURS`. Set `DEMO_SANDBOX=off` to remove the "Try the demo" option.
- Rate limits: `AUTH_RATE_LIMIT` (30 sign-in, sign-up and reset requests per 15 minutes per IP), `DEMO_RATE_LIMIT` (5 demos per hour), 5 contact messages per hour, and `API_RATE_LIMIT` (3000 other requests). All but the last are stored in MongoDB.
- After `LOGIN_LOCK_THRESHOLD` (5) failed sign-ins an email is locked for a while. Users can always reset their password if email is set up.
- Password reset emails need `SMTP_URL` (for example `smtps://user:app-password@smtp.gmail.com:465`) and `APP_URL`, the address the link should open.
- `TRUST_PROXY` is the number of proxies in front of the API. It is 1 in Docker Compose (nginx) and on Render. Leave it at 0 when the API is reached directly, or clients can fake their address and dodge the rate limit.
- Security events (failed sign-ins, account locks, token reuse, sign-out everywhere, rate-limit hits, account deletions, demo sandboxes made and removed, dropped spam) are logged as one JSON line each with `"type":"security"`. Point your log service at them.

## Running without Docker

- API: `cd backend && npm ci && npm run build && NODE_ENV=production node dist/src/server.js`
- AI service: `cd ai-service && pip install -r requirements.txt && gunicorn -b 0.0.0.0:8000 -w 2 "app:create_app()"`
- Frontend: `cd frontend && npm ci && npx vite build`, then serve `dist/` with any static server that sends unknown paths to `index.html` and forwards `/api` to the API (see `frontend/nginx.conf`).

## GitHub Pages, Render and MongoDB Atlas (the setup the CI pipeline uses)

The web app is static, so GitHub Pages can serve it. The API and the AI service need a server, and Render's free tier runs both from `render.yaml`.

### 1. Database
Create a free M0 cluster in MongoDB Atlas, add a database user, allow access from anywhere (Render's addresses change), and copy the `mongodb+srv://...` connection string.

### 2. API and AI service on Render
New > Blueprint > this repository. Render reads `render.yaml` and asks for:

| Setting | Value |
|---|---|
| `MONGO_URI` | the Atlas connection string |
| `CLIENT_ORIGIN` | `https://<your-github-user>.github.io` |
| `AI_SERVICE_URL` | the AI service's address, for example `https://gutgenome-ai.onrender.com` |
| `APP_URL` | the full web app address, for example `https://<your-github-user>.github.io/<repo>` |
| `DEMO_PASSWORD` | a password (8+ characters) for the shared demo login `demo@gutgenome.local` |
| `SMTP_URL` | optional, a mail server URL so password reset links are emailed |

The blueprint generates `JWT_ACCESS_SECRET` and `AI_SERVICE_KEY` (the AI service will not start without it), turns on `DEMO_AUTO_SEED`, and sets `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` (the site and the API are on different domains), `TRUST_PROXY=1`, and rate limits high enough for the live test suite.

### 3. GitHub
- Settings > Pages > Build and deployment > Source: **GitHub Actions**
- Settings > Actions > General > Workflow permissions: **Read and write**
- Settings > Secrets and variables > Actions > Variables: `API_URL` = the API address on Render

Push to `main`. The `Deploy and test` workflow builds the site with `VITE_BASE=/<repo>/` and `VITE_API_URL=<API_URL>/api/v1`, copies `index.html` to `404.html` so deep links work, deploys, verifies and runs the live tests.

### 4. Own domain (optional)
The live copy runs on `gutgenome.in`, bought on GoDaddy. DNS records there:

| Type | Name | Value |
|---|---|---|
| A | `@` | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (GitHub Pages) |
| CNAME | `www` | `<your-github-user>.github.io` |
| CNAME | `api` | `gutgenome-api.onrender.com` |

Then:
- GitHub: Settings > Pages > Custom domain = `gutgenome.in`, and tick Enforce HTTPS once the certificate is ready
- GitHub variables: `API_URL` = `https://api.gutgenome.in` and `SITE_BASE` = `/` (the site now sits at the root, not under `/<repo>/`)
- Render: add `api.gutgenome.in` under the API's Custom Domains and press Verify
- Render environment: `CLIENT_ORIGIN` = `https://gutgenome.in,https://www.gutgenome.in`, `APP_URL` = `https://gutgenome.in`

### Demo account on the hosted database
With `DEMO_AUTO_SEED=true` (set by the blueprint) and `DEMO_PASSWORD` filled in, the API builds the shared demo login on its first start and rebuilds it once a day when nobody is signed in to it. To build it by hand from your computer instead, with the Atlas connection string:

```powershell
cd backend
$env:MONGO_URI = "<atlas connection string>"; $env:DEMO_PASSWORD = "<pick a password>"
$env:ALLOW_DEMO_SEED = "yes"; npm run seed:demo
```

Visitors do not need this login: the "Try the demo" button gives each of them a private copy.

### Things to know
- Free Render services sleep after about 15 minutes without traffic. The first request then takes up to a minute; the deployment check in CI waits for it.
- If the browser console shows CORS errors, `CLIENT_ORIGIN` does not match the Pages address exactly (scheme and host, no path).
- If users are signed out on every reload, the refresh cookie is being blocked: check `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true`.
