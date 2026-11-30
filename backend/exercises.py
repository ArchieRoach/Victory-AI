"""The S&C Coach's exercise library and rotational program builder.

Goal: fighters get a rotational strength session that fits the kit they have and their level, and
  is different each time, so they keep coming back to it (visible progress, habit).
Psychology: a ready plan removes the "what do I do today?" friction (Fogg: make it easy); variety
  keeps it interesting (novelty), and an honest note when the plan has to compromise keeps trust.
Design: one library = the moves the app already called in its circuits + 64 moves adapted from
  @gym_cumados (CFS) posts (data/gym_cumados_exercise_database.json). Names were inferred from
  video, so every imported move keeps its post link, its date and `inferred_from_video`. Fields we
  had to add (level, muscles, cue, boxing transfer, one-sided) live in data/gym_cumados_derived.json
  and are listed in `derived_fields`. A name that already exists keeps the existing entry and gains
  the post as an extra source, so nothing is duplicated. It's labelled "Adapted from @gym_cumados
  (CFS)", never as his programme or an endorsement.

The rotational program: 4 moves per round (2 dynamic rotation, 1 controlled rotation or ground
flow, 1 anti-rotation where possible), 40 s work, 20 s change-over, 4 rounds, 90 s between rounds
(19:10), working side swapped each round. @gym_cumados moves come first for the rotational slots;
if none fits the fighter's kit and level, the closest rotational move from the rest of the library
is used and a note says so. A move that isn't rotational is never passed off as rotational.
"""
import json
import os
import random
import re
from typing import Dict, List, Optional

DATA = os.path.join(os.path.dirname(__file__), "data")
GC_SOURCE = "gym_cumados"
GC_LABEL = "Adapted from @gym_cumados (CFS)"
LEVELS = ["beginner", "intermediate", "advanced"]
CATEGORIES = ["Dynamic Rotation", "Controlled Rotation", "Anti-Rotation", "Ground Flow & Mobility",
              "Strength", "Mobility", "Conditioning"]
ROTATIONAL = {"Dynamic Rotation", "Controlled Rotation"}
EQUIPMENT = {
    "bodyweight": "Bodyweight", "dumbbell": "Dumbbells", "kettlebell": "Kettlebell", "plate": "Weight plate",
    "medicine_ball": "Medicine ball", "band": "Resistance band", "barbell": "Barbell", "cable": "Cable machine",
    "pullup_bar": "Pull-up bar", "parallel_bars": "Parallel bars", "battle_ropes": "Battle ropes",
    "sled": "Weight sled", "stone": "Stone", "hurdle": "Low hurdle",
}
_EQUIPMENT_WORDS = [("medicine ball", "medicine_ball"), ("plate", "plate"), ("dumbbell", "dumbbell"),
                    ("kettlebell", "kettlebell"), ("barbell", "barbell"), ("band", "band"), ("cable", "cable"),
                    ("pull-up bar", "pullup_bar"), ("parallel bars", "parallel_bars"), ("battle rope", "battle_ropes"),
                    ("sled", "sled"), ("stone", "stone"), ("rock", "stone"), ("hurdle", "hurdle")]

WORK_S, CHANGE_S, REST_S, DEFAULT_ROUNDS = 40, 20, 90, 4
MIN_ROUNDS, MAX_ROUNDS = 2, 6


def equipment_keys(text: str) -> List[str]:
    low = (text or "").lower()
    keys = sorted({key for word, key in _EQUIPMENT_WORDS if word in low})
    return keys or ["bodyweight"]


def name_key(name: str) -> str:
    words = re.sub(r"[^a-z0-9 ]+", " ", (name or "").lower()).split()
    return " ".join(w[:-1] if len(w) > 3 and w.endswith("s") else w for w in words)


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")[:60]


def _entry(name, category, equipment, description, level, muscles, cue, transfer, unilateral,
           sources, body_position="", inferred=False, derived=(), circuit_safe=True, sides=None):
    tags = []
    if category in ROTATIONAL:
        tags += ["Rotational", "Sport-specific"]
    if category == "Anti-Rotation":
        tags += ["Anti-Rotation", "Sport-specific"]
    return {
        "id": slug(name), "name": name, "category": category, "equipment": equipment,
        "equipment_label": ", ".join(EQUIPMENT[e] for e in equipment), "description": description,
        "body_position": body_position, "level": level, "primary_muscles": muscles, "coaching_cue": cue,
        "boxing_transfer": transfer, "unilateral": unilateral,
        "sides": unilateral or category in ROTATIONAL if sides is None else sides,
        "circuit_safe": circuit_safe, "tags": tags, "sources": sources,
        "inferred_from_video": inferred, "derived_fields": list(derived),
    }


