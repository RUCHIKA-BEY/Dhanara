"""Question bank, assessment attempts, answers, scores and derived profiles."""

import uuid
from datetime import datetime

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, utcnow


class Question(Base):
    """One question in a versioned bank.

    `options` is a JSON list. Each option has a `key` and English `text`, plus
    `correct` (literacy) or `score` 1-4 (risk). Scoring data never leaves the server.
    """

    __tablename__ = "questions"
    __table_args__ = (UniqueConstraint("bank_version", "key", name="uq_question_version_key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_version: Mapped[str] = mapped_column(String(10), index=True)
    key: Mapped[str] = mapped_column(String(60))
    dimension: Mapped[str] = mapped_column(String(20))  # literacy | confidence | risk
    topic: Mapped[str] = mapped_column(String(30))
    difficulty: Mapped[int] = mapped_column(Integer, default=1)  # 1 easy, 2 hard
    qtype: Mapped[str] = mapped_column(String(20))  # single_choice | multiple_choice | likert | slider
    prompt: Mapped[str] = mapped_column(Text)
    options: Mapped[list] = mapped_column(JSON, default=list)
    position: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Assessment(Base):
    """One attempt by one user. Attempts are never overwritten."""

    __tablename__ = "assessments"
    __table_args__ = (
        CheckConstraint("status IN ('in_progress', 'completed')", name="ck_assessment_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    bank_version: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(15), default="in_progress")
    # Copied from the profile at start so the adaptive path is reproducible later.
    starts_hard: Mapped[bool] = mapped_column(Boolean, default=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    responses: Mapped[list["AssessmentResponse"]] = relationship(
        back_populates="assessment",
        cascade="all, delete-orphan",
        order_by="AssessmentResponse.sequence",
    )
    score: Mapped["AssessmentScore | None"] = relationship(
        back_populates="assessment", uselist=False, cascade="all, delete-orphan"
    )


class AssessmentResponse(Base):
    __tablename__ = "assessment_responses"
    __table_args__ = (
        # The database itself refuses a second answer to the same question.
        UniqueConstraint("assessment_id", "question_id", name="uq_response_once"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("assessments.id", ondelete="CASCADE"), index=True
    )
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="RESTRICT"))
    sequence: Mapped[int] = mapped_column(Integer)
    answer: Mapped[dict] = mapped_column(JSON)
    is_correct: Mapped[bool | None] = mapped_column(Boolean)  # literacy only
    points: Mapped[float] = mapped_column(Float, default=0.0)
    max_points: Mapped[float] = mapped_column(Float, default=1.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    assessment: Mapped[Assessment] = relationship(back_populates="responses")
    question: Mapped[Question] = relationship()


class AssessmentScore(Base):
    __tablename__ = "assessment_scores"
    __table_args__ = (
        CheckConstraint("literacy_score BETWEEN 0 AND 100", name="ck_literacy_range"),
        CheckConstraint("confidence_score BETWEEN 0 AND 100", name="ck_confidence_range"),
        CheckConstraint("risk_score BETWEEN 0 AND 100", name="ck_risk_range"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("assessments.id", ondelete="CASCADE"), unique=True
    )
    literacy_score: Mapped[int] = mapped_column(Integer)
    confidence_score: Mapped[int] = mapped_column(Integer)
    risk_score: Mapped[int] = mapped_column(Integer)
    risk_profile: Mapped[str] = mapped_column(String(20))  # cautious | balanced | growth_seeking
    topic_scores: Mapped[dict] = mapped_column(JSON, default=dict)  # topic -> 0..100 signal

    assessment: Mapped[Assessment] = relationship(back_populates="score")


class FinancialProfile(Base):
    """Interpretation of one assessment. The newest row is the user's current profile."""

    __tablename__ = "financial_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("assessments.id", ondelete="CASCADE"), unique=True
    )
    profile_type: Mapped[str] = mapped_column(String(30))
    strengths: Mapped[list] = mapped_column(JSON, default=list)  # topic codes
    gaps: Mapped[list] = mapped_column(JSON, default=list)  # topic codes
    insights: Mapped[list] = mapped_column(JSON, default=list)  # insight codes
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Recommendation(Base):
    __tablename__ = "recommendations"
    __table_args__ = (
        UniqueConstraint("assessment_id", "module_id", name="uq_recommendation_once"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    assessment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assessments.id", ondelete="CASCADE"))
    module_id: Mapped[int] = mapped_column(ForeignKey("learning_modules.id", ondelete="CASCADE"))
    reason_code: Mapped[str] = mapped_column(String(30))
    priority: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    module: Mapped["LearningModule"] = relationship()  # noqa: F821
