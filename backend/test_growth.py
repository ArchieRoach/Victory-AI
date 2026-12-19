"""Self-check for growth tracking (growth.py): tracking links, first/last touch, repeats, test and
bot traffic, the creator/post registry, the report, the CSV and the app funnel.

    MONGO_URL=x DB_NAME=t python3 backend/test_growth.py
"""
import asyncio
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import growth as grow
import server

server.db = AsyncMongoMockClient()["test"]
server.GROWTH_ADMIN_TOKEN = "growth-test-token"


async def no_code():
    return "FOUNDER1"


async def nothing(*a, **k):
    return None

server._new_founder_code = no_code
server._queue_email = nothing
client = TestClient(server.app)
ADMIN = {"X-Growth-Token": "growth-test-token"}
PHONE = {"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148"}


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def src(first, last=None, session="s1", test=False):
    return {"first": first, "last": last or first, "session_id": session, **({"test": "1"} if test else {})}


def signup(email, source):
    server._rate_buckets.clear()
    return client.post("/api/waitlist/signup", json={"email": email, "name": "Test", "source": source}, headers=PHONE)


def test_rules():
    assert grow.normalise_email(" Jo.Bloggs+TikTok@GMAIL.com ") == "jobloggs@gmail.com"
    assert grow.normalise_email("Sam+x@Example.com") == "sam+x@example.com"
    assert grow.is_bot("facebookexternalhit/1.1") and grow.is_bot("") and grow.is_bot("curl/8.0")
    assert grow.is_bot("Mozilla/5.0 HeadlessChrome/120") and not grow.is_bot(PHONE["User-Agent"])
    assert grow.device_type(PHONE["User-Agent"]) == "mobile"
    t = grow.touches({"ref": "Kai Storm", "post": "IG-001", "utm_source": "instagram"})  # old flat shape
    assert t["first"] == t["last"] and t["first"]["ref"] == "kai_storm" and t["first"]["post"] == "ig-001"
    assert grow.is_test({"test": "1"}) and not grow.is_test({"first": {"ref": "testy"}})


def test_registry_keeps_founding_fighters_and_paid_creators_apart():
    r = client.post("/api/admin/growth/sources", headers=ADMIN, json={
        "channel_type": "founding_fighter", "handle": "Kai Storm", "ref": "kai", "platform": "instagram", "post": "kai-reel-1",
        "hook": "Copy my combos", "format": "reel", "angle": "pro", "cost": 0})
    assert r.status_code == 200, r.text
    assert r.json()["link"] == "https://victoryai.co.uk/?ref=kai&post=kai-reel-1"
    clash = client.post("/api/admin/growth/sources", headers=ADMIN, json={
        "channel_type": "paid_creator", "handle": "Kai Storm", "ref": "kai", "post": "kai-paid-1"})
    assert clash.status_code == 409  # one ref, one channel type: never merged
    assert client.post("/api/admin/growth/sources", headers=ADMIN, json={
        "channel_type": "paid_creator", "handle": "Fit Fran", "ref": "fran", "post": "fran-tt-1", "platform": "tiktok",
        "cost": 150}).status_code == 200
    assert client.post("/api/admin/growth/sources", headers=ADMIN, json={
        "channel_type": "paid_creator", "handle": "Fit Fran", "ref": "fran", "post": "fran-tt-1"}).status_code == 409
    assert client.get("/api/admin/growth/sources").status_code in (401, 403)  # not without access


def test_events_signups_repeats_unknown_and_bots():
    kai = {"ref": "kai", "post": "kai-reel-1"}
    for s in ("a", "a", "b"):  # one session viewing twice counts once
        assert client.post("/api/growth/event", headers=PHONE, json={"event": "landing_viewed", "session_id": s,
                                                                     "source": src(kai, session=s)}).json() == {"ok": True}
    bot = client.post("/api/growth/event", headers={"User-Agent": "facebookexternalhit/1.1"},
                      json={"event": "landing_viewed", "session_id": "z", "source": src(kai)})
    assert bot.json()["ignored"] == "bot"
    # First touch Kai, last touch Fran: first-touch reports credit Kai.
    assert signup("Jo.Bloggs@gmail.com", src(kai, {"ref": "fran", "post": "fran-tt-1"}, "a")).json()["founder"] is True
    # The same person again from Fran's link (Gmail dots and +tag): not counted again, logged as a repeat.
    again = signup("jobloggs+fran@GMAIL.com", src({"ref": "fran", "post": "fran-tt-1"}, session="c"))
    assert again.json()["already_registered"] is True
    assert run(server.db.waitlist.count_documents({})) == 1
    rep_ev = run(server.db.growth_events.find_one({"event": "waitlist_signup_repeat"}))
    assert rep_ev["original_first_touch"]["ref"] == "kai" and rep_ev["touch"]["ref"] == "fran"
    # A ref nobody registered: kept and shown, never dropped.
    signup("someone@example.com", src({"ref": "mystery", "post": "x1"}, session="d"))
    signup("nolink@example.com", src({"utm_source": "google"}, session="e"))
    # Test traffic: stored, flagged, no founder code, no email.
    t = signup("tester@example.com", src({"ref": "kai", "post": "kai-reel-1"}, session="t", test=True)).json()
    assert t["test"] is True and t["promo_code"] is None


