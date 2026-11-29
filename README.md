# Dhanara

**Financial confidence, made simple.** A multilingual financial-literacy platform
for women in India: assess what you know, learn through short lessons, ask an AI
mentor, and understand credit readiness. English, Hindi, Kannada, Tamil, Telugu.

> Dhanara provides financial education. It is not financial advice, a credit
> score, a lender or a loan approval.

## What is in the box

| Area | What works |
|---|---|
| Accounts | Register (generated Mobile ID + one-time recovery code), login, logout, password change and recovery. No email or OTP. |
| Assessment | 20 adaptive questions from a versioned bank of 30; literacy, confidence and risk scores; profile, strengths, gaps, recommendations; full history. |
| Learning | 8 modules, 16 lessons with examples, takeaways and server-graded quizzes; streaks, points, 7 badges. |
| Dashboard | Scores with explanations, progress, recommendations, activity, three charts. New users see an invitation, not invented numbers. |
| Demo account | "Try a demo account" on the landing and login pages: a private, pre-filled account per visitor, no sign-up, deleted after 24 hours. |
| AI mentor | Chat with saved history through the backend. Gemini when a key is set; clearly labelled demo mode otherwise. Voice through Sarvam when a key is set. |
| Credit insights | Educational readiness estimate with per-factor explanation; inputs are not stored. |
| Profile | Preferences, language, notifications, consent records, deletion request, history. |
| PWA | Installable; app shell cached; API responses never cached. |

## Project layout

```
backend/    FastAPI + SQLAlchemy + Alembic     (app/, alembic/, tests/)
frontend/   React + TypeScript + Vite + Tailwind (src/, public/)
docs/       ARCHITECTURE, DATABASE (ER diagram), API, SECURITY, DEPLOYMENT, DEVELOPMENT_ROADMAP
api/index.py         Vercel entrypoint for the API
vercel.json          Vercel build, function and routing configuration
package.json         root scripts: npm run build / dev / test (run inside frontend/)
requirements.txt     Python packages for the Vercel function
docker-compose.yml   PostgreSQL + API
.env.example         every setting, explained
```

Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): it explains how the
frontend talks to the backend, the scoring formulas, and the decisions made where
the original brief was ambiguous.

## Deploy

The repository is ready for Vercel: one project serves the React app and the API
from the same domain, with PostgreSQL from Neon or Supabase. Follow
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). It takes about fifteen minutes, mostly
creating the database and setting environment variables.

## Demo account

Click **Try a demo account** on the landing page or the login page. Each click
creates a private account for that visitor, already filled with a realistic
history: two completed assessments showing improvement, four finished lessons,
two quizzes, a 3-day streak, five badges and a mentor conversation. Then it signs
the visitor in.

- **Real data, not mock-ups:** the history is produced by driving the real
  assessment, scoring and learning engines with scripted answers
  (`backend/app/services/demo_service.py`), so every number on the dashboard was
  calculated by the same code a real user goes through.
- **Private:** visitors never share an account, so nobody can change or delete
  the demo for someone else.
- **Temporary:** a demo account cannot set a password, and it is deleted with all
  its data 24 hours after it was created.
- **Switch off** with `DEMO_ENABLED=false`; change the lifetime with `DEMO_TTL_HOURS`.

## Run it

You need **Python 3.12+** and **Node 20+**. Docker is optional.

### 1. Backend

From the `backend` folder:

```bash
python -m venv .venv
```

```bash
.venv\Scripts\activate
```

(on macOS/Linux: `source .venv/bin/activate`)

```bash
pip install -r requirements.txt
```

Create `backend/.env` from `.env.example`. For the quickest start use SQLite:

```
DATABASE_URL=sqlite:///./dhanara_dev.db
```

Then create the tables, load the content and start the API:

```bash
alembic upgrade head
```

```bash
python -m app.seed.run
```

```bash
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

### 2. Frontend

From the `frontend` folder:

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` to port 8000, so no extra
configuration is needed.

### Using PostgreSQL (recommended once Docker is installed)

From the project root:

```bash
docker compose up -d db
```

Set `DATABASE_URL=postgresql+psycopg://dhanara:dhanara_local_only@localhost:5432/dhanara`
in `backend/.env`, then run the same `alembic upgrade head` and seed commands.
`docker compose up -d --build` starts the API in a container as well.

