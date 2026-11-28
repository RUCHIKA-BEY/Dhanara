"""Registration, login, sessions, CSRF and password recovery."""

from sqlalchemy import select

from app.models import User
from tests.conftest import PASSWORD


def test_register_creates_account_and_session(user, db):
    me = user.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["mobile_id"] == user.mobile_id
    assert user.mobile_id.startswith("DH") and len(user.mobile_id) == 10

    stored = db.scalar(select(User).where(User.mobile_id == user.mobile_id))
    assert stored.password_hash.startswith("$argon2id$")
    assert PASSWORD not in stored.password_hash


def test_register_requires_consent_and_strong_password(client):
    response = client.http.post(
        "/api/auth/register",
        json={"display_name": "Asha", "password": "short", "accept_terms": False,
              "accept_privacy": True},
    )
    assert response.status_code == 422
    fields = response.json()["fields"]
    assert fields["accept_terms"] == "consent_required"
    assert "password" in fields


def test_login_with_correct_and_incorrect_credentials(user, make_client):
    other_browser = make_client()
    wrong = other_browser.http.post(
        "/api/auth/login", json={"mobile_id": user.mobile_id, "password": "wrong-pass1"}
    )
    assert wrong.status_code == 401
    assert wrong.json()["code"] == "invalid_credentials"

    unknown = other_browser.http.post(
        "/api/auth/login", json={"mobile_id": "DH99999999", "password": PASSWORD}
    )
    # Same answer for an unknown ID: the API does not reveal which IDs exist.
    assert unknown.status_code == 401 and unknown.json() == wrong.json()

    ok = other_browser.http.post(
        "/api/auth/login", json={"mobile_id": user.mobile_id.lower(), "password": PASSWORD}
    )
    assert ok.status_code == 200
    assert other_browser.get("/api/users/me").status_code == 200


def test_protected_routes_reject_anonymous_requests(client):
    for url in ("/api/users/me", "/api/users/me/dashboard", "/api/learning/modules",
                "/api/assessments/history", "/api/finance/profile", "/api/mentor/conversations"):
        assert client.get(url).status_code == 401, url


def test_forged_session_cookie_is_rejected(client):
    client.http.cookies.set("dhanara_session", "not-a-real-token")
    assert client.get("/api/users/me").status_code == 401


def test_write_without_csrf_token_is_rejected(user):
    response = user.http.put("/api/users/me", json={"display_name": "Changed"})
    assert response.status_code == 403
    assert response.json()["code"] == "csrf_failed"


def test_logout_ends_the_session(user):
    assert user.post("/api/auth/logout").status_code == 200
    assert user.get("/api/users/me").status_code == 401


def test_password_reset_with_recovery_code(user, make_client):
    browser = make_client()
    bad = browser.http.post(
        "/api/auth/password/reset",
        json={"mobile_id": user.mobile_id, "recovery_code": "AAAA-BBBB-CCCC",
              "new_password": "brand-new-pass9"},
    )
    assert bad.status_code == 400

    good = browser.http.post(
        "/api/auth/password/reset",
        json={"mobile_id": user.mobile_id, "recovery_code": user.recovery_code.lower(),
              "new_password": "brand-new-pass9"},
    )
    assert good.status_code == 200
    assert good.json()["recovery_code"] != user.recovery_code

    # Existing sessions are revoked, the old password stops working, the new one works.
    assert user.get("/api/users/me").status_code == 401
    old = browser.http.post("/api/auth/login",
                            json={"mobile_id": user.mobile_id, "password": PASSWORD})
    assert old.status_code == 401
    new = browser.http.post("/api/auth/login",
                            json={"mobile_id": user.mobile_id, "password": "brand-new-pass9"})
    assert new.status_code == 200

    # The used recovery code cannot be used again.
    reuse = browser.http.post(
        "/api/auth/password/reset",
        json={"mobile_id": user.mobile_id, "recovery_code": user.recovery_code,
              "new_password": "another-pass77"},
    )
    assert reuse.status_code == 400


def test_profile_update_and_consent_history(user):
    response = user.put("/api/users/me", json={
        "preferred_language": "hi", "age_bracket": "25_34", "financial_experience": "some",
        "onboarding_completed": True, "accept_communication": True,
    })
    assert response.status_code == 200
    profile = response.json()["profile"]
    assert profile["preferred_language"] == "hi" and profile["onboarding_completed"] is True

    consents = user.get("/api/users/me/consents").json()
    newest_communication = next(c for c in consents if c["consent_type"] == "communication")
    assert newest_communication["granted"] is True
    assert {c["consent_type"] for c in consents} == {"terms", "privacy", "communication"}

    invalid = user.put("/api/users/me", json={"age_bracket": "ancient"})
    assert invalid.status_code == 422


def test_login_is_rate_limited(user, make_client):
    browser = make_client()
    statuses = [
        browser.http.post("/api/auth/login",
                          json={"mobile_id": user.mobile_id, "password": "wrong-pass1"}).status_code
        for _ in range(11)
    ]
    assert statuses[:10] == [401] * 10
    assert statuses[10] == 429


def test_deletion_request_signs_the_user_out(user, make_client):
    response = user.post("/api/users/me/deletion-request")
    assert response.status_code == 200
    assert user.get("/api/users/me").status_code == 401
    login = make_client().http.post(
        "/api/auth/login", json={"mobile_id": user.mobile_id, "password": PASSWORD}
    )
    assert login.status_code == 401
