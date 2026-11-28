"""FastAPI application factory: middleware, error format and routers."""

import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import assessments, auth, finance, learning, localization, mentor, users
from app.core.config import get_settings

logger = logging.getLogger("dhanara")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Dhanara API",
        version="1.0.0",
        description="Financial literacy platform API. Interactive docs: /docs",
        # Hide the interactive docs in production.
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
    )

    # Only the listed origins may call the API with cookies. Never "*".
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type", "X-CSRF-Token", "X-Language"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        # API responses contain personal data: never let a shared cache keep them.
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        detail = exc.detail if isinstance(exc.detail, dict) else {
            "code": "error", "message": str(exc.detail)
        }
        return JSONResponse(detail, status_code=exc.status_code, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        # {field: reason}; the frontend maps reasons to translated messages.
        fields = {}
        for error in exc.errors():
            name = str(error["loc"][-1]) if error["loc"] else "body"
            reason = str(error.get("ctx", {}).get("error", "")) or error["type"]
            fields[name] = reason
        return JSONResponse(
            {"code": "validation_error", "message": "Please check the form.", "fields": fields},
            status_code=422,
        )

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception):
        # Log the detail server-side; never send stack traces to the browser.
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            {"code": "server_error", "message": "Something went wrong. Please try again."},
            status_code=500,
        )

    @app.get("/api/health", tags=["system"])
    def health():
        return {"status": "ok"}

    for module in (auth, users, assessments, finance, learning, mentor, localization):
        app.include_router(module.router)
    return app


app = create_app()
