"""Contracts for the assessment, financial profile and readiness estimate APIs."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.learning import ModuleSummary


class OptionOut(BaseModel):
    key: str
    text: str


class QuestionOut(BaseModel):
    """Never includes which option is correct or how options are scored."""

    id: int
    dimension: Literal["literacy", "confidence", "risk"]
    topic: str
    qtype: Literal["single_choice", "multiple_choice", "likert", "slider"]
    prompt: str
    options: list[OptionOut]


class ProgressOut(BaseModel):
    answered: int
    total: int


class AssessmentOut(BaseModel):
    id: uuid.UUID
    status: Literal["in_progress", "completed"]
    started_at: datetime
    completed_at: datetime | None
    progress: ProgressOut
    allow_review: bool = False


class NextQuestionOut(BaseModel):
    done: bool
    question: QuestionOut | None
    progress: ProgressOut
    allow_review: bool = False


class AnswerIn(BaseModel):
    question_id: int
    selected: list[str] | None = Field(default=None, max_length=10)
    value: int | None = None


class RecommendationOut(BaseModel):
    reason_code: str
    priority: int
    module: ModuleSummary


class ResultsOut(BaseModel):
    assessment_id: uuid.UUID
    completed_at: datetime
    literacy_score: int
    confidence_score: int
    risk_score: int
    risk_profile: Literal["cautious", "balanced", "growth_seeking"]
    topic_scores: dict[str, int]
    profile_type: str
    strengths: list[str]
    gaps: list[str]
    insights: list[str]
    recommendations: list[RecommendationOut]


class HistoryItem(BaseModel):
    assessment_id: uuid.UUID
    status: str
    started_at: datetime
    completed_at: datetime | None
    literacy_score: int | None
    confidence_score: int | None
    risk_profile: str | None


class FinanceProfileOut(BaseModel):
    """`has_assessment` is false for new users; the UI then shows an onboarding state."""

    has_assessment: bool
    results: ResultsOut | None


class EligibilityIn(BaseModel):
    monthly_income: float = Field(gt=0, le=100_000_000)
    monthly_debt_payments: float = Field(ge=0, le=100_000_000)
    monthly_savings: float = Field(ge=0, le=100_000_000)
    emergency_fund_months: float = Field(ge=0, le=120)
    has_bank_account: bool
    credit_history: Literal["none", "limited", "established"]
    repayment_record: Literal["on_time", "sometimes_late", "not_applicable"]
    income_stability: Literal["stable", "variable"]


class FactorOut(BaseModel):
    code: str
    status: Literal["strong", "fair", "needs_attention"]


class EligibilityOut(BaseModel):
    band: Literal["building", "developing", "well_prepared"]
    debt_to_income_percent: int
    factors: list[FactorOut]
    recommended_modules: list[ModuleSummary]
    is_educational_estimate: bool = True
