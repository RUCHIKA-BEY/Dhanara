"""Learning library, lesson completion, quiz grading, streaks, points and achievements."""

from datetime import date, datetime, timedelta, timezone

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import as_utc
from app.core.dependencies import api_error
from app.models import (
    Achievement,
    Assessment,
    LearningModule,
    Lesson,
    QuizResult,
    User,
    UserAchievement,
    UserProgress,
)
from app.schemas.learning import (
    AchievementOut,
    LearningHistoryItem,
    LearningOverview,
    LessonDetail,
    LessonSummary,
    ModuleDetail,
    ModuleSummary,
    ProgressResult,
    QuizAnswerFeedback,
    QuizSubmitResult,
    TopicProgress,
)
from app.services.localization_service import has_translation, tr

# Streak days are counted in Indian Standard Time, where the users are.
APP_TIMEZONE = timezone(timedelta(hours=5, minutes=30))

POINTS_PER_LESSON = 10
POINTS_PER_QUIZ_ANSWER = 5


def _not_found(what: str):
    return api_error(status.HTTP_404_NOT_FOUND, "not_found", f"{what} not found.")


# ---------------------------------------------------------------- queries

def _all_modules(db: Session) -> list[LearningModule]:
    return list(
        db.scalars(
            select(LearningModule)
            .options(selectinload(LearningModule.lessons))
            .order_by(LearningModule.position)
        )
    )


def completed_lesson_ids(db: Session, user: User) -> set[int]:
    return set(db.scalars(select(UserProgress.lesson_id).where(UserProgress.user_id == user.id)))


def _best_quiz_percent(db: Session, user: User) -> dict[int, int]:
    """Best quiz result per lesson, as a percentage."""
    best: dict[int, int] = {}
    for result in db.scalars(select(QuizResult).where(QuizResult.user_id == user.id)):
        percent = round(100 * result.correct / result.total) if result.total else 0
        best[result.lesson_id] = max(best.get(result.lesson_id, 0), percent)
    return best


# ---------------------------------------------------------------- builders

def build_module_summary(module: LearningModule, done: set[int], lang: str,
                         by_slug: dict[str, LearningModule]) -> ModuleSummary:
    prerequisite = by_slug.get(module.prerequisite_slug or "")
    return ModuleSummary(
        id=module.id,
        slug=module.slug,
        category=module.category,
        title=tr(f"m.{module.slug}.title", lang, module.title),
        summary=tr(f"m.{module.slug}.summary", lang, module.summary),
        level=module.level,
        lesson_count=len(module.lessons),
        completed_lessons=sum(1 for lesson in module.lessons if lesson.id in done),
        estimated_minutes=sum(lesson.minutes for lesson in module.lessons),
        prerequisite_slug=prerequisite.slug if prerequisite else None,
        prerequisite_title=(
            tr(f"m.{prerequisite.slug}.title", lang, prerequisite.title) if prerequisite else None
        ),
        # A prerequisite is a suggestion, shown in the UI; lessons are never locked.
        prerequisite_met=(
            prerequisite is None or all(lesson.id in done for lesson in prerequisite.lessons)
        ),
    )


def _lesson_summary(lesson: Lesson, module_slug: str, done: set[int], best: dict[int, int],
                    lang: str) -> LessonSummary:
    return LessonSummary(
        id=lesson.id,
        slug=lesson.slug,
        title=tr(f"l.{module_slug}.{lesson.slug}.title", lang, lesson.title),
        minutes=lesson.minutes,
        completed=lesson.id in done,
        best_quiz_percent=best.get(lesson.id),
    )


def list_modules(db: Session, user: User, lang: str) -> list[ModuleSummary]:
    modules = _all_modules(db)
    done = completed_lesson_ids(db, user)
    by_slug = {module.slug: module for module in modules}
    return [build_module_summary(module, done, lang, by_slug) for module in modules]


def summaries_for_slugs(db: Session, user: User, lang: str, slugs: list[str]) -> list[ModuleSummary]:
    by_slug = {summary.slug: summary for summary in list_modules(db, user, lang)}
    return [by_slug[slug] for slug in slugs if slug in by_slug]


def get_module(db: Session, user: User, slug: str, lang: str) -> ModuleDetail:
    modules = _all_modules(db)
    by_slug = {module.slug: module for module in modules}
    module = by_slug.get(slug)
    if module is None:
        raise _not_found("Module")
    done = completed_lesson_ids(db, user)
    best = _best_quiz_percent(db, user)
    summary = build_module_summary(module, done, lang, by_slug)
    return ModuleDetail(
        **summary.model_dump(),
        lessons=[_lesson_summary(lesson, slug, done, best, lang) for lesson in module.lessons],
    )


