"""Self-check for founder pricing and the cancel/resume flow, with Stripe mocked:

    MONGO_URL=x DB_NAME=t python3 backend/test_billing.py
"""
from types import SimpleNamespace

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import server
from server import coupon_ids_on, founder_pricing

server.db = AsyncMongoMockClient()["test"]
server.STRIPE_API_KEY = "sk_test"
server.STRIPE_FOUNDERS_COUPON_ID = "FOUNDERS"
USER = {"user_id": "u1", "email": "a@b.co"}
server.app.dependency_overrides[server.get_current_user] = lambda: USER
client = TestClient(server.app)

STATE = {"cancel_at_period_end": False, "discounts": [{"source": {"coupon": "FOUNDERS", "type": "coupon"}}]}
calls = []


class FakeSubscription:
    @staticmethod
    def retrieve(sub_id, expand=None):
        return {"id": sub_id, "status": "active", "current_period_end": 1790000000, **STATE}

    @staticmethod
    def modify(sub_id, cancel_at_period_end, discounts=None):
        calls.append(("modify", sub_id, cancel_at_period_end))
        STATE["cancel_at_period_end"] = cancel_at_period_end
        if discounts is not None:
            calls.append(("discounts", sub_id, discounts))
            STATE["discounts"] = [{"source": {"coupon": d["coupon"], "type": "coupon"}} for d in discounts]


class FakeCoupon:
    created = []

    @staticmethod
    def retrieve(cid):
        if cid == "victory_stay_50_3m" and not FakeCoupon.created:
            raise RuntimeError("No such coupon")
        return {"id": cid, "percent_off": 40, "amount_off": None, "duration": "forever", "duration_in_months": None}

    @staticmethod
    def create(**params):
        FakeCoupon.created.append(params)
        return params


PROMO = {"redeemed": 0}
checkouts = []


class FakePromotionCode:
    @staticmethod
    def list(code, limit):
        return SimpleNamespace(data=[{"id": "promo_1", "code": code, "active": True, "max_redemptions": 1,
                                      "times_redeemed": PROMO["redeemed"]}])


class FakeCheckoutSession:
    @staticmethod
    def create(**params):
        checkouts.append(params)
        return SimpleNamespace(id="cs_1", url="https://checkout.stripe.test/cs_1")


server.stripe_lib = SimpleNamespace(Subscription=FakeSubscription, Coupon=FakeCoupon, PromotionCode=FakePromotionCode,
                                    checkout=SimpleNamespace(Session=FakeCheckoutSession))


def run(coro):
    import asyncio
    return asyncio.get_event_loop().run_until_complete(coro)


def test_founder_pricing_maths_and_honest_lifetime_flag():
    p = founder_pricing(5.0, {"percent_off": 40, "duration": "forever"})
    assert p == {"price": 3.0, "regular_price": 5.0, "saving": 2.0, "percent_off": 40,
                 "lifetime": True, "duration_in_months": None}
    assert founder_pricing(25.0, {"amount_off": 1000, "duration": "repeating", "duration_in_months": 12})["lifetime"] is False
    assert founder_pricing(5.0, {}) is None


def test_coupon_ids_across_stripe_shapes():
    assert coupon_ids_on({"discounts": [{"source": {"coupon": "A"}}]}) == {"A"}
    assert coupon_ids_on({"discounts": [{"coupon": {"id": "B"}}], "discount": {"coupon": {"id": "C"}}}) == {"B", "C"}
    assert coupon_ids_on({"discounts": ["di_123"]}) == set()
    assert coupon_ids_on({}) == set()


def test_billing_cancel_and_resume_keep_founder_price_visible():
    run(server.db.subscriptions.insert_one({"user_id": "u1", "subscription_id": "sub_123", "plan_id": "monthly", "status": "active"}))
    b = client.get("/api/subscription/billing").json()
    assert b["founder"]["lifetime"] is True and b["price"] == 4.79 and b["regular_price"] == 7.99
    assert b["currency"] == "gbp"
    assert b["manageable"] is True and b["cancel_at_period_end"] is False

    b = client.post("/api/subscription/cancel").json()
    assert calls[-1] == ("modify", "sub_123", True)
    assert b["cancel_at_period_end"] is True and b["founder"]["price"] == 4.79, "still a founder until the period ends"

    b = client.post("/api/subscription/resume").json()
    assert calls[-1] == ("modify", "sub_123", False) and b["cancel_at_period_end"] is False


def test_non_founder_gets_no_lifetime_claim():
    STATE["discounts"] = []
    b = client.get("/api/subscription/billing").json()
    assert b["founder"] is None and b["price"] == 7.99


