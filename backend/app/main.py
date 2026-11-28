"""Main FastAPI Application entry point for AirAssist (Shwaas)."""

import contextvars
import json
import logging
import time
import uuid

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes_aqi import router as aqi_router
from app.api.routes_auth import router as auth_router
from app.api.routes_chat import router as chat_router
from app.api.routes_community import router as community_router
from app.api.routes_health import router as health_router
from app.api.routes_plan import router as plan_router
from app.core.config import settings

request_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")


class JsonLogFormatter(logging.Formatter):
    """Structured JSON formatter with request_id and zero PII or exact coordinates."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": self.formatTime(record, self.datefmt),
            "level": record.levelname,
            "logger": record.name,
            "request_id": request_id_ctx.get("-"),
            "message": record.getMessage(),
        }
        for attr in ("method", "path", "status_code", "duration_ms"):
            if hasattr(record, attr):
                payload[attr] = getattr(record, attr)
        return json.dumps(payload, ensure_ascii=False)


def _configure_logging() -> logging.Logger:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonLogFormatter())
    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(logging.INFO)
    return logging.getLogger("airassist.api")


logger = _configure_logging()

# Optional free-tier Sentry error tracking hook (safe no-op if DSN unset or SDK absent)
if settings.SENTRY_DSN:
    try:
        import importlib

        sentry_sdk = importlib.import_module("sentry_sdk")
        sentry_sdk.init(
            dsn=settings.SENTRY_DSN,
            environment=settings.ENVIRONMENT,
            traces_sample_rate=0.1,
            send_default_pii=False,
        )
    except ImportError:
        logger.info("SENTRY_DSN set but sentry-sdk not installed; skipping Sentry init.")

app = FastAPI(
    title=settings.APP_NAME,
    description="Clean Air Guidance and Exposure Reduction Platform for Urban Smog",
    version="1.0.0",
    docs_url="/api/docs" if settings.DEBUG else None,
    redoc_url=None,
)

# 1. Restrictive CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ALLOWED_ORIGINS,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    max_age=600,
)


# 2. Security Headers, Request ID & Payload Size Guard Middleware
@app.middleware("http")
async def security_and_size_guard(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    token = request_id_ctx.set(req_id)
    start = time.perf_counter()

    try:
        # Enforce request payload size limit (12MB on media upload endpoint, 100KB on JSON routes)
        content_length = request.headers.get("content-length")
        max_allowed = (
            12_000_000
            if request.url.path in {"/api/community/posts", "/api/auth/avatar"}
            and request.method == "POST"
            else settings.MAX_REQUEST_SIZE_BYTES
        )
        if content_length and int(content_length) > max_allowed:
            return JSONResponse(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                content={"detail": "Request payload exceeds allowed size limit."},
                headers={"X-Request-ID": req_id},
            )

        try:
            response = await call_next(request)
        except Exception as exc:
            logger.error(
                f"Internal server error: {type(exc).__name__}",
                extra={"method": request.method, "path": request.url.path, "status_code": 500},
            )
            # Safe error response: NEVER leak stack traces or internal diagnostics to client
            return JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content={
                    "detail": "An internal error occurred while processing your request. Please try again."
                },
                headers={"X-Request-ID": req_id},
            )

        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.info(
            "request_completed",
            extra={
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )

        # Add strict browser security headers & request correlation ID
        response.headers["X-Request-ID"] = req_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(self)"
        response.headers["Content-Security-Policy"] = (
            "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        )
        if request.url.scheme == "https" or settings.ENVIRONMENT == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response
    finally:
        request_id_ctx.reset(token)


# 3. Mount Routers
app.include_router(health_router)
app.include_router(aqi_router)
app.include_router(plan_router)
app.include_router(chat_router)
app.include_router(community_router)
app.include_router(auth_router)


@app.get("/")
async def root():
    return {
        "app": "AirAssist (Shwaas) API",
        "documentation": "Visit /api/health for system status.",
        "aqi_standard": "US EPA Standard (0-500 scale)",
    }
