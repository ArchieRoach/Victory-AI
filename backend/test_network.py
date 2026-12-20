"""Self-check for the shop, squad loop, founder feedback, gym squads, cohorts and A/B tests:

    MONGO_URL=x DB_NAME=t python3 backend/test_network.py
"""
import asyncio
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import insights
import pro as px
import server

server.db = AsyncMongoMockClient()["test"]
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)
pushes = []
IMG = "https://res.cloudinary.com/x/image/upload/hoodie.jpg"


async def fake_push(user_id, title, body, url="/live", tag=None, actions=None):
    pushes.append({"to": user_id, "title": title, "body": body, "url": url, "actions": actions})


async def admin_only(user):
    return user["user_id"] == "u_admin"


async def not_flagged(_):
    return False

server._send_push = fake_push
server.is_admin = admin_only
server.is_content_flagged = not_flagged
server.GEMINI_API_KEY = ""
server._spawn = lambda coro: asyncio.get_event_loop().create_task(coro)

ADULT = "1995-01-01"
MINOR = (datetime.now().date().replace(year=datetime.now().year - 15)).isoformat()
PRO = {"user_id": "u_pro", "name": "Rae", "birth_date": ADULT, "pro": {"status": "verified", "alias": "The Reaper"}}
FAN = {"user_id": "u_fan", "name": "Fan Person", "birth_date": ADULT}
MATE = {"user_id": "u_mate", "name": "Sam Lee", "birth_date": ADULT}
KID = {"user_id": "u_kid", "name": "Kid", "birth_date": MINOR}
ADMIN = {"user_id": "u_admin", "name": "Archie Founder", "birth_date": ADULT}


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def settle():
    run(asyncio.sleep(0.05))


def setup_module(_=None):
    run(server.db.users.insert_many([dict(u) for u in (PRO, FAN, MATE, KID, ADMIN)]))
    run(server.db.follows.insert_one({"follower_id": "u_fan", "following_id": "u_pro", "created_at": "2026-01-01"}))
    run(server.db.squads.insert_one({"squad_id": "sq1", "name": "Pad crew", "owner_id": "u_pro", "members": ["u_pro", "u_mate"],
                                     "invite_code": "AAA"}))


def test_listing_help_is_safe_and_price_hint_needs_real_listings():
    s = px.suggestion_from_ai({"kind": "hoodie", "title": "  Reaper   hoodie ", "description": "Black cotton hoodie."})
    assert s["kind"] == "hoodie" and s["title"] == "Reaper hoodie" and s["sizes"] == ["S", "M", "L", "XL"]
    assert px.suggestion_from_ai({"kind": "rocket"})["kind"] == "other"
    assert px.price_hint([30, 40]) is None
    assert px.price_hint([20, 30, 40, 50, 60]) == {"low": 30, "high": 50, "from": 5}


def test_suggest_and_list_then_followers_and_squad_hear_once_a_week():
    current["user"] = FAN
    assert client.post("/api/pro/merch/suggest", json={"image_url": IMG}).status_code == 403
    current["user"] = PRO
    r = client.post("/api/pro/merch/suggest", json={"image_url": IMG})
    assert r.status_code == 200, r.text
    assert r.json()["delivery_presets"]["small_parcel"]["gbp"] == 3.99 and r.json()["price_hint"] is None
    pushes.clear()
    body = {"title": "Reaper hoodie", "price_gbp": 45, "shipping_gbp": 3.99, "image_url": IMG, "sizes": ["M"], "stock": 5, "kind": "hoodie"}
    item = client.post("/api/pro/merch", json=body).json()
    settle()
    assert [p["to"] for p in pushes] == ["u_fan"] and pushes[0]["url"] == f"/pro/u_pro?item={item['item_id']}"
    feed = run(server.db.crew_feed.find_one({"squad_id": "sq1", "kind": "drop"}))
    assert "Reaper hoodie" in feed["text"] and feed["link"].startswith("/pro/u_pro")
    client.post("/api/pro/merch", json={**body, "title": "Reaper tee"})
    settle()
    assert len(pushes) == 1
    assert run(server.db.merch_items.find_one({"item_id": item["item_id"]}))["kind"] == "hoodie"


def test_fight_page_shows_their_merch():
    soon = (datetime.now(timezone.utc).date() + timedelta(days=10)).isoformat()
    run(server.db.users.update_one({"user_id": "u_pro"}, {"$set": {"next_fight": {
        "date": soon, "opponent": "Someone", "venue": "York Hall", "ticket_url": "https://tickets.example/x"}}}))
    r = client.get("/api/fights/u_pro")
    assert r.status_code == 200, r.text
    assert len(r.json()["merch"]) >= 1 and "price_gbp" in r.json()["merch"][0]


