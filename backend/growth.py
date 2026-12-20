"""Growth tracking: which channel, creator, post and creative brings people, and what each one is worth.

Goal: high creative volume across many channels only works if every post is measured on its own,
  against the benchmarks (5 waitlist sign-ups per 1,000 views; after launch, 75%+ reach the paywall
  and 10% of those pay).
Psychology: what gets measured gets managed; a link per post makes paying creators fair and makes
  the losers obvious, so effort moves to what works.
Design: every post or ad gets a link victoryai.co.uk/?ref=<creator>&post=<creative>. The site
  remembers the FIRST and the LAST tracked link a visitor arrived on and sends both with events and
  the sign-up. Reports default to first touch (labelled). A registry (admin only) says what each
  ref/post is: channel type, handle, platform, cost and views. Founding fighters and paid creators
  are different channel types, so they're never merged. Test traffic (?test=1, App Store sandbox)
  is stored but flagged and left out of every number. Bots are dropped by user agent (BOT_RULE).
  Raw IP addresses are never stored.
"""
import csv
import io
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, Iterable, List, Optional

import attribution as attr

CHANNEL_TYPES = ("founder", "faceless", "founding_fighter", "paid_creator", "influencer", "meta_ad",
                 "tiktok_ad", "chatgpt_ad", "gym_partner", "search", "other")
SITE_EVENTS = ("landing_viewed", "waitlist_signup_started", "app_store_click", "testflight_click")
APP_EVENTS = ("app_open", "onboarding_started", "onboarding_completed", "paywall_viewed", "trial_started",
              "purchase_completed", "subscription_renewed", "subscription_cancelled", "try_round_done", "try_round_skipped")
BENCHMARK_PER_1K = 5.0
PAYWALL_RATE_BENCHMARK = 0.75
PAYWALL_CONVERSION_BENCHMARK = 0.10
LINK_BASE = "https://victoryai.co.uk/"

# Bot rule: a visit is dropped when its user agent is empty or names a crawler, link previewer,
# headless browser or HTTP library. Link previews (Instagram/WhatsApp/iMessage unfurls) would
# otherwise count as landing views for every post shared.
BOT_RULE = (r"bot\b|bot/|crawl|spider|slurp|bingpreview|facebookexternalhit|facebookcatalog|embedly|"
            r"whatsapp|telegram|discord|skypeuripreview|linkedinbot|pinterest|preview|headless|lighthouse|"
            r"python-requests|python-urllib|aiohttp|curl/|wget|httpclient|go-http|java/|okhttp|node-fetch|"
            r"axios|scrapy|phantomjs|selenium|puppeteer|playwright")
_BOT = re.compile(BOT_RULE, re.I)
_SLUG = re.compile(r"[^a-z0-9_\-.]")


def is_bot(user_agent: Optional[str]) -> bool:
    return not user_agent or bool(_BOT.search(user_agent))


def device_type(user_agent: Optional[str]) -> str:
    ua = (user_agent or "").lower()
    if "ipad" in ua or "tablet" in ua:
        return "tablet"
    if "mobi" in ua or "iphone" in ua or "android" in ua:
        return "mobile"
    return "desktop" if ua else "unknown"


def slug(value, limit: int = 60) -> str:
    return _SLUG.sub("", str(value or "").strip().lower().replace(" ", "_"))[:limit]


def normalise_email(email: str) -> str:
    """Lowercase and trim; for Gmail, dots and +tags don't make a new inbox, so they don't make a new
    sign-up either (name.surname+tiktok@gmail.com is namesurname@gmail.com)."""
    email = str(email or "").strip().lower()
    if "@" not in email:
        return email
    local, domain = email.rsplit("@", 1)
    if domain in ("gmail.com", "googlemail.com"):
        local = local.split("+", 1)[0].replace(".", "")
        domain = "gmail.com"
    return f"{local}@{domain}"


def clean_touch(raw: Optional[dict]) -> dict:
    """One tracked arrival: ref, post, utm_* and the referring site's name (attribution.py)."""
    raw = raw if isinstance(raw, dict) else {}
    out = attr.clean_source(raw)
    post = slug(raw.get("post"))
    if post:
        out["post"] = post
    if out.get("ref"):
        out["ref"] = slug(out["ref"])
    if raw.get("at"):
        out["at"] = str(raw.get("at"))[:40]
    return out


