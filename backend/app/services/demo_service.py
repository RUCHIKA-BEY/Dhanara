"""Temporary demo accounts ("Try a demo account").

Each visitor who asks for a demo gets their own account, so visitors never see
or change each other's data. The account is filled with a believable learning
history by driving the *real* engines with scripted choices: the assessment
engine grades the scripted answers, the scoring engine computes the scores, the
learning service grades the quizzes and awards badges. Nothing on the dashboard
is a hard-coded number.

Demo accounts have no usable password, cannot change one, and are deleted
(with everything that belongs to them) after `demo_ttl_hours`.
"""

from dataclasses import dataclass
from datetime import timedelta

from fastapi import status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.dependencies import api_error
from app.core.security import hash_secret, new_mobile_id, new_session_token
from app.models import (
    Achievement,
    AIConversation,
    Question,
    AIMessage,
    FinancialProfile,
    LearningModule,
    Lesson,
    QuizResult,
    User,
    UserAchievement,
    UserProfile,
    UserProgress,
)
from app.schemas.assessment import AnswerIn
from app.services import ai_mentor_service, assessment_engine, learning_service
from app.services.auth_service import audit

DEMO_NAME = "Asha"


@dataclass(frozen=True)
class ScriptedAttempt:
    """How the demo learner answers one assessment attempt."""

    days_ago: int
    correct_topics: frozenset[str]  # literacy topics answered correctly
    likert: tuple[int, ...]  # the four agreement statements, 1-5
    slider: int  # the confidence slider, 0-100
    risk: tuple[str, ...]  # option keys for the five risk scenarios


# A learner who started out unsure and has clearly improved: the score history
# chart shows growth, while investments and insurance remain visible gaps.
ATTEMPTS = (
    ScriptedAttempt(
        days_ago=21,
        correct_topics=frozenset({"budgeting", "savings", "banking", "planning"}),
        likert=(2, 2, 3, 2),
        slider=35,
        risk=("b", "b", "c", "b", "c"),
    ),
    ScriptedAttempt(
        days_ago=2,
        correct_topics=frozenset(
            {"budgeting", "savings", "banking", "interest", "inflation", "credit", "loans", "planning"}
        ),
        likert=(4, 3, 4, 4),
        slider=65,
        risk=("b", "c", "c", "b", "c"),
    ),
)

# (module, lesson, days ago). Three consecutive days give a 3-day streak, and the
# whole "Money fundamentals" module is finished, which earns its badge.
LESSONS_DONE = (
    ("money-fundamentals", "income-and-expenses", 0),
    ("money-fundamentals", "interest-and-inflation", 1),
    ("saving-budgeting", "your-first-budget", 1),
    ("banking", "accounts-and-deposits", 2),
)

# (module, lesson, days ago, how many questions to answer wrongly)
QUIZZES_TAKEN = (
    ("money-fundamentals", "income-and-expenses", 0, 0),
    ("saving-budgeting", "your-first-budget", 1, 1),
)

MENTOR_QUESTION = "How do I start a budget?"

# When each badge was "earned" in the scripted story (days ago), so the activity
# feed reads like a real history instead of five badges all awarded just now.
BADGE_DAYS_AGO = {
    "first_assessment": ATTEMPTS[0].days_ago,
    "first_lesson": max(days for _, _, days in LESSONS_DONE),
}


def _moment(days_ago: int):
    # A few minutes in the past, so "today" never lands in the future.
    return utcnow() - timedelta(days=days_ago, minutes=5)


def _lesson(db: Session, module_slug: str, lesson_slug: str) -> Lesson:
    return db.scalar(
        select(Lesson)
        .join(LearningModule, Lesson.module_id == LearningModule.id)
        .where(LearningModule.slug == module_slug, Lesson.slug == lesson_slug)
    )


def _scripted_answer(question, attempt: ScriptedAttempt, index_in_dimension: int) -> AnswerIn:
    if question.qtype == "likert":
        return AnswerIn(question_id=question.id, value=attempt.likert[index_in_dimension])
    if question.qtype == "slider":
        return AnswerIn(question_id=question.id, value=attempt.slider)
    if question.dimension == "risk":
        return AnswerIn(question_id=question.id, selected=[attempt.risk[index_in_dimension]])
    correct = [o["key"] for o in question.options if o.get("correct")]
    if question.topic in attempt.correct_topics:
        return AnswerIn(question_id=question.id, selected=correct)
    wrong = next(o["key"] for o in question.options if not o.get("correct"))
    return AnswerIn(question_id=question.id, selected=[wrong])


