"""Shared fixtures: a fresh seeded in-memory database and API client for every test."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.database import Base, enable_sqlite_foreign_keys, get_db
from app.core.rate_limit import reset_rate_limits
from app.main import app
from app.models import Question
from app.seed.run import seed_all

PASSWORD = "learn1ng-well"


@pytest.fixture
def db():
    # StaticPool makes every connection share the one in-memory SQLite database.
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    enable_sqlite_foreign_keys(engine)  # enforce FKs and cascades, as PostgreSQL does
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()
    seed_all(session)
    yield session
    session.close()
    engine.dispose()


class ApiClient:
    """A TestClient that sends the CSRF header the way the real frontend does."""

    def __init__(self, test_client: TestClient):
        self.http = test_client
        self.mobile_id: str | None = None
        self.recovery_code: str | None = None

    def _headers(self) -> dict:
        token = self.http.cookies.get(get_settings().csrf_cookie_name)
        return {"X-CSRF-Token": token} if token else {}

    def get(self, url: str, **kwargs):
        return self.http.get(url, **kwargs)

    def post(self, url: str, json=None, **kwargs):
        return self.http.post(url, json=json, headers=self._headers(), **kwargs)

    def put(self, url: str, json=None):
        return self.http.put(url, json=json, headers=self._headers())

    def register(self, name: str = "Asha") -> "ApiClient":
        response = self.http.post(
            "/api/auth/register",
            json={
                "display_name": name,
                "password": PASSWORD,
                "accept_terms": True,
                "accept_privacy": True,
            },
        )
        assert response.status_code == 201, response.text
        body = response.json()
        self.mobile_id = body["user"]["mobile_id"]
        self.recovery_code = body["recovery_code"]
        return self


@pytest.fixture
def make_client(db):
    """Factory for independent browser sessions (separate cookie jars)."""
    app.dependency_overrides[get_db] = lambda: db
    reset_rate_limits()
    clients = []

    def factory() -> ApiClient:
        test_client = TestClient(app)
        clients.append(test_client)
        return ApiClient(test_client)

    yield factory
    for test_client in clients:
        test_client.close()
    app.dependency_overrides.clear()


@pytest.fixture
def client(make_client) -> ApiClient:
    return make_client()


@pytest.fixture
def user(client) -> ApiClient:
    return client.register()


def correct_answer(db, question_id: int) -> dict:
    """Build a correct (or, for non-literacy, a valid) answer for a question."""
    question = db.get(Question, question_id)
    if question.qtype == "likert":
        return {"question_id": question_id, "value": 4}
    if question.qtype == "slider":
        return {"question_id": question_id, "value": 60}
    if question.dimension == "literacy":
        keys = [o["key"] for o in question.options if o.get("correct")]
        return {"question_id": question_id, "selected": keys}
    return {"question_id": question_id, "selected": ["b"]}


def wrong_answer(db, question_id: int) -> dict:
    question = db.get(Question, question_id)
    key = next(o["key"] for o in question.options if not o.get("correct"))
    return {"question_id": question_id, "selected": [key]}


def finish_assessment(api: ApiClient, db, wrong_literacy: bool = False) -> dict:
    """Answer every question and return the results body."""
    assessment_id = api.post("/api/assessments/start").json()["id"]
    while True:
        step = api.get(f"/api/assessments/{assessment_id}/next-question").json()
        if step["done"]:
            break
        question = step["question"]
        if wrong_literacy and question["dimension"] == "literacy":
            payload = wrong_answer(db, question["id"])
        else:
            payload = correct_answer(db, question["id"])
        response = api.post(f"/api/assessments/{assessment_id}/answer", json=payload)
        assert response.status_code == 200, response.text
    response = api.post(f"/api/assessments/{assessment_id}/complete")
    assert response.status_code == 200, response.text
    return response.json()