def touches(source: Optional[dict]) -> Dict[str, dict]:
    """The site sends {first, last, session_id, test}; older pages sent one flat source (last touch)."""
    source = source if isinstance(source, dict) else {}
    if "first" in source or "last" in source:
        first = clean_touch(source.get("first"))
        last = clean_touch(source.get("last")) if source.get("last") else first
        return {"first": first if source.get("first") else last, "last": last}
    flat = clean_touch(source)
    return {"first": flat, "last": flat}


def is_test(source: Optional[dict]) -> bool:
    """Only the explicit flag (?test=1 on the link, kept for the visit) marks test traffic."""
    source = source if isinstance(source, dict) else {}
    return str(source.get("test") or "").lower() in ("1", "true", "yes")


def link_for(ref: str, post: str) -> str:
    return f"{LINK_BASE}?ref={ref}&post={post}"


def _key(touch: dict) -> tuple:
    return (touch.get("ref") or "", touch.get("post") or "")


def _ratio(num, den, scale=1.0):
    return round(num * scale / den, 2) if den else None


def report(registry: List[dict], landings: Iterable[dict], signups: Iterable[dict], touch: str = "first") -> dict:
    """Rows by post, by creator and by channel type. `landings` are landing_viewed events
    ({touch, session_id}); `signups` are counted (non-repeat, non-test, non-bot) waitlist entries
    with first_touch/last_touch. Views come only from the registry; missing views stay missing."""
    by_key = {(r["ref"], r["post"]): r for r in registry}
    known_refs = {r["ref"] for r in registry}
    posts: Dict[tuple, dict] = {}

    def row_for(t: dict) -> dict:
        ref, post = _key(t)
        reg = by_key.get((ref, post))
        if reg:
            key = ("post", reg["ref"], reg["post"])
            base = {"level": "post", "channel_type": reg["channel_type"], "handle": reg["handle"], "platform": reg.get("platform") or "",
                    "ref": reg["ref"], "post": reg["post"], "hook": reg.get("hook") or "", "format": reg.get("format") or "",
                    "angle": reg.get("angle") or "", "url": reg.get("url") or "", "published_at": reg.get("published_at") or "",
                    "views": reg.get("views"), "cost": float(reg.get("cost") or 0), "status": "registered"}
        elif ref:
            # A ref that isn't in the registry: logged visibly, never dropped.
            status = "known ref, unregistered post" if ref in known_refs else "unknown ref"
            key = ("post", ref, post)
            base = {"level": "post", "channel_type": "unknown", "handle": ref, "platform": "", "ref": ref, "post": post,
                    "hook": "", "format": "", "angle": "", "url": "", "published_at": "", "views": None, "cost": 0.0, "status": status}
        else:
            via = t.get("utm_source") or t.get("channel") or "direct"
            key = ("post", "", f"no-ref:{via}")
            base = {"level": "post", "channel_type": "no_ref", "handle": f"no ref ({via})", "platform": "", "ref": "", "post": "",
                    "hook": "", "format": "", "angle": "", "url": "", "published_at": "", "views": None, "cost": 0.0, "status": "no ref"}
        if key not in posts:
            posts[key] = {**base, "landing_views": 0, "signups": 0, "_sessions": set()}
        return posts[key]

    for reg in registry:
        row_for({"ref": reg["ref"], "post": reg["post"]})
    for ev in landings:
        r = row_for(ev.get("touch") or {})
        sid = ev.get("session_id") or id(ev)
        if sid not in r["_sessions"]:
            r["_sessions"].add(sid)
            r["landing_views"] += 1
    for s in signups:
        row_for(s.get(f"{touch}_touch") or {})["signups"] += 1

    post_rows = [finish({k: v for k, v in r.items() if k != "_sessions"}) for r in posts.values()]
    creators: Dict[tuple, dict] = {}
    channels: Dict[str, dict] = {}
    for r in post_rows:
        for bucket, key, extra in ((creators, (r["channel_type"], r["handle"]), {"level": "creator", "handle": r["handle"]}),
                                   (channels, r["channel_type"], {"level": "channel", "handle": ""})):
            agg = bucket.setdefault(key, {"channel_type": r["channel_type"], **extra, "views": None, "views_missing": 0,
                                          "landing_views": 0, "signups": 0, "cost": 0.0, "posts": 0})
            agg["posts"] += 1
            agg["landing_views"] += r["landing_views"]
            agg["signups"] += r["signups"]
            agg["cost"] += r["cost"]
            if r["views"] is None:
                agg["views_missing"] += 1
            else:
                agg["views"] = (agg["views"] or 0) + r["views"]
    return {
        "touch": touch,
        "touch_label": "First touch (the first tracked link a person arrived on)" if touch == "first"
                       else "Last touch (the last tracked link before they joined)",
        "benchmark_per_1k": BENCHMARK_PER_1K,
        "posts": sorted(post_rows, key=lambda r: (r["channel_type"], r["handle"], r["post"])),
        "creators": sorted((finish(c) for c in creators.values()), key=lambda r: (r["channel_type"], r["handle"])),
        "channels": sorted((finish(c) for c in channels.values()), key=lambda r: r["channel_type"]),
        "unknown_signups": sum(r["signups"] for r in post_rows if r["status"] in ("unknown ref", "known ref, unregistered post")),
        "no_ref_signups": sum(r["signups"] for r in post_rows if r["status"] == "no ref"),
    }


