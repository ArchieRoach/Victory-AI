"""FrameWorks (frameworks.network): the live video service that replaced Livepeer Studio
when Studio was retired (Nov 2026). One GraphQL endpoint; the stream key never leaves the server.

Goal: live streaming back for fighters at the lowest running cost.
Design: the same four jobs Livepeer did (make a stream, take the phone's WebRTC video, play it
to viewers, send it on to YouTube/TikTok/Instagram) plus highlight clips, behind small functions
so server.py doesn't care which provider is underneath.
"""
import os
from typing import List, Optional

import httpx

GRAPHQL_URL = os.environ.get("FRAMEWORKS_GRAPHQL_URL", "https://bridge.frameworks.network/graphql")
INGEST_BASE = os.environ.get("FRAMEWORKS_INGEST_URL", "https://edge-ingest.frameworks.network")
PLAY_BASE = os.environ.get("FRAMEWORKS_PLAY_URL", "https://foghorn.frameworks.network/play")
RTMP_URL = "rtmp://edge-ingest.frameworks.network/live"


class FrameworksError(Exception):
    pass


def token() -> str:
    return os.environ.get("FRAMEWORKS_API_TOKEN", "")


def configured() -> bool:
    return bool(token())


def hls_url(playback_id: Optional[str]) -> str:
    return f"{PLAY_BASE}/{playback_id}/hls/index.m3u8" if playback_id else ""


def mp4_url(playback_id: Optional[str]) -> str:
    return f"{PLAY_BASE}/{playback_id}.mp4" if playback_id else ""


def whip_url(stream_key: str) -> str:
    return f"{INGEST_BASE}/webrtc/{stream_key}"


async def gql(query: str, variables: Optional[dict] = None, *, client=None) -> dict:
    headers = {"Authorization": f"Bearer {token()}", "Content-Type": "application/json"}
    body = {"query": query, "variables": variables or {}}
    if client is None:
        async with httpx.AsyncClient(timeout=15) as c:
            r = await c.post(GRAPHQL_URL, headers=headers, json=body)
    else:
        r = await client.post(GRAPHQL_URL, headers=headers, json=body)
    if r.status_code != 200:
        raise FrameworksError(f"FrameWorks {r.status_code}: {r.text[:200]}")
    data = r.json()
    if data.get("errors"):
        raise FrameworksError("FrameWorks: " + "; ".join(e.get("message", "?") for e in data["errors"])[:300])
    return data.get("data") or {}


def _ok(result: Optional[dict], want: str) -> dict:
    # Mutations answer with a union: the wanted type, or ValidationError / AuthError / NotFoundError.
    if not result or result.get("__typename") != want:
        raise FrameworksError(f"FrameWorks said {(result or {}).get('__typename')}: {(result or {}).get('message', '')}")
    return result


async def create_stream(name: str, *, client=None) -> dict:
    data = await gql("""mutation($input: CreateStreamInput!) { createStream(input: $input) {
        __typename ... on Stream { id streamKey playbackId }
        ... on ValidationError { message } ... on AuthError { message } } }""",
                     {"input": {"name": name[:80], "record": True}}, client=client)
    s = _ok(data.get("createStream"), "Stream")
    return {"id": s["id"], "stream_key": s["streamKey"], "playback_id": s["playbackId"]}


async def delete_stream(stream_id: str, *, client=None) -> None:
    data = await gql("""mutation($id: ID!) { deleteStream(id: $id) {
        __typename ... on NotFoundError { message } ... on AuthError { message } } }""",
                     {"id": stream_id}, client=client)
    if (data.get("deleteStream") or {}).get("__typename") not in ("DeleteSuccess", "NotFoundError"):
        _ok(data.get("deleteStream"), "DeleteSuccess")


async def set_push_targets(stream_id: str, targets: List[dict], old_ids: List[str], *, client=None) -> List[str]:
    """Replaces the stream's restream targets. Each target: {platform, name, url}."""
    for tid in old_ids or []:
        try:
            await gql("mutation($id: ID!) { deletePushTarget(id: $id) { __typename } }", {"id": tid}, client=client)
        except FrameworksError:
            pass
    ids = []
    for t in targets:
        platform = t["platform"] if t["platform"] in ("youtube", "twitch", "facebook", "kick", "x") else "custom"
        data = await gql("""mutation($streamId: ID!, $input: CreatePushTargetInput!) {
            createPushTarget(streamId: $streamId, input: $input) { id } }""",
                         {"streamId": stream_id, "input": {"name": t["name"], "platform": platform, "targetUri": t["url"]}},
                         client=client)
        ids.append(data["createPushTarget"]["id"])
    return ids


async def create_clip(stream_id: str, start_unix: int, stop_unix: int, title: str, *, client=None) -> dict:
    data = await gql("""mutation($input: CreateClipInput!) { createClip(input: $input) {
        __typename ... on Clip { id clipHash playbackId status }
        ... on ValidationError { message } ... on AuthError { message } ... on NotFoundError { message } } }""",
                     {"input": {"streamId": stream_id, "title": title[:80], "mode": "ABSOLUTE",
                                "startUnix": int(start_unix), "stopUnix": int(stop_unix)}}, client=client)
    c = _ok(data.get("createClip"), "Clip")
    return {"id": c["id"], "clip_hash": c.get("clipHash"), "playback_id": c.get("playbackId"), "status": c.get("status")}


async def clip_status(clip_id: str, *, client=None) -> dict:
    data = await gql("query($id: ID!) { clip(id: $id) { id playbackId status errorMessage } }", {"id": clip_id}, client=client)
    c = data.get("clip") or {}
    return {"status": c.get("status"), "playback_id": c.get("playbackId"), "error": c.get("errorMessage")}
