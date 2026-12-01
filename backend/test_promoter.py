"""Self-check: the Promoter streams to other platforms (18+, public streams only, keys never sent
back) and gives verified pros catalogue feeds for Instagram/Facebook and TikTok Shop.

    MONGO_URL=x DB_NAME=t python3 backend/test_promoter.py
"""
import asyncio
import csv
import io

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import promoter as prm
import server

server.db = AsyncMongoMockClient()["test"]
server.os.environ["FRAMEWORKS_API_TOKEN"] = "fw-test"
calls = []


async def fake_create_stream(name, **k):
    calls.append(("create", name))
    return {"id": "fw1", "stream_key": "sk1", "playback_id": "pb1"}


async def fake_set_push_targets(stream_id, targets, old_ids, **k):
    calls.append(("push", stream_id, targets, old_ids))
    return [f"pt{i}" for i, _ in enumerate(targets)]


async def nothing(*a, **k):
    return None

server.fw.create_stream = fake_create_stream
server.fw.set_push_targets = fake_set_push_targets
server._send_push = nothing
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def user(uid, birth="1995-01-01", **extra):
    doc = {"user_id": uid, "name": uid.title(), "birth_date": birth, **extra}
    run(server.db.users.insert_one(dict(doc)))
    return doc


def test_keys_are_locked_and_only_the_last_four_show():
    sealed = prm.seal("abcd-1234-SECRET-9876")
    assert "SECRET" not in sealed and prm.unseal(sealed) == "abcd-1234-SECRET-9876"
    shown = prm.public_destination({"platform": "youtube", "url": "rtmp://a.rtmp.youtube.com/live2", "key_sealed": sealed, "enabled": True})
    assert shown["key_hint"] == "•••• 9876" and "SECRET" not in str(shown)
    assert prm.destination_problem("myspace", "rtmp://x.com", "k", False)
    assert prm.destination_problem("youtube", "https://x.com", "abcd", False)
    assert prm.destination_problem("youtube", "rtmp://a.rtmp.youtube.com/live2", "", False)
    assert prm.destination_problem("youtube", "rtmp://a.rtmp.youtube.com/live2", "", True) is None


def test_adults_save_keys_and_never_get_them_back():
    current["user"] = user("adam")
    r = client.put("/api/promoter/destinations", json={"destinations": [
        {"platform": "youtube", "url": "rtmp://a.rtmp.youtube.com/live2", "stream_key": "yt-key-SECRET-1111"},
        {"platform": "tiktok", "url": "rtmp://push.tiktok.example/live", "stream_key": "tt-key-SECRET-2222", "enabled": False},
    ]})
    assert r.status_code == 200, r.text
    got = client.get("/api/promoter/destinations")
    assert got.json()["allowed"] is True and "SECRET" not in got.text
    yt = next(d for d in got.json()["destinations"] if d["platform"] == "youtube")
    assert yt["key_hint"] == "•••• 1111" and yt["enabled"] is True
    r = client.put("/api/promoter/destinations", json={"destinations": [
        {"platform": "youtube", "url": "rtmp://a.rtmp.youtube.com/live2", "stream_key": ""}]})
    assert r.status_code == 200, "an empty key keeps the saved one"
    saved = run(server.db.users.find_one({"user_id": "adam"}))["stream_destinations"][0]
    assert prm.unseal(saved["key_sealed"]) == "yt-key-SECRET-1111"


def test_under_18s_cannot_stream_to_other_platforms():
    current["user"] = user("teen", birth="2012-05-05")
    assert client.get("/api/promoter/destinations").json()["allowed"] is False
    r = client.put("/api/promoter/destinations", json={"destinations": [
        {"platform": "youtube", "url": "rtmp://a.rtmp.youtube.com/live2", "stream_key": "abcd1234"}]})
    assert r.status_code == 403


def test_going_live_sends_the_stream_to_switched_on_platforms_only():
    current["user"] = {"user_id": "adam", "name": "Adam", "birth_date": "1995-01-01"}
    calls.clear()
    r = client.post("/api/streams/go-live", json={"audience": "public", "notify_squad": False})
    assert r.status_code == 200, r.text
    assert r.json()["also_live_on"] == ["youtube"]
    push = [c for c in calls if c[0] == "push"][0]
    assert push[1] == "fw1"
    assert [t["url"] for t in push[2]] == ["rtmp://a.rtmp.youtube.com/live2/yt-key-SECRET-1111"], "TikTok was switched off"
    assert run(server.db.streams.find_one({"video_stream_id": "fw1"}))["push_target_ids"] == ["pt0"]


def test_squad_only_streams_never_go_out():
    run(server.db.squads.insert_one({"squad_id": "sq1", "members": ["adam", "mate"], "owner_id": "adam"}))
    run(server.db.streams.update_many({}, {"$set": {"status": "ended"}}))
    calls.clear()
    r = client.post("/api/streams/go-live", json={"audience": "squad", "notify_squad": False})
    assert r.status_code == 200, r.text
    assert r.json()["also_live_on"] == []
    assert not [c for c in calls if c[0] == "push" and c[2]], "a squad-only stream never goes out"


def test_without_a_frameworks_token_going_live_says_streaming_is_paused():
    saved = server.os.environ.pop("FRAMEWORKS_API_TOKEN")
    try:
        r = client.post("/api/streams/go-live", json={"audience": "public", "notify_squad": False})
        assert r.status_code == 503 and "paused" in r.json()["detail"]
    finally:
        server.os.environ["FRAMEWORKS_API_TOKEN"] = saved


def test_pros_get_catalogue_feeds_for_instagram_and_tiktok():
    current["user"] = user("pro1", pro={"status": "verified", "alias": "The Reaper", "ring_name": "Reaper"})
    run(server.db.merch_items.insert_one({"item_id": "merch_a", "seller_id": "pro1", "title": "Reaper tee", "description": "Black tee",
                                          "price_gbp": 25.0, "shipping_gbp": 3.5, "image_url": "https://res.cloudinary.com/x/tee.jpg",
                                          "sizes": ["M", "L"], "stock": 4, "active": True}))
    feeds = client.get("/api/promoter/merch-feeds").json()
    assert feeds["items"] == 1
    meta_path = feeds["meta_url"].split("/api", 1)[1]
    rows = list(csv.DictReader(io.StringIO(client.get(f"/api{meta_path}").text)))
    assert rows[0]["price"] == "25.00 GBP" and rows[0]["brand"] == "Reaper" and rows[0]["link"].endswith("/shop?item=merch_a")
    tiktok = list(csv.DictReader(io.StringIO(client.get("/api" + feeds["tiktok_url"].split("/api", 1)[1]).text)))
    assert [r["Size"] for r in tiktok] == ["M", "L"]
    assert client.get("/api/merch/feed/pro1/wrongtoken/meta.csv").status_code == 404
    current["user"] = user("fan")
    assert client.get("/api/promoter/merch-feeds").status_code == 403


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
