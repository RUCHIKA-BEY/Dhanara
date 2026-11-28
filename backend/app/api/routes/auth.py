"""Authentication endpoints. Thin: validation in, service call, response out."""

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_client_ip, get_current_session, get_current_user
from app.core.rate_limit import rate_limit
from app.models import User, UserSession
from app.schemas.auth import (
    LoginRequest,
    MessageResponse,
    PasswordChangeRequest,
    PasswordResetRequest,
    PasswordResetResponse,
    RegisterRequest,
    RegisterResponse,
    UserOut,
)
from app.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("register", 10, 3600))],
)
def register(data: RegisterRequest, request: Request, response: Response,
             db: Session = Depends(get_db)):
    user, recovery_code = auth_service.register_user(db, data, get_client_ip(request))
    auth_service.start_session(db, user, response)
    return RegisterResponse(user=auth_service.to_user_out(user), recovery_code=recovery_code)


@router.post(
    "/login",
    response_model=UserOut,
    dependencies=[Depends(rate_limit("login", 10, 300))],
)
def login(data: LoginRequest, request: Request, response: Response,
          db: Session = Depends(get_db)):
    user = auth_service.authenticate(db, data.mobile_id, data.password, get_client_ip(request))
    auth_service.start_session(db, user, response)
    return auth_service.to_user_out(user)


@router.post("/logout", response_model=MessageResponse)
def logout(response: Response, session: UserSession = Depends(get_current_session),
           db: Session = Depends(get_db)):
    auth_service.end_session(db, session, response)
    return MessageResponse()


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return auth_service.to_user_out(user)


@router.post(
    "/password/reset",
    response_model=PasswordResetResponse,
    dependencies=[Depends(rate_limit("password_reset", 5, 900))],
)
def reset_password(data: PasswordResetRequest, request: Request, db: Session = Depends(get_db)):
    """Recover an account with the recovery code issued at registration."""
    next_code = auth_service.reset_password(
        db, data.mobile_id, data.recovery_code, data.new_password, get_client_ip(request)
    )
    return PasswordResetResponse(recovery_code=next_code)


@router.post("/password/change", response_model=MessageResponse)
def change_password(data: PasswordChangeRequest,
                    session: UserSession = Depends(get_current_session),
                    db: Session = Depends(get_db)):
    auth_service.change_password(db, session.user, data.current_password, data.new_password, session)
    return MessageResponse()
