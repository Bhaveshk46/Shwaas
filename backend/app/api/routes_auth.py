"""Routes for neighbor authentication (manual credentials + Google Firebase ID token), profiles, and contribution heatmaps."""

import re
import uuid
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, File, Header, HTTPException, Request, UploadFile, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.security import (
    get_client_ip,
    rate_limiter,
    sanitize_user_input,
    validate_media_magic_bytes,
)
from app.services.community_store import community_store
from app.services.gemini_service import gemini_service

router = APIRouter(prefix="/api/auth", tags=["Auth & Profile"])

ALLOWED_AVATAR_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB


class RegisterRequest(BaseModel):
    handle: str = Field(..., min_length=3, max_length=24)
    display_name: str = Field(..., min_length=2, max_length=40)
    area: str = Field(default="Local Area", max_length=50)
    password: str = Field(..., min_length=6, max_length=128)
    email: Optional[str] = Field(default=None, max_length=120)
    bio: str = Field(default="", max_length=160)


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class GoogleAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=20)
    area: str = Field(default="Local Area", max_length=50)


class ProfileUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=2, max_length=40)
    area: Optional[str] = Field(default=None, max_length=50)
    bio: Optional[str] = Field(default=None, max_length=160)
    avatar_url: Optional[str] = Field(default=None, max_length=60)


def _extract_bearer(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
) -> Optional[Dict[str, Any]]:
    token = _extract_bearer(authorization)
    if not token:
        return None
    return community_store.get_user_by_token(token)


def get_current_user(
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    token = _extract_bearer(authorization)
    user = community_store.get_user_by_token(token)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Please sign in or create an account to continue.",
        )
    return user


def verify_firebase_google_token(raw_token: str) -> Dict[str, Any]:
    """Verifies a Firebase Auth ID token signed by Google."""
    req = google_requests.Request()
    audience = settings.FIREBASE_PROJECT_ID.strip() or None
    claims = google_id_token.verify_firebase_token(raw_token, req, audience=audience)
    if not claims or not claims.get("sub"):
        raise ValueError("Invalid token claims")
    return claims


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_manual_account(request: Request, payload: RegisterRequest):
    if not rate_limiter.is_allowed(get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many signup attempts. Please wait a minute.",
        )

    clean_name = sanitize_user_input(payload.display_name, max_chars=40) or "Neighbor"
    clean_area = sanitize_user_input(payload.area, max_chars=50) or "Local Area"
    clean_bio = sanitize_user_input(payload.bio, max_chars=160)

    try:
        created = community_store.create_manual_user(
            handle=payload.handle,
            display_name=clean_name,
            area=clean_area,
            password=payload.password,
            bio=clean_bio,
            email=payload.email,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except KeyError as exc:
        code = exc.args[0] if exc.args else "EXISTS"
        msg = (
            "An account with this email already exists. Try signing in."
            if code == "EMAIL_EXISTS"
            else "That @handle is already taken. Pick another or sign in."
        )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=msg)

    contributions = community_store.get_user_contributions(created["user"]["id"])
    return {**created, "contributions": contributions}


@router.post("/login")
async def login_manual_account(request: Request, payload: LoginRequest):
    if not rate_limiter.is_allowed(get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please wait a minute.",
        )

    auth = community_store.authenticate_manual_user(payload.identifier, payload.password)
    if not auth:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid handle/email or password.",
        )
    contributions = community_store.get_user_contributions(auth["user"]["id"])
    return {**auth, "contributions": contributions}


