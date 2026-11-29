"""Health checks.

/api/health          answers instantly without touching the database, so it shows
                     whether the API process itself is running.
/api/health/details  checks the database, migrations and content, and lists any
                     problem in plain words. It is the first thing to open when a
                     deployed site misbehaves (see docs/DEPLOYMENT.md). It shows
                     no secrets: no connection strings, keys or user data.
"""

import os
import statistics
import time

from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models import Achievement, Lesson, Question

router = APIRouter(prefix="/api/health", tags=["system"])

# The newest migration in backend/alembic/versions. A test keeps these in sync.
EXPECTED_MIGRATION = "0002"
MIN_QUESTIONS = 20
MIN_LESSONS = 16
# Above this, the function and the database are probably in different regions.
SLOW_QUERY_MS = 60


@router.get("")
def health():
    return {"status": "ok"}


@router.get("/details", dependencies=[Depends(rate_limit("health_details", 30, 60))])
def details(db: Session = Depends(get_db)):
    settings = get_settings()
    problems: list[str] = []
    report: dict = {
        "environment": settings.environment,
        "function_region": os.environ.get("VERCEL_REGION"),
        "demo_enabled": settings.demo_enabled,
        "ai": {"gemini": bool(settings.gemini_api_key), "sarvam": bool(settings.sarvam_api_key)},
    }

    database: dict = {"connected": False}
    report["database"] = database
    try:
        timings = []
        for _ in range(3):
            started = time.perf_counter()
            db.execute(text("SELECT 1"))
            timings.append((time.perf_counter() - started) * 1000)
        database.update(
            connected=True,
            dialect=db.get_bind().dialect.name,
            query_ms=round(statistics.median(timings), 1),
        )
    except Exception as error:  # report, never crash the health check
        database["error"] = type(error).__name__
        problems.append(
            "Cannot reach the database. Check DATABASE_URL in the Vercel environment "
            "variables, then redeploy."
        )
        report.update(status="error", problems=problems)
        return report

    if database["dialect"] == "sqlite" and settings.is_serverless:
        problems.append("Running on SQLite on Vercel; data will be lost. Set DATABASE_URL.")
    if database["query_ms"] > SLOW_QUERY_MS:
        problems.append(
            f"Each database query takes about {database['query_ms']:.0f} ms. The function and "
            "the database are probably in different regions: set the Vercel Function Region "
            "to the one closest to the Neon database, then redeploy."
        )

    try:
        version = db.execute(text("SELECT version_num FROM alembic_version")).scalar()
    except Exception:
        db.rollback()
        version = None
    database["migration"] = version
    database["expected_migration"] = EXPECTED_MIGRATION
    if version != EXPECTED_MIGRATION:
        problems.append(
            f"Database is at migration {version or 'none'}, the code needs "
            f"{EXPECTED_MIGRATION}. Run `alembic upgrade head` against the database."
        )

    try:
        content = {
            "questions": db.scalar(select(func.count()).select_from(Question)),
            "lessons": db.scalar(select(func.count()).select_from(Lesson)),
            "achievements": db.scalar(select(func.count()).select_from(Achievement)),
        }
    except Exception as error:
        db.rollback()
        content = {"error": type(error).__name__}
    report["content"] = content
    if content.get("questions", 0) < MIN_QUESTIONS or content.get("lessons", 0) < MIN_LESSONS:
        problems.append(
            "Learning content is missing. Run `python -m app.seed.run` against the database."
        )

    report.update(status="error" if problems else "ok", problems=problems)
    return report
