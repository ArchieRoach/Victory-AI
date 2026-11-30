"""Self-check: the Promoter's brand studio saves a fighter's logo and poster, pins them to the profile,
blocks bad words, and never shows an under-18's venue.

    MONGO_URL=x DB_NAME=t python3 backend/test_brand.py
"""
import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import brand as brd
import server

server.db = AsyncMongoMockClient()["test"]
flagged = {"words": set()}


async def fake_flag(text):
    return any(w in text.lower() for w in flagged["words"])

server.is_content_flagged = fake_flag
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def user(uid, birth="1995-01-01", **extra):
    doc = {"user_id": uid, "name": uid.title(), "birth_date": birth, **extra}
    run(server.db.users.insert_one(dict(doc)))
    return doc


def test_specs_are_cleaned():
    spec, problem = brd.clean_logo({"name": "  Kai\x00 'The Storm'  ", "symbol": "bomb", "palette": "teal"})
    assert problem is None and spec["name"] == "Kai 'The Storm'" and spec["symbol"] == "glove" and spec["palette"] == "teal"
    assert brd.clean_logo({"name": "   "})[1]
    assert len(brd.clean_logo({"name": "x" * 99})[0]["name"]) == 24
    poster, _ = brd.clean_poster({"headline": "Kai", "venue": "York Hall", "photo_url": ""}, minor=True)
    assert poster["venue"] == "" and poster["template"] == "main_event"
    assert brd.clean_poster({"headline": "Kai", "photo_url": "https://evil.example/x.jpg"}, minor=False)[1]
    assert brd.clean_poster({"headline": "Kai", "photo_url": "https://res.cloudinary.com/v/x.jpg"}, minor=False)[1] is None


def test_adult_pins_logo_and_poster_and_fans_see_them():
    current["user"] = user("kai", pro={"status": "verified", "alias": "Storm"})
    me = client.get("/api/promoter/brand").json()
    assert me["suggested_name"] == "Storm" and me["minor"] is False and me["brand"] == {}
    r = client.put("/api/promoter/brand/logo", json={"spec": {"name": "Storm", "symbol": "bolt", "frame": "shield"}})
    assert r.status_code == 200 and r.json()["logo"]["symbol"] == "bolt"
    r = client.put("/api/promoter/brand/poster", json={"spec": {"headline": "Storm", "opponent": "Rook", "venue": "York Hall"}})
    assert r.status_code == 200
    current["user"] = user("fan")
    seen = client.get("/api/users/kai/profile").json()["brand"]
    assert seen["logo"]["name"] == "Storm" and seen["poster"]["venue"] == "York Hall"
    current["user"] = {"user_id": "kai", "name": "Kai"}
    assert client.delete("/api/promoter/brand/poster").json()["pinned"] is False
    assert "poster" not in client.get("/api/promoter/brand").json()["brand"]


def test_under_18_venue_never_saved_or_shown():
    current["user"] = user("teen", birth="2011-05-05")
    r = client.put("/api/promoter/brand/poster", json={"spec": {"headline": "Teen", "venue": "Local Gym, Leeds"}})
    assert r.status_code == 200 and r.json()["poster"]["venue"] == ""
    run(server.db.users.update_one({"user_id": "teen"}, {"$set": {"brand.poster.venue": "Sneaked in"}}))
    current["user"] = user("teenfan")
    run(server.db.users.update_one({"user_id": "teen"}, {"$set": {"is_public": True}}))
    assert client.get("/api/users/teen/profile").json()["brand"]["poster"]["venue"] == ""


def test_bad_words_and_unknown_kinds_are_refused():
    current["user"] = user("rude")
    flagged["words"] = {"nastyword"}
    r = client.put("/api/promoter/brand/logo", json={"spec": {"name": "Champ", "tagline": "nastyword"}})
    assert r.status_code == 400
    flagged["words"] = set()
    assert client.put("/api/promoter/brand/banner", json={"spec": {}}).status_code == 404
    assert client.put("/api/promoter/brand/logo", json={"spec": {"name": ""}}).status_code == 400


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
