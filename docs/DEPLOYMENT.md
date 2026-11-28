# Deploying Dhanara to Vercel

One Vercel project serves both halves of the app from the same domain:

```
https://your-app.vercel.app/            → React build (static files on Vercel's CDN)
https://your-app.vercel.app/api/...     → FastAPI, running as one Python Vercel Function
PostgreSQL (Neon or Supabase)           ← DATABASE_URL
```

Because the site and the API share one domain, the login cookie stays a
same-site, HttpOnly cookie and no CORS setup is needed.

## The files that make this work

| File | Purpose |
|---|---|
| `vercel.json` | Builds the frontend, declares the Python function, routes `/api/*` to it and everything else to the React app |
| `api/index.py` | The function entrypoint: makes `backend/app` importable and exposes the FastAPI `app` |
| `requirements.txt` (root) | Python packages Vercel installs for the function (runtime only) |
| `.python-version` | Pins Python 3.12 (Vercel's default and best-supported version) |
| `.vercelignore` | Keeps secrets, virtual environments and local databases out of uploads |

The backend notices it is on Vercel (Vercel sets `VERCEL=1`) and then:

- opens one database connection per request instead of keeping a pool, so many
  short-lived function instances cannot exhaust the database's connection limit;
- reads the visitor's IP from Vercel's `X-Forwarded-For` header for rate limiting
  (off Vercel this header is ignored because a client could fake it);
- refuses to start on SQLite, with a clear error, because Vercel's disk is temporary.

## Why a hosted database is required

A Vercel Function has no permanent disk: anything written to a SQLite file
disappears between requests. Production data must live in PostgreSQL. Neon
(available in Vercel's Marketplace, with a free tier) is the simplest choice;
Supabase also works. The app accepts `postgres://`, `postgresql://` and
`postgresql+psycopg://` URLs.

## Step by step

### 1. Push the code to GitHub

```bash
git push -u origin main
```

### 2. Create the Vercel project

1. In the Vercel dashboard choose **Add New → Project** and import the `Dhanara`
   repository.
2. Leave **Root Directory** as the repository root and **Framework Preset** as
   *Other*. Leave the build and output settings alone: `vercel.json` sets them.
3. Do not deploy yet, or let the first deployment fail. It needs the database below.

### 3. Add a PostgreSQL database

In the project, open **Storage → Create Database → Neon** and connect it to the
project. The integration adds connection-string environment variables.

Make sure a variable named exactly **`DATABASE_URL`** exists and holds the
**pooled** connection string (Neon's pooled host contains `-pooler`). If the
integration only created other names (for example `POSTGRES_URL`), add
`DATABASE_URL` yourself with the pooled value.

Using Supabase instead: copy its *connection pooler* URI into `DATABASE_URL`.

### 4. Set the environment variables

In **Settings → Environment Variables**:

| Name | Value | Notes |
|---|---|---|
| `DATABASE_URL` | pooled PostgreSQL URL | Required |
| `ENVIRONMENT` | `production` | Required: HTTPS-only cookies, hides `/docs` |
| `GEMINI_API_KEY` | your key | Optional; without it the mentor runs in labelled demo mode |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Optional |
| `SARVAM_API_KEY` | your key | Optional; enables voice in the mentor |

Do **not** set `DEMO_PASSWORD` in production, and never commit any of these values.

**Preview deployments:** every branch and pull request gets its own preview URL.
If `DATABASE_URL` is also enabled for *Preview*, previews read and write the
production database. Either enable it for *Production* only (previews then show a
clear "DATABASE_URL is not set" error in their logs), or give previews their own
Neon branch.

### 5. Create the tables and load the content (once, from your computer)

Migrations are run on purpose by a person, not automatically on every deploy, so
a preview build can never change the production schema.

Use the **direct (non-pooled)** connection string for migrations (in Neon, the
host *without* `-pooler`; the integration usually calls it `DATABASE_URL_UNPOOLED`).

From the `backend` folder, in PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DB?sslmode=require"
```

```powershell
.venv\Scripts\python -m alembic upgrade head
```

```powershell
.venv\Scripts\python -m app.seed.run
```

```powershell
Remove-Item Env:DATABASE_URL
```

The seed command loads the 30 questions, 8 modules, 16 lessons and 7 badges. It
is safe to run again after you edit the content files.

### 6. Deploy and check

Trigger a deployment (push a commit, or **Deployments → Redeploy**). Then open:

- `https://your-app.vercel.app/api/health` should return `{"status":"ok"}`
- `https://your-app.vercel.app/` should open the language selection screen

Register a test account, take the assessment and complete a lesson. If something
fails, the error and traceback appear under the deployment's **Logs** tab.

## Everyday workflow after the first deploy

- **Code changes:** push to `main`; Vercel builds and deploys automatically.
- **Database model changes:** create a migration locally
  (`alembic revision --autogenerate -m "..."`), commit it, run
  `alembic upgrade head` against production (step 5) **before** pushing code
  that depends on it.
- **Content changes** (questions, lessons, translations of content): edit the JSON
  under `backend/app/seed/content/`, push, and re-run the seed command.

## Limits to know about on Vercel

| Limit | Effect on Dhanara |
|---|---|
| Request body 4.5 MB | Voice recordings are capped at 4 MB, with a friendly error above that |
| Function timeout (set to 60 s in `vercel.json`) | Plenty for normal requests; slow AI replies time out at 20 s and fall back to demo answers |
| Cold starts | The first request after a quiet period can take a second or two longer |
| Rate limiting is per function instance | Brute force is slowed, not strictly capped; a shared Redis (e.g. Upstash) would make it global |
| The browser's service worker | Caches only the app shell; after a deploy users get the new version on their next visit |

## Not verified yet

This configuration follows Vercel's documentation (Python runtime and
`vercel.json` reference, read in November 2026). The parts that could be checked
locally pass: 77 backend tests, the frontend build, and the entrypoint serving
the API from the repository root. The app has **not yet run on PostgreSQL** or
on Vercel itself, so do the step 6 checks on the first deployment, ideally against
a fresh Neon database before real users arrive.