APP = {"source": "victory_ai", "label": "Victory AI"}
# The moves the app's circuits already called out (workouts.py DEFAULT_PRESETS).
EXISTING = [
    _entry("Burpees", "Conditioning", ["bodyweight"], "Squat, kick back to a plank, jump the feet in and jump up.", "beginner",
           ["legs", "chest", "core"], "Land soft and keep a steady pace.", "Stamina to keep working late in rounds.", False, [APP]),
    _entry("Shadowboxing", "Conditioning", ["bodyweight"], "Punching and moving against an imaginary opponent.", "beginner",
           ["shoulders", "legs", "core"], "Hands back to your face after every punch.", "Skill and stamina together.", False, [APP]),
    _entry("Squat jumps", "Strength", ["bodyweight"], "Squat down and jump as high as you can, landing back into the squat.", "beginner",
           ["quads", "glutes", "calves"], "Land soft with knees out.", "Leg spring for footwork.", False, [APP]),
    _entry("Push-ups", "Strength", ["bodyweight"], "Lower the chest to the floor and press back up with a straight body.", "beginner",
           ["chest", "triceps", "shoulders"], "Body in one straight line.", "Pressing strength behind straight punches.", False, [APP]),
    _entry("Plank", "Strength", ["bodyweight"], "Hold a straight body on forearms and toes.", "beginner",
           ["abdominals", "shoulders"], "Squeeze glutes and keep the hips level.", "A firm trunk to take body shots.", False, [APP]),
    _entry("High knees", "Conditioning", ["bodyweight"], "Run on the spot driving the knees up high.", "beginner",
           ["hip flexors", "calves"], "Stay on the balls of your feet.", "Quick feet.", False, [APP]),
    _entry("Mountain climbers", "Conditioning", ["bodyweight"], "From a plank, drive the knees to the chest one at a time, fast.", "beginner",
           ["core", "shoulders", "hip flexors"], "Keep the hips low and steady.", "Core stamina.", False, [APP]),
    _entry("Jump lunges", "Strength", ["bodyweight"], "Lunge, then jump and swap legs in the air.", "intermediate",
           ["quads", "glutes"], "Land soft and keep the chest up.", "Explosive legs for stepping in.", False, [APP]),
    _entry("Skater hops", "Conditioning", ["bodyweight"], "Hop side to side from one leg to the other.", "beginner",
           ["glutes", "calves"], "Stick each landing for a moment.", "Side-to-side movement in the ring.", False, [APP]),
    _entry("Squats", "Strength", ["bodyweight"], "Sit down and stand back up with the chest tall.", "beginner",
           ["quads", "glutes"], "Heels down, knees out.", "Leg stamina for your stance.", False, [APP]),
    _entry("Plank shoulder taps", "Anti-Rotation", ["bodyweight"], "In a high plank, tap each shoulder with the opposite hand without letting the hips twist.", "beginner",
           ["core", "shoulders"], "Feet wide and hips still while you tap.", "Holding your trunk still against twisting.", True, [APP]),
    _entry("Glute bridges", "Strength", ["bodyweight"], "Lying on your back, drive the hips up and squeeze the glutes.", "beginner",
           ["glutes", "hamstrings"], "Push through the heels.", "Hip drive behind power punches.", False, [APP]),
    _entry("Russian twists", "Controlled Rotation", ["bodyweight"], "Sitting with feet up or down, turn the trunk side to side.", "beginner",
           ["obliques"], "Turn from the ribs, slow and controlled.", "The trunk turn behind hooks.", True, [APP]),
]


def _load_json(name: str):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return json.load(f)


def import_gym_cumados(existing: List[dict]) -> Dict:
    """Merge the @gym_cumados file into the library. Returns the library and an import report."""
    raw = _load_json("gym_cumados_exercise_database.json")["exercises"]
    derived = {k: v for k, v in _load_json("gym_cumados_derived.json").items() if not k.startswith("_")}
    library = [dict(e, sources=list(e["sources"])) for e in existing]
    by_key = {name_key(e["name"]): e for e in library}
    imported, deduped, failed = 0, [], []
    for row in raw:
        name = str(row.get("name") or "").strip()
        try:
            category = row["category"]
            if not name or category not in CATEGORIES or not row.get("source_url"):
                raise ValueError("missing name, category or source link")
            level, muscles, cue, transfer, unilateral, safe = derived[name]
        except (KeyError, ValueError) as err:
            failed.append({"name": name or "?", "reason": str(err)})
            continue
        source = {"source": GC_SOURCE, "label": GC_LABEL, "url": row["source_url"], "date": row.get("source_date"),
                  "inferred_from_video": bool(row.get("inferred_from_video", True))}
        same = by_key.get(name_key(name))
        if same:
            same["sources"].append(source)
            deduped.append(name)
            continue
        entry = _entry(name, category, equipment_keys(row.get("equipment")), row.get("description", ""), level,
                       muscles, cue, transfer, unilateral, [source], body_position=row.get("body_position", ""),
                       inferred=bool(row.get("inferred_from_video", True)),
                       derived=["level", "primary_muscles", "coaching_cue", "boxing_transfer", "unilateral", "circuit_safe"],
                       circuit_safe=safe)
        entry["equipment_text"] = row.get("equipment", "")
        library.append(entry)
        by_key[name_key(name)] = entry
        imported += 1
    report = {"in_file": len(raw), "imported": imported, "deduplicated": deduped, "failed": failed,
              "total": len(library), "from_gym_cumados": sum(1 for e in library if from_gym_cumados(e))}
    return {"library": library, "report": report}


