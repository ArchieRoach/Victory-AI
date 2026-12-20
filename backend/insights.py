import hashlib
from typing import Dict, List, Optional

# Goal: find what the fighters who stay do differently from those who leave, then prove it.
# Psychology/method: cohorts show correlation ("stayers joined a squad in week one"); an A/B test
#   shows causation. Pick the behaviour with the biggest gap, test ways to get more people doing it,
#   keep what works, repeat.
# Design: people who joined 30-120 days ago are split into "still training" (active in the last 14
#   days) and "gone quiet". For each first-week behaviour we show how often each group did it.
COHORT_MIN_DAYS = 30
COHORT_MAX_DAYS = 120
ACTIVE_WITHIN_DAYS = 14
FIRST_WEEK_DAYS = 7
MIN_GROUP = 10  # don't call a gap from fewer people than this in either group

BEHAVIOURS = {
    "three_sessions": "Trained 3+ times in week one",
    "filmed": "Filmed a round in week one",
    "picked_struggle": "Told the coach what they're struggling with",
    "tried_round": "Tried a round before the paywall",
    "trained_in_squad": "Trained while in a squad in week one",
    "sent_to_squad": "Sent a round to their squad in week one",
    "got_stamp": "Got a stamp from a real person in week one",
    "followed": "Followed someone in week one",
}


def compare(rows: List[dict]) -> dict:
    """rows: [{"retained": bool, "did": set_of_behaviour_keys}] -> rates per group and the gap."""
    stay = [r for r in rows if r["retained"]]
    gone = [r for r in rows if not r["retained"]]
    out = []
    for key, label in BEHAVIOURS.items():
        a = sum(1 for r in stay if key in r["did"]) / len(stay) if stay else 0
        b = sum(1 for r in gone if key in r["did"]) / len(gone) if gone else 0
        out.append({"key": key, "label": label, "stayed_pct": round(100 * a), "left_pct": round(100 * b),
                    "gap": round(100 * (a - b))})
    out.sort(key=lambda x: -x["gap"])
    return {"stayed": len(stay), "left": len(gone), "enough": len(stay) >= MIN_GROUP and len(gone) >= MIN_GROUP,
            "behaviours": out}


# ── A/B tests ────────────────────────────────────────────────────────────────
# Each person always gets the same version (a hash of their ID), so the test is fair and steady.
# A test runs on one change at a time, with one goal event from the growth tracking.
EXPERIMENTS: Dict[str, dict] = {
    "try_round_length": {
        "label": "Try-a-round length before the paywall",
        "variants": {"90": "90 seconds", "60": "60 seconds"},
        "goal": "trial_started",
        "on": True,
    },
}
MIN_PER_VARIANT = 100


def assign(user_id: str, name: str) -> Optional[str]:
    exp = EXPERIMENTS.get(name)
    if not exp or not exp.get("on"):
        return None
    keys = list(exp["variants"])
    h = int(hashlib.sha256(f"{name}|{user_id}".encode()).hexdigest()[:8], 16)
    return keys[h % len(keys)]


def results(name: str, exposures: List[dict], converted: set) -> dict:
    exp = EXPERIMENTS[name]
    rows = []
    for v, label in exp["variants"].items():
        users = {e["user_id"] for e in exposures if e.get("variant") == v}
        hit = len(users & converted)
        rows.append({"variant": v, "label": label, "people": len(users), "converted": hit,
                     "rate_pct": round(100 * hit / len(users), 1) if users else None})
    ready = all(r["people"] >= MIN_PER_VARIANT for r in rows)
    best = max(rows, key=lambda r: r["rate_pct"] or 0) if ready else None
    return {"name": name, "label": exp["label"], "goal": exp["goal"], "variants": rows, "ready": ready,
            "leader": best["variant"] if best else None}
