# Dhanara — Architecture

Dhanara is a multilingual financial-literacy platform. This document explains how the
system is put together and, more importantly, *why*.

Product loop: **Assess → Understand → Personalize → Educate → Empower → Track progress.**

## 1. Decisions made where the brief was ambiguous

The brief contained two overlapping specifications. These are the defaults chosen:

| Topic | Decision | Reason |
|---|---|---|
| Frontend stack | React + TypeScript + Vite + Tailwind CSS v3.4 | The first half said "vanilla JS unless I explicitly ask for React"; the second half explicitly asks for React. |
| Palette | Teal / coral / marigold on warm ivory | It was given as an "exact" palette; the plum palette was only "suggested". |
| Product name | Dhanara (not "HerFinIQ") | The brief names Dhanara as the product throughout. |
| "Mobile ID" | A generated ID such as `DH48291375`, shown once at registration | The brief asks for "Mobile ID generation" and forbids mandatory email/OTP. |
| Password recovery | A one-time recovery code shown at registration | Works with no email, SMS or OTP provider. |
| Local database | PostgreSQL via Docker Compose; SQLite fallback for tests and Docker-less machines | Models use only portable column types, so both work. |
| Reviewing earlier answers | Not allowed in V1 (`allow_review: false` from the API) | Literacy questions are adaptive: changing an old answer would change which questions should have followed it. |
| Lesson body translations | English in V1, with titles/summaries in all five languages | Honest scope limit; the lookup falls back to English and the UI says so. |

## 2. System overview

```
┌──────────────────────────── Browser (PWA) ────────────────────────────┐
│ React + TypeScript                                                    │
│  pages/ features/ ──► services/api.ts ──► services/apiClient.ts       │
│  localization/ (UI strings, 5 languages)        │ fetch, cookies,     │
│  service worker (app shell only, never /api)    │ CSRF header         │
└─────────────────────────────────────────────────┼─────────────────────┘
                                                  │ HTTPS  /api/*
┌─────────────────────────────────────────────────▼─────────────────────┐
│ FastAPI (modular monolith)                                            │
│  api/routes      thin HTTP layer: validation, status codes            │
│  services        business logic (assessment, scoring, intelligence,   │
│                  recommendations, learning, mentor, auth)             │
│  models          SQLAlchemy tables                                    │
│  schemas         Pydantic request / response contracts                │
│  integrations    gemini/  sarvam/   (outbound HTTP, optional)         │
└───────────────┬───────────────────────────────┬───────────────────────┘
                │ SQLAlchemy                    │ HTTPS (server-side keys)
        ┌───────▼────────┐             ┌────────▼─────────┐
        │  PostgreSQL    │             │ Gemini · Sarvam  │
        └────────────────┘             └──────────────────┘
```

**Why a modular monolith?** One deployable unit is far easier to run, test and debug
than several services, and nothing here needs independent scaling yet. The modules
have clean boundaries (routes never contain business rules; services never touch
HTTP), so any one of them can be extracted later if it ever needs to be.

## 3. How the frontend talks to the backend

1. Every call goes through `frontend/src/services/apiClient.ts`. It adds JSON
   handling, the `X-Language` header (current UI language), the `X-CSRF-Token`
   header on writes, cancellation via `AbortSignal`, and retry for `GET` only.
2. In development Vite proxies `/api` to `http://localhost:8000`, so the browser
   sees a single origin and cookies "just work". In production, serve both behind
   one domain or set `VITE_API_BASE_URL` and `CORS_ORIGINS`.
3. A `401` clears the in-memory user and redirects to `/login`.
4. **The frontend contains no business logic.** It never computes a score, picks a
   question, grades a quiz or estimates readiness. It renders what the API returns.
   The backend returns *codes* (for example `profile_type: "capable_but_cautious"`)
   and the frontend turns codes into translated text.

## 4. Authentication and session model

- Registration generates a unique **Mobile ID** and a one-time **recovery code**.
- Passwords and recovery codes are hashed with **Argon2id**.
- Login creates a row in `user_sessions` and sends an opaque random token in an
  **HttpOnly, SameSite=Lax** cookie. Only a SHA-256 hash of the token is stored, so
  a database leak does not leak usable sessions.
