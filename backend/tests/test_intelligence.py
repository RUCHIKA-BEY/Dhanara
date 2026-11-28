"""Pure-function tests: scoring, profile rules, recommendations, readiness boundaries."""

from datetime import date, timedelta

import pytest

from app.services.financial_intelligence import ReadinessInput, build_profile, estimate_readiness
from app.services.learning_service import calculate_streak
from app.services.recommendation_engine import recommend_modules
from app.services.scoring_engine import (
    GradedResponse,
    InvalidAnswer,
    classify_risk,
    compute_scores,
    grade_answer,
)

CHOICES = [{"key": "a", "correct": True}, {"key": "b"}, {"key": "c", "correct": True}]


def literacy(topic, difficulty, correct):
    weight = float(difficulty)
    return GradedResponse("literacy", topic, difficulty, correct, weight if correct else 0.0, weight)


def test_weighted_literacy_score():
    # Hard correct (2/2) + easy wrong (0/1) + easy correct (1/1) = 3 of 4 points.
    scores = compute_scores([
        literacy("savings", 2, True), literacy("banking", 1, False), literacy("credit", 1, True),
    ])
    assert scores.literacy == 75
    assert scores.topic_scores == {"savings": 100, "banking": 0, "credit": 60}
    assert scores.confidence == 0 and scores.risk == 0  # nothing answered in those dimensions


@pytest.mark.parametrize("score,expected", [
    (0, "cautious"), (39, "cautious"), (40, "balanced"), (69, "balanced"),
    (70, "growth_seeking"), (100, "growth_seeking"),
])
def test_risk_profile_boundaries(score, expected):
    assert classify_risk(score) == expected


def test_multiple_choice_is_all_or_nothing():
    assert grade_answer("literacy", "multiple_choice", 2, CHOICES, ["a", "c"], None).points == 2
    assert grade_answer("literacy", "multiple_choice", 2, CHOICES, ["a"], None).points == 0
    assert grade_answer("literacy", "multiple_choice", 2, CHOICES, ["a", "b", "c"], None).points == 0


@pytest.mark.parametrize("qtype,selected,value", [
    ("single_choice", [], None), ("single_choice", ["x"], None), ("single_choice", ["a", "a"], None),
    ("likert", None, 0), ("likert", None, 6), ("likert", None, None),
    ("slider", None, -1), ("slider", None, 101), ("essay", None, 1),
])
def test_invalid_answers_raise(qtype, selected, value):
    with pytest.raises(InvalidAnswer):
        grade_answer("literacy", qtype, 1, CHOICES, selected, value)


def test_likert_and_slider_are_normalised():
    assert grade_answer("confidence", "likert", 1, [], None, 1).points == 0
    assert grade_answer("confidence", "likert", 1, [], None, 5).points == 1
    assert grade_answer("confidence", "slider", 1, [], None, 50).points == 0.5


@pytest.mark.parametrize("lit,conf,expected", [
    (85, 20, "capable_but_cautious"),
    (20, 85, "confident_explorer"),
    (39, 50, "foundation_builder"),
    (70, 70, "confident_planner"),
    (55, 55, "steady_learner"),
    (40, 39, "steady_learner"),  # exactly at the lower literacy boundary
])
def test_profile_type_rules(lit, conf, expected):
    assert build_profile(lit, conf, 50, {}).profile_type == expected


def test_high_knowledge_low_confidence_gets_confidence_building():
    profile = build_profile(90, 25, 30, {"savings": 100, "credit": 100})
    assert "confidence_gap" in profile.insights
    assert recommend_modules(profile)[0] == ("financial-planning", "build_confidence")


def test_confidence_does_not_hide_knowledge_gaps():
    profile = build_profile(20, 95, 50, {"savings": 0, "credit": 0})
    assert "overconfidence_gap" in profile.insights and "build_foundation" in profile.insights
    assert recommend_modules(profile)[0] == ("money-fundamentals", "build_foundation")


def test_high_risk_with_weak_investment_knowledge_flags_risk_awareness():
    risky = build_profile(60, 60, 85, {"investments": 0})
    assert "risk_awareness" in risky.insights
    assert ("investments", "risk_awareness") in recommend_modules(risky)

    informed = build_profile(80, 60, 85, {"investments": 100})
    assert "risk_awareness" not in informed.insights


def test_strengths_gaps_and_recommendation_limits():
    profile = build_profile(50, 50, 50, {
        "savings": 100, "banking": 60, "credit": 30, "loans": 0, "insurance": 0, "interest": 0,
    })
    assert profile.strengths == ["savings", "banking"]
    assert set(profile.gaps) == {"credit", "loans", "insurance", "interest"}
    recommendations = recommend_modules(profile)
    slugs = [slug for slug, _ in recommendations]
    assert len(slugs) == len(set(slugs)) <= 4  # no duplicates, capped


def readiness(**overrides):
    values = dict(
        monthly_income=30000, monthly_debt_payments=3000, monthly_savings=6000,
        emergency_fund_months=4, has_bank_account=True, credit_history="established",
        repayment_record="on_time", income_stability="stable",
    )
    values.update(overrides)
    return estimate_readiness(ReadinessInput(**values))


def test_readiness_strong_profile():
    result = readiness()
    assert result.band == "well_prepared" and result.debt_to_income_percent == 10
    assert all(factor["status"] == "strong" for factor in result.factors)
    assert result.module_slugs == ["financial-planning"]


def test_readiness_weak_profile():
    result = readiness(
        monthly_debt_payments=15000, monthly_savings=0, emergency_fund_months=0,
        has_bank_account=False, credit_history="none", repayment_record="sometimes_late",
        income_stability="variable",
    )
    assert result.band == "building" and result.debt_to_income_percent == 50
    assert result.module_slugs == ["credit-loans", "saving-budgeting", "banking"]


@pytest.mark.parametrize("payments,expected", [
    (5999, "strong"), (6000, "fair"), (11999, "fair"), (12000, "needs_attention"),
])
def test_debt_to_income_boundaries(payments, expected):
    factors = {f["code"]: f["status"] for f in readiness(monthly_debt_payments=payments).factors}
    assert factors["debt_to_income"] == expected


def test_streak_counts_consecutive_days():
    today = date(2026, 11, 10)
    days = {today - timedelta(days=n) for n in (0, 1, 2, 4)}
    assert calculate_streak(days, today) == 3
    assert calculate_streak({today - timedelta(days=1)}, today) == 1  # yesterday still counts
    assert calculate_streak({today - timedelta(days=2)}, today) == 0
    assert calculate_streak(set(), today) == 0
