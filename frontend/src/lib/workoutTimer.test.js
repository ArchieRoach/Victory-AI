import { buildTimeline, positionAt, cuesBetween, describe, clock, spokenLine, allSpokenLines, totalSeconds } from "./workoutTimer";

const bag = { name: "Bag work", type: "bag", warmup_s: 10, rounds: 3, round_s: 180, rest_s: 60,
  round_warning_s: 10, rest_warning_s: 10, inner_alert_s: 0, stations: [], station_rest_s: 0 };
const circuit = { ...bag, name: "Circuit", type: "circuit", rounds: 2, rest_s: 60, station_rest_s: 15,
  stations: [{ name: "Burpees", seconds: 40 }, { name: "Plank", seconds: 30 }] };

test("a round workout is warm-up, rounds and rests in between", () => {
  const t = buildTimeline(bag);
  expect(t.map((s) => s.kind)).toEqual(["warmup", "work", "rest", "work", "rest", "work"]);
  expect(totalSeconds(t)).toBe(10 + 3 * 180 + 2 * 60);
});

test("a circuit runs each exercise with short rests, then a set rest", () => {
  const t = buildTimeline(circuit);
  expect(t.map((s) => `${s.kind}:${s.label}`)).toEqual([
    "warmup:Warm up", "work:Burpees", "rest:Rest", "work:Plank", "rest:Set rest", "work:Burpees", "rest:Rest", "work:Plank",
  ]);
  expect(t[2].next).toBe("Plank");
});

test("position says which segment and how long is left", () => {
  const t = buildTimeline(bag);
  expect(positionAt(t, 0).seg.kind).toBe("warmup");
  const p = positionAt(t, 10 + 170);
  expect(p.seg.round).toBe(1);
  expect(p.left).toBe(10);
  expect(positionAt(t, 10000).seg).toBeNull();
});

test("bells, warnings and the finish fire at the right seconds", () => {
  const t = buildTimeline(bag);
  const types = cuesBetween(t, bag, 0, totalSeconds(t)).map((c) => `${c.type}@${c.at}`);
  expect(types).toContain("start@10");
  expect(types).toContain("warning@180");
  expect(types).toContain("end@190");
  expect(types).toContain("rest@190");
  expect(types).toContain("warning@240");
  expect(types[types.length - 1]).toBe(`done@${totalSeconds(t)}`);
});

test("interval alerts sound every N seconds of work only", () => {
  const p = { ...bag, warmup_s: 0, rounds: 1, round_s: 90, inner_alert_s: 30 };
  const inner = cuesBetween(buildTimeline(p), p, 0, 90).filter((c) => c.type === "inner").map((c) => c.at);
  expect(inner).toEqual([30, 60]);
});

test("a skipped tick still catches every cue in between", () => {
  const t = buildTimeline(bag);
  const one = cuesBetween(t, bag, 0, 200).length;
  const stepped = [0, 50, 100, 150, 200].slice(1).reduce((n, to, i, arr) => n + cuesBetween(t, bag, i === 0 ? 0 : arr[i - 1], to).length, 0);
  expect(stepped).toBe(one);
});

test("words people read and hear", () => {
  expect(describe(bag)).toBe("3 × 3:00 · 1:00 rest");
  expect(describe(circuit)).toBe("2 exercises × 2 sets · 1:00 rest");
  expect(clock(65.2)).toBe("1:06");
  const t = buildTimeline(bag);
  expect(spokenLine({ type: "start", seg: t[5] }, bag, t)).toBe("Last round. Let's go.");
  expect(spokenLine({ type: "rest", seg: buildTimeline(circuit)[2] }, circuit)).toBe("Rest. Next up, Plank.");
  expect(allSpokenLines(circuit)).toContain("Burpees. 40 seconds.");
  expect(allSpokenLines({ ...bag, round_s: 20, rest_s: 10 })).toContain("Go.");
});

test("a generated rotational program runs 19:10 and switches sides each round; saved workouts are unchanged", () => {
  const rot = { name: "Rotational strength", type: "strength", warmup_s: 0, rounds: 4, round_s: 40, rest_s: 90, station_rest_s: 20,
    round_warning_s: 10, rest_warning_s: 10, inner_alert_s: 0,
    stations: [{ name: "Plate rotational lift", seconds: 40, sides: true }, { name: "Medicine ball rotational throw", seconds: 40, sides: true },
      { name: "Shoulder roll", seconds: 40, sides: true }, { name: "Plank", seconds: 40, sides: false }] };
  const t = buildTimeline(rot);
  expect(totalSeconds(t)).toBe(19 * 60 + 10);
  const work = t.filter((s) => s.kind === "work");
  expect(work[0].label).toBe("Plate rotational lift, left side");
  expect(work[4].label).toBe("Plate rotational lift, right side");
  expect(work[3].label).toBe("Plank");
  expect(buildTimeline(circuit).filter((s) => s.kind === "work").every((s) => !/side/.test(s.label))).toBe(true);
});
