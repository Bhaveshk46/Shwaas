"""Tests for manual & Google Firebase auth, profiles, and GitHub-style contribution heatmaps."""

from unittest.mock import patch

from fastapi.testclient import TestClient

import app.api.routes_auth as routes_auth
import app.api.routes_community as routes_community
from app.main import app
from app.services.community_store import CommunityStore

client = TestClient(app)


def _setup_isolated_store(tmp_path):
    store = CommunityStore(db_path=tmp_path / "test_auth.db", uploads_dir=tmp_path / "uploads")
    routes_community.community_store = store
    routes_auth.community_store = store
    return store


def test_manual_signup_login_and_contribution_heatmap(tmp_path):
    _setup_isolated_store(tmp_path)

    # 1. Create manual account
    reg = client.post(
        "/api/auth/register",
        json={
            "handle": "priya_clean",
            "display_name": "Priya Nair",
            "area": "Indiranagar",
            "password": "strongpassword1",
            "bio": "Morning cycler & clean air advocate",
        },
    )
    assert reg.status_code == 201
    reg_body = reg.json()
    token = reg_body["token"]
    assert reg_body["user"]["handle"] == "priya_clean"
    assert reg_body["user"]["auth_provider"] == "manual"
    assert reg_body["contributions"]["weeks"] == 12
    assert len(reg_body["contributions"]["grid"]) == 84
    assert reg_body["contributions"]["active_days"] >= 1
    assert reg_body["contributions"]["current_streak"] >= 1

    # 2. Duplicate handle rejected with 409
    dup = client.post(
        "/api/auth/register",
        json={
            "handle": "priya_clean",
            "display_name": "Someone Else",
            "area": "BTM",
            "password": "password123",
        },
    )
    assert dup.status_code == 409

    # 3. Wrong password rejected with 401
    bad_login = client.post(
        "/api/auth/login",
        json={"identifier": "priya_clean", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    # 4. Authenticated post + daily check-in increments contribution grid & CO2
    headers = {"Authorization": f"Bearer {token}"}
    post_res = client.post(
        "/api/community/posts",
        headers=headers,
        data={"tag": "Clean Win", "message": "Cycled to market today!"},
    )
    assert post_res.status_code == 201
    assert post_res.json()["author"] == "Priya Nair"
    assert post_res.json()["user_id"] == reg_body["user"]["id"]

    checkin1 = client.post("/api/auth/checkin", headers=headers)
    assert checkin1.status_code == 200
    assert checkin1.json()["credited"] is True

    # Second check-in same day is idempotent (not double counted)
    checkin2 = client.post("/api/auth/checkin", headers=headers)
    assert checkin2.status_code == 200
    assert checkin2.json()["credited"] is False

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["contributions"]["posts_count"] == 1
    assert me.json()["contributions"]["total_actions"] >= 3
    assert me.json()["contributions"]["co2_saved_kg"] >= 4.5

    # 5. Profile avatar upload
    avatar_res = client.post(
        "/api/auth/avatar",
        headers=headers,
        files={"file": ("me.png", b"\x89PNG\r\n\x1a\nfake", "image/png")},
    )
    assert avatar_res.status_code == 200
    assert avatar_res.json()["user"]["avatar_url"].startswith("/api/community/media/")


def test_google_firebase_auth_and_profile_update(tmp_path):
    _setup_isolated_store(tmp_path)

    fake_claims = {
        "sub": "firebase-uid-9988",
        "email": "rohan.verma@example.com",
        "name": "Rohan Verma",
        "picture": "https://lh3.googleusercontent.com/a/photo.jpg",
    }
    with patch("app.api.routes_auth.verify_firebase_google_token", return_value=fake_claims):
        res = client.post(
            "/api/auth/google",
            json={"id_token": "x" * 30, "area": "Powai"},
        )
    assert res.status_code == 200
    data = res.json()
    assert data["is_new"] is True
    assert data["user"]["auth_provider"] == "google"
    assert data["user"]["display_name"] == "Rohan Verma"
    assert data["user"]["area"] == "Powai"

    # Returning Google user reuses same profile
    with patch("app.api.routes_auth.verify_firebase_token", return_value=fake_claims, create=True):
        with patch("app.api.routes_auth.verify_firebase_google_token", return_value=fake_claims):
            res2 = client.post("/api/auth/google", json={"id_token": "x" * 30})
    assert res2.status_code == 200
    assert res2.json()["is_new"] is False
    assert res2.json()["user"]["id"] == data["user"]["id"]

    # Update profile details & cartoon avatar preset
    upd = client.post(
        "/api/auth/profile",
        headers={"Authorization": f"Bearer {data['token']}"},
        json={
            "area": "Hiranandani Gardens",
            "bio": "Weekend tree planter",
            "avatar_url": "/avatars/cartoon-3.svg",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["user"]["area"] == "Hiranandani Gardens"
    assert upd.json()["user"]["bio"] == "Weekend tree planter"
    assert upd.json()["user"]["avatar_url"] == "/avatars/cartoon-3.svg"

    # Reject unsafe avatar URLs on preset update
    bad_upd = client.post(
        "/api/auth/profile",
        headers={"Authorization": f"Bearer {data['token']}"},
        json={"avatar_url": "https://evil.example/payload.png"},
    )
    assert bad_upd.status_code == 400

    # Generate personalized AI milestone quote (grounded fallback/mock)
    with patch.object(
        routes_auth.gemini_service,
        "generate_impact_quote",
        return_value={
            "quote": "1 day strong in Hiranandani Gardens — 1.0 kg saved!",
            "model_used": "gemini-2.5-flash",
        },
    ):
        q_res = client.post(
            "/api/auth/quote",
            headers={"Authorization": f"Bearer {data['token']}"},
        )
    assert q_res.status_code == 200
    assert "Hiranandani Gardens" in q_res.json()["quote"]
