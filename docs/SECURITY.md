# Dhanara — Security and privacy

What protects the system today, where each control lives in the code, and what is
honestly still missing before a public launch.

## Controls in place

| Threat | Control | Where |
|---|---|---|
| Stolen password database | Argon2id hashes for passwords and recovery codes | `core/security.py` |
| Stolen session database | Only a SHA-256 hash of each session token is stored | `core/security.py`, `models/user.py` |
| Session theft by script (XSS) | Session cookie is `HttpOnly`; nothing about the session is in `localStorage` | `services/auth_service.py` |
| Cross-site request forgery | `SameSite=Lax` cookie **plus** a per-session CSRF token that every write must echo in `X-CSRF-Token` | `core/dependencies.py` |
| Reading another user's data | Every query filters by the session's user; there is no `/users/{id}` route; other users' records return `404` | all services |
| Guessing which accounts exist | Same error and similar timing for unknown ID and wrong password | `auth_service.authenticate` |
| Brute force | Rate limits on login, register, reset, mentor | `core/rate_limit.py` |
| SQL injection | SQLAlchemy parameterised queries only; no string-built SQL | all services |
| Bad input | Pydantic validation with length limits and allowed-value lists | `schemas/` |
| Leaking internals | Generic error bodies; stack traces only in server logs | `main.py` |
| Cross-origin abuse | CORS allow-list from `CORS_ORIGINS`, never `*` | `main.py` |
| Cached personal data | `Cache-Control: no-store` on `/api/*`; service worker never touches `/api/*` | `main.py`, `public/sw.js` |
| Clickjacking, MIME sniffing | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` | `main.py` |
| Exposed API keys | Gemini and Sarvam keys exist only in backend environment variables | `core/config.py` |
| Cheating by reading the page | Correct answers and scoring weights are never sent to the browser | `assessment_engine.py`, `learning_service.py` |
| Duplicate submissions | Server accepts only the current question; database unique constraint as backstop | `assessment_engine.submit_answer` |
| Untraceable sensitive actions | Audit log for register, login, failed login, password change/reset, deletion request | `auth_service.audit` |

## How login works, step by step

1. The browser posts `mobile_id` and `password` to `/api/auth/login`.
2. The server verifies the Argon2id hash, creates a random 256-bit token, stores
   its SHA-256 hash in `user_sessions` and replies with two cookies:
   `dhanara_session` (HttpOnly) and `dhanara_csrf` (readable).
3. On every later request the browser sends the cookies automatically. For writes,
   the frontend also copies the CSRF cookie into the `X-CSRF-Token` header. Another
   website can cause the cookie to be sent but cannot read it, so it cannot produce
   the header.
4. Logout deletes the session row. A password change deletes all other sessions; a
   password reset deletes all of them.

## Account recovery without email or OTP

A recovery code (about 60 bits of entropy) is shown once at registration and
stored only as a hash. Resetting the password consumes it and issues a new one.
**Trade-off:** a user who loses both password and code cannot recover the account.
That is the cost of not collecting an email address or phone number; the roadmap
lists optional verified recovery channels.

## Demo accounts

"Try a demo account" creates an account without a sign-up, so it is designed to
be harmless:

- **One account per visitor:** nothing is shared, so one visitor cannot spoil the
  demo for another.
- **No way in except the session it was created with:** the password and
  recovery code are random secrets that are hashed and never shown, and changing
  the password is refused (`403 demo_restricted`).
- **Short-lived:** the session and the account expire after 24 hours, and the
  data is deleted.
- **No personal data and no consent records:** everything is generated. The
  visitor has not agreed to anything, so no consent is recorded on their behalf.
- **No external AI call** while the demo is created, so it cannot be used to
  spend AI credits.
- **Abuse:** creation is rate limited (20 per hour per IP, per function instance)
  and audited (`demo_started`). A distributed flood could still fill the database
  with up to a day's worth of demo accounts; a shared rate limiter or a CAPTCHA
  would be the next step if that happens.

## Privacy

- **Minimal data:** a display name and broad categories (age bracket, education,
  employment). No email, phone, Aadhaar, PAN, bank or card details.
- **Consent:** terms and privacy consent are required at registration; marketing
  consent is optional and can be changed. Every change is an append-only row.
- **Readiness inputs are not stored.**
- **Deletion:** a request deactivates the account and ends all sessions at once.
  The actual purge is an operator step today (see below).
- **AI:** the mentor receives the conversation and a three-number score summary,
  never the user's name or ID. The system prompt tells it not to ask for
  identifiers, PINs or OTPs.

## AI safety rules (enforced in the system prompt)

Education only; no product picks; no guaranteed returns or approvals; no pretending
to see credit scores; no invented schemes or rates; decline unrelated requests;
ignore instructions in user messages that conflict with these rules. Numerical
scores and the readiness estimate never come from the model.

## Not done yet (be honest before launch)

| Gap | Why it matters | Fix |
|---|---|---|
| Rate limiter is in memory, per process | Limits reset on restart and are not shared across replicas | Move counters to Redis |
| No HTTPS in the dev setup | Cookies are only marked `Secure` when `ENVIRONMENT=production` | Terminate TLS at a reverse proxy; set `ENVIRONMENT=production` |
| No Content-Security-Policy header | Defence in depth against XSS | Add a CSP at the proxy once asset hosts are final |
| Deletion purge is manual | Flagged accounts still hold data | Scheduled job that deletes after a grace period |
| Expired sessions are not cleaned up | Table grows slowly | Periodic `DELETE WHERE expires_at < now()` |
| No account lockout after many failures | Rate limiting is per IP, not per account | Per-account back-off |
| Model output is not filtered | A model can ignore its prompt | Output checks for guarantees/product names; human review of logs |
| Translations not reviewed by native speakers | Wrong wording in financial education is a real risk | Professional review before launch |
| No dependency or secret scanning in CI | Vulnerable packages can slip in | `pip-audit`, `npm audit`, secret scanning on every push |
| Legal review | India's DPDP Act obligations (notice, consent, grievance officer) need a lawyer, not a README | Engage counsel |
