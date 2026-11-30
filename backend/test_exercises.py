"""Self-check: the 64 @gym_cumados exercises are imported with their post links, nothing is
duplicated or invented, and the rotational program follows the S&C Coach's rules.

    MONGO_URL=x DB_NAME=t python3 backend/test_exercises.py
"""
import collections
import json
import os

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import exercises as exl
import server

server.db = AsyncMongoMockClient()["test"]
server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "u1", "name": "U"}
client = TestClient(server.app)
RAW = json.load(open(os.path.join(exl.DATA, "gym_cumados_exercise_database.json")))["exercises"]


def test_all_64_imported_with_sources_and_no_duplicates():
    r = exl.IMPORT_REPORT
    assert r["in_file"] == 64 and r["imported"] + len(r["deduplicated"]) == 64 and r["failed"] == []
    assert r["from_gym_cumados"] == 64
    assert len({e["id"] for e in exl.LIBRARY}) == len(exl.LIBRARY) == len(exl.EXISTING) + r["imported"]
    gc = [e for e in exl.LIBRARY if exl.from_gym_cumados(e)]
    assert collections.Counter(e["category"] for e in gc) == {"Strength": 30, "Ground Flow & Mobility": 13, "Mobility": 10,
                                                              "Controlled Rotation": 5, "Dynamic Rotation": 4, "Anti-Rotation": 2}
    raw = {row["name"]: row for row in RAW}
    for e in gc:
        src = next(s for s in e["sources"] if s["source"] == "gym_cumados")
        assert src["url"] == raw[e["name"]]["source_url"] and src["date"] == raw[e["name"]]["source_date"]
        assert src["label"] == "Adapted from @gym_cumados (CFS)" and e["inferred_from_video"] is True
        assert set(e["derived_fields"]) >= {"level", "primary_muscles", "coaching_cue", "boxing_transfer", "unilateral"}
        assert e["category"] == raw[e["name"]]["category"]
    tagged = lambda tag: sorted(e["name"] for e in gc if tag in e["tags"])
    assert len(tagged("Rotational")) == 9 and len(tagged("Anti-Rotation")) == 2
    assert all("Sport-specific" in e["tags"] for e in gc if e["category"] in exl.ROTATIONAL | {"Anti-Rotation"})


def test_same_name_keeps_existing_entry_and_adds_source():
    fake = exl._entry("Renegade rows", "Anti-Rotation", ["dumbbell"], "x", "beginner", ["core"], "c", "t", True, [exl.APP])
    out = exl.import_gym_cumados([fake])
    renegade = [e for e in out["library"] if exl.name_key(e["name"]) == "renegade row"]
    assert len(renegade) == 1 and renegade[0]["name"] == "Renegade rows"
    assert [s["source"] for s in renegade[0]["sources"]] == ["victory_ai", "gym_cumados"]
    assert out["report"]["deduplicated"] == ["Renegade row"] and out["report"]["imported"] == 63


def test_program_follows_the_rules():
    kit = ["plate", "medicine_ball", "dumbbell", "kettlebell", "band"]
    p = exl.build_rotational_program(kit, "intermediate", seed=3)
    assert [e["slot"] for e in p["exercises"]] == ["dynamic", "dynamic", "controlled", "anti"]
    assert [e["category"] for e in p["exercises"]][:2] == ["Dynamic Rotation", "Dynamic Rotation"]
    assert p["exercises"][3]["category"] == "Anti-Rotation" and p["notes"] == []
    assert all(exl.from_gym_cumados(e) for e in p["exercises"] if e["slot"] != "controlled")
    pre = p["preset"]
    assert (pre["round_s"], pre["station_rest_s"], pre["rounds"], pre["rest_s"], len(pre["stations"])) == (40, 20, 4, 90, 4)
    assert p["total_seconds"] == 19 * 60 + 10
    assert all(s["sides"] for s in pre["stations"][:2])
    names = {e["name"] for e in exl.LIBRARY}
    assert all(s["name"] in names for s in pre["stations"])
    assert exl.build_rotational_program(kit, "intermediate", rounds=3)["total_seconds"] == 3 * 220 + 2 * 90


def test_only_kit_and_level_that_fit_and_honest_fallbacks():
    p = exl.build_rotational_program([], "beginner", seed=1)
    for e in p["exercises"]:
        assert e["equipment"] == ["bodyweight"] and e["level"] == "beginner" and e["circuit_safe"]
    kinds = {(n["slot"], n["kind"]) for n in p["notes"]}
    assert ("dynamic", "stand_in") in kinds
    for n in p["notes"]:
        e = next(x for x in p["exercises"] if x["name"] == n["exercise"])
        if n["kind"] == "stand_in":
            assert e["category"] == "Controlled Rotation"
    assert not any(e["category"] == "Dynamic Rotation" for e in p["exercises"])
    for seed in range(30):
        q = exl.build_rotational_program(["dumbbell", "plate"], "advanced", seed=seed)
        assert all(e["circuit_safe"] for e in q["exercises"])
        assert not any(e["name"] in ("Aerial flip", "Back handspring") for e in q["exercises"])


def test_regenerating_gives_different_moves():
    kit = ["plate", "medicine_ball", "dumbbell", "kettlebell", "band"]
    first = exl.build_rotational_program(kit, "advanced", seed=5)
    again = exl.build_rotational_program(kit, "advanced", avoid=[e["id"] for e in first["exercises"]], seed=6)
    assert {e["id"] for e in first["exercises"]} != {e["id"] for e in again["exercises"]}


def test_endpoints_list_filter_and_generate():
    all_ = client.get("/api/sc/exercises").json()
    assert all_["total"] == len(exl.LIBRARY) and all_["from_gym_cumados"] == 64
    gc = client.get("/api/sc/exercises", params={"source": "gym_cumados"}).json()
    assert gc["count"] == 64
    rot = client.get("/api/sc/exercises", params={"category": "Dynamic Rotation", "source": "gym_cumados"}).json()
    assert rot["count"] == 4
    kb = client.get("/api/sc/exercises", params={"equipment": "kettlebell"}).json()
    assert kb["count"] >= 2 and all("kettlebell" in e["equipment"] for e in kb["exercises"])
    one = client.get("/api/sc/exercises/plate-rotational-lift").json()
    assert one["sources"][0]["url"] == "https://www.instagram.com/reel/DgXKCsRRteG/"
    assert client.get("/api/sc/exercises/nope").status_code == 404
    prog = client.post("/api/sc/rotational-program", json={"equipment": ["plate", "dumbbell"], "level": "intermediate"}).json()
    assert prog["total_seconds"] == 1150 and len(prog["preset"]["stations"]) == 4
    assert client.post("/api/sc/rotational-program", json={"rounds": 20}).status_code == 422


def test_existing_presets_untouched():
    import workouts as wk
    assert [p["id"] for p in wk.DEFAULT_PRESETS][:3] == ["bag_3x3", "pads_6x2", "shadow_3x3"]
    assert all("sides" not in s for p in wk.DEFAULT_PRESETS for s in p["stations"])


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
