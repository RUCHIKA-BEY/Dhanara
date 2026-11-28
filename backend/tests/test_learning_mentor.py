"""Learning progress, quizzes, dashboard, readiness estimate API and the AI mentor."""

from app.core.config import get_settings
from app.integrations.gemini.client import GeminiError
from app.services import ai_mentor_service
from tests.conftest import finish_assessment


def first_lesson(api, module_slug="saving-budgeting"):
    module = api.get(f"/api/learning/modules/{module_slug}").json()
    slug = module["lessons"][0]["slug"]
    return api.get(f"/api/learning/modules/{module_slug}/lessons/{slug}").json()


def test_module_library_lists_seeded_content(user):
    modules = user.get("/api/learning/modules").json()
    assert len(modules) == 8
    assert all(m["lesson_count"] == 2 and m["completed_lessons"] == 0 for m in modules)
    investments = next(m for m in modules if m["slug"] == "investments")
    assert investments["prerequisite_slug"] == "money-fundamentals"
    assert investments["prerequisite_met"] is False
    assert user.get("/api/learning/modules/nope").status_code == 404


def test_lesson_does_not_leak_quiz_answers(user):
    lesson = first_lesson(user)
    assert lesson["takeaways"] and lesson["sections"] and lesson["body_translated"] is True
    for question in lesson["quiz"]:
        assert set(question) == {"key", "prompt", "options"}
        assert all(set(option) == {"key", "text"} for option in question["options"])


def test_lesson_completion_is_persisted_and_idempotent(user):
    lesson = first_lesson(user)
    first = user.post("/api/learning/progress", json={"lesson_id": lesson["id"]}).json()
    assert first["completed"] is True and first["new_achievements"] == ["first_lesson"]

    again = user.post("/api/learning/progress", json={"lesson_id": lesson["id"]}).json()
    assert again["new_achievements"] == []  # nothing is awarded twice

    overview = user.get("/api/learning/overview").json()
    assert overview["completed_lessons"] == 1 and overview["total_lessons"] == 16
    assert overview["streak_days"] == 1
    assert overview["points"] == 10 + 10  # one lesson + the first_lesson badge

    assert user.post("/api/learning/progress", json={"lesson_id": 99999}).status_code == 404


def test_completing_a_module_awards_the_badge(user):
    module = user.get("/api/learning/modules/banking").json()
    results = [
        user.post("/api/learning/progress", json={"lesson_id": lesson["id"]}).json()
        for lesson in module["lessons"]
    ]
    assert results[0]["module_completed"] is False
    assert results[1]["module_completed"] is True
    assert "module_complete" in results[1]["new_achievements"]


def test_quiz_is_graded_on_the_server(user):
    lesson = first_lesson(user)
    incomplete = user.post("/api/learning/quiz/submit",
                           json={"lesson_id": lesson["id"], "answers": {"q1": "a"}})
    assert incomplete.status_code == 422

    result = user.post("/api/learning/quiz/submit",
                       json={"lesson_id": lesson["id"], "answers": {"q1": "a", "q2": "a"}}).json()
    assert (result["correct"], result["total"], result["percent"]) == (1, 2, 50)
    assert [f["correct"] for f in result["feedback"]] == [True, False]
    assert result["feedback"][1]["correct_option"] == "c" and result["feedback"][1]["explanation"]

    perfect = user.post("/api/learning/quiz/submit",
                        json={"lesson_id": lesson["id"], "answers": {"q1": "a", "q2": "c"}}).json()
    assert perfect["percent"] == 100 and "quiz_ace" in perfect["new_achievements"]

    history = user.get("/api/learning/history").json()
    assert [item["kind"] for item in history] == ["quiz_taken", "quiz_taken"]


def test_dashboard_for_new_user_has_no_invented_scores(user):
    dashboard = user.get("/api/users/me/dashboard").json()
    assert dashboard["has_assessment"] is False
    assert dashboard["literacy_score"] is None and dashboard["confidence_score"] is None
    assert dashboard["score_history"] == [] and dashboard["recent_activity"] == []
    assert [m["slug"] for m in dashboard["recommended"]] == ["money-fundamentals", "saving-budgeting"]


def test_dashboard_reflects_persisted_activity(user, db):
    finish_assessment(user, db)
    lesson = first_lesson(user)
    user.post("/api/learning/progress", json={"lesson_id": lesson["id"]})

    dashboard = user.get("/api/users/me/dashboard").json()
    assert dashboard["has_assessment"] is True and dashboard["literacy_score"] == 100
    assert len(dashboard["score_history"]) == 1
    assert dashboard["learning"]["completed_lessons"] == 1
    kinds = {item["kind"] for item in dashboard["recent_activity"]}
    assert {"assessment_completed", "lesson_completed", "achievement_earned"} <= kinds
    earned = {a["code"] for a in dashboard["achievements"] if a["earned"]}
    assert earned == {"first_assessment", "first_lesson"}


