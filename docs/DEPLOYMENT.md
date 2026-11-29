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
| `package.json` (root) | Convenience scripts (`npm run build`, `npm run dev`) that run inside `frontend/`; it has no dependencies of its own |
| `frontend/vercel.json` | Used only if a Vercel project's Root Directory is `frontend` (frontend-only deployment, see below) |
| `api/index.py` | The function entrypoint: makes `backend/app` importable and exposes the FastAPI `app` |
| `requirements.txt` (root) | Python packages Vercel installs for the function (runtime only) |
| `.python-version` | Pins Python 3.12 (Vercel's default and best-supported version) |
| `.vercelignore` | Keeps secrets, virtual environments and local databases out of uploads |

The backend notices it is on Vercel (Vercel sets `VERCEL=1`) and then:

- keeps a small pool of database connections per function instance (2, up to 5),
  checks each one before use and replaces it after five minutes. Reconnecting
  for every save made long requests spend most of their time connecting;
- turns off server-side prepared statements, so it works through any connection
  pooler, including Supabase's transaction pooler;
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
2. Leave **Root Directory** empty (the repository root) and **Framework Preset** as
   *Other*. Leave the build and output settings alone: `vercel.json` sets them.
3. Do not deploy yet, or let the first deployment fail. It needs the database below.

If the project already exists, open **Settings → Build and Deployment** and check:

| Setting | Must be |
|---|---|
| Root Directory | empty (repository root). `frontend` deploys the website without the API. |
| Framework Preset | *Other* (`vercel.json` sets `"framework": null`, which takes precedence) |
| Build / Install / Output overrides | off; `vercel.json` provides all three |
| Node.js Version | 20.x or newer (Vite 7 needs Node 20.19+) |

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

| `DEMO_ENABLED` | `true` (default) or `false` | Optional; turns the "Try a demo account" button's backend on or off |

Do **not** set `DEMO_PASSWORD` in production (it creates a fixed development
login), and never commit any of these values.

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

### 6. Put the function next to the database

Every page makes several database queries, and creating a demo account makes
about 270. If the function runs on another continent from the database, each one
waits a fifth of a second and the app becomes slow; the demo can time out.

1. In the Neon console, note the database's region (for example *AWS Asia
   Pacific (Singapore)*).
2. In Vercel open **Settings → Functions → Function Region** and pick the region
   in the same city or the nearest one (for Singapore: `sin1`). Vercel's default
   is Washington, D.C. (`iad1`).
3. Redeploy.

### 7. Deploy and check

Trigger a deployment (push a commit, or **Deployments → Redeploy**). Then open:

- `https://your-app.vercel.app/api/health` should return `{"status":"ok"}`
- `https://your-app.vercel.app/api/health/details` should show `"status": "ok"`.
  If not, its `problems` list says exactly what to fix (database unreachable,
  migration missing, content not loaded, or function and database in different
  regions). It never shows passwords or connection strings.
- `https://your-app.vercel.app/` should open the language selection screen

Register a test account, take the assessment and complete a lesson. If something
fails, the error and traceback appear under the deployment's **Logs** tab.

## Everyday workflow after the first deploy

> **Upgrading an existing deployment to the demo-account version?** It adds
> migration `0002` (a `users.is_demo` column). Run the step 5 `alembic upgrade
> head` command against your database **before** pushing the code. The new code
> reads that column, so deploying first makes every API request fail until the
> migration runs. Running the migration first is safe: the old code ignores the
> new column.

- **Code changes:** push to `main`; Vercel builds and deploys automatically.
- **Database model changes:** create a migration locally
  (`alembic revision --autogenerate -m "..."`), commit it, run
  `alembic upgrade head` against production (step 5) **before** pushing code
  that depends on it.
- **Content changes** (questions, lessons, translations of content): edit the JSON
  under `backend/app/seed/content/`, push, and re-run the seed command.

## How the build installs Vite

`vite` (and TypeScript, Tailwind, PostCSS) are **devDependencies** of
`frontend/package.json`, because they are only needed to build the site. Two
things can stop them from being installed, and both produce
`vite: command not found` / `exited with 127`:

1. **Installing in the wrong folder.** There are no Node packages at the
   repository root. If Vercel runs its default `npm install` at the root and then
   `vite build`, nothing is installed and `vite` does not exist. `vercel.json`
   therefore installs inside `frontend/` (`npm ci --prefix frontend ...`).
