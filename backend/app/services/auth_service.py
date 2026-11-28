"""Account lifecycle: register, log in, sessions, password recovery, deletion requests."""

from datetime import timedelta

from fastapi import Response, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.dependencies import api_error
from app.core.security import (
    hash_secret,
    hash_session_token,
    new_csrf_token,
    new_mobile_id,
    new_recovery_code,
    new_session_token,
    normalize_recovery_code,
    verify_secret,
)
from app.models import AuditLog, User, UserConsent, UserProfile, UserSession
from app.schemas.auth import RegisterRequest, UserOut

# Verifying against this when the ID is unknown keeps response time the same
# whether or not an account exists, so attackers cannot enumerate IDs by timing.
_DUMMY_HASH = hash_secret("dhanara-timing-equaliser")

INVALID_LOGIN = (status.HTTP_401_UNAUTHORIZED, "invalid_credentials", "Incorrect ID or password.")


def audit(db: Session, action: str, user: User | None = None, ip: str | None = None,
          detail: str | None = None) -> None:
    db.add(AuditLog(user_id=user.id if user else None, action=action, ip_address=ip, detail=detail))


def to_user_out(user: User) -> UserOut:
    return UserOut(
        mobile_id=user.mobile_id,
        display_name=user.display_name,
        created_at=user.created_at,
        deletion_requested=user.deletion_requested_at is not None,
        is_demo=user.is_demo,
        profile=user.profile,
    )


def record_consent(db: Session, user: User, consent_type: str, granted: bool) -> None:
    db.add(UserConsent(user_id=user.id, consent_type=consent_type, granted=granted))


def register_user(db: Session, data: RegisterRequest, ip: str | None) -> tuple[User, str]:
    """Create the account and return it with the plain recovery code (shown once)."""
    recovery_code = new_recovery_code()
    for _ in range(5):  # retry on the (very unlikely) chance of an ID collision
        user = User(
            mobile_id=new_mobile_id(),
            display_name=data.display_name,
            password_hash=hash_secret(data.password),
            recovery_code_hash=hash_secret(normalize_recovery_code(recovery_code)),
        )
        user.profile = UserProfile(preferred_language=data.preferred_language)
        db.add(user)
        try:
            db.flush()
            break
        except IntegrityError:
            db.rollback()
    else:
        raise api_error(status.HTTP_503_SERVICE_UNAVAILABLE, "try_again", "Please try again.")

    record_consent(db, user, "terms", True)
    record_consent(db, user, "privacy", True)
    record_consent(db, user, "communication", data.accept_communication)
    audit(db, "register", user, ip)
    db.commit()
    return user, recovery_code


def authenticate(db: Session, mobile_id: str, password: str, ip: str | None) -> User:
    user = db.scalar(select(User).where(User.mobile_id == mobile_id.strip().upper()))
    if user is None:
        verify_secret(password, _DUMMY_HASH)
        raise api_error(*INVALID_LOGIN)
    if not verify_secret(password, user.password_hash) or not user.is_active:
        audit(db, "login_failed", user, ip)
        db.commit()
        raise api_error(*INVALID_LOGIN)
    audit(db, "login", user, ip)
    db.commit()
    return user


def start_session(db: Session, user: User, response: Response,
                  ttl_hours: int | None = None) -> None:
    """Create a session row and set the session + CSRF cookies on the response."""
    settings = get_settings()
    token = new_session_token()
    csrf = new_csrf_token()
    ttl = timedelta(hours=ttl_hours or settings.session_ttl_hours)
    db.add(
        UserSession(
            user_id=user.id,
            token_hash=hash_session_token(token),
            csrf_token=csrf,
            expires_at=utcnow() + ttl,
        )
    )
    db.commit()

    common = {
        "max_age": int(ttl.total_seconds()),
        "samesite": "lax",
        "secure": settings.is_production,  # HTTPS-only in production
        "path": "/",
    }
    response.set_cookie(settings.session_cookie_name, token, httponly=True, **common)
    # Readable by JavaScript on purpose: the client echoes it in X-CSRF-Token.
    response.set_cookie(settings.csrf_cookie_name, csrf, httponly=False, **common)


def clear_cookies(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(settings.session_cookie_name, path="/")
    response.delete_cookie(settings.csrf_cookie_name, path="/")


def end_session(db: Session, session: UserSession, response: Response) -> None:
    audit(db, "logout", session.user)
    db.delete(session)
    db.commit()
    clear_cookies(response)


def revoke_all_sessions(db: Session, user: User) -> None:
    db.execute(delete(UserSession).where(UserSession.user_id == user.id))


def reset_password(db: Session, mobile_id: str, recovery_code: str, new_password: str,
                   ip: str | None) -> str:
    """Reset with the recovery code. The code is single-use: a new one is returned."""
    invalid = api_error(status.HTTP_400_BAD_REQUEST, "invalid_recovery",
                        "The ID or recovery code is not correct.")
    user = db.scalar(select(User).where(User.mobile_id == mobile_id.strip().upper()))
    if user is None:
        verify_secret(recovery_code, _DUMMY_HASH)
        raise invalid
    if not verify_secret(normalize_recovery_code(recovery_code), user.recovery_code_hash):
        audit(db, "password_reset_failed", user, ip)
        db.commit()
        raise invalid

    next_code = new_recovery_code()
    user.password_hash = hash_secret(new_password)
    user.recovery_code_hash = hash_secret(normalize_recovery_code(next_code))
    revoke_all_sessions(db, user)
    audit(db, "password_reset", user, ip)
    db.commit()
    return next_code


def change_password(db: Session, user: User, current: str, new: str,
                    keep_session: UserSession) -> None:
    if user.is_demo:
        # Shared-looking demo data must not become someone's private account.
        raise api_error(status.HTTP_403_FORBIDDEN, "demo_restricted",
                        "This is not available in a demo account.")
    if not verify_secret(current, user.password_hash):
        raise api_error(status.HTTP_400_BAD_REQUEST, "wrong_password",
                        "Your current password is not correct.")
    user.password_hash = hash_secret(new)
    # Sign out every other device, keep this one.
    db.execute(
        delete(UserSession).where(
            UserSession.user_id == user.id, UserSession.id != keep_session.id
        )
    )
    audit(db, "password_changed", user)
    db.commit()


def request_deletion(db: Session, user: User) -> None:
    user.deletion_requested_at = utcnow()
    audit(db, "deletion_requested", user)
    db.commit()
