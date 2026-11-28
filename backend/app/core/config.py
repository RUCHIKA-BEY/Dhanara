"""Application settings, read once from environment variables (or backend/.env)."""

import os
from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

SUPPORTED_LANGUAGES = ("en", "hi", "kn", "ta", "te")
DEFAULT_LANGUAGE = "en"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"  # "development" | "production"

    # SQLite keeps the app runnable with zero setup; use PostgreSQL for real work.
    database_url: str = "sqlite:///./dhanara_dev.db"

    # Comma-separated list of browser origins allowed to call the API with cookies.
    cors_origins: str = "http://localhost:5173"

    session_cookie_name: str = "dhanara_session"
    csrf_cookie_name: str = "dhanara_csrf"
    session_ttl_hours: int = 24 * 7

    # Optional AI providers. Empty means "not configured" and the app uses fallbacks.
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    sarvam_api_key: str = ""

    # "Try a demo account": each visitor gets a private, pre-filled temporary
    # account. Works in production; set DEMO_ENABLED=false to switch it off.
    demo_enabled: bool = True
    demo_ttl_hours: int = 24

    # Fixed development-only login (created by the seed script, never in production).
    demo_mobile_id: str = "DH00000001"
    demo_password: str = ""

    rate_limit_enabled: bool = True

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, url: str) -> str:
        """Hosted Postgres providers (Neon, Supabase, Vercel's Marketplace) hand out
        URLs starting with postgres:// or postgresql://. SQLAlchemy needs to be told
        to use the psycopg 3 driver we install, so rewrite the scheme once here."""
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url

    @property
    def is_serverless(self) -> bool:
        """True when running as a Vercel Function (Vercel sets VERCEL=1)."""
        return os.environ.get("VERCEL") == "1"

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
