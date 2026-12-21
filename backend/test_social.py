"""Self-check for the Promoter's Instagram numbers:

    MONGO_URL=x DB_NAME=t python3 backend/test_social.py
"""
import asyncio
from urllib.parse import parse_qs, urlparse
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


class FakeResp:
    def __init__(self, status, body):
        self.status_code, self._body = status, body

    def json(self):
        return self._body

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(self.status_code)


class FakeMeta:
    """Meta's Graph API for Unified login: code -> system-user token -> assigned Instagram account."""
    calls = []
    dead = False

    def __init__(self, *a, **k):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def get(self, url, params=None):
        FakeMeta.calls.append((url, dict(params or {})))
        if url == social.TOKEN_URL:
            ok = params == {"client_id": "app", "client_secret": "shh", "redirect_uri": server.IG_REDIRECT, "code": "good"}
            return FakeResp(200, {"access_token": "suat-token"}) if ok else FakeResp(400, {"error": {"code": 100}})
        assert params["access_token"] == "suat-token"
        if FakeMeta.dead:
            return FakeResp(400, {"error": {"code": 190, "message": "Error validating access token"}})
        if url.endswith("/me/assigned_instagram_accounts"):
            return FakeResp(200, {"data": [{"id": "1789", "username": "mia.boxes"}]})
        if url.endswith("/1789/media"):
            return FakeResp(200, {"data": [{"like_count": 5, "comments_count": 1}]})
        if url.endswith("/1789"):
            return FakeResp(200, {"id": "1789", "username": "mia.boxes", "followers_count": 210, "media_count": 12})
        return FakeResp(404, {})


def test_unified_login_end_to_end_and_tokens_never_leave_the_server():
    current["user"] = MIA
    server.META_APP_ID, server.META_APP_SECRET, server.META_LOGIN_CONFIG_ID = "", "", ""
    assert client.get("/api/promoter/social").json()["available"] is False
    assert client.get("/api/promoter/instagram/connect").status_code == 503

    server.META_APP_ID, server.META_APP_SECRET, server.META_LOGIN_CONFIG_ID = "app", "shh", "cfg42"
    url = client.get("/api/promoter/instagram/connect").json()["url"]
    assert url.startswith("https://www.facebook.com/dialog/oauth?") and "client_id=app" in url and "config_id=cfg42" in url
    assert "response_type=code" in url and "state=u_mia." in url and "scope=" not in url
    state = parse_qs(urlparse(url).query)["state"][0]
    bad = client.get("/api/promoter/instagram/callback", params={"state": "u_mia.1.x", "code": "c"})
    assert bad.status_code == 302 and bad.headers["location"].endswith("?ig=failed")

    server.httpx.AsyncClient = FakeMeta
    ok = client.get("/api/promoter/instagram/callback", params={"state": state, "code": "good"})
    assert ok.status_code == 302 and ok.headers["location"].endswith("?ig=connected"), ok.headers
    saved = run(server.db.users.find_one({"user_id": "u_mia"}))["social"]["instagram"]
    assert saved["ig_id"] == "1789" and "suat-token" not in str(saved) and prm.unseal(saved["token"]) == "suat-token"
    current["user"] = run(server.db.users.find_one({"user_id": "u_mia"}, {"_id": 0}))
    got = client.get("/api/promoter/social").json()
    assert got["connected"] and not got["needs_reconnect"] and got["instagram"]["followers"] == 210

    FakeMeta.dead = True
    run(server.db.users.update_one({"user_id": "u_mia"}, {"$set": {"social.instagram.last_snapshot_at": "2000-01-01"}}))
    assert run(server._refresh_social(datetime.now(timezone.utc))) == 1
    current["user"] = run(server.db.users.find_one({"user_id": "u_mia"}, {"_id": 0}))
    assert client.get("/api/promoter/social").json()["needs_reconnect"] is True
    assert run(server._refresh_social(datetime.now(timezone.utc))) == 0  # no retrying a dead token every hour

    assert client.delete("/api/promoter/instagram").json() == {"ok": True}
    assert run(server.db.social_snapshots.count_documents({"user_id": "u_mia"})) == 0


def test_no_shared_instagram_account_says_so():
    class NoAccount(FakeMeta):
        async def get(self, url, params=None):
            if url.endswith("/me/assigned_instagram_accounts"):
                return FakeResp(200, {"data": []})
            return await super().get(url, params)
    FakeMeta.dead = False
    server.httpx.AsyncClient = NoAccount
    state = social.sign_state("u_mia", server.JWT_SECRET)
    r = client.get("/api/promoter/instagram/callback", params={"state": state, "code": "good"})
    assert r.headers["location"].endswith("?ig=no_account")
    assert social.pick_account([{"username": "x"}, {"id": "9"}]) == {"id": "9"}
    assert social.token_dead(400, {"error": {"code": 190}}) and not social.token_dead(400, {"error": {"code": 100}})


if __name__ == "__main__":
    setup_module()
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
