"""Routes for shared community posts, media uploads (photo/video/voice), and pledge stats."""

import re
import uuid
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.api.routes_auth import get_optional_user
from app.core.security import (
    get_client_ip,
    rate_limiter,
    sanitize_user_input,
    validate_media_magic_bytes,
)
from app.services.community_store import community_store
from app.services.gemini_service import gemini_service

router = APIRouter(prefix="/api/community", tags=["Community"])

ALLOWED_TAGS = {"Clean Win", "Home Tip", "Carpool", "Dust Control"}
MAX_MEDIA_BYTES = 10 * 1024 * 1024  # 10 MB

MEDIA_EXT_MAP = {
    ".jpg": ("image", "image/jpeg"),
    ".jpeg": ("image", "image/jpeg"),
    ".png": ("image", "image/png"),
    ".webp": ("image", "image/webp"),
    ".gif": ("image", "image/gif"),
    ".mp4": ("video", "video/mp4"),
    ".webm": ("video", "video/webm"),
    ".mov": ("video", "video/quicktime"),
    ".mp3": ("audio", "audio/mpeg"),
    ".wav": ("audio", "audio/wav"),
    ".ogg": ("audio", "audio/ogg"),
    ".m4a": ("audio", "audio/mp4"),
}

SAFE_MEDIA_FILENAME_RE = re.compile(r"^[a-f0-9]{32}\.[a-z0-9]{2,5}$")


class PledgeAdjustmentRequest(BaseModel):
    family_delta: int = Field(default=0, ge=-1, le=1)
    co2_delta: float = Field(default=0.0, ge=-50.0, le=50.0)


@router.get("/posts")
async def get_community_feed():
    """Returns shared community posts (newest first) and aggregate neighborhood stats."""
    return {
        "posts": community_store.list_posts(),
        **community_store.get_stats(),
    }


@router.post("/posts", status_code=status.HTTP_201_CREATED)
async def create_community_post(
    request: Request,
    author: str = Form(default="Neighbor", max_length=40),
    area: str = Form(default="Local Area", max_length=50),
    tag: str = Form(default="Home Tip"),
    message: str = Form(default="", max_length=350),
    media_kind: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """
    Creates a persistent community post visible to all users.
    Supports optional photo, video, or voice recording uploads with strict validation.
    """
    client_ip = get_client_ip(request)
    if not rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many posts in a short time. Please wait a minute.",
        )

    clean_tag = tag if tag in ALLOWED_TAGS else "Home Tip"
    effective_author = current_user["display_name"] if current_user else author
    effective_area = current_user["area"] if current_user and current_user.get("area") else area
    clean_author = sanitize_user_input(effective_author, max_chars=40) or "Neighbor"
    clean_area = sanitize_user_input(effective_area, max_chars=50) or "Local Area"
    clean_message = sanitize_user_input(message, max_chars=350)

    if not clean_message and not file:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please write a message or attach a photo, video, or voice note.",
        )

    saved_filename: Optional[str] = None
    resolved_media_type: Optional[str] = None
    voice_transcript: Optional[str] = None

    if file and file.filename:
        ext = "." + file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
        if ext not in MEDIA_EXT_MAP:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported media format. Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM, MP3, WAV, OGG, M4A.",
            )

        raw_bytes = await file.read()
        if len(raw_bytes) > MAX_MEDIA_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Attached file exceeds the 10 MB limit.",
            )
        if len(raw_bytes) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty.",
            )
        if not validate_media_magic_bytes(raw_bytes, ext):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file header does not match its declared media format.",
            )

        inferred_kind, inferred_mime = MEDIA_EXT_MAP[ext]
        # Respect explicit audio hint for .webm voice recordings
        if ext == ".webm" and (
            media_kind == "audio" or (file.content_type and file.content_type.startswith("audio/"))
        ):
            resolved_media_type = "audio"
            audio_mime = "audio/webm"
        else:
            resolved_media_type = inferred_kind
            audio_mime = inferred_mime

        saved_filename = f"{uuid.uuid4().hex}{ext}"
        dest_path = community_store.uploads_dir / saved_filename
        dest_path.write_bytes(raw_bytes)

        if resolved_media_type == "audio":
            voice_transcript = await gemini_service.transcribe_voice_note(raw_bytes, audio_mime)

    post = community_store.create_post(
        author=clean_author,
        area=clean_area,
        tag=clean_tag,
        message=clean_message or f"Shared a {resolved_media_type or 'community'} update",
        media_type=resolved_media_type,
        media_filename=saved_filename,
        user_id=current_user["id"] if current_user else None,
        avatar_url=current_user["avatar_url"] if current_user else None,
        transcript=voice_transcript,
    )
    return post


@router.post("/posts/{post_id}/like")
async def like_community_post(
    post_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Increments the helpful counter on a shared community post."""
    if not re.match(r"^[a-zA-Z0-9_-]{3,20}$", post_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid post id.")
    updated = community_store.like_post(
        post_id,
        actor_user_id=current_user["id"] if current_user else None,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    return updated


@router.post("/pledge")
async def adjust_community_pledge(
    payload: PledgeAdjustmentRequest,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Persists community family & CO2 pledge contributions across all users."""
    return community_store.adjust_stats(
        payload.family_delta,
        payload.co2_delta,
        actor_user_id=current_user["id"] if current_user else None,
    )


@router.get("/media/{filename}")
async def serve_community_media(filename: str):
    """Serves uploaded community media safely with strict filename validation."""
    if not SAFE_MEDIA_FILENAME_RE.match(filename):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid media file.")
    file_path = community_store.uploads_dir / filename
    if not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media not found.")

    ext = "." + filename.rsplit(".", 1)[-1].lower()
    _, mime_type = MEDIA_EXT_MAP.get(ext, ("file", "application/octet-stream"))
    return FileResponse(file_path, media_type=mime_type)
