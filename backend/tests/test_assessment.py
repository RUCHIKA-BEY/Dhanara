"""Assessment flow: retrieval, adaptive selection, answers, scoring, history, isolation."""

from app.models import Question
from tests.conftest import correct_answer, finish_assessment, wrong_answer


def start(api) -> str:
    response = api.post("/api/assessments/start")
    assert response.status_code == 201
    return response.json()["id"]


def test_first_question_hides_scoring_data(user):
    assessment_id = start(user)
    step = user.get(f"/api/assessments/{assessment_id}/next-question").json()
    assert step["done"] is False
    assert step["progress"] == {"answered": 0, "total": 20}
    assert step["allow_review"] is False
    question = step["question"]
    assert question["dimension"] == "literacy" and question["topic"] == "budgeting"
    for option in question["options"]:
        assert set(option) == {"key", "text"}  # no "correct", no "score"


def test_adaptive_selection_follows_the_previous_answer(user, db):
    assessment_id = start(user)
    url = f"/api/assessments/{assessment_id}"

    first = user.get(f"{url}/next-question").json()["question"]
    assert db.get(Question, first["id"]).difficulty == 1  # new users start easy

    user.post(f"{url}/answer", json=correct_answer(db, first["id"]))
    second = user.get(f"{url}/next-question").json()["question"]
    assert db.get(Question, second["id"]).difficulty == 2  # correct -> harder

    user.post(f"{url}/answer", json=wrong_answer(db, second["id"]))
    third = user.get(f"{url}/next-question").json()["question"]
    assert db.get(Question, third["id"]).difficulty == 1  # wrong -> easier
    assert [second["topic"], third["topic"]] == ["savings", "banking"]


def test_experienced_users_start_with_a_hard_question(user, db):
    user.put("/api/users/me", json={"financial_experience": "experienced"})
    assessment_id = start(user)
    first = user.get(f"/api/assessments/{assessment_id}/next-question").json()["question"]
    assert db.get(Question, first["id"]).difficulty == 2


def test_duplicate_out_of_order_and_invalid_answers_are_rejected(user, db):
    assessment_id = start(user)
    url = f"/api/assessments/{assessment_id}"
    first = user.get(f"{url}/next-question").json()["question"]

    invalid = user.post(f"{url}/answer", json={"question_id": first["id"], "selected": ["zzz"]})
    assert invalid.status_code == 422 and invalid.json()["code"] == "invalid_answer"

    two = user.post(f"{url}/answer", json={"question_id": first["id"], "selected": ["a", "b"]})
    assert two.status_code == 422  # single choice needs exactly one

    assert user.post(f"{url}/answer", json=correct_answer(db, first["id"])).status_code == 200
    duplicate = user.post(f"{url}/answer", json=correct_answer(db, first["id"]))
    assert duplicate.status_code == 409 and duplicate.json()["code"] == "not_current_question"

    early = user.post(f"{url}/complete")
    assert early.status_code == 409 and early.json()["code"] == "assessment_incomplete"
    assert user.get(f"{url}/results").status_code == 409


def test_start_resumes_an_unfinished_attempt(user, db):
    assessment_id = start(user)
    first = user.get(f"/api/assessments/{assessment_id}/next-question").json()["question"]
    user.post(f"/api/assessments/{assessment_id}/answer", json=correct_answer(db, first["id"]))
    resumed = user.post("/api/assessments/start").json()
    assert resumed["id"] == assessment_id and resumed["progress"]["answered"] == 1


def test_all_correct_gives_full_literacy_and_expected_scores(user, db):
    results = finish_assessment(user, db)
    assert results["literacy_score"] == 100
    # Four Likert answers of 4 -> 0.75 each, slider 60 -> 0.60; mean 0.72.
    assert results["confidence_score"] == 72
    # Every risk answer is option "b" (score 2) -> (2 - 1) / 3 = 33%.
    assert results["risk_score"] == 33 and results["risk_profile"] == "cautious"
    assert results["profile_type"] == "confident_planner"
    assert "strong_foundation" in results["insights"]
    assert results["gaps"] == []
    assert 1 <= len(results["recommendations"]) <= 4


def test_all_wrong_gives_zero_literacy_and_foundation_recommendations(user, db):
    results = finish_assessment(user, db, wrong_literacy=True)
    assert results["literacy_score"] == 0
    assert results["profile_type"] == "confident_explorer"  # low knowledge, high confidence
    assert "overconfidence_gap" in results["insights"]
    assert results["strengths"] == []
    assert results["recommendations"][0]["module"]["slug"] == "money-fundamentals"
    assert results["recommendations"][0]["reason_code"] == "build_foundation"


def test_history_keeps_every_attempt_separately(user, db):
    first = finish_assessment(user, db)
    second = finish_assessment(user, db, wrong_literacy=True)
    assert first["assessment_id"] != second["assessment_id"]

    history = user.get("/api/assessments/history").json()
    assert [item["literacy_score"] for item in history] == [0, 100]  # newest first
    # The earlier result is unchanged by the later attempt.
    again = user.get(f"/api/assessments/{first['assessment_id']}/results").json()
    assert again["literacy_score"] == 100

    profile = user.get("/api/finance/profile").json()
    assert profile["has_assessment"] is True
    assert profile["results"]["assessment_id"] == second["assessment_id"]


def test_completed_assessment_rejects_more_answers(user, db):
    results = finish_assessment(user, db)
    response = user.post(
        f"/api/assessments/{results['assessment_id']}/answer",
        json={"question_id": 1, "selected": ["a"]},
    )
    assert response.status_code == 409 and response.json()["code"] == "assessment_completed"


def test_users_cannot_reach_each_others_assessments(user, make_client, db):
    results = finish_assessment(user, db)
    intruder = make_client().register("Intruder")
    base = f"/api/assessments/{results['assessment_id']}"
    assert intruder.get(f"{base}/results").status_code == 404
    assert intruder.get(f"{base}/next-question").status_code == 404
    assert intruder.post(f"{base}/answer", json={"question_id": 1, "selected": ["a"]}).status_code == 404
    assert intruder.post(f"{base}/complete").status_code == 404
    assert intruder.get("/api/assessments/history").json() == []
    assert intruder.get("/api/finance/profile").json() == {"has_assessment": False, "results": None}


def test_questions_are_translated_with_english_fallback(user):
    assessment_id = start(user)
    url = f"/api/assessments/{assessment_id}/next-question"
    english = user.get(url).json()["question"]["prompt"]
    hindi = user.get(url, headers={"X-Language": "hi"}).json()["question"]["prompt"]
    unknown = user.get(url, headers={"X-Language": "xx"}).json()["question"]["prompt"]
    assert english == "What is a budget?"
    assert hindi != english
    assert unknown == english
