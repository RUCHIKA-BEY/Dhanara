"""Deterministic grading and scoring. Pure functions: no database, no AI.

Formulas (also documented in docs/ARCHITECTURE.md):

    literacy   = 100 * sum(weight of correct answers) / sum(weight of asked questions)
                 where an easy question weighs 1 and a hard question weighs 2
    confidence = 100 * mean((likert - 1) / 4, slider / 100)
    risk       = 100 * mean((option_score - 1) / 3)
"""

from dataclasses import dataclass, field

RISK_CAUTIOUS_BELOW = 40
RISK_GROWTH_FROM = 70

# How strongly one literacy answer signals mastery of its topic (0-100).
# A correct hard answer is the strongest signal; a wrong easy answer the weakest.
TOPIC_SIGNAL = {
    (2, True): 100,
    (1, True): 60,
    (2, False): 30,
    (1, False): 0,
}


class InvalidAnswer(ValueError):
    """The answer does not fit the question (wrong shape, unknown option, out of range)."""


@dataclass
class Grade:
    is_correct: bool | None
    points: float
    max_points: float


@dataclass
class GradedResponse:
    """The minimum the scorer needs to know about one stored answer."""

    dimension: str
    topic: str
    difficulty: int
    is_correct: bool | None
    points: float
    max_points: float


@dataclass
class Scores:
    literacy: int
    confidence: int
    risk: int
    risk_profile: str
    topic_scores: dict[str, int] = field(default_factory=dict)


def grade_answer(dimension: str, qtype: str, difficulty: int, options: list[dict],
                 selected: list[str] | None, value: int | None) -> Grade:
    """Grade one answer against one question."""
    if qtype in ("single_choice", "multiple_choice"):
        option_keys = {option["key"] for option in options}
        chosen = set(selected or [])
        if not chosen or not chosen <= option_keys or len(chosen) != len(selected or []):
            raise InvalidAnswer("unknown_option")
        if qtype == "single_choice" and len(chosen) != 1:
            raise InvalidAnswer("choose_exactly_one")

        if dimension == "literacy":
            correct_keys = {option["key"] for option in options if option.get("correct")}
            # Multiple choice is all-or-nothing: the chosen set must match exactly.
            is_correct = chosen == correct_keys
            weight = float(difficulty)
            return Grade(is_correct, weight if is_correct else 0.0, weight)

        # Risk appetite: each option carries a score from 1 (cautious) to 4 (bold).
        option = next(o for o in options if o["key"] in chosen)
        return Grade(None, (option["score"] - 1) / 3, 1.0)

    if qtype == "likert":
        if value is None or not 1 <= value <= 5:
            raise InvalidAnswer("likert_out_of_range")
        return Grade(None, (value - 1) / 4, 1.0)

    if qtype == "slider":
        if value is None or not 0 <= value <= 100:
            raise InvalidAnswer("slider_out_of_range")
        return Grade(None, value / 100, 1.0)

    raise InvalidAnswer("unsupported_question_type")


def _percentage(responses: list[GradedResponse]) -> int:
    maximum = sum(r.max_points for r in responses)
    if maximum == 0:
        return 0
    return round(100 * sum(r.points for r in responses) / maximum)


def classify_risk(risk_score: int) -> str:
    if risk_score < RISK_CAUTIOUS_BELOW:
        return "cautious"
    if risk_score < RISK_GROWTH_FROM:
        return "balanced"
    return "growth_seeking"


def compute_scores(responses: list[GradedResponse]) -> Scores:
    literacy = [r for r in responses if r.dimension == "literacy"]
    confidence = [r for r in responses if r.dimension == "confidence"]
    risk = [r for r in responses if r.dimension == "risk"]

    risk_score = _percentage(risk)
    return Scores(
        literacy=_percentage(literacy),
        confidence=_percentage(confidence),
        risk=risk_score,
        risk_profile=classify_risk(risk_score),
        topic_scores={r.topic: TOPIC_SIGNAL[(r.difficulty, bool(r.is_correct))] for r in literacy},
    )