def from_gym_cumados(e: dict) -> bool:
    return any(s.get("source") == GC_SOURCE for s in e.get("sources") or [])


_BUILT = import_gym_cumados(EXISTING)
LIBRARY: List[dict] = _BUILT["library"]
IMPORT_REPORT: Dict = _BUILT["report"]
BY_ID = {e["id"]: e for e in LIBRARY}


def fits(e: dict, kit: set, level: str) -> bool:
    return set(e["equipment"]) <= kit and LEVELS.index(e["level"]) <= LEVELS.index(level)


def filter_library(category: str = "", equipment: str = "", source: str = "") -> List[dict]:
    out = LIBRARY
    if category:
        out = [e for e in out if e["category"] == category]
    if equipment:
        out = [e for e in out if equipment in e["equipment"]]
    if source == GC_SOURCE:
        out = [e for e in out if from_gym_cumados(e)]
    elif source:
        out = [e for e in out if any(s.get("source") == source for s in e["sources"])]
    return out


def clean_kit(equipment) -> set:
    kit = {k for k in (equipment or []) if k in EQUIPMENT}
    kit.add("bodyweight")
    return kit


# Slots in each round: what it should be, the categories that fill it, and the closest rotational
# stand-in when nothing fits.
SLOTS = [
    ("dynamic", ["Dynamic Rotation"], ["Controlled Rotation"]),
    ("dynamic", ["Dynamic Rotation"], ["Controlled Rotation"]),
    ("controlled", ["Controlled Rotation", "Ground Flow & Mobility"], []),
    ("anti", ["Anti-Rotation"], []),
]
SLOT_NAMES = {"dynamic": "dynamic rotation", "controlled": "controlled rotation or ground flow", "anti": "anti-rotation"}


def build_rotational_program(equipment=None, level: str = "beginner", rounds: int = DEFAULT_ROUNDS,
                             avoid: Optional[List[str]] = None, seed=None) -> dict:
    level = level if level in LEVELS else "beginner"
    rounds = max(MIN_ROUNDS, min(MAX_ROUNDS, int(rounds or DEFAULT_ROUNDS)))
    kit = clean_kit(equipment)
    rng = random.Random(seed)
    avoid = set(avoid or [])
    pool = [e for e in LIBRARY if e["circuit_safe"] and fits(e, kit, level)]
    chosen, notes = [], []

    def pick(cands):
        cands = [e for e in cands if e["id"] not in {c["id"] for c in chosen}]
        if not cands:
            return None
        fresh = [e for e in cands if e["id"] not in avoid]
        return rng.choice(fresh or cands)

    for kind, cats, stand_ins in SLOTS:
        in_slot = [e for e in pool if e["category"] in cats]
        e = pick([x for x in in_slot if from_gym_cumados(x)])
        if not e:
            e = pick(in_slot)
            if e and kind != "controlled":
                notes.append({"kind": "other_source", "slot": kind, "exercise": e["name"]})
        if not e and stand_ins:
            e = pick([x for x in pool if x["category"] in stand_ins])
            if e:
                notes.append({"kind": "stand_in", "slot": kind, "exercise": e["name"], "category": e["category"]})
        if not e:
            e = pick([x for x in pool if x["category"] not in ROTATIONAL | {"Anti-Rotation"} and x["category"] != "Mobility"])
            if e:
                notes.append({"kind": "not_rotational", "slot": kind, "exercise": e["name"], "category": e["category"]})
        if e:
            chosen.append(dict(e, slot=kind, rotational=e["category"] in ROTATIONAL))
    stations = [{"name": e["name"], "seconds": WORK_S, "sides": bool(e["sides"])} for e in chosen]
    preset = {"id": "rotational_program", "name": "Rotational strength", "type": "strength", "warmup_s": 0,
              "rounds": rounds, "round_s": WORK_S, "rest_s": REST_S, "station_rest_s": CHANGE_S,
              "round_warning_s": 10, "rest_warning_s": 10, "inner_alert_s": 0, "stations": stations,
              "builtin": True, "generated": True}
    per_round = WORK_S * len(stations) + CHANGE_S * max(0, len(stations) - 1)
    return {"exercises": chosen, "notes": notes, "preset": preset,
            "total_seconds": per_round * rounds + REST_S * (rounds - 1),
            "settings": {"equipment": sorted(kit), "level": level, "rounds": rounds}}