def get_lesson(db: Session, user: User, module_slug: str, lesson_slug: str,
               lang: str) -> LessonDetail:
    module = db.scalar(
        select(LearningModule)
        .options(selectinload(LearningModule.lessons))
        .where(LearningModule.slug == module_slug)
    )
    lesson = next((item for item in module.lessons if item.slug == lesson_slug), None) if module else None
    if lesson is None:
        raise _not_found("Lesson")

    prefix = f"l.{module_slug}.{lesson_slug}"
    content = lesson.content
    done = completed_lesson_ids(db, user)
    summary = _lesson_summary(lesson, module_slug, done, _best_quiz_percent(db, user), lang)
    later = [item for item in module.lessons if item.position > lesson.position]

    return LessonDetail(
        **summary.model_dump(),
        module_slug=module_slug,
        module_title=tr(f"m.{module_slug}.title", lang, module.title),
        intro=tr(f"{prefix}.intro", lang, content["intro"]),
        sections=[
            {
                "heading": tr(f"{prefix}.s{index}.h", lang, section["heading"]),
                "body": tr(f"{prefix}.s{index}.b", lang, section["body"]),
            }
            for index, section in enumerate(content["sections"])
        ],
        example=tr(f"{prefix}.example", lang, content["example"]),
        takeaways=[
            tr(f"{prefix}.t{index}", lang, text) for index, text in enumerate(content["takeaways"])
        ],
        # The correct option and explanation stay on the server until submission.
        quiz=[
            {
                "key": question["key"],
                "prompt": tr(f"{prefix}.q.{question['key']}.prompt", lang, question["prompt"]),
                "options": [
                    {
                        "key": option["key"],
                        "text": tr(f"{prefix}.q.{question['key']}.{option['key']}", lang, option["text"]),
                    }
                    for option in question["options"]
                ],
            }
            for question in lesson.quiz
        ],
        body_translated=has_translation(f"{prefix}.intro", lang),
        next_lesson_slug=later[0].slug if later else None,
    )


# ---------------------------------------------------------------- progress

def complete_lesson(db: Session, user: User, lesson_id: int) -> ProgressResult:
    """Mark a lesson complete. Safe to call twice: the second call changes nothing."""
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise _not_found("Lesson")

    already = db.scalar(
        select(UserProgress).where(
            UserProgress.user_id == user.id, UserProgress.lesson_id == lesson_id
        )
    )
    if already is None:
        db.add(UserProgress(user_id=user.id, lesson_id=lesson_id))
        db.flush()

    done = completed_lesson_ids(db, user)
    module_completed = all(item.id in done for item in lesson.module.lessons)
    new_achievements = evaluate_achievements(db, user)
    db.commit()
    return ProgressResult(
        lesson_id=lesson_id,
        completed=True,
        module_completed=module_completed,
        new_achievements=new_achievements,
    )


def submit_quiz(db: Session, user: User, lesson_id: int, answers: dict[str, str],
                lang: str) -> QuizSubmitResult:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise _not_found("Lesson")
    if not lesson.quiz:
        raise api_error(status.HTTP_400_BAD_REQUEST, "no_quiz", "This lesson has no quiz.")

    prefix = f"l.{lesson.module.slug}.{lesson.slug}"
    feedback = []
    for question in lesson.quiz:
        if question["key"] not in answers:
            raise api_error(422, "incomplete_quiz",
                            "Please answer every question.")
        correct_option = next(o["key"] for o in question["options"] if o.get("correct"))
        feedback.append(
            QuizAnswerFeedback(
                key=question["key"],
                correct=answers[question["key"]] == correct_option,
                correct_option=correct_option,
                explanation=tr(f"{prefix}.q.{question['key']}.why", lang, question["explanation"]),
            )
        )

    correct = sum(1 for item in feedback if item.correct)
    total = len(feedback)
    db.add(QuizResult(user_id=user.id, lesson_id=lesson_id, correct=correct, total=total))
    db.flush()
    new_achievements = evaluate_achievements(db, user)
    db.commit()
    return QuizSubmitResult(
        correct=correct,
        total=total,
        percent=round(100 * correct / total),
        feedback=feedback,
        new_achievements=new_achievements,
    )


# ---------------------------------------------------------------- streaks and points

def _local_day(moment: datetime) -> date:
    return as_utc(moment).astimezone(APP_TIMEZONE).date()


def calculate_streak(active_days: set[date], today: date) -> int:
    """Consecutive active days ending today (or yesterday, so a streak is not
    shown as broken before the user has had a chance to learn today)."""
    cursor = today if today in active_days else today - timedelta(days=1)
    streak = 0
    while cursor in active_days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def current_streak(db: Session, user: User) -> int:
    moments = list(
        db.scalars(select(UserProgress.completed_at).where(UserProgress.user_id == user.id))
    )
    moments += db.scalars(select(QuizResult.created_at).where(QuizResult.user_id == user.id))
    moments += db.scalars(
        select(Assessment.completed_at).where(
            Assessment.user_id == user.id, Assessment.completed_at.is_not(None)
        )
    )
    today = datetime.now(APP_TIMEZONE).date()
    return calculate_streak({_local_day(moment) for moment in moments}, today)


