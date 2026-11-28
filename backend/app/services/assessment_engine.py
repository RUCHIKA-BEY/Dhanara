"""Adaptive assessment flow: which question comes next, saving answers, finishing.

The flow is a deterministic function of the answers already stored, so an
interrupted assessment resumes exactly where it stopped:

    answers  0-9   literacy, one per topic in LITERACY_TOPICS order
                   difficulty: hard (2) after a correct answer, easy (1) after a wrong one
    answers 10-14  confidence statements, in bank order
    answers 15-19  risk scenarios, in bank order
"""

import uuid

from fastapi import status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.dependencies import api_error
from app.models import (
    Assessment,
    AssessmentResponse,
    AssessmentScore,
    FinancialProfile,
    Question,
    Recommendation,
    User,
)
from app.schemas.assessment import (
    AnswerIn,
    AssessmentOut,
    HistoryItem,
    NextQuestionOut,
    ProgressOut,
    QuestionOut,
    RecommendationOut,
    ResultsOut,
)
from app.services import learning_service, scoring_engine
from app.services.financial_intelligence import build_profile
from app.services.localization_service import tr
from app.services.recommendation_engine import recommend_modules
from app.services.scoring_engine import GradedResponse, InvalidAnswer

CURRENT_BANK_VERSION = "v1"

LITERACY_TOPICS = [
    "budgeting", "savings", "banking", "interest", "inflation",
    "credit", "loans", "insurance", "investments", "planning",
]
CONFIDENCE_COUNT = 5
RISK_COUNT = 5
TOTAL_QUESTIONS = len(LITERACY_TOPICS) + CONFIDENCE_COUNT + RISK_COUNT

# Reviewing would let a user change an answer that already decided later questions.
ALLOW_REVIEW = False


def _progress(assessment: Assessment) -> ProgressOut:
    return ProgressOut(answered=len(assessment.responses), total=TOTAL_QUESTIONS)


def to_assessment_out(assessment: Assessment) -> AssessmentOut:
    return AssessmentOut(
        id=assessment.id,
        status=assessment.status,
        started_at=assessment.started_at,
        completed_at=assessment.completed_at,
        progress=_progress(assessment),
        allow_review=ALLOW_REVIEW,
    )


def get_owned_assessment(db: Session, user: User, assessment_id: uuid.UUID) -> Assessment:
    """Load an attempt only if it belongs to this user.

    Another user's attempt gets the same 404 as a missing one, so the API does
    not reveal which IDs exist.
    """
    assessment = db.scalar(
        select(Assessment).where(Assessment.id == assessment_id, Assessment.user_id == user.id)
    )
    if assessment is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "not_found", "Assessment not found.")
    return assessment


def start_assessment(db: Session, user: User) -> Assessment:
    """Start a new attempt, or resume the unfinished one if there is one."""
    unfinished = db.scalar(
        select(Assessment).where(
            Assessment.user_id == user.id, Assessment.status == "in_progress"
        )
    )
    if unfinished:
        return unfinished

    assessment = Assessment(
        user_id=user.id,
        bank_version=CURRENT_BANK_VERSION,
        starts_hard=user.profile.financial_experience == "experienced",
    )
    db.add(assessment)
    db.commit()
    return assessment


def _bank(db: Session, assessment: Assessment, dimension: str) -> list[Question]:
    return list(
        db.scalars(
            select(Question)
            .where(
                Question.bank_version == assessment.bank_version,
                Question.dimension == dimension,
                Question.active.is_(True),
            )
            .order_by(Question.position)
        )
    )


def select_next_question(db: Session, assessment: Assessment) -> Question | None:
    """The single question this attempt should answer next, or None when finished."""
    answered = len(assessment.responses)

    if answered < len(LITERACY_TOPICS):
        topic = LITERACY_TOPICS[answered]
        if answered == 0:
            difficulty = 2 if assessment.starts_hard else 1
        else:
            difficulty = 2 if assessment.responses[-1].is_correct else 1
        return db.scalar(
            select(Question).where(
                Question.bank_version == assessment.bank_version,
                Question.dimension == "literacy",
                Question.topic == topic,
                Question.difficulty == difficulty,
            )
        )

    answered -= len(LITERACY_TOPICS)
    if answered < CONFIDENCE_COUNT:
        return _bank(db, assessment, "confidence")[answered]

    answered -= CONFIDENCE_COUNT
    if answered < RISK_COUNT:
        return _bank(db, assessment, "risk")[answered]
    return None


def _question_out(question: Question, lang: str) -> QuestionOut:
    if question.qtype == "likert":
        # All Likert questions share the same five labels.
        options = [
            {"key": str(n), "text": tr(f"likert.{n}", lang, label)}
            for n, label in enumerate(
                ["Strongly disagree", "Disagree", "Not sure", "Agree", "Strongly agree"], start=1
            )
        ]
    else:
        options = [
            {"key": o["key"], "text": tr(f"q.{question.key}.{o['key']}", lang, o["text"])}
            for o in question.options
        ]
    return QuestionOut(
        id=question.id,
        dimension=question.dimension,
        topic=question.topic,
        qtype=question.qtype,
        prompt=tr(f"q.{question.key}.prompt", lang, question.prompt),
        options=options,
    )


def next_question(db: Session, assessment: Assessment, lang: str) -> NextQuestionOut:
    question = None
    if assessment.status == "in_progress":
        question = select_next_question(db, assessment)
    return NextQuestionOut(
        done=question is None,
        question=_question_out(question, lang) if question else None,
        progress=_progress(assessment),
        allow_review=ALLOW_REVIEW,
    )