@router.post("/google")
async def auth_with_google(request: Request, payload: GoogleAuthRequest):
    if not rate_limiter.is_allowed(get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many authentication attempts. Please wait a minute.",
        )

    try:
        claims = verify_firebase_google_token(payload.id_token)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not verify Google sign-in token. Check your Firebase project configuration.",
        )

    firebase_uid = str(claims["sub"])
    email = claims.get("email")
    name_raw = str(claims.get("name") or (email.split("@")[0] if email else "Neighbor"))
    clean_name = sanitize_user_input(name_raw, max_chars=40) or "Neighbor"
    clean_area = sanitize_user_input(payload.area, max_chars=50) or "Local Area"
    avatar = claims.get("picture")
    safe_avatar = avatar if isinstance(avatar, str) and avatar.startswith("https://") else None

    auth = community_store.authenticate_google_user(
        firebase_uid=firebase_uid,
        email=email,
        display_name=clean_name,
        avatar_url=safe_avatar,
        area=clean_area,
    )
    contributions = community_store.get_user_contributions(auth["user"]["id"])
    return {**auth, "contributions": contributions}


@router.post("/logout")
async def logout_account(authorization: Optional[str] = Header(default=None)):
    token = _extract_bearer(authorization)
    if token:
        community_store.revoke_session(token)
    return {"ok": True}


@router.get("/me")
async def get_my_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    contributions = community_store.get_user_contributions(current_user["id"])
    return {"user": current_user, "contributions": contributions}


@router.post("/profile")
async def update_my_profile(
    payload: ProfileUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    clean_name = (
        sanitize_user_input(payload.display_name, max_chars=40)
        if payload.display_name is not None
        else None
    )
    clean_area = (
        sanitize_user_input(payload.area, max_chars=50) if payload.area is not None else None
    )
    clean_bio = sanitize_user_input(payload.bio, max_chars=160) if payload.bio is not None else None
    safe_avatar_url = None
    if payload.avatar_url is not None:
        if not re.match(r"^/avatars/cartoon-[1-6]\.svg$", payload.avatar_url):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid preset avatar selection.",
            )
        safe_avatar_url = payload.avatar_url

    updated = community_store.update_user_profile(
        current_user["id"],
        display_name=clean_name,
        area=clean_area,
        bio=clean_bio,
        avatar_url=safe_avatar_url,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
    contributions = community_store.get_user_contributions(updated["id"])
    return {"user": updated, "contributions": contributions}


@router.post("/avatar")
async def upload_profile_avatar(
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    if not file.filename or "." not in file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid image file.")
    ext = "." + file.filename.rsplit(".", 1)[-1].lower()
    if ext not in ALLOWED_AVATAR_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported avatar format. Use JPG, PNG, or WEBP.",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Avatar file is empty.")
    if len(raw_bytes) > MAX_AVATAR_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Profile photo exceeds the 5 MB limit.",
        )
    if not validate_media_magic_bytes(raw_bytes, ext):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded avatar image header does not match JPG, PNG, or WEBP format.",
        )

    saved_filename = f"{uuid.uuid4().hex}{ext}"
    dest = community_store.uploads_dir / saved_filename
    dest.write_bytes(raw_bytes)

    updated = community_store.update_user_profile(
        current_user["id"],
        avatar_url=f"/api/community/media/{saved_filename}",
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
    contributions = community_store.get_user_contributions(updated["id"])
    return {"user": updated, "contributions": contributions}


@router.post("/checkin")
async def record_daily_checkin(current_user: Dict[str, Any] = Depends(get_current_user)):
    credited = community_store.record_daily_checkin(current_user["id"])
    refreshed = community_store.get_user_contributions(current_user["id"])
    # Fetch updated co2_saved_kg on user object
    user = community_store.update_user_profile(current_user["id"])
    return {
        "credited": credited,
        "user": user or current_user,
        "contributions": refreshed,
    }


@router.post("/quote")
async def generate_personalized_impact_quote(
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Generates a personalized motivational clean-air quote grounded in user contributions."""
    stats = community_store.get_user_contributions(current_user["id"])
    return await gemini_service.generate_impact_quote(
        display_name=current_user["display_name"],
        area=current_user.get("area") or "Local Area",
        current_streak=stats["current_streak"],
        active_days=stats["active_days"],
        total_actions=stats["total_actions"],
        co2_saved_kg=stats["co2_saved_kg"],
        posts_count=stats["posts_count"],
        cheers_received=stats["cheers_received"],
    )
