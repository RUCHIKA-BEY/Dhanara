"""Aggregates everything the dashboard shows into one response (one round trip)."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import as_utc
from app.models import Assessment, FinancialProfile, Recommendation, User, UserAchievement
from app.schemas.learning import ActivityItem, DashboardOut, ScorePoint
from app.services import learning_service

STARTER_MODULES = ["money-fundamentals", "saving-budgeting"]
RECENT_ACTIVITY_LIMIT = 6


def build_dashboard(db: Session, user: User, lang: str) -> DashboardOut:
    completed = list(
        db.scalars(
            select(Assessment)
            .where(Assessment.user_id == user.id, Assessment.status == "completed")
            .order_by(Assessment.completed_at)
        )
    )
    latest = completed[-1] if completed else None
    in_progress = db.scalar(
        select(Assessment.id).where(
            Assessment.user_id == user.id, Assessment.status == "in_progress"
        )
    )

    profile = None
    reasons: dict[str, str] = {}
    recommended_slugs = STARTER_MODULES
    if latest:
        profile = db.scalar(
            select(FinancialProfile).where(FinancialProfile.assessment_id == latest.id)
        )
        recommendations = list(
            db.scalars(
                select(Recommendation)
                .where(Recommendation.assessment_id == latest.id)
                .order_by(Recommendation.priority)
            )
        )
        recommended_slugs = [r.module.slug for r in recommendations]
        reasons = {r.module.slug: r.reason_code for r in recommendations}

    # Modules the user has already finished are not worth recommending again.
    recommended = [
        module
        for module in learning_service.summaries_for_slugs(db, user, lang, recommended_slugs)
        if module.completed_lessons < module.lesson_count
    ]

    activity = [
        ActivityItem(kind=item.kind, label=item.lesson_title, at=item.at)
        for item in learning_service.history(db, user, lang)
    ]
    activity += [
        ActivityItem(kind="assessment_completed", label="", at=as_utc(a.completed_at))
        for a in completed
    ]
    earned = db.scalars(select(UserAchievement).where(UserAchievement.user_id == user.id))
    activity += [
        ActivityItem(kind="achievement_earned", label=row.achievement.code, at=as_utc(row.earned_at))
        for row in earned
    ]
    activity.sort(key=lambda item: item.at, reverse=True)

    return DashboardOut(
        display_name=user.display_name,
        has_assessment=latest is not None,
        assessment_in_progress=in_progress is not None,
        literacy_score=latest.score.literacy_score if latest else None,
        confidence_score=latest.score.confidence_score if latest else None,
        risk_profile=latest.score.risk_profile if latest else None,
        profile_type=profile.profile_type if profile else None,
        topic_scores=latest.score.topic_scores if latest else {},
        score_history=[
            ScorePoint(
                at=a.completed_at,
                literacy=a.score.literacy_score,
                confidence=a.score.confidence_score,
            )
            for a in completed
        ],
        learning=learning_service.overview(db, user),
        recommended=recommended,
        recommended_reasons=reasons,
        recent_activity=activity[:RECENT_ACTIVITY_LIMIT],
        achievements=learning_service.list_achievements(db, user),
    )