def submit_answer(db: Session, assessment: Assessment, answer: AnswerIn) -> ProgressOut:
    if assessment.status != "in_progress":
        raise api_error(status.HTTP_409_CONFLICT, "assessment_completed",
                        "This assessment is already complete.")

    expected = select_next_question(db, assessment)
    # Only the current question can be answered. This also rejects duplicate
    # submissions (double clicks, retries): by then the question is no longer current.
    if expected is None or expected.id != answer.question_id:
        raise api_error(status.HTTP_409_CONFLICT, "not_current_question",
                        "That question has already been answered.")

    try:
        grade = scoring_engine.grade_answer(
            expected.dimension, expected.qtype, expected.difficulty, expected.options,
            answer.selected, answer.value,
        )
    except InvalidAnswer as error:
        raise api_error(422, "invalid_answer", str(error)) from error

    stored = {"selected": answer.selected} if answer.selected else {"value": answer.value}
    assessment.responses.append(
        AssessmentResponse(
            question_id=expected.id,
            sequence=len(assessment.responses) + 1,
            answer=stored,
            is_correct=grade.is_correct,
            points=grade.points,
            max_points=grade.max_points,
        )
    )
    try:
        db.commit()
    except IntegrityError as error:
        # Two identical requests raced; the unique constraint let only one through.
        db.rollback()
        raise api_error(status.HTTP_409_CONFLICT, "not_current_question",
                        "That question has already been answered.") from error
    return _progress(assessment)


def complete_assessment(db: Session, user: User, assessment: Assessment) -> None:
    """Score the attempt, derive the profile and recommendations. Idempotent."""
    if assessment.status == "completed":
        return
    if len(assessment.responses) < TOTAL_QUESTIONS:
        raise api_error(status.HTTP_409_CONFLICT, "assessment_incomplete",
                        "Please answer all questions first.")

    scores = scoring_engine.compute_scores(
        [
            GradedResponse(
                dimension=r.question.dimension,
                topic=r.question.topic,
                difficulty=r.question.difficulty,
                is_correct=r.is_correct,
                points=r.points,
                max_points=r.max_points,
            )
            for r in assessment.responses
        ]
    )
    assessment.score = AssessmentScore(
        literacy_score=scores.literacy,
        confidence_score=scores.confidence,
        risk_score=scores.risk,
        risk_profile=scores.risk_profile,
        topic_scores=scores.topic_scores,
    )

    profile = build_profile(scores.literacy, scores.confidence, scores.risk, scores.topic_scores)
    db.add(
        FinancialProfile(
            user_id=user.id,
            assessment_id=assessment.id,
            profile_type=profile.profile_type,
            strengths=profile.strengths,
            gaps=profile.gaps,
            insights=profile.insights,
        )
    )

    module_ids = {m.slug: m.id for m in learning_service._all_modules(db)}
    for priority, (slug, reason) in enumerate(recommend_modules(profile), start=1):
        if slug in module_ids:
            db.add(
                Recommendation(
                    user_id=user.id,
                    assessment_id=assessment.id,
                    module_id=module_ids[slug],
                    reason_code=reason,
                    priority=priority,
                )
            )

    assessment.status = "completed"
    assessment.completed_at = utcnow()
    db.flush()
    learning_service.evaluate_achievements(db, user)
    db.commit()


def get_results(db: Session, user: User, assessment: Assessment, lang: str) -> ResultsOut:
    if assessment.status != "completed" or assessment.score is None:
        raise api_error(status.HTTP_409_CONFLICT, "assessment_incomplete",
                        "Results are available once the assessment is complete.")

    profile = db.scalar(
        select(FinancialProfile).where(FinancialProfile.assessment_id == assessment.id)
    )
    recommendations = list(
        db.scalars(
            select(Recommendation)
            .where(Recommendation.assessment_id == assessment.id)
            .order_by(Recommendation.priority)
        )
    )
    summaries = {
        s.id: s for s in learning_service.list_modules(db, user, lang)
    }
    score = assessment.score
    return ResultsOut(
        assessment_id=assessment.id,
        completed_at=assessment.completed_at,
        literacy_score=score.literacy_score,
        confidence_score=score.confidence_score,
        risk_score=score.risk_score,
        risk_profile=score.risk_profile,
        topic_scores=score.topic_scores,
        profile_type=profile.profile_type,
        strengths=profile.strengths,
        gaps=profile.gaps,
        insights=profile.insights,
        recommendations=[
            RecommendationOut(
                reason_code=r.reason_code, priority=r.priority, module=summaries[r.module_id]
            )
            for r in recommendations
            if r.module_id in summaries
        ],
    )


def latest_completed(db: Session, user: User) -> Assessment | None:
    return db.scalar(
        select(Assessment)
        .where(Assessment.user_id == user.id, Assessment.status == "completed")
        .order_by(Assessment.completed_at.desc())
        .limit(1)
    )


def history(db: Session, user: User) -> list[HistoryItem]:
    attempts = db.scalars(
        select(Assessment)
        .where(Assessment.user_id == user.id)
        .order_by(Assessment.started_at.desc())
    )
    return [
        HistoryItem(
            assessment_id=a.id,
            status=a.status,
            started_at=a.started_at,
            completed_at=a.completed_at,
            literacy_score=a.score.literacy_score if a.score else None,
            confidence_score=a.score.confidence_score if a.score else None,
            risk_profile=a.score.risk_profile if a.score else None,
        )
        for a in attempts
    ]
