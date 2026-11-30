"""Self-check: fighters (18+) add their next fight with a ticket link; only full, working https
links are accepted; fans see it on the profile and a public fight page; taps are counted honestly.

    MONGO_URL=x DB_NAME=t python3 backend/test_tickets.py
"""
import asyncio
from datetime import date, timedelta

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import server
import tickets as tkt

server.db = AsyncMongoMockClient()["test"]


async def not_flagged(text):
    return "nastyword" in text.lower()

server.is_content_flagged = not_flagged
link_result = {"problem": None}


async def fake_check(url, client, **k):
    return link_result["problem"]

real_check = tkt.check_link
server.tkt.check_link = fake_check
current = {}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)
SOON = (date.today() + timedelta(days=20)).isoformat()


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def user(uid, birth="1995-01-01", **extra):
    doc = {"user_id": uid, "name": uid.title(), "birth_date": birth, **extra}
    run(server.db.users.insert_one(dict(doc)))
    return doc


def test_only_full_https_links_pass():
    assert tkt.link_problem("http://eventbrite.co.uk/e/1") and tkt.link_problem("https://bit.ly/abc")
    assert tkt.link_problem("https://192.168.0.1/x") and tkt.link_problem("https://localhost/x")
    assert tkt.link_problem("https://app.victoryai.co.uk/x") and tkt.link_problem("eventbrite.co.uk")
    assert tkt.link_problem("https://user:pw@site.com/") and tkt.link_problem("https://site.com/a b")
    assert tkt.link_problem("https://www.eventbrite.co.uk/e/fight-night-123") is None
    assert tkt.is_ticket_site("www.eventbrite.co.uk") and not tkt.is_ticket_site("mygym.co.uk")
    today = date(2026, 12, 1)
    assert tkt.clean_fight({"opponent": "Rook", "date": "2026-11-01", "ticket_url": "https://x.com/t"}, today)[1]
    assert tkt.clean_fight({"opponent": "Rook", "date": "2029-01-01", "ticket_url": "https://x.com/t"}, today)[1]
    assert tkt.clean_fight({"date": "2026-12-20", "ticket_url": "https://x.com/t"}, today)[1]
    fight, _ = tkt.clean_fight({"opponent": "Rook", "date": "2026-12-20", "ticket_url": "https://www.skiddle.com/e/1"}, today)
    assert fight["ticket_host"] == "skiddle.com" and fight["ticket_site"] is True


def test_link_check_follows_redirects_safely():
    class Resp:
        def __init__(self, code, loc=None):
            self.status_code, self.headers = code, ({"location": loc} if loc else {})

    class Client:
        def __init__(self, seq):
            self.seq = list(seq)

        async def get(self, url, **k):
            return self.seq.pop(0)

    ok = lambda h: True
    assert run(real_check("https://site.com/t", Client([Resp(200)]), resolve=ok)) is None
    assert run(real_check("https://site.com/t", Client([Resp(403)]), resolve=ok)) is None
    assert run(real_check("https://site.com/t", Client([Resp(404)]), resolve=ok))
    assert run(real_check("https://site.com/t", Client([Resp(302, "https://bit.ly/x")]), resolve=ok))
    assert run(real_check("https://site.com/t", Client([Resp(302, "/tickets"), Resp(200)]), resolve=ok)) is None
    private = lambda h: h != "internal.site.com"
    assert run(real_check("https://site.com/t", Client([Resp(302, "https://internal.site.com/")]), resolve=private))
    assert run(real_check("https://nowhere.example/t", Client([]), resolve=lambda h: False))


def test_adult_adds_fight_and_fans_see_and_tap_it():
    current["user"] = user("kai", pro={"status": "verified", "alias": "Storm"})
    body = {"opponent": "Rook", "event": "Fight Night", "venue": "York Hall", "date": SOON,
            "ticket_url": "https://www.eventbrite.co.uk/e/fight-night-123"}
    r = client.put("/api/promoter/fight", json=body)
    assert r.status_code == 200 and r.json()["fight"]["ticket_site"] and r.json()["page_url"].endswith("/tickets/kai")
    current["user"] = user("fan")
    assert client.get("/api/users/kai/profile").json()["next_fight"]["opponent"] == "Rook"
    page = client.get("/api/fights/kai").json()
    assert page["fighter"] == "Storm" and page["fight"]["ticket_host"] == "eventbrite.co.uk"
    assert client.post("/api/fights/kai/ticket-click").json()["url"].startswith("https://www.eventbrite")
    client.post("/api/fights/kai/ticket-click")
    current["user"] = {"user_id": "kai", "name": "Kai"}
    assert client.get("/api/promoter/fight").json()["fight"]["clicks"] == 1
    assert client.put("/api/promoter/fight", json=body).json()["fight"]["clicks"] == 1
    body["ticket_url"] = "https://www.skiddle.com/e/999"
    assert client.put("/api/promoter/fight", json=body).json()["fight"]["clicks"] == 0


def test_broken_or_bad_links_and_words_are_refused():
    current["user"] = user("ben")
    body = {"opponent": "Rook", "date": SOON, "ticket_url": "https://mygym.co.uk/tickets"}
    link_result["problem"] = "That link doesn't open a page. Check it and try again"
    assert client.put("/api/promoter/fight", json=body).status_code == 400
    link_result["problem"] = None
    assert client.put("/api/promoter/fight", json={**body, "ticket_url": "https://bit.ly/x"}).status_code == 400
    assert client.put("/api/promoter/fight", json={**body, "opponent": "nastyword"}).status_code == 400
    r = client.put("/api/promoter/fight", json=body)
    assert r.status_code == 200 and r.json()["fight"]["ticket_site"] is False


def test_under_18s_and_past_fights_stay_hidden():
    current["user"] = user("teen", birth="2011-05-05")
    assert client.get("/api/promoter/fight").json()["allowed"] is False
    assert client.put("/api/promoter/fight", json={"opponent": "X", "date": SOON, "ticket_url": "https://x.com/t"}).status_code == 403
    run(server.db.users.update_one({"user_id": "teen"}, {"$set": {"next_fight": {"opponent": "X", "date": SOON, "ticket_url": "https://x.com/t"}}}))
    assert client.get("/api/fights/teen").status_code == 404
    user("old", next_fight={"opponent": "Y", "date": "2020-01-01", "ticket_url": "https://x.com/t"})
    assert client.get("/api/fights/old").status_code == 404
    assert client.post("/api/fights/old/ticket-click").status_code == 404
    current["user"] = user("viewer")
    assert client.get("/api/users/old/profile").json()["next_fight"] is None


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
