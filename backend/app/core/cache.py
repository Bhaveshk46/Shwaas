"""In-memory thread-safe TTL cache with automatic eviction."""

import threading
import time
from typing import Any, Dict, Optional, Tuple


class InMemoryTTLCache:
    """
    High-performance in-memory cache with time-to-live expiration.
    Protects downstream APIs (WAQI, Open-Meteo, Nominatim & Gemini) from redundant calls.
    """

    def __init__(self, max_size: int = 1000):
        self._cache: Dict[str, Tuple[float, Any]] = {}
        self._lock = threading.Lock()
        self._max_size = max_size

    def get(self, key: str) -> Optional[Any]:
        now = time.time()
        with self._lock:
            if key not in self._cache:
                return None
            expiry, value = self._cache[key]
            if now > expiry:
                del self._cache[key]
                return None
            return value

    def set(self, key: str, value: Any, ttl_seconds: int) -> None:
        expiry = time.time() + ttl_seconds
        with self._lock:
            # Simple eviction of oldest item if max size reached
            if len(self._cache) >= self._max_size:
                oldest_key = min(self._cache.keys(), key=lambda k: self._cache[k][0])
                del self._cache[oldest_key]
            self._cache[key] = (expiry, value)

    def clear(self) -> None:
        with self._lock:
            self._cache.clear()


# Global caches
aqi_cache = InMemoryTTLCache(max_size=500)
plan_cache = InMemoryTTLCache(max_size=500)
geocode_cache = InMemoryTTLCache(max_size=500)