2. **`NODE_ENV=production` during install.** npm then skips devDependencies, so
   `vite` is missing even inside `frontend/`. Both `vercel.json` files pass
   `--include=dev`, which installs them regardless. Still, do not add
   `NODE_ENV` as a Vercel environment variable: Vite sets the right mode itself.

`npm ci` installs exactly what `frontend/package-lock.json` records, so builds
are reproducible. Commit the lockfile whenever you add or update a package.

## Deploying only the frontend

Setting **Root Directory** to `frontend` deploys the website on its own, using
`frontend/vercel.json` (the root `vercel.json` is then ignored). The landing
page and language selection work, but there is no API: everything that needs
an account fails. Use this for design previews, not for the real app.

To connect a frontend-only project to an API deployed elsewhere, add a rewrite
at the top of `rewrites` in `frontend/vercel.json`, before the existing one:

```json
{ "source": "/api/(.*)", "destination": "https://YOUR-API-PROJECT.vercel.app/api/$1" }
```

Vercel then forwards API calls from the website's own domain. The browser
still sees a single site, so the HttpOnly login cookie keeps working. Pointing
`VITE_API_BASE_URL` at another domain instead would make the cookie cross-site,
and browsers would not send it.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `vite: command not found`, `exited with 127` | The pushed commit has no `vercel.json`, Root Directory/overrides are wrong, or `NODE_ENV=production` is set | Push the latest `main`; check the settings table in step 2; remove `NODE_ENV` |
| `npm ci` fails: lockfile out of sync | `frontend/package.json` changed without updating the lockfile | Run `npm install` in `frontend/` and commit `package-lock.json` |
| Every `/api/...` returns 500, logs say `DATABASE_URL is not set to a PostgreSQL database` | No database variable for this environment (often a Preview deployment) | Add `DATABASE_URL` (step 3) and redeploy |
| Every `/api/...` returns 500 after an update, logs mention `column users.is_demo does not exist` | Code deployed before its migration | Run `alembic upgrade head` (step 5) against the database, then redeploy |
| "Try a demo account" says the demo is unavailable | `DEMO_ENABLED=false` | Remove the variable or set it to `true`, then redeploy |
| "Try a demo account" says the server took too long | Function and database in different regions (`/api/health/details` shows a high `query_ms`) | Step 6: match the Function Region to the Neon region, then redeploy |
| "Try a demo account" says the learning content has not been loaded | The seed script was not run on this database | Run `python -m app.seed.run` with the database URL (step 5) |
| `/api/...` returns 404 | Root Directory is `frontend`, so the Python function is not part of the deployment | Clear Root Directory |
| Login works, then every request says "Please log in" | `ENVIRONMENT=production` without HTTPS (only possible off Vercel), or the API is on another domain | Use the Vercel domain over HTTPS; keep the site and API on one domain |
| A page refresh on `/dashboard` shows Vercel's 404 page | The SPA rewrite is missing | Keep the `"/(.*)" → "/index.html"` rewrite last in `vercel.json` |

## Limits to know about on Vercel

| Limit | Effect on Dhanara |
|---|---|
| Request body 4.5 MB | Voice recordings are capped at 4 MB, with a friendly error above that |
| Function timeout (set to 120 s in `vercel.json`) | Requests take about a second when the function and database share a region; slow AI replies time out at 20 s and fall back to demo answers |
| Cold starts | The first request after a quiet period can take a second or two longer |
| Rate limiting is per function instance | Brute force is slowed, not strictly capped; a shared Redis (e.g. Upstash) would make it global |
| The browser's service worker | Caches only the app shell; after a deploy users get the new version on their next visit |

## Not verified yet

This configuration follows Vercel's documentation (Python runtime and
`vercel.json` reference, read in November 2026). The parts that could be checked
locally pass: 77 backend tests, the entrypoint serving the API from the
repository root, and the build commands from both `vercel.json` files, run in a
clean copy of the repository with no `node_modules` (also with
`NODE_ENV=production` set). The app has **not yet run on PostgreSQL** or
on Vercel itself, so do the step 7 checks on the first deployment, ideally against
a fresh Neon database before real users arrive.
