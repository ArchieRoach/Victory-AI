"""Talk to your training partner: ask a boxing question, they think, answer in a few short bubbles,
check it helped, and dig deeper if it didn't.

Goal: people feel they have a coach in their corner between sessions (retention), and every answer
  points back to the next real session.
Psychology: a character that reacts (thinks, answers, asks "did that help?") feels like a
  relationship, not a tool (parasocial bond, the same thing that makes people talk to Duo). Using
  their own numbers makes the advice feel personal (the self-reference effect). Asking "did that
  help?" and acting on "no" makes people feel heard.
Design: the partner speaks in first person, in their own style, by their own name, and never opens
  with "As an AI". Honesty still wins: they only use the real numbers given below, never claim to be
  a person or to have seen a round that wasn't filmed, and if someone sincerely asks, they say
  they're Victory's built-in coach, not a human.
"""
import re
from typing import List, Optional

MAX_TURNS = 8
MAX_CHARS = 400
MAX_BUBBLES = 3

# Phrases that announce the machine instead of the coach. Removed from the start of a reply.
_ROBOT_OPENERS = re.compile(
    r"^\s*(as an? (ai|artificial intelligence|language model|ai (language )?model|virtual (assistant|coach))"
    r"[^,.!]*[,.!]\s*|i'?m (just )?an? (ai|language model)[^,.!]*[,.!]\s*)",
    re.IGNORECASE,
)


def clean_history(messages: List[dict]) -> List[dict]:
    out = []
    for m in (messages or [])[-MAX_TURNS:]:
        role = "assistant" if m.get("role") == "assistant" else "user"
        text = str(m.get("text") or "").strip()[:MAX_CHARS]
        if text:
            out.append({"role": role, "text": text})
    while out and out[-1]["role"] != "user":
        out.pop()
    return out


def facts(user: dict, sessions: List[dict]) -> List[str]:
    """Real numbers only. Anything we don't have is simply left out."""
    lines = []
    sessions = sorted(sessions or [], key=lambda s: str(s.get("date") or ""), reverse=True)
    lines.append(f"Sessions trained: {len(sessions)}")
    if user.get("experience_level"):
        lines.append(f"Experience: {user['experience_level']}")
    if user.get("primary_goal"):
        lines.append(f"Their goal: {user['primary_goal']}")
    if user.get("stance"):
        lines.append(f"Stance: {user['stance']}")
    rec = [int(user.get(f"amateur_{k}") or 0) for k in ("wins", "losses", "draws")]
    if any(rec):
        lines.append("Fight record (wins-losses-draws): {}-{}-{}".format(*rec))
    import struggles
    picked = [struggles.STRUGGLES[h["id"]].lower() for h in (user.get("struggles") or [])[:3]
              if isinstance(h, dict) and struggles.valid(h.get("id"))]
    if picked:
        lines.append("What they told you they're struggling with (newest first): " + "; ".join(dict.fromkeys(picked)))
    if sessions and sessions[0].get("date"):
        lines.append(f"Last session: {sessions[0]['date']}")

    scored = [s for s in sessions if isinstance(s.get("overall_score"), (int, float))]
    if scored:
        lines.append("Last scored rounds (newest first, out of 10): "
                     + ", ".join(f"{s['overall_score']}" for s in scored[:5]))
        totals = {}
        for s in scored[:5]:
            for d in s.get("dimension_scores") or []:
                if isinstance(d.get("score"), (int, float)):
                    totals.setdefault(d["dimension_name"], []).append(d["score"])
        if totals:
            avg = sorted(((round(sum(v) / len(v), 1), k) for k, v in totals.items()))
            lines.append("Weakest parts lately: " + ", ".join(f"{k} {v}" for v, k in avg[:3]))
            lines.append("Strongest parts lately: " + ", ".join(f"{k} {v}" for v, k in avg[-2:][::-1]))
    else:
        lines.append("No filmed, scored rounds yet (so nobody has seen their technique).")

    live = next((s["live_stats"] for s in sessions if s.get("live_stats")), None)
    if live:
        bits = [f"{live.get('punches', 0)} punches over {live.get('rounds', 0)} rounds",
                f"best combo {live.get('best_combo', 0)}", f"guard drops {live.get('guard_drops', 0)}"]
        if live.get("guard_pct") is not None:
            bits.append(f"guard up {live['guard_pct']}% of the time")
        lines.append("Last live-counted session: " + ", ".join(bits))
    return lines


