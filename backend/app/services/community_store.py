"""Persistent SQLite storage for shared community posts, media, pledge totals, users, and activity logs."""

import datetime
import hashlib
import hmac
import re
import secrets
import sqlite3
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "community.db"

SESSION_TTL_SECONDS = 30 * 24 * 60 * 60  # 30 days

SEED_POSTS: List[Any] = []


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return f"{salt.hex()}${derived.hex()}"


def _verify_password(password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash or "$" not in stored_hash:
        return False
    salt_hex, hash_hex = stored_hash.split("$", 1)
    try:
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
    except ValueError:
        return False
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return hmac.compare_digest(derived, expected)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def normalize_handle(raw: str) -> str:
    cleaned = re.sub(r"[^a-z0-9_]", "", raw.strip().lower())
    return cleaned[:24]


class CommunityStore:
    """Thread-safe SQLite store for neighborhood posts, media uploads, user profiles, and contributions."""

    def __init__(self, db_path: Path = DB_PATH, uploads_dir: Path = UPLOADS_DIR):
        self.db_path = db_path
        self.uploads_dir = uploads_dir
        self._lock = threading.Lock()
        self._init_storage()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA synchronous = NORMAL")
        return conn

    def _init_storage(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS posts (
                    id TEXT PRIMARY KEY,
                    author TEXT NOT NULL,
                    area TEXT NOT NULL,
                    tag TEXT NOT NULL,
                    message TEXT NOT NULL,
                    media_type TEXT,
                    media_filename TEXT,
                    likes INTEGER NOT NULL DEFAULT 0,
                    created_at REAL NOT NULL,
                    user_id TEXT,
                    avatar_url TEXT
                )
                """
            )
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(posts)").fetchall()}
            if "user_id" not in cols:
                conn.execute("ALTER TABLE posts ADD COLUMN user_id TEXT")
            if "avatar_url" not in cols:
                conn.execute("ALTER TABLE posts ADD COLUMN avatar_url TEXT")
            if "transcript" not in cols:
                conn.execute("ALTER TABLE posts ADD COLUMN transcript TEXT")

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    handle TEXT UNIQUE NOT NULL,
                    display_name TEXT NOT NULL,
                    area TEXT NOT NULL DEFAULT 'Local Area',
                    bio TEXT NOT NULL DEFAULT '',
                    auth_provider TEXT NOT NULL DEFAULT 'manual',
                    firebase_uid TEXT UNIQUE,
                    email TEXT,
                    password_hash TEXT,
                    avatar_url TEXT,
                    co2_saved_kg REAL NOT NULL DEFAULT 0.0,
                    created_at REAL NOT NULL
                )
                """
            )

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    token_hash TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    expires_at REAL NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                )
                """
            )

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS activity_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id TEXT NOT NULL,
                    activity_date TEXT NOT NULL,
                    action_type TEXT NOT NULL,
                    points INTEGER NOT NULL DEFAULT 1,
                    co2_kg REAL NOT NULL DEFAULT 0.0,
                    created_at REAL NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                )
                """
            )

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS stats (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    base_families INTEGER NOT NULL DEFAULT 0,
                    base_co2_kg REAL NOT NULL DEFAULT 0.0
                )
                """
            )
            conn.execute(
                "INSERT OR IGNORE INTO stats (id, base_families, base_co2_kg) VALUES (1, 0, 0.0)"
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)")
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_activity_user_date ON activity_logs(user_id, activity_date)"
            )
            if SEED_POSTS:
                count = conn.execute("SELECT COUNT(*) FROM posts").fetchone()[0]
                if count == 0:
                    conn.executemany(
                        """
                        INSERT INTO posts (id, author, area, tag, message, media_type, media_filename, likes, created_at, user_id, avatar_url)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        SEED_POSTS,
                    )
            conn.commit()

    def _serialize_post(self, row: sqlite3.Row) -> Dict[str, Any]:
        media_url = (
            f"/api/community/media/{row['media_filename']}" if row["media_filename"] else None
        )
        return {
            "id": row["id"],
            "author": row["author"],
            "area": row["area"],
            "tag": row["tag"],
            "message": row["message"],
            "media_type": row["media_type"],
            "media_url": media_url,
            "likes": row["likes"],
            "created_at": row["created_at"],
            "user_id": row["user_id"],
            "avatar_url": row["avatar_url"],
            "transcript": row["transcript"],
        }

    def _serialize_user(self, row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "id": row["id"],
            "handle": row["handle"],
            "display_name": row["display_name"],
            "area": row["area"],
            "bio": row["bio"],
            "auth_provider": row["auth_provider"],
            "email": row["email"],
            "avatar_url": row["avatar_url"],
            "co2_saved_kg": round(float(row["co2_saved_kg"] or 0.0), 1),
            "created_at": row["created_at"],
        }

    def _issue_session(self, conn: sqlite3.Connection, user_id: str) -> str:
        raw_token = secrets.token_urlsafe(32)
        now = time.time()
        conn.execute(
            """
            INSERT INTO sessions (token_hash, user_id, created_at, expires_at)
            VALUES (?, ?, ?, ?)
            """,
            (_hash_token(raw_token), user_id, now, now + SESSION_TTL_SECONDS),
        )
        return raw_token

    def _make_unique_handle(self, conn: sqlite3.Connection, base: str) -> str:
        stem = normalize_handle(base) or "neighbor"
        if len(stem) < 3:
            stem = f"{stem}_air"[:24]
        candidate = stem
        suffix = 1
        while conn.execute("SELECT 1 FROM users WHERE handle = ?", (candidate,)).fetchone():
            tail = f"{suffix}"
            candidate = f"{stem[: 24 - len(tail)]}{tail}"
            suffix += 1
        return candidate

    def create_manual_user(
        self,
        handle: str,
        display_name: str,
        area: str,
        password: str,
        bio: str = "",
        email: Optional[str] = None,
    ) -> Dict[str, Any]:
        clean_handle = normalize_handle(handle)
        if len(clean_handle) < 3:
            raise ValueError("Handle must have at least 3 letters or numbers.")

        now = time.time()
        today = datetime.date.today().isoformat()
        user_id = f"usr_{uuid.uuid4().hex[:12]}"
        pw_hash = _hash_password(password)
        clean_email = email.strip().lower() if email else None
        avatar_idx = (sum(ord(c) for c in clean_handle) % 6) + 1
        default_avatar = f"/avatars/cartoon-{avatar_idx}.svg"

        with self._lock, self._connect() as conn:
            if conn.execute("SELECT 1 FROM users WHERE handle = ?", (clean_handle,)).fetchone():
                raise KeyError("HANDLE_EXISTS")
            if (
                clean_email
                and conn.execute("SELECT 1 FROM users WHERE email = ?", (clean_email,)).fetchone()
            ):
                raise KeyError("EMAIL_EXISTS")

            conn.execute(
                """
                INSERT INTO users (id, handle, display_name, area, bio, auth_provider, email, password_hash, avatar_url, co2_saved_kg, created_at)
                VALUES (?, ?, ?, ?, ?, 'manual', ?, ?, ?, 1.0, ?)
                """,
                (
                    user_id,
                    clean_handle,
                    display_name,
                    area,
                    bio,
                    clean_email,
                    pw_hash,
                    default_avatar,
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO activity_logs (user_id, activity_date, action_type, points, co2_kg, created_at)
                VALUES (?, ?, 'join', 2, 1.0, ?)
                """,
                (user_id, today, now),
            )
            token = self._issue_session(conn, user_id)
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            assert row is not None
            return {"user": self._serialize_user(row), "token": token}

    def authenticate_manual_user(self, identifier: str, password: str) -> Optional[Dict[str, Any]]:
        ident = identifier.strip().lower()
        clean_handle = normalize_handle(ident.lstrip("@"))
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT * FROM users
                WHERE (handle = ? OR email = ?) AND auth_provider = 'manual'
                """,
                (clean_handle, ident),
            ).fetchone()
            if not row or not _verify_password(password, row["password_hash"]):
                return None
            token = self._issue_session(conn, row["id"])
            conn.commit()
            return {"user": self._serialize_user(row), "token": token}

    def authenticate_google_user(
        self,
        firebase_uid: str,
        email: Optional[str],
        display_name: str,
        avatar_url: Optional[str] = None,
        area: str = "Local Area",
    ) -> Dict[str, Any]:
        now = time.time()
        today = datetime.date.today().isoformat()
        clean_email = email.strip().lower() if email else None

        with self._lock, self._connect() as conn:
            existing = conn.execute(
                "SELECT * FROM users WHERE firebase_uid = ?",
                (firebase_uid,),
            ).fetchone()

            is_new = False
            if existing:
                user_id = existing["id"]
                if avatar_url and not existing["avatar_url"]:
                    conn.execute(
                        "UPDATE users SET avatar_url = ? WHERE id = ?",
                        (avatar_url, user_id),
                    )
            else:
                is_new = True
                user_id = f"usr_{uuid.uuid4().hex[:12]}"
                base_name = display_name or (
                    clean_email.split("@")[0] if clean_email else "neighbor"
                )
                handle = self._make_unique_handle(conn, base_name)
                conn.execute(
                    """
                    INSERT INTO users (
                        id, handle, display_name, area, bio, auth_provider,
                        firebase_uid, email, avatar_url, co2_saved_kg, created_at
                    )
                    VALUES (?, ?, ?, ?, '', 'google', ?, ?, ?, 1.0, ?)
                    """,
                    (
                        user_id,
                        handle,
                        display_name,
                        area,
                        firebase_uid,
                        clean_email,
                        avatar_url,
                        now,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO activity_logs (user_id, activity_date, action_type, points, co2_kg, created_at)
                    VALUES (?, ?, 'join', 2, 1.0, ?)
                    """,
                    (user_id, today, now),
                )

            token = self._issue_session(conn, user_id)
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            assert row is not None
            return {"user": self._serialize_user(row), "token": token, "is_new": is_new}

    def get_user_by_token(self, token: Optional[str]) -> Optional[Dict[str, Any]]:
        if not token:
            return None
        now = time.time()
        th = _hash_token(token)
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT u.* FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token_hash = ? AND s.expires_at > ?
                """,
                (th, now),
            ).fetchone()
            return self._serialize_user(row) if row else None

    def revoke_session(self, token: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(token),))
            conn.commit()

    def update_user_profile(
        self,
        user_id: str,
        display_name: Optional[str] = None,
        area: Optional[str] = None,
        bio: Optional[str] = None,
        avatar_url: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            existing = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not existing:
                return None
            new_name = display_name if display_name is not None else existing["display_name"]
            new_area = area if area is not None else existing["area"]
            new_bio = bio if bio is not None else existing["bio"]
            new_avatar = avatar_url if avatar_url is not None else existing["avatar_url"]
            conn.execute(
                """
                UPDATE users
                SET display_name = ?, area = ?, bio = ?, avatar_url = ?
                WHERE id = ?
                """,
                (new_name, new_area, new_bio, new_avatar, user_id),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return self._serialize_user(row) if row else None

    def record_activity(
        self,
        user_id: str,
        action_type: str,
        points: int = 1,
        co2_kg: float = 0.0,
        activity_date: Optional[str] = None,
    ) -> None:
        date_str = activity_date or datetime.date.today().isoformat()
        now = time.time()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO activity_logs (user_id, activity_date, action_type, points, co2_kg, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (user_id, date_str, action_type, points, co2_kg, now),
            )
            if co2_kg != 0.0:
                conn.execute(
                    """
                    UPDATE users
                    SET co2_saved_kg = MAX(0.0, co2_saved_kg + ?)
                    WHERE id = ?
                    """,
                    (co2_kg, user_id),
                )
            conn.commit()

    def record_daily_checkin(self, user_id: str) -> bool:
        today = datetime.date.today().isoformat()
        now = time.time()
        with self._lock, self._connect() as conn:
            already = conn.execute(
                """
                SELECT 1 FROM activity_logs
                WHERE user_id = ? AND activity_date = ? AND action_type = 'checkin'
                """,
                (user_id, today),
            ).fetchone()
            if already:
                return False
            conn.execute(
                """
                INSERT INTO activity_logs (user_id, activity_date, action_type, points, co2_kg, created_at)
                VALUES (?, ?, 'checkin', 2, 2.0, ?)
                """,
                (user_id, today, now),
            )
            conn.execute(
                "UPDATE users SET co2_saved_kg = co2_saved_kg + 2.0 WHERE id = ?",
                (user_id,),
            )
            conn.commit()
            return True

    def get_user_contributions(self, user_id: str, weeks: int = 12) -> Dict[str, Any]:
        days_count = weeks * 7
        end_date = datetime.date.today()
        start_date = end_date - datetime.timedelta(days=days_count - 1)
        start_str = start_date.isoformat()

        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT activity_date,
                       COUNT(*) AS action_count,
                       SUM(points) AS total_points,
                       SUM(co2_kg) AS day_co2
                FROM activity_logs
                WHERE user_id = ? AND activity_date >= ?
                GROUP BY activity_date
                """,
                (user_id, start_str),
            ).fetchall()

            totals = conn.execute(
                """
                SELECT COUNT(*) AS total_actions,
                       COALESCE(SUM(co2_kg), 0.0) AS total_co2
                FROM activity_logs
                WHERE user_id = ?
                """,
                (user_id,),
            ).fetchone()

            posts_stats = conn.execute(
                """
                SELECT COUNT(*) AS posts_count,
                       COALESCE(SUM(likes), 0) AS cheers_received
                FROM posts
                WHERE user_id = ?
                """,
                (user_id,),
            ).fetchone()

            user_row = conn.execute(
                "SELECT co2_saved_kg FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()

        by_date = {
            r["activity_date"]: {
                "count": int(r["action_count"] or 0),
                "points": int(r["total_points"] or 0),
                "co2_kg": round(float(r["day_co2"] or 0.0), 1),
            }
            for r in rows
        }

        grid: List[Dict[str, Any]] = []
        active_days = 0
        best_streak = 0
        running = 0
        for offset in range(days_count):
            d = (start_date + datetime.timedelta(days=offset)).isoformat()
            entry = by_date.get(d, {"count": 0, "points": 0, "co2_kg": 0.0})
            pts = entry["points"]
            level = 0
            if pts >= 7:
                level = 4
            elif pts >= 4:
                level = 3
            elif pts >= 2:
                level = 2
            elif pts >= 1:
                level = 1

            if entry["count"] > 0:
                active_days += 1
                running += 1
                if running > best_streak:
                    best_streak = running
            else:
                running = 0

            grid.append(
                {
                    "date": d,
                    "count": entry["count"],
                    "points": pts,
                    "level": level,
                    "co2_kg": entry["co2_kg"],
                }
            )

        # Current streak counting backwards from today (allowing yesterday if not active today yet)
        current_streak = 0
        for idx in range(len(grid) - 1, -1, -1):
            if grid[idx]["count"] > 0:
                current_streak += 1
            elif idx == len(grid) - 1:
                continue
            else:
                break

        return {
            "grid": grid,
            "weeks": weeks,
            "total_actions": int(totals["total_actions"]) if totals else 0,
            "active_days": active_days,
            "current_streak": current_streak,
            "best_streak": best_streak,
            "co2_saved_kg": round(float(user_row["co2_saved_kg"] or 0.0), 1) if user_row else 0.0,
            "posts_count": int(posts_stats["posts_count"]) if posts_stats else 0,
            "cheers_received": int(posts_stats["cheers_received"]) if posts_stats else 0,
        }

    def list_posts(self, limit: int = 50) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM posts ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [self._serialize_post(r) for r in rows]

    def create_post(
        self,
        author: str,
        area: str,
        tag: str,
        message: str,
        media_type: Optional[str] = None,
        media_filename: Optional[str] = None,
        user_id: Optional[str] = None,
        avatar_url: Optional[str] = None,
        transcript: Optional[str] = None,
    ) -> Dict[str, Any]:
        post_id = uuid.uuid4().hex[:12]
        now = time.time()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO posts (id, author, area, tag, message, media_type, media_filename, likes, created_at, user_id, avatar_url, transcript)
                VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
                """,
                (
                    post_id,
                    author,
                    area,
                    tag,
                    message,
                    media_type,
                    media_filename,
                    now,
                    user_id,
                    avatar_url,
                    transcript,
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM posts WHERE id = ?", (post_id,)).fetchone()
            assert row is not None
            serialized = self._serialize_post(row)

        if user_id:
            self.record_activity(user_id=user_id, action_type="post", points=3, co2_kg=1.5)
        return serialized

    def like_post(
        self, post_id: str, actor_user_id: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "UPDATE posts SET likes = likes + 1 WHERE id = ?",
                (post_id,),
            )
            if cur.rowcount == 0:
                return None
            conn.commit()
            row = conn.execute("SELECT * FROM posts WHERE id = ?", (post_id,)).fetchone()
            serialized = self._serialize_post(row) if row else None

        if actor_user_id:
            self.record_activity(user_id=actor_user_id, action_type="cheer", points=1, co2_kg=0.2)
        return serialized

    def get_stats(self) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT base_families, base_co2_kg FROM stats WHERE id = 1"
            ).fetchone()
            return {
                "total_families": int(row["base_families"]) if row else 0,
                "total_co2_saved": round(float(row["base_co2_kg"]), 1) if row else 0.0,
            }

    def adjust_stats(
        self,
        family_delta: int,
        co2_delta: float,
        actor_user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                UPDATE stats
                SET base_families = MAX(0, base_families + ?),
                    base_co2_kg = MAX(0.0, base_co2_kg + ?)
                WHERE id = 1
                """,
                (family_delta, co2_delta),
            )
            conn.commit()

        if actor_user_id and co2_delta > 0:
            self.record_activity(
                user_id=actor_user_id, action_type="wave", points=2, co2_kg=co2_delta
            )
        return self.get_stats()


community_store = CommunityStore()
