import re
from typing import List, Optional

import struggles

# Goal: fighters learn the moves that are easier to see than to read, and the same clips become
#   the founder's social posts (one video, two jobs).
# Psychology: show, don't tell: a 30-second demo beats a paragraph; professionalism on the hard side
#   (clear how-tos) raises the quality bar for everyone. Honest "flintstoning": the first content is
#   made by the Victory team and labelled as such, never dressed up as other users.
# Design: short videos uploaded by an admin, tagged with the struggles they fix (struggles.py) or an
#   exercise, each with up to three cue lines. Every tutorial carries a ready social caption.
KINDS = ("technique", "exercise")
MAX_CUES = 3
TOPIC_RE = re.compile(r"^[a-z0-9_]{2,40}$")
SOCIAL_HANDLE = "@victory.ai.boxing"
SITE = "victoryai.co.uk"


def clean_topics(topics: List[str]) -> List[str]:
    out = []
    for t in topics or []:
        t = str(t or "").strip().lower()
        if TOPIC_RE.match(t) and t not in out:
            out.append(t)
    return out[:5]


def clean_cues(cues: List[str]) -> List[str]:
    return [re.sub(r"\s+", " ", str(c)).strip()[:90] for c in (cues or []) if str(c or "").strip()][:MAX_CUES]


# The on-screen creative (frontend lib/creatives.js): a move strip timed to the clip, or a body map
# with sets × reps. Anything that doesn't fit is dropped rather than shown half-broken.
MOVES = {"guard", "jab", "cross", "hook", "rhook", "upper", "rupper", "bjab", "bcross", "bhook", "brhook",
         "check", "slip", "roll", "bob", "pull", "in", "back", "pivot", "angle"}
MUSCLES = {"neck", "shoulders", "chest", "biceps", "triceps", "forearms", "wrists", "abs", "obliques",
           "upper_back", "lower_back", "glutes", "quads", "hamstrings", "calves"}
MAX_MOVES = 16  # in one rep of the combo
# A clip can repeat the combo; every rep is marked so the strip starts over each time.
MAX_MARKS = 64
MAX_MUSCLES = 6
POSITIONS = {"palm", "knuckle", "fingertip", "back_wrist", "neck_curl", "front_bridge_hands", "front_bridge", "back_bridge"}
# Hard exercises come as a ladder of levels (easiest first) in one clip, e.g. neck bridges.
MAX_LEVELS = 6


def clean_creative(c) -> Optional[dict]:
    if not isinstance(c, dict):
        return None
    if c.get("type") == "combo":
        raw = c.get("moves") or []
        rep = c.get("rep") if isinstance(c.get("rep"), int) and 0 < c.get("rep") < len(raw) else len(raw)
        if rep > MAX_MOVES or len(raw) > MAX_MARKS:
            return None
        moves = []
        for m in raw:
            if not isinstance(m, dict) or m.get("m") not in MOVES:
                return None
            try:
                t = round(float(m.get("t")), 2)
            except (TypeError, ValueError):
                return None
            if not 0 <= t <= 600:
                return None
            moves.append({"m": m["m"], "t": t})
        moves.sort(key=lambda m: m["t"])
        if not moves or any(m["m"] != moves[i % rep]["m"] for i, m in enumerate(moves)):
            return None
        out = {"type": "combo", "moves": moves}
        if rep < len(moves):
            out["rep"] = rep
        if c.get("flip") is True:
            out["flip"] = True
        return out
    if c.get("type") == "sc":
        name = _text(c.get("name"), 40)
        muscles = [m for m in dict.fromkeys(c.get("muscles") or []) if m in MUSCLES][:MAX_MUSCLES]
        raw = c.get("levels") or [{"name": "", "sets": c.get("sets"), "reps": c.get("reps"), "t": 0}]
        if len(name) < 2 or not muscles or not isinstance(raw, list) or len(raw) > MAX_LEVELS:
            return None
        levels = []
        for i, lv in enumerate(raw):
            if not isinstance(lv, dict):
                return None
            try:
                sets, t = int(lv.get("sets")), (0.0 if i == 0 else round(float(lv.get("t")), 2))
            except (TypeError, ValueError):
                return None
            lv_name, reps = _text(lv.get("name"), 40), _text(lv.get("reps"), 10)
            if not reps or not 1 <= sets <= 20 or not 0 <= t <= 600 or (len(raw) > 1 and len(lv_name) < 2):
                return None
            level = {"name": lv_name, "sets": sets, "reps": reps, "t": t}
            if lv.get("icon") in POSITIONS:
                level["icon"] = lv["icon"]
            levels.append(level)
        if any(b["t"] <= a["t"] for a, b in zip(levels, levels[1:])):
            return None
        out = {"type": "sc", "name": name, "muscles": muscles, "levels": levels}
        if c.get("style") == "card":
            out["style"] = "card"
        return out
    return None


def _text(v, n: int) -> str:
    return re.sub(r"\s+", " ", str(v or "")).strip()[:n]


def caption(t: dict) -> str:
    """A ready-to-paste caption for Instagram/TikTok: the title, the cues, where to train it."""
    lines = [t["title"]]
    lines += [f"{i}. {c}" for i, c in enumerate(t.get("cues") or [], 1)]
    fix = next((struggles.STRUGGLES[x] for x in t.get("topics") or [] if struggles.valid(x)), None)
    if fix:
        lines.append(f"For anyone struggling with: {fix.lower()}.")
    lines.append(f"Train it with your coach calling the combos: {SITE} {SOCIAL_HANDLE}")
    return "\n".join(lines)


def public(t: dict) -> dict:
    keep = ("tutorial_id", "title", "kind", "topics", "video_url", "poster_url", "seconds", "cues", "creative", "published", "views", "created_at")
    out = {k: t.get(k) for k in keep}
    out["by"] = "The Victory team"
    out["caption"] = caption(t)
    return out


def matches(t: dict, topic: Optional[str], kind: Optional[str]) -> bool:
    return (not topic or topic in (t.get("topics") or [])) and (not kind or t.get("kind") == kind)
