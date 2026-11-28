"""Load questions, learning content and achievements into the database.

Run from the backend folder:   python -m app.seed.run

Idempotent: existing rows are updated in place, so it is safe to run again
after editing the content files.
"""

import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import hash_secret, new_recovery_code, normalize_recovery_code
from app.models import Achievement, LearningModule, Lesson, Question, User, UserConsent, UserProfile
from app.services.localization_service import CONTENT_DIR

ACHIEVEMENTS = {
    "first_assessment": 20,
    "first_lesson": 10,
    "five_lessons": 30,
    "module_complete": 40,
    "quiz_ace": 20,
    "streak_3": 30,
    "streak_7": 70,
}


def _load(name: str):
    return json.loads((CONTENT_DIR / name).read_text(encoding="utf-8"))


def seed_questions(db: Session) -> int:
    bank = _load("questions.json")
    version = bank["bank_version"]
    existing = {
        q.key: q for q in db.scalars(select(Question).where(Question.bank_version == version))
    }
    for position, item in enumerate(bank["questions"]):
        question = existing.get(item["key"]) or Question(bank_version=version, key=item["key"])
        question.dimension = item["dimension"]
        question.topic = item["topic"]
        question.difficulty = item["difficulty"]
        question.qtype = item["qtype"]
        question.prompt = item["prompt"]
        question.options = item["options"]
        question.position = position
        db.add(question)
    return len(bank["questions"])


def seed_learning(db: Session) -> int:
    modules = {m.slug: m for m in db.scalars(select(LearningModule))}
    lesson_count = 0
    for position, item in enumerate(_load("modules.json")):
        module = modules.get(item["slug"]) or LearningModule(slug=item["slug"])
        module.category = item["category"]
        module.title = item["title"]
        module.summary = item["summary"]
        module.level = item["level"]
        module.position = position
        module.prerequisite_slug = item["prerequisite_slug"]
        db.add(module)
        db.flush()

        lessons = {lesson.slug: lesson for lesson in module.lessons}
        for lesson_position, lesson_item in enumerate(item["lessons"]):
            lesson = lessons.get(lesson_item["slug"]) or Lesson(
                module_id=module.id, slug=lesson_item["slug"]
            )
            lesson.title = lesson_item["title"]
            lesson.position = lesson_position
            lesson.minutes = lesson_item["minutes"]
            lesson.content = lesson_item["content"]
            lesson.quiz = lesson_item["quiz"]
            db.add(lesson)
            lesson_count += 1
    return lesson_count


def seed_achievements(db: Session) -> None:
    existing = {a.code: a for a in db.scalars(select(Achievement))}
    for code, points in ACHIEVEMENTS.items():
        achievement = existing.get(code) or Achievement(code=code)
        achievement.points = points
        db.add(achievement)


def seed_demo_user(db: Session) -> str | None:
    """Create the demo account in development when DEMO_PASSWORD is set."""
    settings = get_settings()
    if settings.is_production or not settings.demo_password:
        return None
    if db.scalar(select(User).where(User.mobile_id == settings.demo_mobile_id)):
        return settings.demo_mobile_id
    user = User(
        mobile_id=settings.demo_mobile_id,
        display_name="Demo Learner",
        password_hash=hash_secret(settings.demo_password),
        recovery_code_hash=hash_secret(normalize_recovery_code(new_recovery_code())),
    )
    user.profile = UserProfile(preferred_language="en")
    db.add(user)
    db.flush()
    for consent_type in ("terms", "privacy"):
        db.add(UserConsent(user_id=user.id, consent_type=consent_type, granted=True))
    return settings.demo_mobile_id


def seed_all(db: Session) -> dict:
    summary = {
        "questions": seed_questions(db),
        "lessons": seed_learning(db),
        "demo_user": None,
    }
    seed_achievements(db)
    summary["demo_user"] = seed_demo_user(db)
    db.commit()
    return summary


if __name__ == "__main__":
    with SessionLocal() as session:
        result = seed_all(session)
    print(f"Seeded {result['questions']} questions and {result['lessons']} lessons.")
    if result["demo_user"]:
        print(f"Demo account ready: {result['demo_user']} (password: DEMO_PASSWORD in .env)")
