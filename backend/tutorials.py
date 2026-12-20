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
    keep = ("tutorial_id", "title", "kind", "topics", "video_url", "poster_url", "seconds", "cues", "published", "views", "created_at")
    out = {k: t.get(k) for k in keep}
    out["by"] = "The Victory team"
    out["caption"] = caption(t)
    return out


def matches(t: dict, topic: Optional[str], kind: Optional[str]) -> bool:
    return (not topic or topic in (t.get("topics") or [])) and (not kind or t.get("kind") == kind)