def test_report_views_per_1000_unknown_and_csv():
    rep = client.get("/api/admin/growth/report", headers=ADMIN).json()
    assert rep["touch"] == "first" and rep["touch_label"].startswith("First touch")
    kai = next(r for r in rep["posts"] if r["post"] == "kai-reel-1")
    assert kai["signups"] == 1 and kai["landing_views"] == 2 and kai["views_label"] == "views not entered"
    assert kai["signups_per_1k"] is None and kai["landing_conversion"] == 0.5
    fran = next(r for r in rep["posts"] if r["post"] == "fran-tt-1")
    assert fran["signups"] == 0 and fran["cost"] == 150
    unknown = next(r for r in rep["posts"] if r["ref"] == "mystery")
    assert unknown["status"] == "unknown ref" and unknown["signups"] == 1 and rep["unknown_signups"] == 1
    assert rep["no_ref_signups"] == 1 and rep["repeat_signups_not_counted"] == 1
    assert {c["channel_type"] for c in rep["channels"]} >= {"founding_fighter", "paid_creator", "unknown", "no_ref"}
    last = client.get("/api/admin/growth/report?touch=last", headers=ADMIN).json()
    assert next(r for r in last["posts"] if r["post"] == "fran-tt-1")["signups"] == 1

    sid = next(s for s in client.get("/api/admin/growth/sources", headers=ADMIN).json()["sources"] if s["post"] == "kai-reel-1")["source_id"]
    edited = client.patch(f"/api/admin/growth/sources/{sid}", headers=ADMIN, json={"views": 1000}).json()
    assert edited["views"] == 1000 and edited["views_updated_at"]
    kai = next(r for r in client.get("/api/admin/growth/report", headers=ADMIN).json()["posts"] if r["post"] == "kai-reel-1")
    assert kai["signups_per_1k"] == 1.0 and kai["under_benchmark"] is True

    csv = client.get("/api/admin/growth/report.csv", headers=ADMIN)
    assert csv.headers["content-type"].startswith("text/csv")
    assert "kai-reel-1" in csv.text and "unknown ref" in csv.text and "First touch" in csv.text.splitlines()[0]
    assert "tester@example.com" not in csv.text
    with_test = client.get("/api/admin/growth/report?include_test=true", headers=ADMIN).json()
    assert next(r for r in with_test["posts"] if r["post"] == "kai-reel-1")["signups"] == 2
    assert next(r for r in client.get("/api/admin/growth/report", headers=ADMIN).json()["posts"] if r["post"] == "kai-reel-1")["signups"] == 1


def test_app_funnel_from_store_events():
    old = (datetime.now(timezone.utc) - timedelta(days=40)).isoformat()
    run(server.db.users.insert_one({"user_id": "u_jo", "email": "jo.bloggs@gmail.com", "created_at": old}))
    run(server.db.growth_app_events.insert_many([
        {"user_id": "u_jo", "event": "paywall_viewed", "at": old},
        {"user_id": "u_jo", "event": "app_open", "at": (datetime.fromisoformat(old) + timedelta(days=1, hours=2)).isoformat()},
    ]))
    ev = {"type": "INITIAL_PURCHASE", "period_type": "NORMAL", "id": "rc1", "product_id": "victory_pro_annual",
          "price_in_purchased_currency": 59.99, "currency": "GBP", "takehome_percentage": 0.85, "environment": "PRODUCTION"}
    f = grow.rc_event(ev)
    assert f["event"] == "purchase_completed" and f["plan"] == "annual" and f["net"] == 50.99 and not f["test"]
    assert grow.rc_event({**ev, "period_type": "TRIAL"})["event"] == "trial_started"
    assert grow.rc_event({**ev, "environment": "SANDBOX"})["test"] is True
    day = 86_400_000
    odd = {**ev, "product_id": "vai_pro_1", "purchased_at_ms": 0}
    assert grow.rc_event({**odd, "expiration_at_ms": 365 * day})["plan"] == "annual"
    assert grow.rc_event({**odd, "expiration_at_ms": 31 * day})["plan"] == "monthly"
    run(server.db.growth_app_events.insert_one({**f, "user_id": "u_jo", "at": old}))
    cohorts = client.get("/api/admin/growth/report", headers=ADMIN).json()["app_cohorts"]
    kai = next(c for c in cohorts if c["handle"] == "Kai Storm")  # Jo's waitlist first touch was Kai's post
    assert kai["accounts"] == 1 and kai["paying"] == 1 and kai["annual"] == 1
    assert kai["gross"] == {"GBP": 59.99} and kai["net"] == {"GBP": 50.99}
    assert kai["paywall_rate"] == 1.0 and kai["paywall_conversion"] == 1.0
    assert kai["d1_retention"] == 1.0 and kai["d7_retention"] == 0.0
    assert kai["downloads_per_1k"] == 1.0


def test_test_data_can_be_purged():
    client.post("/api/admin/growth/sources", headers=ADMIN, json={
        "channel_type": "other", "handle": "QA", "ref": "qa_test", "post": "qa-1", "test": True})
    out = client.post("/api/admin/growth/test-data/purge", headers=ADMIN).json()
    assert out["sources"] == 1 and out["waitlist"] == 1
    assert run(server.db.waitlist.count_documents({"test": True})) == 0
    assert run(server.db.growth_events.count_documents({"test": True})) == 0


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
