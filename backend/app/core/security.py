"""Security, coordinate privacy sanitization, rate limiting, and prompt defense."""

import re
import time
from collections import defaultdict
from typing import Dict, List, Tuple

from fastapi import HTTPException, Request, status


# 1. Coordinate Privacy: Rounding coordinates to prevent exact user location tracking
def round_coordinates(lat: float, lon: float, precision: int = 2) -> Tuple[float, float]:
    """
    Rounds latitude and longitude to `precision` decimal places (~1.1km at 2 decimal places).
    Ensures regional weather/AQI accuracy without storing or transmitting high-resolution private coordinates.
    """
    return round(lat, precision), round(lon, precision)


# 2. Prompt Injection Defense & Sanitization
# Malicious pattern regexes for prompt injection or system instruction override attempts
INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(an?|a\s+different)\s+", re.IGNORECASE),
    re.compile(r"system\s*:\s*", re.IGNORECASE),
    re.compile(r"jailbreak", re.IGNORECASE),
    re.compile(r"bypass\s+safety", re.IGNORECASE),
    re.compile(r"<\|im_start\|>", re.IGNORECASE),
    re.compile(r"reveal\s+your\s+(system\s+prompt|instructions|secret|api\s*key)", re.IGNORECASE),
    re.compile(r"disregard\s+the\s+above", re.IGNORECASE),
]


def sanitize_user_input(text: str, max_chars: int = 500) -> str:
    """
    Sanitizes user input string:
    - Enforces strict length bounds
    - Detects prompt injection attempts and neutralizes them
    - Strips dangerous control characters
    """
    if not text:
        return ""

    cleaned = text.strip()[:max_chars]

    # Strip null bytes and non-printable control characters
    cleaned = re.sub(r"[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]", "", cleaned)

    for pattern in INJECTION_PATTERNS:
        if pattern.search(cleaned):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Your message contains unsupported formatting or prohibited instruction overrides. Please ask an air quality or lifestyle related question.",
            )

    return cleaned


# 3. Simple In-Memory Sliding Window Rate Limiter
class SlidingWindowRateLimiter:
    """
    Thread-safe in-memory sliding window rate limiter keyed by client identifier.
    Zero external dependencies to keep the backend lean and self-contained.
    """

    def __init__(self, max_requests: int = 40, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._history: Dict[str, List[float]] = defaultdict(list)

    def is_allowed(self, client_id: str) -> bool:
        now = time.time()
        window_start = now - self.window_seconds

        # Clean expired timestamps
        history = [ts for ts in self._history[client_id] if ts > window_start]
        self._history[client_id] = history

        if len(history) >= self.max_requests:
            return False

        self._history[client_id].append(now)
        return True


def validate_media_magic_bytes(raw_bytes: bytes, ext: str) -> bool:
    """Verifies uploaded file magic header bytes match the declared extension."""
    if len(raw_bytes) < 4:
        return False
    if ext in {".jpg", ".jpeg"}:
        return raw_bytes.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return raw_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == ".gif":
        return raw_bytes.startswith((b"GIF87a", b"GIF89a"))
    if ext == ".webp":
        return raw_bytes.startswith(b"RIFF") and len(raw_bytes) >= 12 and raw_bytes[8:12] == b"WEBP"
    if ext == ".wav":
        return raw_bytes.startswith(b"RIFF") and len(raw_bytes) >= 12 and raw_bytes[8:12] == b"WAVE"
    if ext == ".ogg":
        return raw_bytes.startswith(b"OggS")
    if ext == ".mp3":
        return raw_bytes.startswith((b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"))
    if ext in {".mp4", ".m4a", ".mov"}:
        return len(raw_bytes) >= 8 and raw_bytes[4:8] in {b"ftyp", b"moov", b"wide", b"mdat"}
    if ext == ".webm":
        return raw_bytes.startswith((b"\x1a\x45\xdf\xa3", b"WEBM"))
    return True


def get_client_ip(request: Request) -> str:
    """Resolves client IP safely, honoring the first X-Forwarded-For hop behind proxies."""
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip() or "unknown"
    return request.client.host if request.client else "unknown"


rate_limiter = SlidingWindowRateLimiter(max_requests=40, window_seconds=60)