def finish(r: dict) -> dict:
    views = r.get("views")
    per_1k = _ratio(r["signups"], views, 1000) if views else None
    r["views_label"] = "views not entered" if views is None else str(views)
    if r.get("views_missing") and views is not None:
        r["views_label"] = f"{views} ({r['views_missing']} post(s) without views)"
    r["signups_per_1k"] = per_1k
    r["landing_conversion"] = _ratio(r["signups"], r["landing_views"])
    r["cost"] = round(float(r.get("cost") or 0), 2)
    r["cost_per_signup"] = _ratio(r["cost"], r["signups"]) if r["cost"] else None
    r["under_benchmark"] = per_1k is not None and per_1k < BENCHMARK_PER_1K
    return r


CSV_COLUMNS = ("level", "channel_type", "handle", "platform", "ref", "post", "hook", "format", "angle", "url",
               "published_at", "status", "views_label", "landing_views", "signups", "signups_per_1k",
               "landing_conversion", "cost", "cost_per_signup", "under_benchmark")


def to_csv(rep: dict, extra_rows: Iterable[dict] = ()) -> str:
    out = io.StringIO()
    w = csv.DictWriter(out, fieldnames=CSV_COLUMNS, extrasaction="ignore")
    w.writeheader()
    for section in ("channels", "creators", "posts"):
        for r in rep[section]:
            w.writerow({**r, "level": r.get("level") or section[:-1]})
    for r in extra_rows:
        w.writerow(r)
    return out.getvalue()


# ---- Launch app funnel, by creator/channel cohort ----

def plan_of(product_id: str) -> str:
    p = (product_id or "").lower()
    return "annual" if ("annual" in p or "year" in p) else "monthly" if ("month" in p) else (p or "unknown")


def rc_event(event: dict) -> Optional[dict]:
    """A RevenueCat webhook event as one funnel event, with the store's own price and state."""
    kind = (event or {}).get("type")
    period = (event.get("period_type") or "").upper()
    name = {"INITIAL_PURCHASE": "trial_started" if period == "TRIAL" else "purchase_completed",
            "RENEWAL": "subscription_renewed", "CANCELLATION": "subscription_cancelled",
            "PRODUCT_CHANGE": "purchase_completed", "UNCANCELLATION": "subscription_renewed"}.get(kind)
    if not name:
        return None
    plan = plan_of(event.get("product_id") or "")
    if plan not in ("annual", "monthly") and period != "TRIAL":
        # Product IDs without "month"/"year" in them: tell the plan from the paid period's length.
        start, end = event.get("purchased_at_ms"), event.get("expiration_at_ms")
        if isinstance(start, (int, float)) and isinstance(end, (int, float)) and end > start:
            plan = "annual" if (end - start) / 86_400_000 > 200 else "monthly"
    gross = event.get("price_in_purchased_currency")
    takehome = event.get("takehome_percentage")
    return {
        "event": name, "rc_event_id": event.get("id"), "rc_type": kind, "product_id": event.get("product_id") or "",
        "plan": plan, "currency": event.get("currency") or "",
        "gross": float(gross) if isinstance(gross, (int, float)) else None,
        "net": round(float(gross) * float(takehome), 2) if isinstance(gross, (int, float)) and isinstance(takehome, (int, float)) else None,
        "trial": period == "TRIAL", "store": event.get("store") or "", "cancel_reason": event.get("cancel_reason") or "",
        "test": (event.get("environment") or "").upper() == "SANDBOX",
    }


