# Dhanara — Database

PostgreSQL in production and Docker; SQLite for tests and Docker-less development.
The schema is defined once, in `backend/app/models/`, and applied with Alembic
(`backend/alembic/versions/0001_initial_schema.py`). 19 tables.

## ER diagram

GitHub and most Markdown viewers render this Mermaid diagram.

```mermaid
erDiagram
    users ||--|| user_profiles : has
    users ||--o{ user_sessions : "logs in with"
    users ||--o{ user_consents : records
    users ||--o{ audit_logs : "acts in"
    users ||--o{ assessments : takes
    users ||--o{ financial_profiles : receives
    users ||--o{ recommendations : receives
    users ||--o{ user_progress : completes
    users ||--o{ quiz_results : scores
    users ||--o{ user_achievements : earns
    users ||--o{ ai_conversations : owns

    assessments ||--o{ assessment_responses : contains
    assessments ||--o| assessment_scores : "is scored as"
    assessments ||--o| financial_profiles : "is interpreted as"
    assessments ||--o{ recommendations : produces
    questions ||--o{ assessment_responses : "is answered in"

    learning_modules ||--o{ lessons : contains
    learning_modules ||--o{ recommendations : "is recommended by"
    lessons ||--o{ user_progress : "is completed in"
    lessons ||--o{ quiz_results : "is tested in"
    achievements ||--o{ user_achievements : "is awarded as"

    ai_conversations ||--o{ ai_messages : contains

    users {
        uuid id PK
        string mobile_id UK
        string display_name
        string password_hash
        string recovery_code_hash
        bool is_active
        bool is_demo
        datetime deletion_requested_at
    }
    user_profiles {
        uuid user_id PK,FK
        string preferred_language
        string age_bracket
        string financial_experience
        bool onboarding_completed
    }
    user_sessions {
        int id PK
        uuid user_id FK
        string token_hash UK
        string csrf_token
        datetime expires_at
    }
    questions {
        int id PK
        string bank_version
        string key
        string dimension
        string topic
        int difficulty
        string qtype
        json options
    }
    assessments {
        uuid id PK
        uuid user_id FK
        string bank_version
        string status
        bool starts_hard
    }
    assessment_responses {
        int id PK
        uuid assessment_id FK
        int question_id FK
        int sequence
        json answer
        bool is_correct
        float points
    }
    assessment_scores {
        int id PK
        uuid assessment_id FK,UK
        int literacy_score
        int confidence_score
        int risk_score
        string risk_profile
        json topic_scores
    }
    financial_profiles {
        int id PK
        uuid user_id FK
        uuid assessment_id FK,UK
        string profile_type
        json strengths
        json gaps
        json insights
    }
    learning_modules {
        int id PK
        string slug UK
        string category
        string prerequisite_slug
    }
    lessons {
        int id PK
        int module_id FK
        string slug
        json content
        json quiz
    }
    ai_messages {
        int id PK
        uuid conversation_id FK
        string role
        text content
        string provider
    }
```

## How the relationships work

- **One user, one profile.** `user_profiles.user_id` is both primary key and
  foreign key, which makes a second profile for the same user impossible.
- **Attempts are never overwritten.** Each assessment is its own row with its own
  responses, score, profile and recommendations. History is just "all rows for
  this user"; "current" is the newest completed one.
- **Question bank versions.** `questions` is unique on `(bank_version, key)` and
  each assessment stores the version it used. A future `v2` bank is added as new
  rows; old attempts still point at the `v1` questions they were answered with.
  That is also why `assessment_responses.question_id` uses `ON DELETE RESTRICT`:
  a question that has been answered cannot be deleted.
- **Content vs. user data.** `questions`, `learning_modules`, `lessons` and
  `achievements` are shared content loaded by the seed script. Everything else
  belongs to a user and carries a `user_id`.

## Constraints enforced by the database itself

| Rule | Constraint |
|---|---|
| A Mobile ID belongs to one account | `users.mobile_id` unique |
| A question is answered once per attempt | unique `(assessment_id, question_id)` |
| One score and one profile per attempt | unique `assessment_id` |
| A lesson is completed once per user | unique `(user_id, lesson_id)` |
| A badge is earned once per user | unique `(user_id, achievement_id)` |
| Scores stay in range | `CHECK (… BETWEEN 0 AND 100)` |
| Valid statuses and roles only | `CHECK (status IN …)`, `CHECK (role IN …)` |

Application code checks these too, but the database is the final guard: even two
identical requests arriving at the same instant cannot both succeed.

## Cascades

Deleting a user deletes their sessions, profile, consents, assessments (and through
them responses, scores, profiles, recommendations), progress, quiz results, badges
and conversations (`ON DELETE CASCADE`). `audit_logs.user_id` is `SET NULL`
instead, so the security trail survives without pointing at a person.

## Demo accounts

`users.is_demo` (migration `0002`) marks temporary "Try a demo account" users.
They are deleted with a single `DELETE FROM users WHERE is_demo AND created_at <
now() - 24h`; the cascades above remove everything they own. That cleanup runs
whenever a new demo is created, so no scheduled job is needed. SQLite enforces
those cascades only when foreign keys are switched on for each connection; the
app and the tests switch them on, so local behaviour matches PostgreSQL.

## Indexes

Foreign keys used for per-user lookups are indexed (`user_id` on every user-owned
table, `assessment_id`, `module_id`, `conversation_id`), plus the lookup keys
`users.mobile_id`, `user_sessions.token_hash`, `learning_modules.slug` and
`audit_logs.action`.

## Design choices and trade-offs

- **JSON columns** hold small, read-together structures (question options, lesson
  body, topic scores). They are never filtered on, so normalising them into more
  tables would add joins without adding safety.
- **Portable types only** (`Uuid`, `JSON`, `DateTime(timezone=True)`), so the same
  models run on PostgreSQL and SQLite. On PostgreSQL, `JSON` could later become
  `JSONB` in a migration if querying inside it is ever needed.
- **Derived values are not stored.** Streaks and points are calculated from
  progress rows, so they can never drift out of sync with the facts.
- **The readiness estimate stores nothing.** Income and repayment figures are used
  for one calculation and discarded (data minimisation).
- **Known gap:** "one unfinished assessment per user" is enforced in application
  code only. A partial unique index (`WHERE status = 'in_progress'`) would enforce
  it in PostgreSQL; it is listed in the roadmap because SQLite test parity needs care.

## Commands

```bash
alembic upgrade head                              # apply migrations
```

```bash
python -m app.seed.run                            # load / refresh content (idempotent)
```

```bash
alembic revision --autogenerate -m "describe change"   # after editing models
```