def test_learning_progress_is_private_to_each_user(user, make_client):
    lesson = first_lesson(user)
    user.post("/api/learning/progress", json={"lesson_id": lesson["id"]})
    other = make_client().register("Other")
    assert other.get("/api/learning/overview").json()["completed_lessons"] == 0
    assert other.get("/api/learning/history").json() == []


def test_eligibility_estimate_endpoint(user):
    payload = {
        "monthly_income": 25000, "monthly_debt_payments": 11000, "monthly_savings": 1000,
        "emergency_fund_months": 0, "has_bank_account": True, "credit_history": "limited",
        "repayment_record": "on_time", "income_stability": "stable",
    }
    result = user.post("/api/finance/eligibility-estimate", json=payload).json()
    assert result["debt_to_income_percent"] == 44 and result["is_educational_estimate"] is True
    assert result["band"] in {"building", "developing", "well_prepared"}
    assert "credit_score" not in result
    assert [m["slug"] for m in result["recommended_modules"]] == ["credit-loans", "saving-budgeting"]

    invalid = user.post("/api/finance/eligibility-estimate", json={**payload, "monthly_income": 0})
    assert invalid.status_code == 422


def test_mentor_works_in_demo_mode_without_api_keys(user, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    monkeypatch.setattr(get_settings(), "sarvam_api_key", "")

    status = user.get("/api/mentor/status").json()
    assert status == {"provider": "demo", "demo_mode": True, "voice_available": False}

    first = user.post("/api/mentor/chat", json={"message": "How do I make a budget?"}).json()
    assert first["demo_mode"] is True and first["reply"]["provider"] == "demo"
    assert "budget" in first["reply"]["content"].lower()

    follow_up = user.post("/api/mentor/chat", json={
        "message": "What about fraud calls?", "conversation_id": first["conversation_id"],
    }).json()
    assert follow_up["conversation_id"] == first["conversation_id"]

    conversations = user.get("/api/mentor/conversations").json()
    assert len(conversations) == 1
    stored = user.get(f"/api/mentor/conversations/{first['conversation_id']}").json()
    assert [m["role"] for m in stored["messages"]] == ["user", "assistant", "user", "assistant"]

    assert user.post("/api/mentor/chat", json={"message": ""}).status_code == 422
    voice = user.post("/api/mentor/voice/speak", json={"text": "hello"})
    assert voice.status_code == 503 and voice.json()["code"] == "voice_unavailable"


def test_mentor_demo_reply_is_localised(user, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    english = user.post("/api/mentor/chat", json={"message": "budget"}).json()
    hindi = user.http.post(
        "/api/mentor/chat", json={"message": "budget"},
        headers={**user._headers(), "X-Language": "hi"},
    ).json()
    assert hindi["reply"]["content"] != english["reply"]["content"]


def test_mentor_falls_back_when_the_ai_provider_fails(user, db, monkeypatch):
    class BrokenProvider:
        name = "gemini"

        def reply(self, system_prompt, messages, language):
            raise GeminiError("timeout")

    monkeypatch.setattr(ai_mentor_service, "get_provider", lambda: BrokenProvider())
    response = user.post("/api/mentor/chat", json={"message": "Tell me about insurance"})
    assert response.status_code == 200
    body = response.json()
    assert body["demo_mode"] is True and "insur" in body["reply"]["content"].lower()


def test_mentor_prompt_carries_safety_rules_and_context(user, db, monkeypatch):
    captured = {}

    class RecordingProvider:
        name = "gemini"

        def reply(self, system_prompt, messages, language):
            captured["prompt"], captured["messages"] = system_prompt, messages
            return "ok"

    finish_assessment(user, db)
    monkeypatch.setattr(ai_mentor_service, "get_provider", lambda: RecordingProvider())
    user.http.post("/api/mentor/chat", json={"message": "hello"},
                   headers={**user._headers(), "X-Language": "ta"})
    assert "Never guarantee a loan approval" in captured["prompt"]
    assert "Reply in தமிழ்" in captured["prompt"]
    assert "financial literacy 100/100" in captured["prompt"]
    assert captured["messages"][-1] == {"role": "user", "content": "hello"}


def test_users_cannot_read_or_extend_each_others_conversations(user, make_client, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    conversation_id = user.post("/api/mentor/chat", json={"message": "savings"}).json()["conversation_id"]
    intruder = make_client().register("Intruder")
    assert intruder.get(f"/api/mentor/conversations/{conversation_id}").status_code == 404
    hijack = intruder.post("/api/mentor/chat",
                           json={"message": "hi", "conversation_id": conversation_id})
    assert hijack.status_code == 404
    assert intruder.get("/api/mentor/conversations").json() == []
