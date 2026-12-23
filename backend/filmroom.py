import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

# Goal: everyone at a sparring session ends up with every clip, without a group chat, and each one
#   who joins is a new or returning user (network effect from a real moment).
# Psychology: invites work best inside something good that's already happening (our invite rule):
#   you filmed your mate, so they want the app to get their clip. Reciprocity: you share yours too.
# Design: one person opens a Film Room and shows a code/QR; everyone scans it and joins. Clips
#   filmed on any phone go into the room, and every member can watch and save them. Joining
#   closes after a day; the room and its clips go after a week. Under-18s and adults are never in
#   the same room (high-privacy defaults), and any member can take a clip down, so whoever is in
#   the footage can always get out of it.
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O or 1/I mix-ups when read out loud
CODE_LEN = 6
JOIN_OPEN = timedelta(hours=24)
KEEP_FOR = timedelta(days=7)
MAX_MEMBERS = 30
MAX_CLIPS = 60
MAX_ROOMS_OPEN = 5
CODE_RE = re.compile(rf"^[{CODE_ALPHABET}]{{{CODE_LEN}}}$")


def new_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LEN))


def clean_code(code: str) -> Optional[str]:
    c = re.sub(r"[\s-]+", "", str(code or "")).upper()
    return c if CODE_RE.match(c) else None


def clean_title(title: str) -> str:
    t = re.sub(r"\s+", " ", str(title or "")).strip()[:40]
    return t or "Sparring"


def clean_label(label: str) -> str:
    return re.sub(r"\s+", " ", str(label or "")).strip()[:40]


def _at(iso: str) -> datetime:
    return datetime.fromisoformat(iso)


def joining_open(room: dict, now: datetime) -> bool:
    return now < _at(room["created_at"]) + JOIN_OPEN


def expired(room: dict, now: datetime) -> bool:
    return now >= _at(room["created_at"]) + KEEP_FOR


def new_room(owner_id: str, title: str, age_group: str, now: datetime) -> dict:
    return {"room_id": f"fr_{secrets.token_hex(6)}", "code": new_code(), "title": clean_title(title),
            "owner_id": owner_id, "members": [owner_id], "age_group": age_group, "clips": [],
            "created_at": now.isoformat(), "expires_at": (now + KEEP_FOR).isoformat()}


def can_remove(clip: dict, room: dict, user_id: str) -> bool:
    return user_id in (clip.get("by"), room.get("owner_id"))


def public_room(room: dict, user_id: str, names: dict, now: datetime) -> dict:
    return {
        "room_id": room["room_id"], "title": room["title"], "code": room["code"],
        "is_owner": room["owner_id"] == user_id, "joining_open": joining_open(room, now),
        "expires_at": room["expires_at"], "member_count": len(room["members"]),
        "members": [names.get(m, "Fighter") for m in room["members"]],
        "clips": [{**{k: c.get(k) for k in ("clip_id", "video_url", "seconds", "label", "created_at")},
                   "by_name": names.get(c.get("by"), "Fighter"), "mine": c.get("by") == user_id,
                   "can_remove": can_remove(c, room, user_id)}
                  for c in sorted(room.get("clips") or [], key=lambda c: c.get("created_at", ""), reverse=True)],
    }
