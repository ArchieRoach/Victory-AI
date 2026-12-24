"""Account deletion always finishes:

    MONGO_URL=x DB_NAME=t python3 backend/test_delete_account.py
"""
import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import server

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def test_delete_removes_the_account():
    current["user"] = {"user_id": "u_a", "email": "a@x.com"}
    run(server.db.users.insert_one(dict(current["user"])))
    assert client.delete("/api/users/me").status_code == 200
    assert run(server.db.users.find_one({"user_id": "u_a"})) is None


def test_delete_finishes_even_if_a_cleanup_step_fails():
    current["user"] = {"user_id": "u_b"}
    run(server.db.users.insert_one(dict(current["user"])))
    real = server._purge_personal_data

    async def broken(user):
        raise RuntimeError("odd old data")

    server._purge_personal_data = broken
    try:
        assert client.delete("/api/users/me").status_code == 200
    finally:
        server._purge_personal_data = real
    assert run(server.db.users.find_one({"user_id": "u_b"})) is None


def test_delete_without_an_email_works():
    current["user"] = {"user_id": "u_c"}
    run(server.db.users.insert_one(dict(current["user"])))
    assert client.delete("/api/users/me").status_code == 200


def test_delete_leaves_film_rooms_tidy():
    current["user"] = {"user_id": "u_d", "email": "d@x.com"}
    run(server.db.users.insert_one(dict(current["user"])))
    run(server.db.film_rooms.insert_one({"room_id": "r1", "owner_id": "u_d", "members": ["u_d"], "clips": []}))
    run(server.db.film_rooms.insert_one({"room_id": "r2", "owner_id": "u_o", "members": ["u_o", "u_d"],
                                         "clips": [{"clip_id": "c1", "by": "u_d"}, {"clip_id": "c2", "by": "u_o"}]}))
    assert client.delete("/api/users/me").status_code == 200
    assert run(server.db.film_rooms.find_one({"room_id": "r1"})) is None
    r2 = run(server.db.film_rooms.find_one({"room_id": "r2"}))
    assert r2["members"] == ["u_o"] and [c["clip_id"] for c in r2["clips"]] == ["c2"]


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
