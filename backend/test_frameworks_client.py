"""Self-check: the FrameWorks client sends the right GraphQL, reads union answers, and turns
FrameWorks' errors into plain exceptions. No network: a fake HTTP client answers.

    python3 backend/test_frameworks_client.py
"""
import asyncio
import os

os.environ["FRAMEWORKS_API_TOKEN"] = "fw-test"
import frameworks as fw


class Resp:
    def __init__(self, status, body):
        self.status_code, self._body, self.text = status, body, str(body)

    def json(self):
        return self._body


class Client:
    def __init__(self, *answers):
        self.answers, self.sent = list(answers), []

    async def post(self, url, headers=None, json=None):
        self.sent.append((url, headers, json))
        return self.answers.pop(0)


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def test_create_stream_reads_the_stream_and_sends_the_token():
    c = Client(Resp(200, {"data": {"createStream": {"__typename": "Stream", "id": "U3RyZWFt", "streamKey": "sk", "playbackId": "pb"}}}))
    out = run(fw.create_stream("Kai — Live", client=c))
    assert out == {"id": "U3RyZWFt", "stream_key": "sk", "playback_id": "pb"}
    url, headers, body = c.sent[0]
    assert url == fw.GRAPHQL_URL and headers["Authorization"] == "Bearer fw-test"
    assert body["variables"]["input"] == {"name": "Kai — Live", "record": True}


def test_a_validation_error_answer_is_an_error_not_a_stream():
    c = Client(Resp(200, {"data": {"createStream": {"__typename": "ValidationError", "message": "name too long"}}}))
    try:
        run(fw.create_stream("x", client=c))
        assert False
    except fw.FrameworksError as e:
        assert "ValidationError" in str(e) and "name too long" in str(e)


def test_http_and_graphql_errors_are_plain_exceptions():
    for answer in (Resp(402, {"error": "insufficient_balance"}), Resp(200, {"errors": [{"message": "FORBIDDEN"}]})):
        try:
            run(fw.create_stream("x", client=Client(answer)))
            assert False
        except fw.FrameworksError:
            pass


def test_push_targets_replace_the_old_ones_and_label_unknown_platforms_custom():
    c = Client(Resp(200, {"data": {"deletePushTarget": {"__typename": "DeleteSuccess"}}}),
               Resp(200, {"data": {"createPushTarget": {"id": "pt_yt"}}}),
               Resp(200, {"data": {"createPushTarget": {"id": "pt_tt"}}}))
    ids = run(fw.set_push_targets("S1", [{"platform": "youtube", "name": "victory-youtube", "url": "rtmp://yt/live2/k"},
                                         {"platform": "tiktok", "name": "victory-tiktok", "url": "rtmp://tt/live/k"}],
                                  ["old"], client=c))
    assert ids == ["pt_yt", "pt_tt"]
    assert c.sent[0][2]["variables"] == {"id": "old"}
    assert c.sent[2][2]["variables"]["input"]["platform"] == "custom"


def test_clips_ask_for_an_absolute_time_range_and_urls_are_built_right():
    c = Client(Resp(200, {"data": {"createClip": {"__typename": "Clip", "id": "C1", "clipHash": "h", "playbackId": "pc", "status": "queued"}}}))
    clip = run(fw.create_clip("S1", 1000, 1030, "Highlight", client=c))
    assert clip["id"] == "C1" and c.sent[0][2]["variables"]["input"]["mode"] == "ABSOLUTE"
    assert fw.mp4_url("pc") == "https://foghorn.frameworks.network/play/pc.mp4"
    assert fw.hls_url("pb") == "https://foghorn.frameworks.network/play/pb/hls/index.m3u8"
    assert fw.whip_url("sk") == "https://edge-ingest.frameworks.network/webrtc/sk"


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
