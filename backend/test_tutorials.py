"""Self-check for tutorial videos and social win-back:

    MONGO_URL=x DB_NAME=t python3 backend/test_tutorials.py
"""
import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import reactivation
import server
import tutorials as tut

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)
ADMIN = {"user_id": "u_admin", "name": "Archie"}
FAN = {"user_id": "u_fan", "name": "Fan"}
VIDEO = "https://res.cloudinary.com/x/video/upload/check-hook.mp4"


async def admin_only(user):
    return user["user_id"] == "u_admin"

server.is_admin = admin_only


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def test_only_admins_add_tutorials_and_only_our_uploads():
    current["user"] = FAN
    body = {"title": "The check hook", "kind": "technique", "topics": ["angles", "Bad Topic!"], "video_url": VIDEO,
            "seconds": 28, "cues": ["Throw the lead hook", "Pivot on your lead foot", "Come out at an angle", "extra"]}
    assert client.post("/api/admin/tutorials", json=body).status_code == 403
    current["user"] = ADMIN
    assert client.post("/api/admin/tutorials", json={**body, "video_url": "https://evil.example/x.mp4"}).status_code == 400
    r = client.post("/api/admin/tutorials", json=body)
    assert r.status_code == 200, r.text
    t = r.json()
    assert t["topics"] == ["angles"] and len(t["cues"]) == 3 and t["by"] == "The Victory team"
    assert "victoryai.co.uk" in t["caption"] and "pivoting and switching angles" in t["caption"]


def test_fighters_see_published_ones_by_topic_and_views_count_once_an_hour():
    current["user"] = ADMIN
    client.post("/api/admin/tutorials", json={"title": "Hidden draft", "video_url": VIDEO, "published": False})
    current["user"] = FAN
    got = client.get("/api/tutorials").json()
    assert not got["can_edit"] and [t["title"] for t in got["tutorials"]] == ["The check hook"]
    assert client.get("/api/tutorials", params={"topic": "guard"}).json()["tutorials"] == []
    tid = got["tutorials"][0]["tutorial_id"]
    client.post(f"/api/tutorials/{tid}/view")
    client.post(f"/api/tutorials/{tid}/view")
    assert run(server.db.tutorials.find_one({"tutorial_id": tid}))["views"] == 1
    current["user"] = ADMIN
    assert len(client.get("/api/tutorials").json()["tutorials"]) == 2


def test_win_back_leads_with_real_people():
    assert reactivation.social_message(["Sam Lee", "Jo", "Kai", "Sam Lee"], [], []) == (
        "Sam and Jo and 1 more reacted to your round", "See what they said.", "/highlights")
    assert reactivation.social_message([], ["Mia"], ["Ben"])[0] == "Mia started following you"
    assert reactivation.social_message([], [], ["Ben"])[2] == "/train"
    assert reactivation.social_message([], [], []) is None

    run(server.db.users.insert_many([
        {"user_id": "u_quiet", "name": "Quiet", "last_active_at": "2026-12-01T00:00:00+00:00"},
        {"user_id": "u_sam", "name": "Sam Lee"}, {"user_id": "u_old", "name": "Old Friend"}, {"user_id": "u_block", "name": "Blocked"}]))
    run(server.db.highlight_stamps.insert_many([
        {"highlight_id": "h1", "user_id": "u_sam", "owner_id": "u_quiet", "created_at": "2026-12-05T00:00:00+00:00"},
        {"highlight_id": "h1", "user_id": "u_old", "owner_id": "u_quiet", "created_at": "2026-11-05T00:00:00+00:00"},
        {"highlight_id": "h1", "user_id": "u_block", "owner_id": "u_quiet", "created_at": "2026-12-06T00:00:00+00:00"}]))
    run(server.db.blocks.insert_one({"blocker_id": "u_quiet", "blocked_id": "u_block"}))
    quiet = run(server.db.users.find_one({"user_id": "u_quiet"}, {"_id": 0}))
    assert run(server._social_winback(quiet))[0] == "Sam reacted to your round"
    assert run(server._social_winback({"user_id": "u_nobody", "last_active_at": "2026-12-01"})) is None


