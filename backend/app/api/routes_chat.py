"""Routes for grounded chat assistant with prompt injection defenses, streaming, and rate limiting."""

from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import StreamingResponse

from app.core.security import get_client_ip, rate_limiter, sanitize_user_input
from app.models.chat import GroundedChatRequest, GroundedChatResponse
from app.services.gemini_service import gemini_service

router = APIRouter(prefix="/api", tags=["Grounded Chat"])


def _validate_and_sanitize_chat(req: GroundedChatRequest, request: Request) -> GroundedChatRequest:
    if not rate_limiter.is_allowed(get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please wait a minute before sending another question.",
        )
    sanitized_msg = sanitize_user_input(req.message, max_chars=500)
    sanitized_city = sanitize_user_input(req.city_name, max_chars=100) or "Urban Area"
    sanitized_summary = (
        sanitize_user_input(req.household_summary, max_chars=250) if req.household_summary else None
    )
    return req.model_copy(
        update={
            "message": sanitized_msg,
            "city_name": sanitized_city,
            "household_summary": sanitized_summary,
        }
    )


@router.post("/chat", response_model=GroundedChatResponse)
async def chat_assistant(req: GroundedChatRequest, request: Request) -> GroundedChatResponse:
    """
    Grounded conversational follow-up for families navigating smog.
    Includes prompt injection sanitization and per-client rate limiting.
    """
    sanitized_req = _validate_and_sanitize_chat(req, request)
    return await gemini_service.answer_grounded_chat(sanitized_req)


@router.post("/chat/stream")
async def chat_assistant_stream(req: GroundedChatRequest, request: Request):
    """Server-Sent Events streaming endpoint for responsive grounded chat replies."""
    sanitized_req = _validate_and_sanitize_chat(req, request)
    return StreamingResponse(
        gemini_service.stream_grounded_chat(sanitized_req),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