def cohort_report(users: List[dict], events: List[dict], cohort_of, views_by_cohort: Dict[tuple, Optional[int]],
                  cost_by_cohort: Dict[tuple, float], now: Optional[datetime] = None) -> List[dict]:
    """users: {user_id, created_at}; events: app funnel events {user_id, event, at, plan, gross, net, currency};
    cohort_of(user) -> (channel_type, handle). Retention counts a day if the person opened the app that day."""
    now = now or datetime.now(timezone.utc)
    by_user: Dict[str, List[dict]] = {}
    for e in events:
        by_user.setdefault(e.get("user_id"), []).append(e)
    rows: Dict[tuple, dict] = {}
    for u in users:
        key = cohort_of(u)
        row = rows.setdefault(key, {"channel_type": key[0], "handle": key[1], "accounts": 0, "paywall_viewed": 0,
                                    "trials": 0, "converted": 0, "paying": 0, "annual": 0, "monthly": 0, "gross": {}, "net": {},
                                    "renewals": 0, "cancellations": 0, "_ret": {1: [0, 0], 7: [0, 0], 30: [0, 0]}})
        row["accounts"] += 1
        evs = by_user.get(u["user_id"], [])
        names = {e["event"] for e in evs}
        row["paywall_viewed"] += "paywall_viewed" in names
        row["trials"] += "trial_started" in names
        # Paywall conversion: people who started a trial or paid, each counted once.
        row["converted"] += bool(names & {"trial_started", "purchase_completed"})
        paid = [e for e in evs if e["event"] in ("purchase_completed", "subscription_renewed")]
        if paid:
            row["paying"] += 1
            plan = paid[-1].get("plan")
            if plan in ("annual", "monthly"):
                row[plan] += 1
        for e in paid:
            cur = e.get("currency") or "?"
            if e.get("gross") is not None:
                row["gross"][cur] = round(row["gross"].get(cur, 0) + e["gross"], 2)
            if e.get("net") is not None:
                row["net"][cur] = round(row["net"].get(cur, 0) + e["net"], 2)
        row["renewals"] += sum(e["event"] == "subscription_renewed" for e in evs)
        row["cancellations"] += sum(e["event"] == "subscription_cancelled" for e in evs)
        created = _when(u.get("created_at"))
        if created:
            opened = {(_when(e.get("at")) - created).days for e in evs if e["event"] == "app_open" and _when(e.get("at"))}
            for d in (1, 7, 30):
                if now - created >= timedelta(days=d + 1):
                    row["_ret"][d][1] += 1
                    row["_ret"][d][0] += d in opened
    out = []
    for key, r in rows.items():
        views = views_by_cohort.get(key)
        cost = round(cost_by_cohort.get(key, 0.0), 2)
        ret = r.pop("_ret")
        out.append({**r, "views_label": "views not entered" if views is None else str(views),
                    "downloads_per_1k": _ratio(r["accounts"], views, 1000) if views else None,
                    "paywall_rate": _ratio(r["paywall_viewed"], r["accounts"]),
                    "paywall_conversion": _ratio(r["converted"], r["paywall_viewed"]),
                    "cost": cost, "cost_per_download": _ratio(cost, r["accounts"]) if cost else None,
                    "cost_per_paying_user": _ratio(cost, r["paying"]) if cost else None,
                    **{f"d{d}_retention": (_ratio(ret[d][0], ret[d][1]) if ret[d][1] else "not enough time yet") for d in (1, 7, 30)}})
    return sorted(out, key=lambda r: (r["channel_type"], r["handle"]))


def _when(raw) -> Optional[datetime]:
    try:
        d = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None
