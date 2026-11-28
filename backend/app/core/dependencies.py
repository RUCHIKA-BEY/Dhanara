"""Shared FastAPI dependencies: the current user, CSRF checking and request language."""

import secrets

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.client_ip import client_ip
from app.core.config import DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, get_settings
from app.core.database import as_utc, get_db, utcnow
from app.core.security import hash_session_token
from app.models import User, UserSession

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def api_error(status_code: int, code: str, message: str) -> HTTPException:
    """Every error body has the same shape: {"code": ..., "message": ...}."""
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def get_client_ip(request: Request) -> str | None:
    return client_ip(request)


def get_current_session(request: Request, db: Session = Depends(get_db)) -> UserSession:
    settings = get_settings()
    token = request.cookies.get(settings.session_cookie_name)
    unauthenticated = api_error(status.HTTP_401_UNAUTHORIZED, "not_authenticated", "Please log in.")
    if not token:
        raise unauthenticated

    session = db.scalar(
        select(UserSession).where(UserSession.token_hash == hash_session_token(token))
    )
    if session is None or as_utc(session.expires_at) < utcnow() or not session.user.is_active:
        raise unauthenticated

    # CSRF (double submit): a forged cross-site request can make the browser send
    # the cookie, but it cannot read the token and therefore cannot set this header.
    if request.method not in SAFE_METHODS:
        sent = request.headers.get("X-CSRF-Token", "")
        if not secrets.compare_digest(sent, session.csrf_token):
            raise api_error(status.HTTP_403_FORBIDDEN, "csrf_failed", "Security check failed.")
    return session


def get_current_user(session: UserSession = Depends(get_current_session)) -> User:
    return session.user


def get_language(request: Request) -> str:
    """Language for content in this response. The UI sends its current locale."""
    requested = request.headers.get("X-Language", "").lower()
    return requested if requested in SUPPORTED_LANGUAGES else DEFAULT_LANGUAGE
