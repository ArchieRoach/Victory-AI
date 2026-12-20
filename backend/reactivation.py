from typing import List, Optional

# Goal: bring quiet fighters back (reactivation is the counterweight to churn).
# Psychology: a real person interacting with you ("Sam reacted to your round") pulls far harder than
#   a message from the app; names are a stronger cue than counts. Honesty: only real people, real
#   events since they were last here, never bots or made-up activity.
# Design: while someone is away, their win-back push leads with the most personal real event:
#   reactions to their rounds, then new followers, then squadmates training. With nothing social,
#   the old training-based message is used (server._build_winback_message).


def who(names: List[str]) -> str:
    firsts = list(dict.fromkeys((n or "").split(" ")[0] for n in names if (n or "").strip()))
    if not firsts:
        return ""
    shown = " and ".join(firsts[:2])
    return f"{shown} and {len(firsts) - 2} more" if len(firsts) > 2 else shown


def social_message(reactions: List[str], followers: List[str], squad_trained: List[str]) -> Optional[tuple]:
    """(title, body, url) from the names of real people who did something since they were last active."""
    if who(reactions):
        return (f"{who(reactions)} reacted to your round", "See what they said.", "/highlights")
    if who(followers):
        return (f"{who(followers)} started following you", "They'll see your next round.", "/profile")
    if who(squad_trained):
        return (f"{who(squad_trained)} trained while you were away", "Your squad's still going. One round puts you back in it.", "/train")
    return None
