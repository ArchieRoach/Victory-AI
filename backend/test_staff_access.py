"""Self-check: the owner's accounts always have Pro, and the plan check explains a paywall.

    MONGO_URL=x DB_NAME=t python3 backend/test_staff_access.py
"""
import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import server

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)
server.ADMIN_LOGINS = {"owner@example.com"}
server.REVENUECAT_SECRET_API_KEY = ""

OWNER = {"user_id": "u_owner", "name": "Owner", "email": "owner@example.com", "onboarding_completed": True}
MEMBER = {"user_id": "u_member", "name": "Member", "email": "member@example.com", "onboarding_completed": True}


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def me(uid):
    return run(server.db.users.find_one({"user_id": uid}, {"_id": 0}))


def setup_module(_=None):
    run(server.db.users.insert_many([dict(OWNER), dict(MEMBER)]))
    run(server.db.subscriptions.insert_one({"user_id": "u_member", "subscription_id": "rc_u_member", "source": "app_store",
                                            "status": "expired", "plan_id": "monthly"}))


def test_owner_always_has_pro_and_members_do_not():
    owner = run(server.get_current_user_with_subscription_for(me("u_owner")))
    assert owner["has_subscription"] is True
    member = run(server.get_current_user_with_subscription_for(me("u_member")))
    assert member["has_subscription"] is False


def test_removed_owner_loses_staff_pro():
    server.ADMIN_LOGINS = set()
    owner = run(server.get_current_user_with_subscription_for(me("u_owner")))
    assert owner["has_subscription"] is False
    server.ADMIN_LOGINS = {"owner@example.com"}
    assert run(server.get_current_user_with_subscription_for(me("u_owner")))["has_subscription"] is True


def test_owner_signed_in_with_apple_relay_still_has_pro():
    relay = {"user_id": "u_apple", "name": "Owner", "email": "abc@privaterelay.appleid.com", "onboarding_completed": True}
    run(server.db.users.insert_one(dict(relay)))
    real = server._clerk_verified_emails

    async def verified(_cid):
        return {"owner@example.com"}
    server._clerk_verified_emails = verified
    try:
        assert run(server.get_current_user_with_subscription_for(me("u_apple")))["has_subscription"] is True
    finally:
        server._clerk_verified_emails = real


def test_push_check_says_what_is_missing():
    async def admin_only(user):
        return user["user_id"] == "u_owner"
    real = server.is_admin
    server.is_admin = admin_only
    try:
        current["user"] = MEMBER
        assert client.post("/api/admin/test-push").status_code == 403
        current["user"] = OWNER
        server.APNS_KEY_ID = ""
        r = client.post("/api/admin/test-push").json()
        assert r["settings"]["APNS_KEY_ID"] is False and r["results"] == []
    finally:
        server.is_admin = real


def test_plan_check_explains_the_paywall():
    async def admin_only(user):
        return user["user_id"] == "u_owner"
    server.is_admin = admin_only
    current["user"] = MEMBER
    assert client.get("/api/admin/plan-check", params={"q": "u_owner"}).status_code == 403
    current["user"] = OWNER
    r = client.get("/api/admin/plan-check", params={"q": "Member@Example.com"}).json()
    assert r["user_id"] == "u_member" and r["has_plan_now"] is False
    assert r["plans"][0]["source"] == "app_store" and r["plans"][0]["status"] == "expired"
    assert client.get("/api/admin/plan-check", params={"q": "nobody@x.com"}).status_code == 404


if __name__ == "__main__":
    setup_module()
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
