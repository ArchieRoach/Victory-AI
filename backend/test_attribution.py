"""Self-check: each waitlist sign-up records which link it came from (partner ?ref=, utm tags or the
referring site), with no personal data, and the founders' page and daily email break it down.

    MONGO_URL=x DB_NAME=t python3 backend/test_attribution.py
"""
import asyncio
from datetime import datetime, timezone

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import attribution as attr
import server

server.db = AsyncMongoMockClient()["test"]
server.ADMIN_LOGINS = {"boss@example.com"}


async def no_code():
    return None


async def nothing(*a, **k):
    return None


async def no_clerk(_):
    return set()

server._new_founder_code = no_code
server._queue_email = nothing
server._clerk_verified_emails = no_clerk
server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "u1", "email": "boss@example.com"}
client = TestClient(server.app)


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def test_cleaning_and_channels():
    s = attr.clean_source({"ref": " Kai_Storm ", "utm_source": "Instagram", "utm_campaign": "launch<script>",
                           "referrer": "https://l.instagram.com/?u=https%3A%2F%2Fvictoryai.co.uk&e=secret", "landing": "/?ref=kai"})
    assert s["ref"] == "kai_storm" and s["channel"] == "ref:kai_storm"
    assert s["utm_campaign"] == "launchscript" and s["referrer"] == "l.instagram.com" and "secret" not in str(s)
    assert attr.clean_source({"utm_source": "TikTok", "utm_medium": "paid"})["channel"] == "tiktok"
    assert attr.clean_source({"referrer": "https://www.google.co.uk/search?q=boxing"})["channel"] == "google"
    assert attr.clean_source({"referrer": "https://t.co/abc"})["channel"] == "x"
    assert attr.clean_source({"referrer": "https://victoryai.co.uk/"})["channel"] == "direct"
    assert attr.clean_source(None) == {"channel": "direct"}
    assert attr.clean_source({"landing": "https://evil.com"}) == {"channel": "direct"}
    assert len(attr.clean_source({"ref": "x" * 500})["ref"]) == 60


def test_signups_store_source_and_founders_see_breakdown():
    server._rate_buckets.clear()
    for i, src in enumerate([{"ref": "kai"}, {"ref": "kai"}, {"utm_source": "instagram"}, None]):
        server._rate_buckets.clear()
        body = {"email": f"p{i}@example.com", "name": f"P{i}"}
        if src:
            body["source"] = src
        assert client.post("/api/waitlist/signup", json=body).status_code == 200
    saved = run(server.db.waitlist.find_one({"email": "p0@example.com"}))
    assert saved["source"] == {"ref": "kai", "channel": "ref:kai"}
    page = client.get("/api/admin/waitlist").json()
    assert page["sources"]["all_time"][0] == {"channel": "ref:kai", "count": 2}
    assert {r["channel"] for r in page["sources"]["last_7d"]} == {"ref:kai", "instagram", "direct"}
    assert page["entries"][0]["source"]["channel"] in {"ref:kai", "instagram", "direct"}
    assert "sources" not in client.get("/api/waitlist/stats").json()


def test_daily_email_lists_where_they_came_from():
    day = run(server.recent_sources(1))
    mail = server.daily_report_email({"total": 4, "last_24h": 4, "last_7d": 4}, {}, {}, "2026-12-02", day, day)
    assert "Where they came from (last 24 hours): ref:kai 2, instagram 1, direct 1." in mail["text"]
    assert attr.summary_line([]) == "nobody"


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