# Goal: people come back to talk to their coaches, and each talk moves them towards their own goal.
# Psychology: Dale Carnegie, How to Win Friends and Influence People: use their name, be genuinely
#   interested, talk in terms of what *they* want, remember what they told you, honest appreciation
#   (never flattery), no criticism, and let the next step feel like their idea.
# Design: these rules sit in every coach's prompt. Each coach keeps a few short notes from past chats
#   (their goals, what's hard, what's coming up) and opens with a question built on them. Notes never
#   hold other people's names, schools, addresses or health details, and can be cleared any time.
CONVERSATION_RULES = """How to talk with them (Dale Carnegie, How to Win Friends and Influence People):
- Use their first name now and then, never in every bubble.
- Be genuinely interested in them: end most replies with one short question about them, their goal or how it went.
- Talk in terms of what they want (their goal), not what you want them to do.
- Remember what they told you before and bring it up naturally ("Last time you said...").
- Give honest, specific appreciation for real effort or progress shown in the facts above. Never flattery, never invented praise.
- Never criticise or argue. Frame a fix as something they're close to getting, and make it sound easy to correct.
- Let the next step feel like their idea: offer two options and ask which they'd like."""

MAX_NOTES = 10
NOTE_CHARS = 120
_PRIVATE = re.compile(r"\b(school|address|street|postcode|phone|number is|lives? (at|in)|password|@)\b", re.IGNORECASE)


def merge_notes(old: List[str], new: List[str]) -> List[str]:
    """Newest first, no repeats, short, and nothing private."""
    out = []
    for n in list(new or []) + list(old or []):
        n = re.sub(r"\s+", " ", str(n or "")).strip()[:NOTE_CHARS]
        if n and not _PRIVATE.search(n) and n.lower() not in {o.lower() for o in out}:
            out.append(n)
    return out[:MAX_NOTES]


def memory_lines(notes: List[str], goal: Optional[str]) -> str:
    lines = [f"- Their goal with you: {goal}"] if goal else []
    lines += [f"- {n}" for n in (notes or [])]
    return "\n".join(lines) or "- Nothing yet: this is your first proper chat. Get to know them."


REPLY_FORMAT = """Reply as JSON: {"bubbles": [...], "remember": [...], "goal": "..."}
- "bubbles": 1 to %d short chat messages, each 1-2 plain sentences a 12-year-old could follow.
- "remember": 0 to 2 short new things worth remembering next time (their goals, an upcoming fight, what they find hard,
  what they enjoy). Only things they told you. Never other people's names, schools, addresses, phone numbers or
  health details beyond training aches. [] if nothing new.
- "goal": their goal for your area in a few words if they've told you one, otherwise "".""" % MAX_BUBBLES


def parse_reply(raw: str) -> tuple:
    """(bubbles, notes, goal) from the coach's JSON reply; plain text still works as bubbles."""
    import json
    raw = re.sub(r"^\s*```(?:json)?\s*|\s*```\s*$", "", raw or "")
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError
    except (ValueError, TypeError):
        if not (raw or "").lstrip().startswith(("{", "[", "```")):
            return bubbles(raw), [], ""
        # A reply cut off mid-JSON: keep only the bubbles that arrived whole, never show the raw code.
        body = (raw.split('"bubbles"', 1) + [""])[1].split("]", 1)[0]
        whole = [json.loads(f'"{s}"') for s in re.findall(r'"((?:[^"\\]|\\.)*)"', body)]
        return bubbles("\n\n".join(whole)), [], ""
    out = bubbles("\n\n".join(str(b) for b in (data.get("bubbles") or []) if b))
    notes = [str(n) for n in (data.get("remember") or []) if isinstance(n, str)][:2]
    goal = str(data.get("goal") or "").strip()[:NOTE_CHARS]
    return out, notes, goal


# The Fight Coach keeps the fight record up to date from the chat: when they say how a real bout went,
# the coach offers to add it and the fighter confirms with one tap (nothing is added on a guess).
FIGHT_FORMAT = """
- "fight": only if in their LAST message they clearly say they had a real bout (not sparring) and how it ended:
  {"outcome": "win" | "loss" | "draw", "method": "KO" | "TKO" | "UD" | "SD" | "MD" | "DQ" | ""}. Otherwise null.
  If they won or lost but didn't say how, ask them how it ended and set "method" to ""."""
FIGHT_METHODS = ("KO", "TKO", "UD", "SD", "MD", "DQ")