### Optional settings

| Setting | Effect |
|---|---|
| `GEMINI_API_KEY` | Mentor answers come from Gemini instead of demo mode |
| `SARVAM_API_KEY` | Enables the microphone button and "Listen" in the mentor |
| `DEMO_ENABLED` | `true` by default; `false` switches the demo off, and the button then explains that the demo is unavailable |
| `DEMO_TTL_HOURS` | How long demo accounts live (default 24) |
| `DEMO_PASSWORD` | The seed script also creates a fixed development login `DH00000001` with this password (development only, never in production) |

## Tests and checks

Backend, from `backend`:

```bash
python -m pytest
```

Frontend, from `frontend`:

```bash
npm test
```

```bash
npm run lint
```

```bash
npm run check:i18n
```

```bash
npm run build
```

### Results on 10–11 November 2026

| Check | Result |
|---|---|
| Backend tests (pytest) | 71 passed |
| Frontend tests (Vitest + Testing Library) | 19 passed |
| TypeScript (`tsc --noEmit`) | no errors |
| ESLint | no problems |
| Localization check | 540 keys present in all 5 languages, placeholders match |
| Production build | succeeds |

What the tests cover: registration, login, wrong credentials, anonymous and forged
access, CSRF, rate limiting, password recovery; question retrieval, adaptive
selection, duplicate and invalid answers, scoring, history; profile rules,
recommendation rules and boundary values; lesson completion, quiz grading,
progress; cross-user access attempts on assessments, progress and conversations;
mentor demo mode, provider failure fallback and prompt contents; frontend route
protection, form validation, language switching, API client behaviour and the
assessment screen.

### Manual end-to-end check

Run against the real backend (SQLite) in a browser: language selection → register
→ onboarding → dashboard (empty state) → 20-question assessment → results →
language switched to Kannada and back → lesson, quiz, completion and badge →
mentor (demo mode, history survives reload) → readiness estimate → profile tabs →
logout → wrong password → login → dashboard shows the saved scores. Mobile width:
bottom navigation shown, sidebar hidden, no horizontal scrolling.

## Not verified — please read

- **PostgreSQL / Docker Compose** were not run: the development machine had no
  Docker. The models use portable types and the migration is generic, but run the
  tests against PostgreSQL before relying on it.
- **Gemini and Sarvam** integrations were written from their public REST
  documentation and tested only with fakes. Expect to adjust model names or field
  names when you add real keys.
- **Translations** were machine-written by the assistant that built this project.
  They need review by native speakers before real users see them. Lesson *bodies*
  are English only (titles and summaries are translated); the app says so on the lesson page.
- **Visual review:** screens were verified through the page structure and text,
  not by eye. Look through the app at 1440px and 390px and adjust spacing to taste.
- This is a V1 for learning and demonstration. See the "Not done yet" table in
  [docs/SECURITY.md](docs/SECURITY.md) before any public launch.

## Notes for Windows with Smart App Control / Application Control

Two unsigned native binaries were blocked on the development machine. Neither
block was bypassed; the project simply avoids those binaries:

- **SQLAlchemy's compiled speed-ups.** If importing SQLAlchemy fails with
  "An Application Control policy has blocked this file", install the pure-Python build:

  ```bash
  set DISABLE_SQLALCHEMY_CEXT=1 && pip install --force-reinstall --no-deps --no-binary sqlalchemy sqlalchemy
  ```

- **Tailwind CSS v4's scanner.** The project therefore uses Tailwind CSS v3.4,
  which is pure JavaScript.

## How to extend

- **A new language:** add `frontend/src/localization/locales/<code>.json`, a
  content dictionary in `backend/app/seed/content/i18n/`, and the code in
  `LANGUAGES` (frontend) and `SUPPORTED_LANGUAGES` (backend). `npm run check:i18n`
  tells you what is missing.
- **A new lesson or module:** edit `backend/app/seed/content/modules.json` and run
  the seed script again.
- **New questions:** add them to `questions.json` under a new `bank_version` and
  update `CURRENT_BANK_VERSION`; old results stay valid.
- **Another AI provider:** implement the two-method `MentorProvider` protocol in
  `backend/app/services/ai_mentor_service.py`.
