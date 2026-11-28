"""The signed-in user's own profile, consents, dashboard and deletion request.

There is deliberately no `/users/{id}` route: a user can only ever reach
their own record, identified by the session.
"""

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_session, get_current_user, get_language
from app.models import User, UserConsent, UserSession
from app.schemas.auth import ConsentOut, MessageResponse, ProfileUpdate, UserOut
from app.schemas.learning import DashboardOut
from app.services import auth_service, dashboard_service

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/me", response_model=UserOut)
def read_me(user: User = Depends(get_current_user)):
    return auth_service.to_user_out(user)


@router.put("/me", response_model=UserOut)
def update_me(data: ProfileUpdate, user: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    changes = data.model_dump(exclude_unset=True)

    if changes.get("display_name"):
        user.display_name = changes.pop("display_name").strip()
    else:
        changes.pop("display_name", None)

    communication = changes.pop("accept_communication", None)
    if communication is not None:
        auth_service.record_consent(db, user, "communication", communication)

    for field, value in changes.items():
        if value is not None:
            setattr(user.profile, field, value)

    db.commit()
    return auth_service.to_user_out(user)


@router.get("/me/dashboard", response_model=DashboardOut)
def dashboard(user: User = Depends(get_current_user), lang: str = Depends(get_language),
              db: Session = Depends(get_db)):
    return dashboard_service.build_dashboard(db, user, lang)


@router.get("/me/consents", response_model=list[ConsentOut])
def consents(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return list(
        db.scalars(
            select(UserConsent)
            .where(UserConsent.user_id == user.id)
            .order_by(UserConsent.created_at.desc(), UserConsent.id.desc())
        )
    )


@router.post("/me/deletion-request", response_model=MessageResponse)
def request_deletion(response: Response, session: UserSession = Depends(get_current_session),
                     db: Session = Depends(get_db)):
    """Flag the account for deletion and sign the user out everywhere."""
    user = session.user
    auth_service.request_deletion(db, user)
    user.is_active = False
    auth_service.revoke_all_sessions(db, user)
    db.commit()
    auth_service.clear_cookies(response)
    return MessageResponse(code="deletion_requested")