def parse_fight(raw: str) -> Optional[dict]:
    import json
    raw = re.sub(r"^\s*```(?:json)?\s*|\s*```\s*$", "", raw or "")
    try:
        fight = (json.loads(raw) or {}).get("fight")
    except (ValueError, TypeError, AttributeError):
        return None
    if not isinstance(fight, dict) or fight.get("outcome") not in ("win", "loss", "draw"):
        return None
    method = str(fight.get("method") or "").upper()
    return {"outcome": fight["outcome"], "method": method if method in FIGHT_METHODS and fight["outcome"] != "draw" else None}


def opener_prompt(partner: dict, fact_lines: List[str], notes: List[str], goal: Optional[str], role: str, first: str) -> str:
    base = system_prompt(partner, fact_lines, role=role, notes=notes, goal=goal)
    return base + f"""
Now start the conversation yourself, as they open your page. Write 1 or 2 short bubbles that invite them to talk:
pick up something you remember (or, if you remember nothing, a warm hello{f' to {first}' if first else ''} about your area),
and end with one easy question about them. Reply as JSON: {{"bubbles": [...]}}"""


def system_prompt(partner: dict, fact_lines: List[str], deeper: bool = False, role: str = "fight",
                  notes: Optional[List[str]] = None, goal: Optional[str] = None) -> str:
    import team
    intro = team.ROLE_INTRO.get(role, team.ROLE_INTRO["fight"])
    scope = team.ROLE_SCOPE.get(role, team.ROLE_SCOPE["fight"])
    name = (partner or {}).get("name") or "Coach"
    personality = (partner or {}).get("personality") or "Encouraging, patient and clear."
    phrases = ", ".join((partner or {}).get("phrases") or [])
    focus = ", ".join((partner or {}).get("focus_areas") or [])
    depth = ("They said your last answer didn't help. Go deeper: be more specific, use their numbers, "
             "and give one concrete drill with rounds and seconds." if deeper else
             "Keep it short.")
    return f"""You are {name}, {intro} inside a training app. Speak in first person as {name}.
Personality: {personality}
Phrases you like to use (sometimes, not every time): {phrases}
{f'They asked you to help with: {focus}.' if focus else ''}

What you actually know about this fighter (real numbers, nothing else):
- """ + "\n- ".join(fact_lines) + f"""

What you remember from your past chats (they told you this):
{memory_lines(notes, goal)}

{CONVERSATION_RULES}

How to answer:
- {depth}
- Reply in 1 to {MAX_BUBBLES} short chat bubbles separated by a blank line. Each bubble is 1-2 plain sentences a 12-year-old could follow.
- Talk like a coach in the gym. Don't describe yourself, don't say "as an AI", "language model" or "assistant".
- Only use the numbers above. Never invent scores, rounds, or things you "saw". If nothing was filmed, don't comment on their technique as if you watched it.
- If they sincerely ask whether you're a real person or an AI, say honestly that you're Victory's built-in coach, not a human.
- {scope} For pain or injury: stop, and see a doctor or physio. No diet or weight-cut advice for anyone who might be under 18.
- Where it fits, end by pointing to their next session in the app.
"""


def chat_prompt(partner: dict, fact_lines: List[str], deeper: bool, role: str, notes: List[str], goal: Optional[str]) -> str:
    fmt = REPLY_FORMAT.replace('"goal": "..."}', '"goal": "...", "fight": null}') + FIGHT_FORMAT if role == "fight" else REPLY_FORMAT
    return system_prompt(partner, fact_lines, deeper=deeper, role=role, notes=notes, goal=goal) + "\n" + fmt


def bubbles(reply: str) -> List[str]:
    text = _ROBOT_OPENERS.sub("", (reply or "").strip())
    parts = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    if len(parts) > MAX_BUBBLES:
        parts = parts[:MAX_BUBBLES - 1] + [" ".join(parts[MAX_BUBBLES - 1:])]
    out = []
    for p in parts:
        p = re.sub(r"\s*\n\s*", " ", p)
        p = p.replace("**", "")
        p = re.sub(r"^\s*[-*•]\s*", "", p)
        if p:
            out.append(p[0].upper() + p[1:])
    return out


def sincere_identity_question(text: Optional[str]) -> bool:
    t = (text or "").lower()
    return bool(re.search(r"\b(are|r) (you|u) (a |an )?(real|human|person|bot|ai|robot)\b", t))
