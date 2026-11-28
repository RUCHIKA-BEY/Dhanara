"""Assessment endpoints. Every attempt is looked up through its owner."""

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, get_language
from app.models import User
from app.schemas.assessment import (
    AnswerIn,
    AssessmentOut,
    HistoryItem,
    NextQuestionOut,
    ProgressOut,
    ResultsOut,
)
from app.services import assessment_engine as engine

router = APIRouter(prefix="/api/assessments", tags=["assessments"])


@router.post("/start", response_model=AssessmentOut, status_code=status.HTTP_201_CREATED)
def start(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Start a new attempt, or return the unfinished one so it can be resumed."""
    return engine.to_assessment_out(engine.start_assessment(db, user))


@router.get("/history", response_model=list[HistoryItem])
def history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return engine.history(db, user)


@router.get("/{assessment_id}/next-question", response_model=NextQuestionOut)
def next_question(assessment_id: uuid.UUID, user: User = Depends(get_current_user),
                  lang: str = Depends(get_language), db: Session = Depends(get_db)):
    assessment = engine.get_owned_assessment(db, user, assessment_id)
    return engine.next_question(db, assessment, lang)


@router.post("/{assessment_id}/answer", response_model=ProgressOut)
def answer(assessment_id: uuid.UUID, data: AnswerIn, user: User = Depends(get_current_user),
           db: Session = Depends(get_db)):
    assessment = engine.get_owned_assessment(db, user, assessment_id)
    return engine.submit_answer(db, assessment, data)


@router.post("/{assessment_id}/complete", response_model=ResultsOut)
def complete(assessment_id: uuid.UUID, user: User = Depends(get_current_user),
             lang: str = Depends(get_language), db: Session = Depends(get_db)):
    assessment = engine.get_owned_assessment(db, user, assessment_id)
    engine.complete_assessment(db, user, assessment)
    return engine.get_results(db, user, assessment, lang)


@router.get("/{assessment_id}/results", response_model=ResultsOut)
def results(assessment_id: uuid.UUID, user: User = Depends(get_current_user),
            lang: str = Depends(get_language), db: Session = Depends(get_db)):
    assessment = engine.get_owned_assessment(db, user, assessment_id)
    return engine.get_results(db, user, assessment, lang)
