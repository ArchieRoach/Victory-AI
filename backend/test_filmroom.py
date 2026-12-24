"""Self-check: Film Rooms share sparring clips with everyone who joined, safely.

    MONGO_URL=x DB_NAME=t python3 backend/test_filmroom.py
"""
import asyncio
import os
from datetime import datetime, timedelta, timezone

os.environ.setdefault("R2_PUBLIC_URL", "https://media.example.com")

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import filmroom as frm
import server

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)
pushes = []


async def fake_push(user_id, title, body, url="/live", tag=None, actions=None):
    pushes.append((user_id, title))

server._send_push = fake_push
server._spawn = lambda coro: asyncio.get_event_loop().create_task(coro)

ADULT = "2000-01-01"
A = {"user_id": "u_a", "name": "Archie Roach", "birth_date": ADULT}
B = {"user_id": "u_b", "name": "Sam", "birth_date": ADULT}
KID = {"user_id": "u_kid", "name": "Kid", "birth_date": "2013-01-01"}
clip = lambda uid: f"https://media.example.com/victory_filmroom/{uid}/x.mp4"


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def setup_module(_=None):
    run(server.db.users.insert_many([dict(A), dict(B), dict(KID)]))


def test_codes_are_easy_to_read_out():
    code = frm.new_code()
    assert len(code) == 6 and not set(code) & set("01OI")
    assert frm.clean_code(" abc-def ") is None or frm.clean_code(" abc-def ") == "ABCDEF"
    assert frm.clean_code(code.lower()) == code and frm.clean_code("12") is None


def test_open_join_share_and_take_down():
    current["user"] = A
    room = client.post("/api/film-rooms", json={"title": "Thursday spar"}).json()
    assert room["is_owner"] and room["joining_open"] and len(room["code"]) == 6

    current["user"] = B
    assert client.get(f"/api/film-rooms/{room['room_id']}").status_code == 404  # not a member yet
    assert client.post("/api/film-rooms/join", json={"code": "ZZZZZZ"}).status_code == 404
    joined = client.post("/api/film-rooms/join", json={"code": room["code"].lower()}).json()
    assert joined["member_count"] == 2 and joined["members"] == ["Archie", "Sam"]

    assert client.post(f"/api/film-rooms/{room['room_id']}/clips", json={"video_url": "https://evil.example/x.mp4"}).status_code == 400
    assert client.post(f"/api/film-rooms/{room['room_id']}/clips", json={"video_url": clip("u_a")}).status_code == 400
    r = client.post(f"/api/film-rooms/{room['room_id']}/clips", json={"video_url": clip("u_b"), "seconds": 180, "label": "Round 2"}).json()
    assert r["clips"][0]["by_name"] == "Sam" and r["clips"][0]["mine"]
    run(asyncio.sleep(0))
    assert pushes == [("u_a", "New clip in Thursday spar")]

    current["user"] = A
    seen = client.get(f"/api/film-rooms/{room['room_id']}").json()
    assert len(seen["clips"]) == 1 and not seen["clips"][0]["mine"]
    # Anyone in the room can take a clip down (they might be in it).
    gone = client.delete(f"/api/film-rooms/{room['room_id']}/clips/{seen['clips'][0]['clip_id']}").json()
    assert gone["clips"] == []
    assert [x["title"] for x in client.get("/api/film-rooms").json()["rooms"]] == ["Thursday spar"]


def test_under_18s_and_adults_never_share_a_room():
    current["user"] = A
    room = client.post("/api/film-rooms", json={}).json()
    assert room["title"] == "Sparring"
    current["user"] = KID
    assert client.post("/api/film-rooms/join", json={"code": room["code"]}).status_code == 403


def test_joining_closes_after_a_day_and_rooms_go_after_a_week():
    current["user"] = A
    room = client.post("/api/film-rooms", json={"title": "Old"}).json()
    old = (datetime.now(timezone.utc) - timedelta(hours=25)).isoformat()
    run(server.db.film_rooms.update_one({"room_id": room["room_id"]}, {"$set": {"created_at": old}}))
    current["user"] = B
    assert client.post("/api/film-rooms/join", json={"code": room["code"]}).status_code == 400
    gone = (datetime.now(timezone.utc) - timedelta(days=8)).isoformat()
    run(server.db.film_rooms.update_one({"room_id": room["room_id"]}, {"$set": {"created_at": gone, "expires_at": gone}}))
    current["user"] = A
    assert client.get(f"/api/film-rooms/{room['room_id']}").status_code == 404


def test_reporting_a_clip_takes_it_down_and_keeps_it_for_review():
    current["user"] = A
    room = client.post("/api/film-rooms", json={"title": "Report"}).json()
    current["user"] = B
    client.post("/api/film-rooms/join", json={"code": room["code"]})
    clip_id = client.post(f"/api/film-rooms/{room['room_id']}/clips", json={"video_url": clip("u_b")}).json()["clips"][0]["clip_id"]
    current["user"] = KID
    assert client.post("/api/reports", json={"content_type": "film_clip", "content_id": clip_id, "reason": "harassment"}).status_code == 404
    current["user"] = A
    r = client.post("/api/reports", json={"content_type": "film_clip", "content_id": clip_id, "reason": "harassment"}).json()
    assert r["content_hidden"] is True
    assert client.get(f"/api/film-rooms/{room['room_id']}").json()["clips"] == []
    rep = run(server.db.reports.find_one({"content_id": clip_id}))
    assert rep["snapshot"]["by"] == "u_b" and rep["snapshot"]["video_url"] == clip("u_b")


def test_owner_leaving_closes_the_room():
    current["user"] = A
    room = client.post("/api/film-rooms", json={"title": "Bye"}).json()
    assert client.post(f"/api/film-rooms/{room['room_id']}/leave").json()["ok"]
    assert client.get(f"/api/film-rooms/{room['room_id']}").status_code == 404


if __name__ == "__main__":
    setup_module()
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
