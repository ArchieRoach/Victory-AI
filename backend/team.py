"""Your team: a Fight Coach, an S&C Coach and a Promoter you name and pick a face for.

Goal: identity expression and investment. A team you named and chose feels like *yours*, so you
  come back to train with them.
Psychology: the IKEA effect (people value what they helped make) and personification: a name and
  a face turn three tools into three people you don't want to let down.
Design: in onboarding, each coach gets a name box and 6 ready-made portraits to tap (the same
  portraits for everyone, so they load instantly once made). Only those portraits can be picked,
  so nothing inappropriate gets in. Each coach then chats about its own job.
"""
import re
import urllib.parse
from typing import Dict, List, Optional

ROLES = ("fight", "sc", "promoter")
NAME_MAX = 20
_NAME_OK = re.compile(r"^[\w .'\-]+$", re.UNICODE)

STYLE = ("stylized digital art portrait, head and shoulders, confident, dark background with electric "
         "lime green accents, original character, professional, high quality")
JOBS = {
    "fight": "boxing coach wearing a gym t-shirt and focus mitts",
    "sc": "strength and conditioning coach wearing a plain fitted t-shirt",
    "promoter": "boxing promoter in a smart jacket",
}
# Six faces per coach: men and women, a range of skin tones and ages, so everyone can find one.
LOOKS = [
    ("m1", "male", "man in his thirties, deep dark skin, short beard"),
    ("f1", "female", "woman in her twenties, light brown skin, braids"),
    ("m2", "male", "man in his fifties, fair skin, grey stubble"),
    ("f2", "female", "woman in her thirties, fair skin, ponytail"),
    ("m3", "male", "man in his twenties, medium brown skin, fade haircut"),
    ("f3", "female", "woman in her forties, dark brown skin, short natural hair"),
]
SEED = {"fight": 1100, "sc": 2200, "promoter": 3300}


# How each face was drawn. The AI image service is free but unreliable (it answers "busy" or "pay"
# about half the time) and stamps its name in the corner, so the 18 faces were drawn once, cropped,
# and ship inside the app (frontend/public/team/). Nothing is fetched while people use it, and a
# picked face can never vanish. To redraw one, fetch portrait_source() and crop 320x320 at (32, 4).
def portrait_source(role: str, look_id: str) -> str:
    desc = next(d for i, _, d in LOOKS if i == look_id)
    prompt = f"A {desc}, {JOBS[role]}, {STYLE}"
    seed = SEED[role] + [i for i, _, _ in LOOKS].index(look_id)
    return (f"https://image.pollinations.ai/prompt/{urllib.parse.quote(prompt)}"
            f"?width=384&height=384&nologo=true&referrer=victory-ai&seed={seed}")


def portrait_url(role: str, look_id: str, base: str = "") -> str:
    return f"{base}/team/{role}-{look_id}.jpg"


# The Fight Coach faces: ten original characters with the feel of boxing's great trainers (film and
# real life), made with Gemini. None is a real person or film character: we never use anyone's
# likeness or name without permission (App Store rule 5.2, and our own rule for pro fighters).
# Picking a face suggests its name. The older m1-f3 files stay so anyone who picked one keeps it.
FIGHT_COACHES = [
    ("c1", "male", "Tank"), ("c2", "male", "Kingston"), ("c3", "male", "Pops"), ("c4", "male", "Professor"),
    ("c5", "male", "Marcus"), ("c6", "male", "Sully"), ("c7", "male", "Mateo"), ("c8", "male", "Dex"),
    ("c9", "female", "Queen"), ("c10", "female", "Blaze"),
]
# The same idea for the other two: eight S&C styles (old-school kettlebells, bodybuilder, strongman,
# track, street workout, roadwork, conditioning, mobility) and eight promoter types (showman, quiet
# investor, hype man, veteran fixer, ex-champ, flashy unbeaten star, old dealmaker, social-media star).
# Each has the feel of a type, never a real person's face or name.
SC_COACHES = [
    ("c1", "male", "Viktor"), ("c2", "male", "Titan"), ("c3", "male", "Bear"), ("c4", "male", "Jet"),
    ("c5", "male", "Rico"), ("c6", "male", "Doc"), ("c7", "female", "Storm"), ("c8", "female", "Sage"),
]
PROMOTER_COACHES = [
    ("c1", "male", "Lucky"), ("c2", "male", "Sterling"), ("c3", "male", "Charlie"), ("c4", "male", "Ray"),
    ("c5", "male", "Cisco"), ("c6", "male", "Cash"), ("c7", "male", "Saul"), ("c8", "female", "Diamond"),
]
CHARACTERS = {"fight": FIGHT_COACHES, "sc": SC_COACHES, "promoter": PROMOTER_COACHES}


def portraits(base: str = "") -> Dict[str, List[dict]]:
    return {role: [{"id": i, "gender": g, "name": n, "url": portrait_url(role, i, base)} for i, g, n in faces]
            for role, faces in CHARACTERS.items()}


def find_portrait(role: str, portrait_id: Optional[str], base: str = "") -> Optional[dict]:
    if role not in ROLES:
        return None
    return next((p for p in portraits(base)[role] if p["id"] == portrait_id), None)


def clean_name(name: Optional[str]) -> Optional[str]:
    name = re.sub(r"\s+", " ", str(name or "")).strip()
    if not name or len(name) > NAME_MAX or not _NAME_OK.match(name):
        return None
    return name


def coach(user: dict, role: str) -> dict:
    """The coach's name, picture and personality for chat. The Fight Coach is the training partner."""
    if role == "fight":
        return user.get("training_partner") or {}
    saved = (user.get("team") or {}).get(role) or {}
    return {"name": saved.get("name") or DEFAULT_NAMES[role], "avatar_url": saved.get("avatar_url"),
            "personality": PERSONALITY[role]}


DEFAULT_NAMES = {"sc": "S&C Coach", "promoter": "Promoter"}
PERSONALITY = {
    "sc": "Upbeat, practical and safety-first. Loves a simple plan you can do today.",
    "promoter": "Confident, sharp and honest. Thinks about building a name the right way.",
}
# What each coach is the expert in, and what it hands back to the others.
ROLE_INTRO = {
    "fight": "a boxing training partner",
    "sc": "the strength and conditioning coach on this fighter's team",
    "promoter": "the promoter on this fighter's team",
}
ROLE_SCOPE = {
    "fight": "Boxing, fitness, motivation and training plans only.",
    "sc": ("Strength, conditioning, fitness, mobility, recovery and sleep only. For boxing technique, point them "
           "to their Fight Coach. Bodyweight and light weights for anyone who might be under 18, never heavy lifting advice."),
    "promoter": ("Building a name: what to post and when, growing fans, fight-day promotion, merch and live streams only. "
                 "Never promise money, fame, sponsors or fights. For anyone who might be under 18, keep their privacy: "
                 "no real names, schools, locations or fight venues in posts."),
}
