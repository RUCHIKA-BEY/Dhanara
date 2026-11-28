"""Learning library, lessons, progress and quizzes."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, get_language
from app.models import User
from app.schemas.learning import (
    AchievementOut,
    LearningHistoryItem,
    LearningOverview,
    LessonDetail,
    ModuleDetail,
    ModuleSummary,
    ProgressIn,
    ProgressResult,
    QuizSubmitIn,
    QuizSubmitResult,
)
from app.services import learning_service as service

router = APIRouter(prefix="/api/learning", tags=["learning"])


@router.get("/modules", response_model=list[ModuleSummary])
def modules(user: User = Depends(get_current_user), lang: str = Depends(get_language),
            db: Session = Depends(get_db)):
    return service.list_modules(db, user, lang)


@router.get("/modules/{slug}", response_model=ModuleDetail)
def module_detail(slug: str, user: User = Depends(get_current_user),
                  lang: str = Depends(get_language), db: Session = Depends(get_db)):
    return service.get_module(db, user, slug, lang)


@router.get("/modules/{slug}/lessons/{lesson_slug}", response_model=LessonDetail)
def lesson_detail(slug: str, lesson_slug: str, user: User = Depends(get_current_user),
                  lang: str = Depends(get_language), db: Session = Depends(get_db)):
    return service.get_lesson(db, user, slug, lesson_slug, lang)


@router.post("/progress", response_model=ProgressResult)
def record_progress(data: ProgressIn, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    return service.complete_lesson(db, user, data.lesson_id)


@router.post("/quiz/submit", response_model=QuizSubmitResult)
def submit_quiz(data: QuizSubmitIn, user: User = Depends(get_current_user),
                lang: str = Depends(get_language), db: Session = Depends(get_db)):
    return service.submit_quiz(db, user, data.lesson_id, data.answers, lang)


@router.get("/overview", response_model=LearningOverview)
def overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.overview(db, user)


@router.get("/history", response_model=list[LearningHistoryItem])
def history(user: User = Depends(get_current_user), lang: str = Depends(get_language),
            db: Session = Depends(get_db)):
    return service.history(db, user, lang)


@router.get("/achievements", response_model=list[AchievementOut])
def achievements(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.list_achievements(db, user)
