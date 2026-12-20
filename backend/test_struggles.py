"""Self-check for "What are you struggling with?":

    MONGO_URL=x DB_NAME=t python3 backend/test_struggles.py
"""
import asyncio
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import partner_chat as pchat
import server
import struggles as stg

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)
pushes = []


async def fake_push(user_id, title, body, url="/live", tag=None):
    pushes.append({"user_id": user_id, "title": title, "body": body, "url": url})

server._send_push = fake_push

ANA = {"user_id": "u_ana", "name": "Ana", "onboarding_completed": True, "primary_goal": "Improve my defence",
       "onboarding_answers": {"biggest_frustration": "footwork", "primary_goal": "Improve my defence"},
       "training_partner": {"name": "Rocco"}, "created_at": "2026-01-01T00:00:00+00:00", "tz_offset_minutes": 0}


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def me():
    return run(server.db.users.find_one({"user_id": "u_ana"}, {"_id": 0}))


def setup_module(_=None):
    run(server.db.users.insert_one(dict(ANA)))


def test_three_options_come_from_their_own_answers():
    assert stg.tailored(ANA) == ["angles", "footwork", "hit_back"]
    assert len(stg.tailored({})) == 3


def test_a_pick_is_remembered_first_and_the_coach_knows_it():
    current["user"] = me()
    r = client.post("/api/struggles", json={"id": "guard", "source": "onboarding"})
    assert r.status_code == 200, r.text
    assert r.json()["options"][0] == "guard"
    assert client.post("/api/struggles", json={"id": "made_up"}).status_code == 400
    current["user"] = me()
    got = client.get("/api/struggles").json()
    assert got["current"] == "guard" and got["options"][0] == "guard"
    mem = run(server.db.coach_memory.find_one({"user_id": "u_ana", "coach": "fight"}))
    assert any("dropping my hands" in n for n in mem["notes"])
    assert any("dropping my hands" in line for line in pchat.facts(me(), []))


def test_progress_is_real_counts_from_sessions_on_that_struggle():
    current["user"] = me()
    for landed in (3, 7):
        sid = client.post("/api/training/start", json={"round_duration": 60, "rest_duration": 30, "total_rounds": 2}).json()["session_id"]
        r = client.post(f"/api/training/{sid}/complete",
                        json={"work": "guard", "calls": {"calls": 10, "checked": 10, "landed": landed, "level": 1, "peak": 1}})
        assert r.status_code == 200, r.text
    p = r.json()["work_progress"]
    assert p == {"id": "guard", "sessions": 2, "rounds": 4, "first_rate": 30, "last_rate": 70}
    sid = client.post("/api/training/start", json={"round_duration": 60, "rest_duration": 30, "total_rounds": 1}).json()["session_id"]
    r = client.post(f"/api/training/{sid}/complete", json={"work": "nonsense"})
    assert "work_progress" not in r.json()


def test_checkin_push_goes_out_once_every_few_days_at_four():
    run(server.db.users.update_one({"user_id": "u_ana"}, {"$unset": {"last_struggle_checkin_at": ""}}))
    run(server.db.sessions.delete_many({"user_id": "u_ana"}))
    four = datetime(2026, 12, 21, 16, 5, tzinfo=timezone.utc)
    pushes.clear()
    assert run(server._send_struggle_checkins(four.replace(hour=11))) == 0
    assert run(server._send_struggle_checkins(four)) == 1
    assert pushes[0]["title"] == "Rocco" and pushes[0]["url"] == "/coach-checkin"
    assert run(server._send_struggle_checkins(four + timedelta(days=1))) == 0
    assert run(server._send_struggle_checkins(four + timedelta(days=3))) == 1
    current["user"] = me()
    client.put("/api/users/me/notification-prefs", json={"coach_checkin": False})
    assert run(server._send_struggle_checkins(four + timedelta(days=7))) == 0


if __name__ == "__main__":
    setup_module()
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
