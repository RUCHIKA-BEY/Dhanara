"""Turns scores into an explainable profile, and computes the educational
credit-readiness estimate. Pure functions with plain rules: no database, no AI.

Important distinctions kept on purpose:
  * confidence is how the user *feels*; literacy is what they *know*. A high
    confidence score never upgrades a low literacy score.
  * risk appetite is a preference. It is never used alone to suggest a product.
"""

from dataclasses import dataclass

LOW_BELOW = 40
HIGH_FROM = 70

STRENGTH_SIGNAL_FROM = 60
GAP_SIGNAL_UPTO = 30


@dataclass
class ProfileResult:
    profile_type: str
    strengths: list[str]
    gaps: list[str]
    insights: list[str]


def build_profile(literacy: int, confidence: int, risk: int,
                  topic_scores: dict[str, int]) -> ProfileResult:
    lit_low, lit_high = literacy < LOW_BELOW, literacy >= HIGH_FROM
    conf_low, conf_high = confidence < LOW_BELOW, confidence >= HIGH_FROM

    if lit_high and conf_low:
        profile_type = "capable_but_cautious"
    elif lit_low and conf_high:
        profile_type = "confident_explorer"
    elif lit_low:
        profile_type = "foundation_builder"
    elif lit_high and conf_high:
        profile_type = "confident_planner"
    else:
        profile_type = "steady_learner"

    # Strongest first, then alphabetical so the output is stable.
    ranked = sorted(topic_scores.items(), key=lambda item: (-item[1], item[0]))
    strengths = [topic for topic, signal in ranked if signal >= STRENGTH_SIGNAL_FROM]
    gaps = [topic for topic, signal in reversed(ranked) if signal <= GAP_SIGNAL_UPTO]

    insights: list[str] = []
    if lit_high and conf_low:
        insights.append("confidence_gap")
    if lit_low and conf_high:
        insights.append("overconfidence_gap")
    if lit_low:
        insights.append("build_foundation")
    if lit_high:
        insights.append("strong_foundation")
    # High appetite for risk without the knowledge to judge it is the risky combination.
    weak_on_investing = topic_scores.get("investments", 0) < STRENGTH_SIGNAL_FROM or literacy < 50
    if risk >= HIGH_FROM and weak_on_investing:
        insights.append("risk_awareness")
    if not insights:
        insights.append("keep_momentum")

    return ProfileResult(profile_type, strengths, gaps, insights)


# --------------------------------------------------------------------------
# Educational credit-readiness estimate
# --------------------------------------------------------------------------

STATUS_POINTS = {"strong": 2, "fair": 1, "needs_attention": 0}


@dataclass
class ReadinessInput:
    monthly_income: float
    monthly_debt_payments: float
    monthly_savings: float
    emergency_fund_months: float
    has_bank_account: bool
    credit_history: str  # none | limited | established
    repayment_record: str  # on_time | sometimes_late | not_applicable
    income_stability: str  # stable | variable


@dataclass
class ReadinessResult:
    band: str  # building | developing | well_prepared
    debt_to_income_percent: int
    factors: list[dict]  # [{"code": ..., "status": ...}]
    module_slugs: list[str]


def _tier(value: float, strong_from: float, fair_from: float) -> str:
    if value >= strong_from:
        return "strong"
    return "fair" if value >= fair_from else "needs_attention"


def estimate_readiness(data: ReadinessInput) -> ReadinessResult:
    """A transparent checklist, not a credit model.

    Each factor is rated strong / fair / needs_attention using widely taught
    rules of thumb (for example, keeping loan repayments under about 40% of
    income). The band is the share of available points. Nothing here predicts
    what a lender will decide.
    """
    dti = data.monthly_debt_payments / data.monthly_income
    savings_rate = data.monthly_savings / data.monthly_income

    if dti < 0.20:
        dti_status = "strong"
    elif dti < 0.40:
        dti_status = "fair"
    else:
        dti_status = "needs_attention"

    statuses = {
        "debt_to_income": dti_status,
        "savings_habit": _tier(savings_rate, 0.20, 0.05),
        "emergency_fund": _tier(data.emergency_fund_months, 3, 1),
        "credit_history": {"established": "strong", "limited": "fair"}.get(
            data.credit_history, "needs_attention"
        ),
        "repayment_record": {"on_time": "strong", "not_applicable": "fair"}.get(
            data.repayment_record, "needs_attention"
        ),
        "income_stability": "strong" if data.income_stability == "stable" else "fair",
        "bank_account": "strong" if data.has_bank_account else "needs_attention",
    }

    earned = sum(STATUS_POINTS[status] for status in statuses.values())
    share = earned / (2 * len(statuses))
    if share >= 0.75:
        band = "well_prepared"
    elif share >= 0.45:
        band = "developing"
    else:
        band = "building"

    def weak(*codes: str) -> bool:
        return any(statuses[code] != "strong" for code in codes)

    module_slugs = []
    if weak("debt_to_income", "credit_history", "repayment_record"):
        module_slugs.append("credit-loans")
    if weak("savings_habit", "emergency_fund"):
        module_slugs.append("saving-budgeting")
    if weak("bank_account"):
        module_slugs.append("banking")
    if not module_slugs:
        module_slugs.append("financial-planning")

    return ReadinessResult(
        band=band,
        debt_to_income_percent=round(dti * 100),
        factors=[{"code": code, "status": status} for code, status in statuses.items()],
        module_slugs=module_slugs,
    )
