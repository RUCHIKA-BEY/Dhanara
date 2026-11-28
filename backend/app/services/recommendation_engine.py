"""Maps a financial profile to learning modules, each with a reason the UI can explain."""

from app.services.financial_intelligence import ProfileResult

MAX_RECOMMENDATIONS = 4

TOPIC_TO_MODULE = {
    "savings": "saving-budgeting",
    "budgeting": "saving-budgeting",
    "banking": "banking",
    "interest": "money-fundamentals",
    "inflation": "money-fundamentals",
    "investments": "investments",
    "credit": "credit-loans",
    "loans": "credit-loans",
    "insurance": "insurance",
    "planning": "financial-planning",
}


def recommend_modules(profile: ProfileResult) -> list[tuple[str, str]]:
    """Return ordered (module_slug, reason_code) pairs, most important first."""
    candidates: list[tuple[str, str]] = []

    if "build_foundation" in profile.insights:
        candidates.append(("money-fundamentals", "build_foundation"))
    if "confidence_gap" in profile.insights:
        # Knowledge is there; practice with real planning builds the confidence.
        candidates.append(("financial-planning", "build_confidence"))
    if "risk_awareness" in profile.insights:
        candidates.append(("investments", "risk_awareness"))
    for topic in profile.gaps:
        candidates.append((TOPIC_TO_MODULE[topic], "topic_gap"))

    # Always leave the user with somewhere useful to go next.
    candidates.append(("digital-safety", "stay_safe"))
    candidates.append(("financial-planning", "next_step"))

    seen: set[str] = set()
    result: list[tuple[str, str]] = []
    for slug, reason in candidates:
        if slug not in seen:
            seen.add(slug)
            result.append((slug, reason))
    return result[:MAX_RECOMMENDATIONS]
