"""Self-check: the promo filming account lives in its own database. Its sample history is built
through the app's real rules, and none of it ever reaches the real database, real boards or caches.

    MONGO_URL=x DB_NAME=t python3 backend/test_demo_mode.py
"""
import asyncio
import os
from types import SimpleNamespace

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

os.environ["DEMO_ACCOUNT_EMAILS"] = "promo@example.com,fan@example.com"

import demo_mode
import server
from cache import cache

mongo = AsyncMongoMockClient()
REAL, DEMO = mongo["real"], mongo["real_demo"]
server.db = demo_mode.DbRouter(REAL, DEMO)
server.is_content_flagged = lambda text: asyncio.sleep(0, result=False)


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def request(path="/api/auth/me"):
    return SimpleNamespace(url=SimpleNamespace(path=path))


STAR = {"user_id": "user_star", "email": "promo@example.com", "name": "Archie Roach"}
FAN = {"user_id": "user_fan", "email": "fan@example.com", "name": "Nour"}


def in_demo(coro_fn):
    async def go():
        token = demo_mode.enter(True)
        try:
            return await coro_fn()
        finally:
            demo_mode.leave(token)
    return run(go())


def test_the_filming_account_gets_a_full_sample_world_in_its_own_database():
    async def login():
        return await server._enter_demo(request(), STAR)
    user = in_demo(login)
    assert user["user_id"] == "demo_user_star" and user["demo"] is True
    assert user["pro"]["status"] == "verified" and user["pro"]["alias"]

    sessions = run(DEMO.sessions.count_documents({"user_id": "demo_user_star"}))
    assert sessions == 31
    streak, _ = server._compute_streaks(run(DEMO.sessions.find({"user_id": "demo_user_star"}).to_list(100)))
    assert streak >= 30, streak
    squad = run(DEMO.squads.find_one({"squad_id": "squad_demo"}))
    assert len(squad["members"]) == 5
    assert run(DEMO.run_clubs.find_one({"club_id": "rc_demo"}))["gym_id"] == "gym_demo"
    assert run(DEMO.merch_items.count_documents({"seller_id": "demo_user_star", "active": True})) == 3
    assert run(DEMO.weekly_stats.count_documents({})) >= 5, "points come from the real rewards code"
    assert run(DEMO.stream_earnings.count_documents({"user_id": "demo_user_star"})) == 5


def test_nothing_reaches_the_real_database():
    for name in ("users", "sessions", "squads", "gyms", "run_clubs", "merch_items", "weekly_stats",
                 "season_stats", "stream_earnings", "merch_orders", "follows"):
        assert run(REAL[name].count_documents({})) == 0, f"demo data leaked into real {name}"


def test_real_boards_and_market_never_show_demo_people():
    client = TestClient(server.app)
    real_user = {"user_id": "real_1", "name": "Real Person", "email": "real@example.com"}
    run(REAL.users.insert_one(dict(real_user)))
    server.app.dependency_overrides[server.get_current_user] = lambda: real_user
    try:
        ranks = client.get("/api/ranks", params={"scope": "global"}).json()
        names = [r["name"] for r in ranks.get("rows", []) + ranks.get("top", [])]
        assert not any("Jay" in n or "Mia" in n or "Kofi" in n for n in names), names
        market = client.get("/api/merch").json()
        assert not any(i.get("seller_id", "").startswith("demo_") for i in market.get("items", []))
    finally:
        server.app.dependency_overrides.clear()


def test_a_second_filming_phone_is_a_fan_with_tokens_in_the_squad():
    async def login():
        return await server._enter_demo(request(), FAN)
    fan = in_demo(login)
    assert fan["user_id"] == "demo_user_fan" and fan["token_balance"] == 2500
    assert "demo_user_fan" in run(DEMO.squads.find_one({"squad_id": "squad_demo"}))["members"]


def test_payments_are_switched_off_in_demo_mode():
    async def pay():
        return await server._enter_demo(request("/api/payments/checkout"), STAR)
    try:
        in_demo(pay)
        assert False, "should refuse"
    except server.HTTPException as e:
        assert e.status_code == 403


def test_demo_cache_answers_never_reach_real_users():
    async def put():
        await cache.set("leaderboard:test", {"who": "demo"}, 60)
    in_demo(put)
    assert run(cache.get("leaderboard:test")) is None


def test_background_jobs_for_the_demo_account_use_the_demo_database():
    async def queue():
        import jobs
        return await jobs.enqueue(server.db, "noop_test", {"x": 1})
    job_id = in_demo(queue)
    assert run(DEMO.jobs.find_one({"job_id": job_id})) and not run(REAL.jobs.find_one({"job_id": job_id}))


def test_the_filming_account_has_a_finished_profile_and_the_squad_has_faces():
    async def look():
        await server._enter_demo(request(), STAR)
        star = await DEMO.users.find_one({"user_id": demo_mode.demo_id(STAR["user_id"])})
        bots = await DEMO.users.find({"user_id": {"$in": [b for b, _ in server.DEMO_SQUAD]}}).to_list(10)
        return star, bots
    star, bots = in_demo(look)
    for field in ("display_name", "avatar_url", "bio", "weight_class", "stance", "city"):
        assert star.get(field), f"promo profile missing {field}"
    assert star["display_name"] == server.DEMO_STAR_NAME and star["pro"]["ring_name"] == server.DEMO_STAR_NAME
    assert star["pro_wins"] == 12 and star["pro_losses"] == 1
    assert all(b.get("avatar_url") for b in bots)


def test_an_older_promo_account_gets_its_profile_filled_without_losing_edits():
    async def older():
        uid = demo_mode.demo_id(STAR["user_id"])
        await DEMO.users.update_one({"user_id": uid}, {"$set": {"avatar_url": "", "picture": "", "bio": "",
                                                                "city": "Leeds", "display_name": "Fighter"}})
        await server._enter_demo(request(), STAR)
        return await DEMO.users.find_one({"user_id": uid})
    star = in_demo(older)
    assert star["avatar_url"] and star["bio"] and star["display_name"] == server.DEMO_STAR_NAME
    assert star["city"] == "Leeds"


def test_promo_accounts_are_always_pro_and_never_hit_the_free_limit():
    async def check():
        user = await server._enter_demo(request(), FAN)
        await DEMO.subscriptions.delete_many({"user_id": user["user_id"]})
        fresh = dict(user)
        fresh.pop("has_subscription", None)
        allowed = await server.check_and_consume_ai_tokens(fresh, "analyze_video")
        sub = await DEMO.subscriptions.find_one({"user_id": user["user_id"]})
        return allowed, sub
    allowed, sub = in_demo(check)
    assert allowed["allowed"] is True and allowed["tokens_remaining"] == -1
    assert sub["status"] == "active" and sub["plan_id"] == "pro_demo"
    assert run(REAL.subscriptions.count_documents({})) == 0, "the Pro row stays in the demo database"


def test_a_voice_clip_made_for_the_promo_account_plays_for_everyone():
    async def make():
        return await server._store_voice_clip("a" * 40, b"ID3-coach-line")
    url = in_demo(make)
    res = TestClient(server.app).get(url.replace(server.PUBLIC_API_URL, ""))
    assert res.status_code == 200 and res.content == b"ID3-coach-line"
    assert run(DEMO.voice_audio.count_documents({})) == 0, "clips live in the main database"


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
