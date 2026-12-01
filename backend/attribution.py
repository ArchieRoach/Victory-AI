"""Where waitlist sign-ups come from, so the founders can see which links, influencers and adverts work.

Goal: spend time and money on what actually brings people (influencer and affiliate deals later).
Psychology: what gets measured gets managed; a named link per partner also makes paying them fair.
Design: the website remembers the last tracked link a visitor arrived on for 30 days (?ref=… for a
  partner, utm_* for adverts and posts) and sends it with the sign-up. Only the referring website's
  name is kept, never the full address, so no personal data rides along. Each sign-up gets one plain
  "channel" label: the partner code first, then the utm source, then the referring site, else direct.
"""
import re
from collections import Counter
from typing import Dict, List, Optional
from urllib.parse import urlsplit

FIELDS = ("ref", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term")
OWN = ("victoryai.co.uk", "victory-ai-alpha.vercel.app", "pages.dev")
SITE_NAMES = {
    "instagram.com": "instagram", "l.instagram.com": "instagram", "tiktok.com": "tiktok",
    "facebook.com": "facebook", "m.facebook.com": "facebook", "l.facebook.com": "facebook", "lm.facebook.com": "facebook",
    "t.co": "x", "x.com": "x", "twitter.com": "x", "youtube.com": "youtube", "m.youtube.com": "youtube",
    "linkedin.com": "linkedin", "lnkd.in": "linkedin", "reddit.com": "reddit", "snapchat.com": "snapchat",
    "whatsapp.com": "whatsapp", "web.whatsapp.com": "whatsapp", "linktr.ee": "linktree",
}
_SAFE = re.compile(r"[^\w\-.@+ ]")


def _clean(value, limit: int = 60) -> str:
    return _SAFE.sub("", str(value or "")).strip().lower()[:limit]


def referrer_host(url: str) -> str:
    try:
        host = (urlsplit(str(url or "")).hostname or "").lower()
    except ValueError:
        return ""
    host = host[4:] if host.startswith("www.") else host
    if not host or any(host == o or host.endswith("." + o) for o in OWN):
        return ""
    return host[:80]


def site_name(host: str) -> str:
    if not host:
        return ""
    if host in SITE_NAMES:
        return SITE_NAMES[host]
    if re.match(r"^(www\.)?google\.", host) or host.startswith("google."):
        return "google"
    if "bing." in host:
        return "bing"
    return host


def clean_source(raw: Optional[dict]) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    out = {k: _clean(raw.get(k)) for k in FIELDS}
    out["referrer"] = referrer_host(raw.get("referrer"))
    landing = str(raw.get("landing") or "")
    out["landing"] = landing[:80] if landing.startswith("/") else ""
    out = {k: v for k, v in out.items() if v}
    out["channel"] = channel(out)
    return out


def channel(src: dict) -> str:
    if src.get("ref"):
        return f"ref:{src['ref']}"
    if src.get("utm_source"):
        return src["utm_source"]
    if src.get("referrer"):
        return site_name(src["referrer"])
    return "direct"


def breakdown(entries: List[dict]) -> List[Dict]:
    counts = Counter((e.get("source") or {}).get("channel") or "unknown" for e in entries)
    return [{"channel": c, "count": n} for c, n in counts.most_common()]


def summary_line(rows: List[Dict], limit: int = 8) -> str:
    if not rows:
        return "nobody"
    parts = [f"{r['channel']} {r['count']}" for r in rows[:limit]]
    rest = sum(r["count"] for r in rows[limit:])
    return ", ".join(parts + ([f"others {rest}"] if rest else []))
