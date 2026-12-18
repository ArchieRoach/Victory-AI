"""Self-check: email-only sign-ups never get the name "None", and old ones are repaired.

    MONGO_URL=x DB_NAME=t python3 backend/test_signup_name.py
"""
import asyncio

from mongomock_motor import AsyncMongoMockClient

import server

server.db = AsyncMongoMockClient()["test"]


class FakeResp:
    status_code = 200

    def __init__(self, data):
        self._data = data

    def json(self):
        return self._data


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def clerk_returns(data):
    async def call(fn):
        return FakeResp(data)
    server.CLERK_API_BREAKER.call = call


def test_email_only_sign_up_has_no_name_not_none():
    clerk_returns({"first_name": None, "last_name": None, "image_url": "",
                   "email_addresses": [{"email_address": "new@example.com", "verification": {"status": "verified"}}]})
    user = run(server.get_or_create_clerk_user("user_new1"))
    assert user["name"] == ""
    assert user["onboarding_completed"] is False


def test_real_names_still_come_through():
    clerk_returns({"first_name": "Lamont", "last_name": None, "image_url": "",
                   "email_addresses": [{"email_address": "lr@example.com", "verification": {"status": "verified"}}]})
    assert run(server.get_or_create_clerk_user("user_new2"))["name"] == "Lamont"


def test_an_account_already_named_none_is_repaired():
    run(server.db.users.insert_one({"user_id": "user_old", "email": "old@example.com", "email_hash": "x", "name": "None None"}))
    assert run(server.get_or_create_clerk_user("user_old"))["name"] == ""
    assert run(server.db.users.find_one({"user_id": "user_old"}))["name"] == ""


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