def test_caption_without_a_struggle_still_points_to_the_app():
    c = tut.caption({"title": "Skipping basics", "cues": ["Light feet"], "topics": ["skipping"]})
    assert c.startswith("Skipping basics\n1. Light feet") and "@victory.ai.boxing" in c


def test_creatives_are_kept_only_when_they_make_sense():
    combo = {"type": "combo", "moves": [{"m": "cross", "t": 1.6}, {"m": "jab", "t": 1.2}, {"m": "slip", "t": "2"}]}
    assert tut.clean_creative(combo)["moves"] == [{"m": "jab", "t": 1.2}, {"m": "cross", "t": 1.6}, {"m": "slip", "t": 2.0}]
    assert tut.clean_creative({"type": "combo", "moves": [{"m": "jab"}]}) is None
    reps = {"type": "combo", "rep": 2, "flip": True, "moves": [{"m": "jab", "t": 0.2}, {"m": "cross", "t": 0.4}, {"m": "jab", "t": 2.5}, {"m": "cross", "t": 2.7}]}
    assert tut.clean_creative(reps) == {**reps, "moves": reps["moves"]}
    assert tut.clean_creative({**reps, "moves": reps["moves"][:3] + [{"m": "hook", "t": 3}]}) is None
    assert tut.clean_creative({**reps, "moves": [{"m": "jab", "t": i} for i in range(65)], "rep": 1}) is None
    assert tut.clean_creative({"type": "combo", "moves": [{"m": "spin", "t": 1}]}) is None
    assert tut.clean_creative({"type": "combo", "moves": []}) is None
    sc = {"type": "sc", "name": " Wrist  curls ", "sets": "3", "reps": "10", "muscles": ["forearms", "wrists", "forearms", "tail"]}
    assert tut.clean_creative(sc) == {"type": "sc", "name": "Wrist curls", "muscles": ["forearms", "wrists"],
                                      "levels": [{"name": "", "sets": 3, "reps": "10", "t": 0.0}]}
    ladder = {"type": "sc", "name": "Neck bridges", "muscles": ["neck"], "levels": [
        {"name": "Hand resistance", "sets": 2, "reps": "10", "t": 5}, {"name": "Wall bridge", "sets": 2, "reps": "8", "t": 12.5},
        {"name": "Full bridge", "sets": 3, "reps": "20s", "t": "30"}]}
    got = tut.clean_creative(ladder)["levels"]
    assert [lv["t"] for lv in got] == [0.0, 12.5, 30.0] and got[2]["reps"] == "20s"
    assert tut.clean_creative({**ladder, "levels": ladder["levels"][:2] + [{**ladder["levels"][2], "t": 10}]}) is None
    assert tut.clean_creative({**ladder, "levels": [{**ladder["levels"][0], "name": ""}] + ladder["levels"][1:]}) is None
    assert tut.clean_creative({**ladder, "levels": [ladder["levels"][1]] * 7}) is None
    card = tut.clean_creative({**ladder, "style": "card", "levels": [{**ladder["levels"][0], "icon": "neck_curl"}, {**ladder["levels"][1], "icon": "rocket"}]})
    assert card["style"] == "card" and card["levels"][0]["icon"] == "neck_curl" and "icon" not in card["levels"][1]
    assert "style" not in tut.clean_creative({**ladder, "style": "neon"})
    assert tut.clean_creative({**sc, "sets": 0}) is None and tut.clean_creative({**sc, "muscles": []}) is None
    assert tut.clean_creative("nope") is None and tut.clean_creative(None) is None

    current["user"] = ADMIN
    r = client.post("/api/admin/tutorials", json={"title": "Wrist curls", "kind": "exercise", "video_url": VIDEO, "creative": sc})
    assert r.status_code == 200 and r.json()["creative"]["muscles"] == ["forearms", "wrists"]
    r = client.post("/api/admin/tutorials", json={"title": "Neck bridge levels", "kind": "exercise", "video_url": VIDEO, "creative": ladder})
    assert len(r.json()["creative"]["levels"]) == 3


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