- **CSRF:** each session has a CSRF token, exposed in a readable cookie. Every
  state-changing request must echo it in `X-CSRF-Token` (double-submit pattern).
- Authorization is always derived from the session. No endpoint accepts a user ID
  from the client; every query is filtered by `current_user.id`.

Why server-side sessions rather than JWT? Sessions can be revoked instantly
(logout, password change, account deletion) and nothing sensitive is readable by
JavaScript. The cost is one indexed lookup per request, which is negligible here.

See [SECURITY.md](SECURITY.md) for the full list of controls.

## 5. Assessment engine (deterministic, explainable)

An attempt asks **20 questions** from a versioned bank of 30:

| Dimension | Asked | Type | Scoring |
|---|---|---|---|
| Financial literacy | 10 (one per topic) | single / multiple choice | weighted correct ÷ weighted maximum |
| Financial confidence | 5 | 4 Likert + 1 slider | mean of normalised answers |
| Risk appetite | 5 | scenario single choice | mean of option scores |

**Adaptive rule.** Each literacy topic has an *easy* (weight 1) and a *hard*
(weight 2) question. The first question is easy unless the user described
themselves as experienced. After that: answer correctly → the next topic's hard
question; answer incorrectly → the next topic's easy question.

```
literacy   = 100 × Σ weight(correct answers) ÷ Σ weight(asked questions)
confidence = 100 × mean( (likert − 1) ÷ 4 ,  slider ÷ 100 )
risk       = 100 × mean( (option_score − 1) ÷ 3 )
risk profile: < 40 cautious · 40–69 balanced · ≥ 70 growth-seeking
```

No LLM is involved in any number. Each attempt stores its `bank_version`, so
changing the question bank later never rewrites historical results.

## 6. Financial intelligence engine

`services/financial_intelligence.py` turns scores into a profile using plain rules:

| Literacy | Confidence | Profile | Emphasis |
|---|---|---|---|
| ≥ 70 | < 40 | `capable_but_cautious` | confidence-building, planning practice |
| < 40 | ≥ 70 | `confident_explorer` | foundations first (confidence ≠ capability) |
| < 40 | any other | `foundation_builder` | money fundamentals |
| ≥ 70 | ≥ 70 | `confident_planner` | advanced planning |
| otherwise | | `steady_learner` | fill specific topic gaps |

An extra flag, `risk_awareness`, is raised when risk appetite is high but
investment knowledge is weak. Risk appetite is **never** used on its own to
recommend a product. `services/recommendation_engine.py` maps gaps to learning
modules with a reason code and priority.

The credit-readiness estimate (`POST /api/finance/eligibility-estimate`) is a
transparent checklist over voluntarily entered numbers. The inputs are **not
stored**. It returns a band and per-factor status, never a number that could be
mistaken for a credit score.

## 7. AI integration

```
routes/mentor.py ─► services/ai_mentor_service.py ─► MentorProvider (interface)
                                                      ├─ GeminiProvider   (if GEMINI_API_KEY)
                                                      └─ DemoProvider     (always available)
                    services/…                     ─► SarvamClient        (if SARVAM_API_KEY)
                                                      speech-to-text, text-to-speech
```

- Keys live only in backend environment variables.
- The service builds the system prompt (safety rules, the user's language, a short
  summary of their latest scores) and sends the last few messages as context.
- If Gemini is missing or fails, the demo provider answers from a small set of
  reviewed educational replies and the response is labelled `demo_mode: true`.
- Voice is offered only when Sarvam is configured; `GET /api/mentor/status` tells
  the UI what is available.

## 8. Localization

- **UI strings** live in `frontend/src/localization/locales/{en,hi,kn,ta,te}.json`
  and are read through `languageManager.ts` (`getLocale`, `setLocale`, `t`).
- **Content strings** (assessment questions, module and lesson titles, mentor demo
  replies) live in `backend/app/seed/content/` and are resolved per request from
  the `X-Language` header, falling back to English.
- `GET /api/localization/{language}` exposes the content dictionary and the list of
  supported languages.

## 9. Scaling path (not built yet, deliberately)

The API process is stateless apart from the in-memory rate limiter, so it can run
as several replicas behind a load balancer once the limiter moves to Redis.
See [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).
