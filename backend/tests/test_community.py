"""Tests for persistent shared community feed, media uploads, security checks, and likes."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import app.api.routes_community as routes_mod
import app.services.community_store as store_mod
from app.main import app
from app.services.community_store import CommunityStore


@pytest.fixture()
def isolated_community_store(tmp_path: Path, monkeypatch):
    """Uses a temporary SQLite DB and uploads dir so tests never pollute real data."""
    test_store = CommunityStore(
        db_path=tmp_path / "test_community.db",
        uploads_dir=tmp_path / "uploads",
    )
    monkeypatch.setattr(store_mod, "community_store", test_store)
    monkeypatch.setattr(routes_mod, "community_store", test_store)
    return test_store


def test_community_feed_seeded_and_persists(isolated_community_store):
    client = TestClient(app)

    # 1. Fresh DB starts cleanly with 0 fake posts and 0 fake families
    res1 = client.get("/api/community/posts")
    assert res1.status_code == 200
    data1 = res1.json()
    assert len(data1["posts"]) == 0
    assert data1["total_families"] == 0

    # 2. Create a text post
    create_res = client.post(
        "/api/community/posts",
        data={
            "author": "Rohan",
            "area": "Indiranagar",
            "tag": "Home Tip",
            "message": "Using wet towels on window sills helped a lot today.",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["author"] == "Rohan"
    assert created["likes"] == 0

    # 3. Verify persistence in subsequent GET
    res2 = client.get("/api/community/posts")
    assert res2.status_code == 200
    posts = res2.json()["posts"]
    assert any(p["id"] == created["id"] for p in posts)

    # 4. Like post
    like_res = client.post(f"/api/community/posts/{created['id']}/like")
    assert like_res.status_code == 200
    assert like_res.json()["likes"] == 1


def test_community_photo_and_voice_upload_and_security(isolated_community_store, monkeypatch):
    client = TestClient(app)

    # 1. Valid PNG image upload
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    res_img = client.post(
        "/api/community/posts",
        data={
            "author": "Meera",
            "area": "Saket",
            "tag": "Dust Control",
            "message": "Morning water spray",
        },
        files={"file": ("street.png", png_bytes, "image/png")},
    )
    assert res_img.status_code == 201
    post_img = res_img.json()
    assert post_img["media_type"] == "image"
    assert post_img["media_url"].startswith("/api/community/media/")

    # Serve uploaded image cleanly
    serve_res = client.get(post_img["media_url"])
    assert serve_res.status_code == 200
    assert serve_res.content == png_bytes

    # 2. Valid voice note (.webm audio) with mocked Gemini voice transcript
    async def _fake_transcribe(raw_bytes, mime):
        assert mime == "audio/webm"
        return "Carpool leaving Sector 14 gate at 8 AM with two free seats."

    monkeypatch.setattr(routes_mod.gemini_service, "transcribe_voice_note", _fake_transcribe)
    res_audio = client.post(
        "/api/community/posts",
        data={
            "author": "Kabir",
            "area": "Dwarka",
            "tag": "Carpool",
            "message": "Voice update",
            "media_kind": "audio",
        },
        files={"file": ("voice.webm", b"WEBM_AUDIO_DATA", "audio/webm")},
    )
    assert res_audio.status_code == 201
    assert res_audio.json()["media_type"] == "audio"
    assert "Sector 14 gate at 8 AM" in res_audio.json()["transcript"]

    # 3. Reject dangerous executable extension
    res_bad = client.post(
        "/api/community/posts",
        data={"author": "Attacker", "tag": "Home Tip", "message": "Bad file"},
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert res_bad.status_code == 400

    # 4. Reject path traversal on media serving
    res_trav = client.get("/api/community/media/../../etc/passwd")
    assert res_trav.status_code in (400, 404)
