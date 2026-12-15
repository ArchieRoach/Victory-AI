"""Self-check for "Copy my workout":

    MONGO_URL=x DB_NAME=t python3 backend/test_copy_workout.py
"""
import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import server

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)

PRO = {"user_id": "u_pro", "name": "Lamont", "pro": {"status": "verified", "alias": "Lamont Roach Jr", "record": "25-1-1"}}
FAN = {"user_id": "u_fan", "name": "Fan"}
SCRIPT = [{"r": 1, "t": 1500, "c": "1-2-slip"}, {"r": 1, "t": 4200, "c": "1-1-2-roll"}, {"r": 2, "t": 1500, "c": "in-1b-2-3-pivot"}]


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def setup_module(_=None):
    run(server.db.users.insert_many([dict(PRO), dict(FAN)]))


def start(user, rounds=2):
    current["user"] = user
    r = client.post("/api/training/start", json={"round_duration": 120, "rest_duration": 45, "total_rounds": rounds})
    assert r.status_code == 200, r.text
    return r.json()["session_id"]


def test_the_session_keeps_the_exact_calls_and_drops_bad_ones():
    sid = start(PRO)
    bad = [{"r": 1, "t": 9000, "c": "<script>"}, {"r": 9, "t": 10, "c": "1-2"}]
    r = client.post(f"/api/training/{sid}/complete", json={"script": SCRIPT + bad})
    assert r.status_code == 200, r.text
    saved = run(server.db.sessions.find_one({"session_id": sid}))
    assert saved["script"] == SCRIPT


def test_only_a_verified_pro_can_share_and_anyone_can_open_it():
    sid = start(PRO)
    client.post(f"/api/training/{sid}/complete", json={"script": SCRIPT})
    current["user"] = FAN
    assert client.post("/api/workouts", json={"session_id": sid}).status_code == 403
    current["user"] = PRO
    r = client.post("/api/workouts", json={"session_id": sid, "style": "bag"})
    assert r.status_code == 200, r.text
    wid = r.json()["workout_id"]
    assert client.post("/api/workouts", json={"session_id": sid}).json()["workout_id"] == wid

    w = client.get(f"/api/workouts/{wid}").json()
    assert w["fighter"]["alias"] == "Lamont Roach Jr"
    assert w["rounds"] == 2 and w["round_duration"] == 120 and w["rest_duration"] == 45
    assert w["script"] == SCRIPT and w["combos"] == 3
    assert "session_id" not in w

    current["user"] = FAN
    client.post(f"/api/workouts/{wid}/copied")
    assert run(server.db.workouts.find_one({"workout_id": wid}))["copies"] == 1


def test_a_round_without_calls_cant_be_shared_and_unknown_links_404():
    sid = start(PRO)
    client.post(f"/api/training/{sid}/complete", json={})
    assert client.post("/api/workouts", json={"session_id": sid}).status_code == 404
    assert client.get("/api/workouts/wk_nope").status_code == 404


if __name__ == "__main__":
    setup_module()
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
