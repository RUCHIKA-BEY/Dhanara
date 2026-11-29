# Dhanara — API

Base URL in development: `http://localhost:8000`. Interactive, always-current
documentation (Swagger UI) is at **`/docs`** while `ENVIRONMENT=development`.

## Conventions

- JSON in, JSON out.
- **Authentication:** the `dhanara_session` HttpOnly cookie, set by login/register.
- **CSRF:** every `POST`/`PUT` made with a session must send
  `X-CSRF-Token: <value of the dhanara_csrf cookie>`.
- **Language:** send `X-Language: en|hi|kn|ta|te` to receive content
  (questions, module titles, mentor demo replies) in that language.
- **Errors** always look like this:

```json
{ "code": "invalid_credentials", "message": "Incorrect ID or password." }
```

Validation errors (`422`) add `"fields": {"password": "string_too_short"}`. The
frontend translates by `code`, so `message` is only a developer aid.

| Status | Meaning |
|---|---|
| 401 | not logged in / wrong credentials |
| 403 | CSRF check failed |
| 404 | not found **or not yours** (the API does not reveal which) |
| 409 | action does not fit the current state (e.g. question already answered) |
| 422 | invalid input |
| 429 | rate limit reached |

## Endpoints

🔒 = requires a session.

### Auth

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create account. Returns the user **and the recovery code (shown once)**. |
| POST | `/api/auth/login` | `{mobile_id, password}` → user; sets cookies. |
| POST | `/api/auth/demo` | Create a private, pre-filled demo account and sign in (rate limited: 20 per hour). `404 demo_disabled` when `DEMO_ENABLED=false`. |
| POST | `/api/auth/logout` 🔒 | End this session. |
| GET | `/api/auth/me` 🔒 | Current user. |
| POST | `/api/auth/password/reset` | `{mobile_id, recovery_code, new_password}` → new recovery code. |
| POST | `/api/auth/password/change` 🔒 | `{current_password, new_password}`; signs out other devices. |

### User

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/users/me` 🔒 | Profile. |
| PUT | `/api/users/me` 🔒 | Update any subset of profile fields. |
| GET | `/api/users/me/dashboard` 🔒 | Everything the dashboard shows, in one response. |
| GET | `/api/users/me/consents` 🔒 | Consent history, newest first. |
| POST | `/api/users/me/deletion-request` 🔒 | Flag for deletion, deactivate, sign out everywhere. |

### Assessment

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/assessments/start` 🔒 | New attempt, or the unfinished one (resume). |
| GET | `/api/assessments/{id}/next-question` 🔒 | `{done, question, progress, allow_review}`. |
| POST | `/api/assessments/{id}/answer` 🔒 | `{question_id, selected?: [..], value?: n}`. Only the current question is accepted. |
| POST | `/api/assessments/{id}/complete` 🔒 | Score, build profile and recommendations. Idempotent. |
| GET | `/api/assessments/{id}/results` 🔒 | Stored results of a completed attempt. |
| GET | `/api/assessments/history` 🔒 | All attempts, newest first. |

A question never includes which option is correct or how options are scored.

### Financial intelligence

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/finance/profile` 🔒 | Results of the latest completed attempt, or `has_assessment: false`. |
| GET | `/api/finance/insights` 🔒 | Same data (alias). |
| POST | `/api/finance/eligibility-estimate` 🔒 | Educational readiness estimate. Inputs are not stored. |

Example response:

```json
{
  "band": "developing",
  "debt_to_income_percent": 44,
  "factors": [{ "code": "debt_to_income", "status": "needs_attention" }],
  "recommended_modules": [{ "slug": "credit-loans", "title": "Credit and loans" }],
  "is_educational_estimate": true
}
```

### Learning

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/learning/modules` 🔒 | Library with the user's progress. |
| GET | `/api/learning/modules/{slug}` 🔒 | Module with its lessons. |
| GET | `/api/learning/modules/{slug}/lessons/{lesson_slug}` 🔒 | Lesson content and quiz questions (no answers). |
| POST | `/api/learning/progress` 🔒 | `{lesson_id}` → mark complete. Idempotent. |
| POST | `/api/learning/quiz/submit` 🔒 | `{lesson_id, answers: {q1: "a"}}` → graded result with explanations. |
| GET | `/api/learning/overview` 🔒 | Totals, streak, points, per-category progress. |
| GET | `/api/learning/history` 🔒 | Completed lessons and quiz attempts. |
| GET | `/api/learning/achievements` 🔒 | All badges with earned state. |

Modules are addressed by `slug` (for readable URLs such as `/learn/banking`)
rather than numeric ID.

### AI mentor

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/mentor/status` 🔒 | `{provider, demo_mode, voice_available}`. |
| POST | `/api/mentor/chat` 🔒 | `{message, conversation_id?}` → saved user message and reply. |
| GET | `/api/mentor/conversations` 🔒 | The user's conversations. |
| GET | `/api/mentor/conversations/{id}` 🔒 | One conversation with messages. |
| POST | `/api/mentor/voice/transcribe` 🔒 | Multipart `audio` → `{text}` (Sarvam). `503` if not configured. |
| POST | `/api/mentor/voice/speak` 🔒 | `{text}` → base64 WAV (Sarvam). `503` if not configured. |

### Localization and system

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/localization/{language}` | Supported languages and the content dictionary. Also served at `/api/locales/{language}`. |
| GET | `/api/health` | Liveness check (does not touch the database). |
| GET | `/api/health/details` | Database reachable, query time, migration version, content loaded, function region, and a plain-language `problems` list. No secrets. |

## Rate limits (per client IP)

| Endpoint | Limit |
|---|---|
| register | 10 / hour |
| login | 10 / 5 minutes |
| demo account | 20 / hour |
| password reset | 5 / 15 minutes |
| mentor chat | 20 / minute |
| mentor voice | 10 / minute |
| readiness estimate | 30 / minute |
