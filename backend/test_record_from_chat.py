"""Self-check for the Fight Coach updating the fight record from chat:

    MONGO_URL=x DB_NAME=t python3 backend/test_record_from_chat.py
"""
import asyncio
import json
from datetime import timedelta

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import partner_chat as pchat
import server

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)
replies = []


async def fake_reply(system, history, deeper, json_mode=False):
    replies.append(system)
    return json.dumps({"bubbles": ["Unanimous decision! Huge."], "remember": [], "goal": "",
                       "fight": {"outcome": "win", "method": "ud"}})


async def not_flagged(_text):
    return False

server._partner_reply = fake_reply
server.is_content_flagged = not_flagged
server.GEMINI_API_KEY = "test"

LEO = {"user_id": "u_leo", "name": "Leo", "training_partner": {"name": "Rocco"}, "amateur_wins": 2}


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def me():
    return run(server.db.users.find_one({"user_id": "u_leo"}, {"_id": 0}))


def setup_module(_=None):
    run(server.db.users.insert_one(dict(LEO)))


def test_only_a_clear_real_result_becomes_an_offer():
    assert pchat.parse_fight('{"fight": {"outcome": "win", "method": "ko"}}') == {"outcome": "win", "method": "KO"}
    assert pchat.parse_fight('{"fight": {"outcome": "draw", "method": "UD"}}') == {"outcome": "draw", "method": None}
    assert pchat.parse_fight('{"fight": null}') is None
    assert pchat.parse_fight('{"fight": {"outcome": "sparring"}}') is None
    assert pchat.parse_fight("not json") is None


def test_the_fight_coach_offers_to_add_it_and_knows_the_record():
    current["user"] = me()
    r = client.post("/api/partner/ask", json={"messages": [{"role": "user", "text": "Won my fight Saturday on points, all three judges"}], "coach": "fight"})
    assert r.status_code == 200, r.text
    assert r.json()["record_offer"] == {"outcome": "win", "method": "UD"}
    assert "Fight record (wins-losses-draws): 2-0-0" in replies[-1] and '"fight"' in replies[-1]
    assert me()["amateur_wins"] == 2  # nothing added until they tap


def test_other_coaches_never_offer():
    current["user"] = me()
    r = client.post("/api/partner/ask", json={"messages": [{"role": "user", "text": "I won"}], "coach": "sc"})
    assert "record_offer" not in r.json()


def test_tapping_add_updates_the_record_or_the_fight_that_was_due():
    current["user"] = me()
    r = client.post("/api/amateur/record/add", json={"outcome": "win", "method": "UD"})
    assert r.status_code == 200, r.text
    assert r.json()["record"]["wins"] == 3 and "3-0-0" in r.json()["reply"]["text"]
    assert client.post("/api/amateur/record/add", json={"outcome": "loss"}).status_code == 400

    yesterday = (server._uk_today() - timedelta(days=1)).isoformat()
    run(server.db.amateur_fights.insert_one({"fight_id": "af_due", "user_id": "u_leo", "status": "upcoming",
                                             "date": yesterday, "event_name": "Club show"}))
    current["user"] = me()
    r = client.post("/api/amateur/record/add", json={"outcome": "loss", "method": "SD"})
    assert r.status_code == 200, r.text
    fight = run(server.db.amateur_fights.find_one({"fight_id": "af_due"}))
    assert fight["status"] == "done" and fight["result"]["method"] == "SD"
    assert me()["amateur_losses"] == 1


if __name__ == "__main__":
    setup_module()
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
