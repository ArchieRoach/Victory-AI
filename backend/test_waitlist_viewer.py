"""Self-check: only admins and named co-founders (WAITLIST_VIEWERS) can see who joined the waitlist,
every look is logged, and everyone else is refused.

    MONGO_URL=x DB_NAME=t python3 backend/test_waitlist_viewer.py
"""
import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import server

server.db = AsyncMongoMockClient()["test"]
server.ADMIN_LOGINS = {"boss@example.com"}
server.WAITLIST_VIEWERS = {"cofounder@example.com"}


async def no_clerk(_):
    return set()

server._clerk_verified_emails = no_clerk
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


run(server.db.waitlist.insert_many([
    {"email": "a@example.com", "name": "Ann", "promo_code": "FOUNDER1", "created_at": "2026-11-01T10:00:00+00:00"},
    {"email": "b@example.com", "name": "", "phone": "+447000000000", "created_at": "2026-11-20T10:00:00+00:00", "unsubscribed": True},
]))


def test_admin_and_cofounder_see_the_list_newest_first():
    for uid, email in (("u1", "boss@example.com"), ("u2", "CoFounder@example.com")):
        current["user"] = {"user_id": uid, "email": email}
        r = client.get("/api/admin/waitlist")
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["count"] == 2 and [e["email"] for e in body["entries"]] == ["b@example.com", "a@example.com"]
        b, a = body["entries"]
        assert a["founder"] is True and a["name"] == "Ann" and b["unsubscribed"] is True and b["phone"] == "+447000000000"
        assert "promo_code" not in a and body["signups"]["total"] == 2
    assert run(server.db.admin_audit.count_documents({"action": "view_waitlist"})) == 2


def test_everyone_else_is_refused():
    current["user"] = {"user_id": "u3", "email": "fan@example.com"}
    assert client.get("/api/admin/waitlist").status_code == 403
    server.WAITLIST_VIEWERS = set()
    current["user"] = {"user_id": "u2", "email": "cofounder@example.com"}
    assert client.get("/api/admin/waitlist").status_code == 403
    server.WAITLIST_VIEWERS = {"cofounder@example.com"}


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