def test_a_squad_win_pings_mates_with_one_tap_stamps_and_the_stamp_pings_back():
    pushes.clear()
    run(server.post_crew_moments(MATE, {"personal_bests": {"new": [{"name": "most rounds"}]}}))
    settle()
    ping = [p for p in pushes if p["to"] == "u_pro"]
    assert ping and "PB" in ping[0]["title"] and [a["action"] for a in ping[0]["actions"]] == ["fire", "respect"]
    ev = run(server.db.crew_feed.find_one({"squad_id": "sq1", "kind": "pb"}))
    pushes.clear()
    current["user"] = PRO
    assert client.post(f"/api/squads/feed/{ev['event_id']}/stamp", json={"stamp": "fire"}).status_code == 200
    settle()
    assert pushes and pushes[0]["to"] == "u_mate" and pushes[0]["title"].startswith("Rae gave you")
    pushes.clear()
    client.post(f"/api/squads/feed/{ev['event_id']}/stamp", json={"stamp": "wow"})
    settle()
    assert pushes == []  # changing your stamp doesn't ping again


def test_gym_squads_keep_under_18s_and_adults_apart():
    run(server.db.gyms.insert_one({"gym_id": "g1", "name": "Elite Boxing", "members": ["u_fan", "u_kid", "u_mate"]}))
    current["user"] = FAN
    assert client.get("/api/squads/gym").json() == {"gym": "Elite Boxing", "squads": []}
    made = client.post("/api/squads/gym", json={}).json()
    assert made["name"] == "Elite Boxing squad"
    current["user"] = KID
    assert client.get("/api/squads/gym").json()["squads"] == []
    assert client.post("/api/squads/gym", json={"squad_id": made["squad_id"]}).status_code == 404
    current["user"] = MATE
    assert [s["squad_id"] for s in client.get("/api/squads/gym").json()["squads"]] == [made["squad_id"]]
    assert client.post("/api/squads/gym", json={"squad_id": made["squad_id"]}).status_code == 200
    current["user"] = PRO
    assert client.get("/api/squads/gym").json() == {"gym": None, "squads": []}


def test_founder_feedback_is_asked_for_adults_only_and_reaches_them():
    run(server.db.highlights.insert_many([
        {"highlight_id": "hl_a", "streamer_id": "u_fan", "created_by": "u_fan", "streamer_name": "Fan Person", "status": "ready"},
        {"highlight_id": "hl_k", "streamer_id": "u_kid", "created_by": "u_kid", "streamer_name": "Kid", "status": "ready"}]))
    current["user"] = KID
    assert client.post("/api/highlights/hl_k/ask-founder").status_code == 403
    current["user"] = FAN
    assert client.post("/api/highlights/hl_a/ask-founder").json() == {"requested": True}
    current["user"] = MATE
    assert client.get("/api/admin/first-rounds").status_code == 403
    assert client.post("/api/highlights/hl_a/stamps", json={"stamp": "clean"}).status_code == 404
    current["user"] = ADMIN
    assert [r["highlight_id"] for r in client.get("/api/admin/first-rounds").json()["rounds"]] == ["hl_a"]
    assert client.post("/api/admin/first-rounds/hl_k/open").status_code == 404
    assert client.post("/api/admin/first-rounds/hl_a/open").json()["url"] == "/rate/hl_a"
    pushes.clear()
    assert client.post("/api/highlights/hl_a/stamps", json={"stamp": "clean", "comment": "Sharp feet"}).status_code == 200
    settle()
    assert pushes[0]["to"] == "u_fan" and pushes[0]["title"] == "Archie, Victory's founder, watched your round"
    assert client.get("/api/admin/first-rounds").json()["rounds"] == []


def test_founding_fighters_are_capped_and_shown():
    current["user"] = FAN
    assert client.post("/api/admin/founding", json={"user_id": "u_pro"}).status_code == 403
    current["user"] = ADMIN
    assert client.post("/api/admin/founding", json={"user_id": "u_pro"}).status_code == 200
    assert client.get("/api/admin/founding").json()["fighters"] == [{"user_id": "u_pro", "name": "The Reaper"}]
    assert client.get("/api/pros/u_pro").json()["fighter"]["founding_fighter"] is True
    assert server.safe_user(run(server.db.users.find_one({"user_id": "u_pro"})))["founding_fighter"] is True


def test_cohorts_and_ab_tests():
    rows = [{"retained": True, "did": {"got_stamp", "three_sessions"}}] * 12 + [{"retained": False, "did": {"three_sessions"}}] * 10
    out = insights.compare(rows)
    assert out["enough"] and out["behaviours"][0]["key"] == "got_stamp" and out["behaviours"][0]["gap"] == 100
    assert insights.assign("u_x", "try_round_length") == insights.assign("u_x", "try_round_length") in ("90", "60")
    assert insights.assign("u_x", "nope") is None
    current["user"] = FAN
    got = client.get("/api/experiments").json()
    assert got["try_round_length"] in ("90", "60")
    assert client.get("/api/admin/experiments").status_code == 403
    current["user"] = ADMIN
    res = client.get("/api/admin/experiments").json()["experiments"][0]
    assert res["name"] == "try_round_length" and sum(v["people"] for v in res["variants"]) == 1 and not res["ready"]
    assert "behaviours" in client.get("/api/admin/insights/cohorts").json()


if __name__ == "__main__":
    setup_module()
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
