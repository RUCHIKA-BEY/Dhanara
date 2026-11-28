"""Settings and helpers that only matter when deployed (Vercel, hosted Postgres)."""

import pytest
from starlette.requests import Request

from app.core.client_ip import client_ip
from app.core.config import Settings, get_settings


@pytest.mark.parametrize(
    "given,expected",
    [
        ("postgres://u:p@host/db?sslmode=require", "postgresql+psycopg://u:p@host/db?sslmode=require"),
        ("postgresql://u:p@host/db", "postgresql+psycopg://u:p@host/db"),
        ("postgresql+psycopg://u:p@host/db", "postgresql+psycopg://u:p@host/db"),
        ("sqlite:///./dhanara_dev.db", "sqlite:///./dhanara_dev.db"),
    ],
)
def test_database_url_uses_the_installed_driver(given, expected):
    assert Settings(database_url=given).database_url == expected


def make_request(headers: dict[str, str], peer: str = "10.0.0.1") -> Request:
    return Request({
        "type": "http",
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
        "client": (peer, 1234),
    })


def test_forwarded_header_is_ignored_outside_vercel(monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    request = make_request({"X-Forwarded-For": "203.0.113.9"})
    # Off Vercel the header could be forged by the caller, so the TCP peer wins.
    assert client_ip(request) == "10.0.0.1"


def test_forwarded_header_is_used_on_vercel(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    assert get_settings().is_serverless
    request = make_request({"X-Forwarded-For": "203.0.113.9, 10.1.1.1"})
    assert client_ip(request) == "203.0.113.9"
    assert client_ip(make_request({"X-Real-IP": "198.51.100.4"})) == "198.51.100.4"
    assert client_ip(make_request({})) == "10.0.0.1"
