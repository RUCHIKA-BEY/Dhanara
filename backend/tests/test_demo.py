"""'Try a demo account': private, pre-filled, temporary accounts."""

from datetime import timedelta

from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.database import as_utc, utcnow
from app.models import (
    AIConversation,
    Assessment,
    AuditLog,
    User,
    UserProgress,
    UserSession,
)
from app.services.demo_service import delete_expired_demo_users
from tests.conftest import PASSWORD


def start_demo(api, language="en"):
    response = api.http.post("/api/auth/demo", headers={"X-Language": language})
    assert response.status_code == 201, response.text
    return response.json()


def test_demo_account_is_signed_in_and_marked(client):
    user = start_demo(client)
    assert user["is_demo"] is True
    assert user["display_name"] == "Asha"
    assert user["profile"]["onboarding_completed"] is True
    me = client.get("/api/users/me").json()
    assert me["mobile_id"] == user["mobile_id"] and me["is_demo"] is True


def test_demo_history_is_generated_by_the_real_engines(client):
    start_demo(client)
    dashboard = client.get("/api/users/me/dashboard").json()

    assert dashboard["has_assessment"] is True
    first, second = dashboard["score_history"]
    assert second["literacy"] > first["literacy"]  # visible improvement
    assert second["confidence"] > first["confidence"]
    assert dashboard["learning"]["completed_lessons"] == 4
    assert dashboard["learning"]["streak_days"] == 3
    assert dashboard["learning"]["points"] > 0
    earned = {a["code"] for a in dashboard["achievements"] if a["earned"]}
    assert {"first_assessment", "first_lesson", "module_complete", "quiz_ace", "streak_3"} <= earned
    assert dashboard["recent_activity"]
    earned_on = {a["code"]: a["earned_at"][:10] for a in dashboard["achievements"] if a["earned"]}
    assert earned_on["first_assessment"] < earned_on["first_lesson"] < earned_on["streak_3"]
    assert dashboard["recommended"]  # driven by the gaps of the latest attempt

    results = client.get("/api/finance/profile").json()["results"]
    assert {"investments", "insurance"} <= set(results["gaps"])

    history = client.get("/api/assessments/history").json()
    assert [item["status"] for item in history] == ["completed", "completed"]

    conversations = client.get("/api/mentor/conversations").json()
    assert len(conversations) == 1
    messages = client.get(f"/api/mentor/conversations/{conversations[0]['id']}").json()["messages"]
    assert [m["role"] for m in messages] == ["user", "assistant"]
    assert messages[1]["provider"] == "demo"  # no external AI call when creating a demo


def test_demo_uses_the_visitors_language(client):
    start_demo(client, language="hi")
    assert client.get("/api/users/me").json()["profile"]["preferred_language"] == "hi"
    conversation = client.get("/api/mentor/conversations").json()[0]
    reply = client.get(f"/api/mentor/conversations/{conversation['id']}").json()["messages"][1]
    assert "बजट" in reply["content"]


def test_each_visitor_gets_a_separate_demo(make_client):
    first, second = make_client(), make_client()
    a, b = start_demo(first), start_demo(second)
    assert a["mobile_id"] != b["mobile_id"]

    lesson = second.get("/api/learning/modules/banking").json()["lessons"][1]
    second.post("/api/learning/progress", json={"lesson_id": lesson["id"]})
    assert second.get("/api/learning/overview").json()["completed_lessons"] == 5
    assert first.get("/api/learning/overview").json()["completed_lessons"] == 4


def test_demo_cannot_get_a_password(client, make_client, db):
    user = start_demo(client)
    change = client.post("/api/auth/password/change",
                         json={"current_password": "anything1", "new_password": "new-pass-123"})
    assert change.status_code == 403 and change.json()["code"] == "demo_restricted"

    login = make_client().http.post("/api/auth/login",
                                    json={"mobile_id": user["mobile_id"], "password": PASSWORD})
    assert login.status_code == 401


def test_demo_session_ends_with_the_demo(client, db):
    start_demo(client)
    session = db.scalar(select(UserSession).order_by(UserSession.id.desc()))
    lifetime = as_utc(session.expires_at) - utcnow()
    assert timedelta(hours=23) < lifetime <= timedelta(hours=get_settings().demo_ttl_hours)


def test_expired_demo_accounts_are_deleted_with_all_their_data(client, user, db):
    demo = start_demo(client)
    demo_user = db.scalar(select(User).where(User.mobile_id == demo["mobile_id"]))
    demo_id = demo_user.id
    regular = db.scalar(select(User).where(User.mobile_id == user.mobile_id))

    # Both accounts are old, but only the demo one may be removed.
    long_ago = utcnow() - timedelta(hours=25)
    demo_user.created_at = long_ago
    regular.created_at = long_ago
    db.commit()

    assert delete_expired_demo_users(db) == 1
    db.expire_all()
    assert db.get(User, demo_id) is None
    assert db.get(User, regular.id) is not None
    for model in (Assessment, UserProgress, AIConversation, UserSession):
        count = db.scalar(select(func.count()).select_from(model).where(model.user_id == demo_id))
        assert count == 0, model.__name__
    # The security trail is kept, without pointing at the deleted account.
    assert db.scalar(select(func.count()).select_from(AuditLog).where(
        AuditLog.action == "demo_started", AuditLog.user_id.is_(None))) == 1

    # The deleted demo's browser session no longer works.
    assert client.get("/api/users/me").status_code == 401


def test_fresh_demo_accounts_are_kept(client, db):
    start_demo(client)
    assert delete_expired_demo_users(db) == 0


def test_demo_can_be_switched_off(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "demo_enabled", False)
    response = client.http.post("/api/auth/demo")
    assert response.status_code == 404 and response.json()["code"] == "demo_disabled"
