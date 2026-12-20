"""Self-check for the Promoter's Instagram numbers:

    MONGO_URL=x DB_NAME=t python3 backend/test_social.py
"""
import asyncio
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import promoter as prm
import server
import social

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app, follow_redirects=False)
NOW = datetime(2026, 12, 21, 12, tzinfo=timezone.utc)
MIA = {"user_id": "u_mia", "name": "Mia"}


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def setup_module(_=None):
    run(server.db.users.insert_one(dict(MIA)))


def test_state_is_signed_and_expires():
    s = social.sign_state("u_mia", "secret", now=1000)
    assert social.read_state(s, "secret", now=1100) == "u_mia"
    assert social.read_state(s, "secret", now=1000 + social.STATE_TTL + 1) is None
    assert social.read_state(s, "other", now=1100) is None
    assert social.read_state(s.replace("u_mia", "u_bob"), "secret", now=1100) is None
    assert social.read_state("junk", "secret") is None


def test_summary_and_promoter_lines_are_real_numbers_only():
    snaps = [social.snapshot({"username": "mia.boxes", "followers_count": f, "media_count": 40}, [{"like_count": 10, "comments_count": 2}],
                             NOW - timedelta(days=d)) for f, d in ((100, 31), (120, 8), (150, 0))]
    s = social.summary(snaps, NOW)
    assert s["followers"] == 150 and s["change_7d"] == 30 and s["change_30d"] == 50
    lines = social.promoter_lines(s)
    assert lines[0] == "Instagram @mia.boxes: 150 followers, 40 posts" and "+30" in lines[1]
    assert "not connected" in social.promoter_lines(None)[0]
    assert social.summary([], NOW) is None


def test_off_until_the_meta_app_is_set_and_tokens_never_leave_the_server():
    current["user"] = MIA
    server.INSTAGRAM_APP_ID, server.INSTAGRAM_APP_SECRET = "", ""
    assert client.get("/api/promoter/social").json() == {"available": False, "connected": False, "instagram": None}
    assert client.get("/api/promoter/instagram/connect").status_code == 503

    server.INSTAGRAM_APP_ID, server.INSTAGRAM_APP_SECRET = "app", "shh"
    url = client.get("/api/promoter/instagram/connect").json()["url"]
    assert url.startswith(social.AUTHORIZE_URL) and "client_id=app" in url and "state=u_mia." in url
    bad = client.get("/api/promoter/instagram/callback", params={"state": "u_mia.1.x", "code": "c"})
    assert bad.status_code == 302 and bad.headers["location"].endswith("?ig=failed")

    async def fake_fetch(token):
        assert token == "long-token"
        return {"username": "mia.boxes", "followers_count": 210, "media_count": 12}, [{"like_count": 5, "comments_count": 1}]
    server._ig_fetch = fake_fetch
    link = {"token": prm.seal("long-token"), "expires_at": (datetime.now(timezone.utc) + timedelta(days=50)).isoformat()}
    run(server.db.users.update_one({"user_id": "u_mia"}, {"$set": {"social.instagram": link}}))
    assert run(server._refresh_social(datetime.now(timezone.utc))) == 1
    current["user"] = run(server.db.users.find_one({"user_id": "u_mia"}, {"_id": 0}))
    got = client.get("/api/promoter/social").json()
    assert got["connected"] and got["instagram"]["followers"] == 210
    assert "social" not in client.get("/api/auth/me").text or "long-token" not in client.get("/api/auth/me").text

    assert client.delete("/api/promoter/instagram").json() == {"ok": True}
    assert run(server.db.social_snapshots.count_documents({"user_id": "u_mia"})) == 0


if __name__ == "__main__":
    setup_module()
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
