"""Find the real client IP address (used for rate limiting and audit logs)."""

from fastapi import Request

from app.core.config import get_settings


def client_ip(request: Request) -> str | None:
    """Return the caller's IP address.

    Behind Vercel's edge, the TCP peer is Vercel's proxy, not the user. Vercel
    sets X-Forwarded-For itself (it replaces any value the client sent), so the
    first entry is trustworthy there. Anywhere else this header could be forged
    by the client, so it is only read when running on Vercel.
    """
    if get_settings().is_serverless:
        forwarded = request.headers.get("x-forwarded-for", "")
        first = forwarded.split(",")[0].strip()
        if first:
            return first
        real_ip = request.headers.get("x-real-ip", "").strip()
        if real_ip:
            return real_ip
    return request.client.host if request.client else None