def test_monthly_member_gets_one_honest_stay_offer():
    STATE["discounts"] = []
    STATE["cancel_at_period_end"] = True
    b = client.get("/api/subscription/billing").json()
    assert b["stay_offer"]["percent_off"] == 50 and b["stay_offer"]["months"] == 3
    assert abs(b["stay_offer"]["price"] - 4.0) < 0.02

    r = client.post("/api/subscription/stay-offer")
    assert r.status_code == 200, r.text
    assert FakeCoupon.created[-1]["percent_off"] == 50 and FakeCoupon.created[-1]["duration_in_months"] == 3
    assert calls[-1] == ("discounts", "sub_123", [{"coupon": "victory_stay_50_3m"}])
    assert r.json()["cancel_at_period_end"] is False, "taking the offer keeps the subscription"
    assert "stay_offer" not in r.json()
    assert client.post("/api/subscription/stay-offer").status_code == 400, "only once"

    run(server.db.users.update_one({"user_id": "u1"}, {"$unset": {"stay_offer_used_at": ""}}))
    STATE["discounts"] = []
    run(server.db.subscriptions.update_one({"user_id": "u1"}, {"$set": {"plan_id": "annual"}}))
    assert "stay_offer" not in client.get("/api/subscription/billing").json(), "monthly plans only"
    run(server.db.subscriptions.update_one({"user_id": "u1"}, {"$set": {"plan_id": "monthly"}}))
    STATE["cancel_at_period_end"] = False


def test_no_subscription():
    server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "nobody"}
    assert client.get("/api/subscription/billing").json() == {"has_subscription": False}
    assert client.post("/api/subscription/cancel").status_code == 404
    server.app.dependency_overrides[server.get_current_user] = lambda: USER


def test_founder_offer_and_checkout_match_the_waitlist_promise():
    run(server.db.waitlist.insert_one({"email": "a@b.co", "promo_code": "FOUNDERAB12"}))
    offer = client.get("/api/payments/offer").json()
    assert offer["trial_days"] == 30 and offer["founder"] == {"percent_off": 40, "lifetime": True}
    assert offer["plans"]["monthly"] == {"price": 4.79, "regular_price": 7.99, "interval": "month"}
    assert offer["plans"]["annual"]["price"] == 35.99 and offer["currency"] == "gbp"

    r = client.post("/api/payments/checkout", json={"plan_id": "monthly", "origin_url": "https://victory-ai-alpha.vercel.app"})
    assert r.status_code == 200, r.text
    params = checkouts[-1]
    assert params["discounts"] == [{"promotion_code": "promo_1"}] and "allow_promotion_codes" not in params
    item = params["line_items"][0]["price_data"]
    assert item["currency"] == "gbp" and item["unit_amount"] == 799
    assert params["subscription_data"]["trial_period_days"] == 30
    txn = run(server.db.payment_transactions.find_one({"session_id": "cs_1"}))
    assert txn["founder"] is True and txn["trial_days"] == 30


def test_spent_founder_code_falls_back_to_regular_offer():
    PROMO["redeemed"] = 1
    offer = client.get("/api/payments/offer").json()
    assert offer["founder"] is None and offer["trial_days"] == 14 and offer["plans"]["monthly"]["price"] == 7.99
    client.post("/api/payments/checkout", json={"plan_id": "monthly", "origin_url": "https://victory-ai-alpha.vercel.app"})
    params = checkouts[-1]
    assert "discounts" not in params and params["allow_promotion_codes"] is True
    assert params["subscription_data"]["trial_period_days"] == 14
    PROMO["redeemed"] = 0


def test_waitlist_keeps_the_whatsapp_number():
    server.STRIPE_FOUNDERS_COUPON_ID = ""
    import httpx

    class NoEmail:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, *a, **k): return None

    real = server.httpx.AsyncClient
    server.httpx.AsyncClient = NoEmail
    try:
        r = client.post("/api/waitlist/signup", json={"name": "Alex", "email": "alex@example.com", "phone": "+447700900000"})
    finally:
        server.httpx.AsyncClient = real
        server.STRIPE_FOUNDERS_COUPON_ID = "FOUNDERS"
    assert r.status_code == 200, r.text
    assert run(server.db.waitlist.find_one({"email": "alex@example.com"}))["phone"] == "+447700900000"
    too_long = client.post("/api/waitlist/signup", json={"email": "b@example.com", "phone": "1" * 40})
    assert too_long.status_code == 422


def test_checkout_uses_catalogue_price_ids_when_set():
    server.SUBSCRIPTION_PLANS["annual"]["stripe_price_id"] = "price_annual_gbp"
    server._stripe_price_ok.clear()
    old = getattr(server.stripe_lib, "Price", None)
    server.stripe_lib.Price = SimpleNamespace(retrieve=lambda pid: {"unit_amount": 5999, "currency": "gbp"})
    try:
        client.post("/api/payments/checkout", json={"plan_id": "annual", "origin_url": "https://victory-ai-alpha.vercel.app"})
    finally:
        server.SUBSCRIPTION_PLANS["annual"]["stripe_price_id"] = ""
        server.stripe_lib.Price = old
    assert checkouts[-1]["line_items"] == [{"price": "price_annual_gbp", "quantity": 1}]