def _take_assessment(db: Session, user: User, attempt: ScriptedAttempt) -> None:
    assessment = assessment_engine.start_assessment(db, user)
    asked: dict[str, int] = {}
    while (question := assessment_engine.select_next_question(db, assessment)) is not None:
        index = asked.get(question.dimension, 0)
        asked[question.dimension] = index + 1
        assessment_engine.submit_answer(db, assessment, _scripted_answer(question, attempt, index))
    assessment_engine.complete_assessment(db, user, assessment)

    finished = _moment(attempt.days_ago)
    assessment.started_at = finished - timedelta(minutes=12)
    assessment.completed_at = finished
    profile = db.scalar(
        select(FinancialProfile).where(FinancialProfile.assessment_id == assessment.id)
    )
    profile.created_at = finished
    db.commit()


def _learn(db: Session, user: User, language: str) -> None:
    for module_slug, lesson_slug, days_ago in LESSONS_DONE:
        lesson = _lesson(db, module_slug, lesson_slug)
        db.add(UserProgress(user_id=user.id, lesson_id=lesson.id, completed_at=_moment(days_ago)))
    db.commit()

    for module_slug, lesson_slug, days_ago, wrong_count in QUIZZES_TAKEN:
        lesson = _lesson(db, module_slug, lesson_slug)
        answers = {}
        for number, question in enumerate(lesson.quiz):
            correct = next(o["key"] for o in question["options"] if o.get("correct"))
            wrong = next(o["key"] for o in question["options"] if not o.get("correct"))
            answers[question["key"]] = wrong if number < wrong_count else correct
        learning_service.submit_quiz(db, user, lesson.id, answers, language)
        result = db.scalar(
            select(QuizResult)
            .where(QuizResult.user_id == user.id, QuizResult.lesson_id == lesson.id)
            .order_by(QuizResult.id.desc())
        )
        result.created_at = _moment(days_ago)
        db.commit()

    # Award anything the backdated history now qualifies for (the streak badge).
    learning_service.evaluate_achievements(db, user)
    for earned in db.scalars(
        select(UserAchievement)
        .join(Achievement, UserAchievement.achievement_id == Achievement.id)
        .where(UserAchievement.user_id == user.id, Achievement.code.in_(BADGE_DAYS_AGO))
    ):
        earned.earned_at = _moment(BADGE_DAYS_AGO[earned.achievement.code])
    db.commit()


def _ask_mentor(db: Session, user: User, language: str) -> None:
    # Always the built-in demo provider: creating a demo must not spend AI credits
    # or depend on an external service being up.
    ai_mentor_service.chat(
        db, user, MENTOR_QUESTION, None, language, provider=ai_mentor_service.DemoProvider()
    )
    for message in db.scalars(
        select(AIMessage)
        .join(AIConversation, AIMessage.conversation_id == AIConversation.id)
        .where(AIConversation.user_id == user.id)
    ):
        message.created_at = _moment(1)
    db.commit()


def delete_expired_demo_users(db: Session) -> int:
    """Delete demo accounts older than the time limit. Database cascades remove
    their sessions, assessments, progress and conversations too."""
    cutoff = utcnow() - timedelta(hours=get_settings().demo_ttl_hours)
    result = db.execute(
        delete(User).where(User.is_demo.is_(True), User.created_at < cutoff)
    )
    db.commit()
    return result.rowcount or 0


def _require_content(db: Session) -> None:
    """The demo replays the seeded questions and lessons. If the seed script has
    not been run on this database, say so instead of failing halfway through."""
    needed_lessons = {(m, l) for m, l, _ in LESSONS_DONE} | {(m, l) for m, l, _, _ in QUIZZES_TAKEN}
    has_questions = db.scalar(select(func.count()).select_from(Question)) > 0
    has_lessons = all(_lesson(db, module, lesson) is not None for module, lesson in needed_lessons)
    if not (has_questions and has_lessons):
        raise api_error(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "content_missing",
            "Learning content has not been loaded. Run the seed script (python -m app.seed.run).",
        )


def create_demo_user(db: Session, language: str, ip: str | None) -> User:
    """Create a private demo account with a realistic, engine-generated history."""
    _require_content(db)
    delete_expired_demo_users(db)

    for _ in range(5):  # retry on the (very unlikely) chance of an ID collision
        user = User(
            mobile_id=new_mobile_id(),
            display_name=DEMO_NAME,
            # Random secrets nobody knows: a demo cannot be logged into by password
            # or recovered, only used through the session it was created with.
            password_hash=hash_secret(new_session_token()),
            recovery_code_hash=hash_secret(new_session_token()),
            is_demo=True,
        )
        user.profile = UserProfile(
            preferred_language=language,
            age_bracket="25_34",
            education_level="graduate",
            employment_category="self_employed",
            financial_experience="some",
            learning_preference="examples",
            onboarding_completed=True,
        )
        db.add(user)
        try:
            db.flush()
            break
        except IntegrityError:
            db.rollback()
    audit(db, "demo_started", user, ip)
    db.commit()

    for attempt in ATTEMPTS:
        _take_assessment(db, user, attempt)
    _learn(db, user, language)
    _ask_mentor(db, user, language)
    return user

