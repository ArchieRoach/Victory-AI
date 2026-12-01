"""Self-check: the founders get one waitlist report email a day at 08:40 London time, with real counts.

    MONGO_URL=x DB_NAME=t python3 backend/test_daily_report.py
"""
import asyncio
from datetime import datetime, timezone

from mongomock_motor import AsyncMongoMockClient

import server

server.db = AsyncMongoMockClient()["test"]
server.RESEND_API_KEY = "re_test"
server.DAILY_REPORT_EMAILS = ["director@victoryai.co.uk"]
sent = []


async def fake_queue(payload):
    sent.append(payload)

server._queue_email = fake_queue


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def test_one_report_a_day_after_0840_london():
    run(server.db.waitlist.insert_many([
        {"email": "a@x.com", "created_at": "2026-12-01T20:00:00+00:00"},
        {"email": "b@x.com", "created_at": "2026-11-01T20:00:00+00:00"},
    ]))
    # 08:39 London in winter (GMT) is 08:39 UTC: too early.
    assert run(server.send_daily_report(datetime(2026, 12, 2, 8, 39, tzinfo=timezone.utc))) is False
    assert run(server.send_daily_report(datetime(2026, 12, 2, 8, 41, tzinfo=timezone.utc))) is True
    assert run(server.send_daily_report(datetime(2026, 12, 2, 12, 0, tzinfo=timezone.utc))) is False
    assert len(sent) == 1
    mail = sent[0]
    assert mail["to"] == ["director@victoryai.co.uk"] and "2026-12-02" in mail["subject"]
    assert "people are on the waitlist in total" in mail["text"] and "/admin/waitlist" in mail["text"]
    # Next day: one more.
    assert run(server.send_daily_report(datetime(2026, 12, 3, 9, 0, tzinfo=timezone.utc))) is True
    assert len(sent) == 2


def test_summer_time_and_wording():
    # 07:45 UTC in July is 08:45 London (BST).
    assert run(server.send_daily_report(datetime(2027, 7, 1, 7, 45, tzinfo=timezone.utc))) is True
    one = server.daily_report_email({"total": 5, "last_24h": 1, "last_7d": 2}, {"remaining": 995, "limit": 1000},
                                    {"days_to_go": 10}, "2026-12-02")
    assert one["text"].startswith("1 person joined") and "Launch is in 10 days." in one["text"]
    none = server.daily_report_email({"total": 5, "last_24h": 0, "last_7d": 2}, {}, {}, "2026-12-02")
    assert "Quiet day." in none["text"] and "+0 today" in none["subject"]


def test_off_without_email_service():
    server.RESEND_API_KEY = ""
    assert run(server.send_daily_report(datetime(2027, 8, 1, 9, 0, tzinfo=timezone.utc))) is False
    server.RESEND_API_KEY = "re_test"


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
