"""Self-check: a round is scored from a small copy, then the full-quality copy is attached for
highlight clips. Only the fighter's own uploads can be attached, and only to their own round.

    MONGO_URL=x DB_NAME=t python3 backend/test_full_video.py
"""
import asyncio

from fastapi import HTTPException
from mongomock_motor import AsyncMongoMockClient

import server
from server import RoundVideoUpload, register_full_video

server.db = AsyncMongoMockClient()["t"]
USER = {"user_id": "u1"}


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def body(public_id, round_number=1):
    return RoundVideoUpload(session_id="s1", round_number=round_number, public_id=public_id,
                            video_url=f"https://res.cloudinary.com/demo/video/upload/{public_id}.mp4")


def setup():
    run(server.db.round_videos.delete_many({}))
    run(server.db.round_videos.insert_one({"user_id": "u1", "session_id": "s1", "round_number": 1,
                                           "public_id": "victory_rounds/u1/small"}))


def test_the_full_copy_is_attached_to_the_scored_round():
    setup()
    assert run(register_full_video(body("victory_rounds/u1/full"), USER)) == {"ok": True}
    doc = run(server.db.round_videos.find_one({"session_id": "s1"}))
    assert doc["clip_public_id"] == "victory_rounds/u1/full" and doc["public_id"] == "victory_rounds/u1/small"


def test_someone_elses_upload_is_refused():
    setup()
    try:
        run(register_full_video(body("victory_rounds/u2/full"), USER))
        assert False, "should refuse"
    except HTTPException as e:
        assert e.status_code == 400


def test_a_round_that_was_never_scored_is_refused():
    setup()
    try:
        run(register_full_video(body("victory_rounds/u1/full", round_number=3), USER))
        assert False, "should refuse"
    except HTTPException as e:
        assert e.status_code == 404


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
