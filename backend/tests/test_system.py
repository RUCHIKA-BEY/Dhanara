"""Health checks, the demo content guard, and serverless connection settings."""

import re
from pathlib import Path

from sqlalchemy import create_engine, delete, text
from sqlalchemy.pool import QueuePool

from app.api.routes.system import EXPECTED_MIGRATION
from app.core.database import serverless_pool_options
from app.models import Lesson, Question


def test_basic_health_needs_no_database(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_details_report_a_missing_migration(client):
    # The test database is built from the models, so it has no alembic_version table.
    body = client.get("/api/health/details").json()
    assert body["status"] == "error"
    assert body["database"]["connected"] is True
    assert body["database"]["migration"] is None
    assert body["content"]["questions"] == 30 and body["content"]["lessons"] == 16
    assert any("alembic upgrade head" in problem for problem in body["problems"])


def test_details_are_ok_when_everything_is_in_place(client, db):
    db.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)"))
    db.execute(text("INSERT INTO alembic_version VALUES (:v)"), {"v": EXPECTED_MIGRATION})
    db.commit()
    body = client.get("/api/health/details").json()
    assert body["status"] == "ok", body["problems"]
    assert body["problems"] == []
    assert body["database"]["query_ms"] >= 0
    # Nothing secret in the report.
    assert "postgres" not in str(body).lower() and "sqlite:///" not in str(body)


def test_details_report_missing_content(client, db):
    db.execute(delete(Lesson))
    db.commit()
    body = client.get("/api/health/details").json()
    assert any("app.seed.run" in problem for problem in body["problems"])


def test_expected_migration_matches_the_newest_migration_file():
    versions = Path(__file__).resolve().parent.parent / "alembic" / "versions"
    revisions = [
        re.search(r"^revision: str = [\"'](\w+)[\"']", f.read_text(encoding="utf-8"), re.M).group(1)
        for f in versions.glob("*.py")
    ]
    assert EXPECTED_MIGRATION == max(revisions)


def test_demo_explains_missing_content(client, db):
    db.execute(delete(Lesson))
    db.execute(delete(Question))
    db.commit()
    response = client.http.post("/api/auth/demo")
    assert response.status_code == 503
    assert response.json()["code"] == "content_missing"


def test_serverless_engine_reuses_connections_without_prepared_statements():
    # Creating an engine does not connect, so no database is needed here.
    engine = create_engine("postgresql+psycopg://user:pass@example.invalid/db",
                           **serverless_pool_options())
    assert isinstance(engine.pool, QueuePool)
    assert engine.pool.size() == 2
    assert serverless_pool_options()["connect_args"] == {"prepare_threshold": None}
    assert serverless_pool_options()["pool_pre_ping"] is True
