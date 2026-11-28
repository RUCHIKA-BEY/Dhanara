# Dhanara — Development roadmap

## Where V1 stands

Working and verified locally: registration and login, onboarding, adaptive
assessment with scoring and profile, eight learning modules with quizzes, streaks
and badges, dashboard with charts, AI mentor in demo mode, credit-readiness
estimate, profile/consent/deletion request, five-language interface, installable PWA.

Built but **not verified against the live service** (no credentials were available):
Gemini chat, Sarvam speech-to-text and text-to-speech. PostgreSQL via Docker is
configured but was not run on the development machine (no Docker); tests and the
local run used SQLite through the same models and migration.

## Next (hardening the V1)

1. Run the stack on PostgreSQL with Docker Compose and run the test suite against it.
2. Add real Gemini and Sarvam keys; test chat quality and voice in all five languages.
3. Native-speaker review of Hindi, Kannada, Tamil and Telugu text.
4. Translate lesson bodies (today: titles and summaries are translated, bodies are
   English with a visible notice). The lookup keys already exist, so this is content
   work only: add `l.<module>.<lesson>.intro` etc. to `backend/app/seed/content/i18n/`.
5. Partial unique index for "one unfinished assessment per user" on PostgreSQL.
6. Split the main JavaScript bundle further (route-level lazy loading; it is about
   170 kB gzipped today, plus 120 kB for the lazily loaded dashboard charts).
7. CI: run pytest, vitest, lint, type-check, `npm run check:i18n`, `pip-audit`, `npm audit`.
8. Items in the "Not done yet" table of [SECURITY.md](SECURITY.md).

## Product growth

- Larger question bank (several questions per topic and difficulty), with item
  statistics to retire poor questions. Add as bank version `v2`.
- Review mode for confidence and risk answers (they do not drive adaptivity).
- More modules: government savings schemes, taxes, entrepreneurship, retirement.
  Facts about schemes and rates change, so each needs a dated source and an owner.
- Goal tracker and budget planner that feed the mentor's context.
- Reminder notifications (web push) honouring the notification preferences that
  are already stored.
- Mentor: retrieval over Dhanara's own lesson content so answers cite lessons.
- Offline reading of completed lessons (cache lesson content only, never scores).

## Scaling to 100,000+ users

The API is already stateless apart from the rate limiter, which is the design
choice that makes the rest possible.

| Need | Step |
|---|---|
| More API capacity | Run several Uvicorn workers/replicas behind a load balancer |
| Shared rate limits, caching | Redis, e.g. Upstash on Vercel (rate limiter is per function instance today) |
| Database connections | Pool is configured (`pool_size=10`); add PgBouncer when replicas multiply |
| Slow or bursty AI calls | Background queue with per-user throttling and streamed replies |
| Read-heavy dashboards | Read replica; cache the dashboard per user for a few seconds |
| Static assets | Serve the built frontend from a CDN |
| Visibility | Structured logs, request IDs, error tracking, metrics on latency and AI spend |

## Integrations (optional, consent-based)

- **DigiLocker:** only as an optional, explicit-consent step; never required to
  learn. Would need its own consent type and data-retention rules.
- **Credit information:** only through an authorised credit bureau or the Account
  Aggregator framework, with user consent per pull. Until then the product must
  keep saying it cannot see credit scores.
- **Native Android/iOS:** the REST API is client-agnostic; a native app would need
  token-based sessions (cookies are awkward natively) added beside cookie sessions.
- **More languages:** add a locale file, a content dictionary and one entry in
  `LANGUAGES` / `SUPPORTED_LANGUAGES`. An RTL language also needs one entry in
  `RTL_LOCALES`; layouts already use logical properties (`ps-`, `start-`).
