"""Vercel entrypoint for the Dhanara API.

Vercel turns this file into one Python serverless function. vercel.json
rewrites every /api/... request here, and FastAPI still sees the original
path (for example /api/learning/modules), so routing works unchanged.

The real application lives in backend/app; this file only makes that package
importable and exposes the ASGI `app` object Vercel looks for.
"""

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402  (import after the path is set)

__all__ = ["app"]
