import hashlib
import hmac
import time
from datetime import datetime, timedelta
from typing import List, Optional
from urllib.parse import urlencode

# Goal: the Promoter talks about the fighter's real reach (permission to show off, visible progress),
#   the way a money app reads your bank emails to track your savings.
# Psychology: advice built on your own numbers feels personal and true; a follower count going up
#   week on week is progress you can see.
# Design: the fighter connects their own Instagram (professional account, Instagram Login). We read
#   only counts: followers, posts and likes/comments on recent posts, once a day. Nothing is posted.
#   Tokens are sealed at rest (promoter.seal). Disconnecting deletes the token and the history.
#   Off until INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET are set (needs a Meta app).
AUTHORIZE_URL = "https://www.instagram.com/oauth/authorize"
TOKEN_URL = "https://api.instagram.com/oauth/access_token"
GRAPH = "https://graph.instagram.com"
SCOPES = "instagram_business_basic"
STATE_TTL = 900
REFRESH_WITHIN = timedelta(days=10)
SNAPSHOT_EVERY = timedelta(hours=23)


def sign_state(user_id: str, secret: str, now: Optional[float] = None) -> str:
    ts = str(int(now if now is not None else time.time()))
    mac = hmac.new(secret.encode(), f"ig|{user_id}|{ts}".encode(), hashlib.sha256).hexdigest()[:32]
    return f"{user_id}.{ts}.{mac}"


def read_state(state: str, secret: str, now: Optional[float] = None) -> Optional[str]:
    try:
        user_id, ts, mac = (state or "").rsplit(".", 2)
        age = (now if now is not None else time.time()) - int(ts)
    except ValueError:
        return None
    good = hmac.new(secret.encode(), f"ig|{user_id}|{ts}".encode(), hashlib.sha256).hexdigest()[:32]
    return user_id if hmac.compare_digest(mac, good) and 0 <= age <= STATE_TTL else None


def authorize_url(app_id: str, redirect_uri: str, state: str) -> str:
    return AUTHORIZE_URL + "?" + urlencode({"client_id": app_id, "redirect_uri": redirect_uri, "response_type": "code",
                                            "scope": SCOPES, "state": state})


def snapshot(profile: dict, media: List[dict], at: datetime) -> dict:
    recent = [m for m in media or [] if isinstance(m, dict)][:10]
    return {"at": at.isoformat(), "username": profile.get("username"),
            "followers": int(profile.get("followers_count") or 0), "posts": int(profile.get("media_count") or 0),
            "recent_posts": len(recent),
            "recent_likes": sum(int(m.get("like_count") or 0) for m in recent),
            "recent_comments": sum(int(m.get("comments_count") or 0) for m in recent)}


def change(snaps: List[dict], days: int, now: datetime) -> Optional[int]:
    """Followers gained (or lost) over the last `days`, from the snapshot closest to that far back."""
    snaps = sorted(snaps or [], key=lambda s: s["at"])
    if len(snaps) < 2:
        return None
    cutoff = (now - timedelta(days=days)).isoformat()
    older = [s for s in snaps if s["at"] <= cutoff] or snaps[:1]
    return snaps[-1]["followers"] - older[-1]["followers"]


def summary(snaps: List[dict], now: datetime) -> Optional[dict]:
    if not snaps:
        return None
    last = sorted(snaps, key=lambda s: s["at"])[-1]
    return {**{k: last[k] for k in ("username", "followers", "posts", "recent_posts", "recent_likes", "recent_comments")},
            "updated_at": last["at"], "change_7d": change(snaps, 7, now), "change_30d": change(snaps, 30, now)}


def promoter_lines(s: Optional[dict]) -> List[str]:
    """Real numbers for the Promoter's prompt. Nothing invented, nothing when not connected."""
    if not s:
        return ["Instagram not connected (you can't see their numbers, so don't guess them)."]
    lines = [f"Instagram @{s['username']}: {s['followers']} followers, {s['posts']} posts"]
    if s.get("change_7d") is not None:
        lines.append(f"Followers change in the last 7 days: {s['change_7d']:+d}")
    if s.get("change_30d") is not None:
        lines.append(f"Followers change in the last 30 days: {s['change_30d']:+d}")
    if s.get("recent_posts"):
        lines.append(f"Their last {s['recent_posts']} posts: {s['recent_likes']} likes, {s['recent_comments']} comments in total")
    return lines
