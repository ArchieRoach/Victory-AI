"""Self-check: photos and videos go to our own R2 storage through one-time signed links, and only
links under our own media address (or old Cloudinary ones) are accepted.

    MONGO_URL=x DB_NAME=t python3 backend/test_media.py
"""
import os
from urllib.parse import parse_qs, urlparse

os.environ.update({"R2_ACCOUNT_ID": "acc123", "R2_ACCESS_KEY_ID": "AKIDTEST", "R2_SECRET_ACCESS_KEY": "secret",
                   "R2_BUCKET": "victory-media", "R2_PUBLIC_URL": "https://media.victoryai.co.uk"})

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import brand
import media
import pro
import server

server.db = AsyncMongoMockClient()["test"]
current = {"user": {"user_id": "u1"}}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)


def test_a_signed_link_is_for_this_user_this_type_and_this_size_only():
    r = client.get("/api/uploads/sign", params={"kind": "video", "folder": "victory_rounds", "content_type": "video/mp4", "size": 1234})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["key"].startswith("victory_rounds/u1/") and out["key"].endswith(".mp4")
    assert out["public_url"] == f"https://media.victoryai.co.uk/{out['key']}"
    link = urlparse(out["upload_url"])
    assert link.netloc == "acc123.r2.cloudflarestorage.com" and link.path.endswith(out["key"])
    q = parse_qs(link.query)
    assert q["X-Amz-Expires"] == ["900"]
    signed = q["X-Amz-SignedHeaders"][0].split(";")
    assert "content-length" in signed and "content-type" in signed, "size and type are locked in"
    assert "secret" not in out["upload_url"]


def test_wrong_type_folder_or_size_is_refused():
    bad = [
        {"kind": "image", "folder": "victory_avatars", "content_type": "video/mp4", "size": 10},
        {"kind": "image", "folder": "victory_avatars", "content_type": "image/svg+xml", "size": 10},
        {"kind": "image", "folder": "../etc", "content_type": "image/png", "size": 10},
        {"kind": "image", "folder": "victory_avatars", "content_type": "image/png", "size": 16 * 1024 * 1024},
    ]
    for params in bad:
        assert client.get("/api/uploads/sign", params=params).status_code == 400, params


def test_uploads_say_so_plainly_when_storage_isnt_set_up():
    saved = os.environ.pop("R2_BUCKET")
    try:
        r = client.get("/api/uploads/sign", params={"kind": "image", "content_type": "image/png", "size": 10})
        assert r.status_code == 503
    finally:
        os.environ["R2_BUCKET"] = saved


def test_only_our_media_links_are_accepted_everywhere():
    ours = "https://media.victoryai.co.uk/victory_pro/u1/a.jpg"
    old = "https://res.cloudinary.com/x/image/upload/a.jpg"
    for url in (ours, old):
        assert media.is_our_media(url)
        assert pro.listing_problem("Hoodie", 30, 4, url, ["M"], 5) is None
        assert brand.clean_poster({"headline": "Fight night", "photo_url": url}, False)[1] is None
    assert brand.clean_poster({"headline": "Fight night", "photo_url": "https://evil.example/a.jpg"}, False)[1]
    for url in ("https://evil.example/a.jpg", "https://media.victoryai.co.uk.evil.example/a.jpg", "", None):
        assert not media.is_our_media(url)
    assert pro.listing_problem("Hoodie", 30, 4, "https://evil.example/a.jpg", ["M"], 5) == "Add a photo"


def test_a_round_on_r2_can_still_be_registered_for_scoring():
    url = "https://media.victoryai.co.uk/victory_rounds/u1/r.webm"
    r = client.post("/api/videos/register", json={"session_id": "s1", "round_number": 1, "video_url": url,
                                                  "public_id": "victory_rounds/u1/r.webm"})
    assert r.status_code == 200, r.text
    assert media.mime_for(url) == "video/webm"


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