class FakePromoCreate:
    n = 0

    @staticmethod
    def create(promotion, code, max_redemptions):
        # Stripe's current API: the coupon goes inside `promotion` (a bare `coupon=` is refused).
        assert promotion["type"] == "coupon" and promotion["coupon"]
        FakePromoCreate.n += 1
        return SimpleNamespace(code=code)


class NoHttp:
    def __init__(self, *a, **k): pass
    async def __aenter__(self): return self
    async def __aexit__(self, *a): return False
    async def post(self, *a, **k): return None
    async def get(self, *a, **k):
        return SimpleNamespace(json=lambda: {"result": "success", "rates": {"USD": 1.32, "EUR": 1.18},
                                             "time_last_update_utc": "today"})


def test_founder_spots_are_capped_and_counted_live():
    server.FOUNDER_SPOTS_LIMIT = 2
    server.stripe_lib.PromotionCode.create = FakePromoCreate.create
    real, server.httpx.AsyncClient = server.httpx.AsyncClient, NoHttp
    server._rate_buckets.clear()
    try:
        before = client.get("/api/waitlist/stats").json()
        assert before["limit"] == 2 and before["claimed"] == 1, before  # the earlier founder; a failed Stripe code gave its spot back
        first = client.post("/api/waitlist/signup", json={"email": "c1@example.com"}).json()
        assert first["founder"] is True and first["promo_code"].startswith("FOUNDER")
        assert first["founder_spots"] == {"limit": 2, "claimed": 2, "remaining": 0}
        late = client.post("/api/waitlist/signup", json={"email": "c2@example.com"}).json()
        assert late["founder"] is False and late["promo_code"] is None, "after the cap: on the waitlist, no code"
        assert run(server.db.waitlist.find_one({"email": "c2@example.com"})) is not None
        stats = client.get("/api/waitlist/stats").json()
        assert stats["remaining"] == 0
        before = stats["signups"]
        assert before["last_24h"] >= 2  # c1 and c2 just signed up
        run(server.db.waitlist.insert_one({"email": "old@example.com", "created_at": "2020-01-01T00:00:00+00:00"}))
        after = client.get("/api/waitlist/stats").json()["signups"]
        assert after["total"] == before["total"] + 1, after
        assert (after["last_24h"], after["last_7d"]) == (before["last_24h"], before["last_7d"]), after
    finally:
        server.httpx.AsyncClient = real
        server.FOUNDER_SPOTS_LIMIT = 1000


def test_public_pricing_matches_stripe_catalogue():
    real, server.httpx.AsyncClient = server.httpx.AsyncClient, NoHttp
    server._fx_cache.update(at=0.0, data=None)
    try:
        p = client.get("/api/pricing").json()
    finally:
        server.httpx.AsyncClient = real
    assert p["currency"] == "GBP"
    assert p["plans"]["monthly"]["price"] == 7.99 and p["plans"]["annual"]["price"] == 59.99
    assert p["plans"]["annual"]["saving_percent"] == 37
    assert p["founder"] == {"percent_off": 40, "lifetime": True, "monthly": 4.79, "annual": 35.99}
    assert p["fx"]["rates"]["USD"] == 1.32 and p["founder_spots"]["limit"] == 1000


def test_founder_counter_reset_runs_once():
    run(server.db.counters.update_one({"_id": "founder_spots"}, {"$set": {"n": 19}}, upsert=True))
    run(server.run_once_migrations())
    assert run(server.db.counters.find_one({"_id": "founder_spots"}))["n"] == 0
    run(server.db.counters.update_one({"_id": "founder_spots"}, {"$set": {"n": 1}}))
    run(server.run_once_migrations())
    assert run(server.db.counters.find_one({"_id": "founder_spots"}))["n"] == 1, "never resets real sign-ups later"


def test_checkout_never_charges_a_stale_stripe_price():
    server._stripe_price_ok.clear()
    old = getattr(server.stripe_lib, "Price", None)
    server.stripe_lib.Price = SimpleNamespace(retrieve=lambda pid: {"unit_amount": 399 if pid == "price_old" else 799, "currency": "gbp"})
    try:
        plan = {**server.SUBSCRIPTION_PLANS["monthly"], "stripe_price_id": "price_old"}
        item = run(server._plan_line_item(plan))
        assert item["price_data"]["unit_amount"] == 799, "the old £3.99 Stripe price is ignored"
        item = run(server._plan_line_item({**plan, "stripe_price_id": "price_new"}))
        assert item == {"price": "price_new", "quantity": 1}
        assert run(server._plan_line_item({**plan, "stripe_price_id": ""}))["price_data"]["recurring"]["interval"] == "month"
    finally:
        server.stripe_lib.Price = old
    assert server.SUBSCRIPTION_PLANS["monthly"]["price"] == 7.99 and server.SUBSCRIPTION_PLANS["annual"]["price"] == 59.99
    assert founder_pricing(7.99, {"percent_off": 40, "duration": "forever"})["price"] == 4.79


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
