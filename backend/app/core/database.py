"""Database engine, session factory and the declarative base class."""

from collections.abc import Iterator
from datetime import datetime, timezone

from sqlalchemy import DateTime, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import get_settings


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(value: datetime) -> datetime:
    """SQLite returns naive datetimes; treat them as UTC so comparisons are safe."""
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


class Base(DeclarativeBase):
    pass


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


def enable_sqlite_foreign_keys(sqlite_engine) -> None:
    """SQLite ignores foreign keys (and so ON DELETE CASCADE) unless asked on every
    connection. PostgreSQL always enforces them; this makes SQLite behave the same."""

    @event.listens_for(sqlite_engine, "connect")
    def _on_connect(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def _make_engine():
    settings = get_settings()
    url = settings.database_url
    if url.startswith("sqlite"):
        if settings.is_serverless:
            # Vercel's filesystem is temporary and read-only: a SQLite file would
            # be lost between requests. Fail loudly with the fix in the message.
            raise RuntimeError(
                "DATABASE_URL is not set to a PostgreSQL database. On Vercel, add a "
                "Postgres database (e.g. Neon) and set DATABASE_URL in the project's "
                "environment variables. See docs/DEPLOYMENT.md."
            )
        # FastAPI may use a session from a different thread than the one that made it.
        sqlite_engine = create_engine(url, connect_args={"check_same_thread": False})
        enable_sqlite_foreign_keys(sqlite_engine)
        return sqlite_engine
    if settings.is_serverless:
        # Many short-lived function instances each holding a pool would exhaust
        # the database's connection limit. Open a connection per request instead
        # and let the provider's pooled endpoint (Neon "-pooler" URL, Supabase
        # pooler) do the pooling.
        return create_engine(url, poolclass=NullPool)
    # pool_pre_ping drops dead connections instead of failing a request with them.
    return create_engine(url, pool_pre_ping=True, pool_size=10, max_overflow=20)


engine = _make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    """FastAPI dependency: one database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