def total_points(db: Session, user: User) -> int:
    lessons_done = db.scalar(
        select(func.count()).select_from(UserProgress).where(UserProgress.user_id == user.id)
    )
    best_correct: dict[int, int] = {}
    for result in db.scalars(select(QuizResult).where(QuizResult.user_id == user.id)):
        best_correct[result.lesson_id] = max(best_correct.get(result.lesson_id, 0), result.correct)
    badge_points = db.scalar(
        select(func.coalesce(func.sum(Achievement.points), 0))
        .join(UserAchievement, UserAchievement.achievement_id == Achievement.id)
        .where(UserAchievement.user_id == user.id)
    )
    return (
        lessons_done * POINTS_PER_LESSON
        + sum(best_correct.values()) * POINTS_PER_QUIZ_ANSWER
        + badge_points
    )


def overview(db: Session, user: User) -> LearningOverview:
    modules = _all_modules(db)
    done = completed_lesson_ids(db, user)
    by_category: dict[str, TopicProgress] = {}
    for module in modules:
        entry = by_category.setdefault(
            module.category, TopicProgress(category=module.category, completed=0, total=0)
        )
        entry.total += len(module.lessons)
        entry.completed += sum(1 for lesson in module.lessons if lesson.id in done)

    total = sum(entry.total for entry in by_category.values())
    completed = sum(entry.completed for entry in by_category.values())
    return LearningOverview(
        completed_lessons=completed,
        total_lessons=total,
        percent=round(100 * completed / total) if total else 0,
        streak_days=current_streak(db, user),
        points=total_points(db, user),
        by_category=list(by_category.values()),
    )


def history(db: Session, user: User, lang: str) -> list[LearningHistoryItem]:
    items: list[LearningHistoryItem] = []

    def add(kind: str, lesson: Lesson, at: datetime, quiz_percent: int | None) -> None:
        slug = lesson.module.slug
        items.append(
            LearningHistoryItem(
                kind=kind,
                lesson_title=tr(f"l.{slug}.{lesson.slug}.title", lang, lesson.title),
                module_slug=slug,
                lesson_slug=lesson.slug,
                at=as_utc(at),
                quiz_percent=quiz_percent,
            )
        )

    for progress in db.scalars(select(UserProgress).where(UserProgress.user_id == user.id)):
        add("lesson_completed", progress.lesson, progress.completed_at, None)
    for result in db.scalars(select(QuizResult).where(QuizResult.user_id == user.id)):
        percent = round(100 * result.correct / result.total) if result.total else 0
        add("quiz_taken", result.lesson, result.created_at, percent)
    return sorted(items, key=lambda item: item.at, reverse=True)


# ---------------------------------------------------------------- achievements

def list_achievements(db: Session, user: User) -> list[AchievementOut]:
    earned = {
        row.achievement_id: row.earned_at
        for row in db.scalars(select(UserAchievement).where(UserAchievement.user_id == user.id))
    }
    return [
        AchievementOut(
            code=achievement.code,
            points=achievement.points,
            earned=achievement.id in earned,
            earned_at=earned.get(achievement.id),
        )
        for achievement in db.scalars(select(Achievement).order_by(Achievement.id))
    ]


def evaluate_achievements(db: Session, user: User) -> list[str]:
    """Award any badge whose rule is now satisfied. Returns the newly earned codes.

    The caller commits. Rules are simple facts about stored records, so they can
    be re-evaluated at any time without double-awarding.
    """
    done = completed_lesson_ids(db, user)
    modules = _all_modules(db)
    has_perfect_quiz = db.scalar(
        select(func.count()).select_from(QuizResult).where(
            QuizResult.user_id == user.id, QuizResult.correct == QuizResult.total
        )
    )
    has_assessment = db.scalar(
        select(func.count()).select_from(Assessment).where(
            Assessment.user_id == user.id, Assessment.status == "completed"
        )
    )
    streak = current_streak(db, user)

    satisfied = {
        "first_assessment": has_assessment > 0,
        "first_lesson": len(done) >= 1,
        "five_lessons": len(done) >= 5,
        "module_complete": any(
            module.lessons and all(lesson.id in done for lesson in module.lessons)
            for module in modules
        ),
        "quiz_ace": has_perfect_quiz > 0,
        "streak_3": streak >= 3,
        "streak_7": streak >= 7,
    }

    already = set(
        db.scalars(
            select(Achievement.code)
            .join(UserAchievement, UserAchievement.achievement_id == Achievement.id)
            .where(UserAchievement.user_id == user.id)
        )
    )
    newly_earned = []
    for achievement in db.scalars(select(Achievement)):
        if satisfied.get(achievement.code) and achievement.code not in already:
            db.add(UserAchievement(user_id=user.id, achievement_id=achievement.id))
            newly_earned.append(achievement.code)
    db.flush()
    return newly_earned
