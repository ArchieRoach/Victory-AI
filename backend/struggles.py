from datetime import datetime, timedelta, timezone
from typing import List, Optional

# Goal: every round works on the one thing the fighter says they're struggling with, and they can
#   see it getting better (visible progress).
# Psychology: people believe a fix they asked for (the need-payoff in their own words), and a short
#   menu of likely answers is easier than a blank box (recognition beats recall). Seeing the same
#   challenge improve over sessions is the progress that keeps them coming back.
# Design: a fixed list of specific struggles. The coach offers three, picked from what they told us
#   most recently, then their onboarding answers, then common ones. Rounds call combos built for the
#   pick (frontend lib/struggles.js holds the same ids), and progress is only ever real counts.
STRUGGLES = {
    "angles": "Pivoting and switching angles after a combo",
    "guard": "Dropping my hands after I punch",
    "hit_back": "Getting hit back after my combos",
    "head_movement": "Not moving my head",
    "footwork": "Getting stuck in front of my opponent",
    "power": "Punches without much power",
    "body": "Forgetting to go to the body",
    "flow": "Combos feel slow or clumsy",
    "jab": "Not using my jab enough",
    "counter": "Freezing instead of countering",
    "gas": "Gassing out before the round ends",
}

# Onboarding's "What's been getting in the way?" and the goal point at the likeliest struggles.
FROM_FRUSTRATION = {
    "defense_weak": ["guard", "hit_back", "head_movement"],
    "no_power": ["power", "body", "flow"],
    "footwork": ["angles", "footwork", "hit_back"],
    "bad_habits": ["guard", "flow", "jab"],
    "no_feedback": ["flow", "guard", "angles"],
    "gas_out": ["gas", "flow", "footwork"],
    "no_time": ["flow", "gas", "guard"],
    "no_partner": ["counter", "hit_back", "head_movement"],
    "unseen": ["flow", "power", "angles"],
    "no_promoter": ["flow", "power", "angles"],
}
FROM_GOAL = {
    "Improve_my_defence": ["head_movement", "guard", "counter"],
    "Sharpen_my_attack": ["flow", "angles", "power"],
    "Get_fitter": ["gas", "flow", "footwork"],
    "Get_ready_to_spar": ["hit_back", "counter", "head_movement"],
    "Compete_in_fights": ["angles", "body", "gas"],
    "Get_better_overall": ["flow", "angles", "guard"],
    "Just_for_fun": ["flow", "jab", "angles"],
    "Build_my_name": ["flow", "power", "angles"],
}
COMMON = ["guard", "angles", "flow", "head_movement", "power"]
HISTORY_MAX = 20
CHECKIN_EVERY = timedelta(days=3)


def valid(sid: Optional[str]) -> bool:
    return sid in STRUGGLES


def _goal_key(goal: Optional[str]) -> str:
    return str(goal or "").strip().replace(" ", "_")


def tailored(user: dict, n: int = 3) -> List[str]:
    """Three to offer: most recent picks first, then onboarding answers, then common ones."""
    answers = (user or {}).get("onboarding_answers") or {}
    picks = [h.get("id") for h in (user or {}).get("struggles") or []]
    picks += FROM_FRUSTRATION.get(answers.get("biggest_frustration") or user.get("biggest_frustration"), [])
    picks += FROM_GOAL.get(_goal_key(answers.get("primary_goal") or user.get("primary_goal")), [])
    out = []
    for sid in picks + COMMON:
        if valid(sid) and sid not in out:
            out.append(sid)
    return out[:n]


def add_pick(history: list, sid: str, source: str, now: datetime) -> list:
    entry = {"id": sid, "source": source, "at": now.isoformat()}
    return ([entry] + [h for h in (history or []) if isinstance(h, dict)])[:HISTORY_MAX]


def current(user: dict) -> Optional[str]:
    hist = (user or {}).get("struggles") or []
    return hist[0].get("id") if hist and valid(hist[0].get("id")) else None


def memory_note(sid: str) -> str:
    return f"Working on: {STRUGGLES[sid].lower()}"


def progress(sessions: List[dict], sid: str) -> dict:
    """Real counts only: rounds spent on it, and (when the camera checked calls) how often they landed,
    first sessions against the latest."""
    mine = sorted([s for s in sessions or [] if s.get("work") == sid], key=lambda s: str(s.get("completed_at") or s.get("date") or ""))
    rounds = sum(int(((s.get("training_config") or {}).get("total_rounds")) or 0) for s in mine)
    checked = [s["calls"] for s in mine if (s.get("calls") or {}).get("checked")]
    rates = [round(100 * c["landed"] / c["checked"]) for c in checked]
    out = {"id": sid, "sessions": len(mine), "rounds": rounds, "first_rate": None, "last_rate": None}
    if len(rates) >= 2:
        out["first_rate"], out["last_rate"] = rates[0], rates[-1]
    elif rates:
        out["last_rate"] = rates[-1]
    return out


def checkin_due(user: dict, now: datetime) -> bool:
    last = (user or {}).get("last_struggle_checkin_at")
    if not last:
        return True
    try:
        at = datetime.fromisoformat(str(last).replace("Z", "+00:00"))
    except ValueError:
        return True
    at = at if at.tzinfo else at.replace(tzinfo=timezone.utc)
    return now - at >= CHECKIN_EVERY
