import { fixNext, todaysWin, peakMoment, MAX_FIXES } from "./resultsSummary";

const dims = [
  { dimension_name: "Jab", score: 4 },
  { dimension_name: "Guard Position", score: 6 },
  { dimension_name: "Head Movement", score: 5 },
  { dimension_name: "Footwork", score: 3 },
  { dimension_name: "Cross", score: 9 },
];

test("never more than three fixes, each one short", () => {
  const fixes = fixNext({ dimensions: dims, coachFix: "Keep your rear hand home. It drifted at 0:42 and 1:10." });
  expect(fixes.length).toBeLessThanOrEqual(MAX_FIXES);
  expect(fixes[0].text).toBe("Keep your rear hand home.");
  fixes.forEach((f) => expect(f.text.split(" ").length).toBeLessThanOrEqual(10));
});

test("the fighter's own goal decides which fixes come first", () => {
  const fixes = fixNext({ dimensions: dims, goal: "Improve my defence" });
  expect(fixes.map((f) => f.skill)).toEqual(["Head Movement", "Guard Position", "Footwork"]);
});

test("the same advice is never listed twice in different words", () => {
  const fixes = fixNext({ dimensions: dims, goal: "Improve my defence", coachFix: "Bring your rear hand back to your chin after the cross." });
  const chin = fixes.filter((f) => /chin/i.test(f.text));
  expect(chin).toHaveLength(1);
  expect(fixes).toHaveLength(3);
});

test("strong skills are never listed as fixes", () => {
  expect(fixNext({ dimensions: dims }).some((f) => f.skill === "Cross")).toBe(false);
});

test("before the video score lands, fixes come from what the phone measured", () => {
  const fixes = fixNext({ live: { punches: 120, guard_pct: 70, head_moves: 2, best_combo: 2 } });
  expect(fixes.map((f) => f.skill)).toEqual(["Guard Position", "Head Movement", "Combination Flow"]);
  expect(fixNext({ live: { punches: 120, guard_pct: 95, head_moves: 20, best_combo: 5 } })).toEqual([]);
});

test("the win is real: coach's moment first, then the best skill, then counts", () => {
  expect(todaysWin({ coachWin: "At 0:42 you slipped and countered. Lovely." })).toBe("At 0:42 you slipped and countered.");
  expect(todaysWin({ dimensions: dims })).toContain("Cross");
  expect(todaysWin({ live: { punches: 88 } })).not.toContain("88");
  expect(todaysWin({ live: { guard_pct: 90 } })).toContain("90%");
});

test("the page ends on the biggest real moment, and never invents one", () => {
  expect(peakMoment({ rewards: { status: { leveled_up: true, level: 4 } } }).kind).toBe("level");
  expect(peakMoment({ rewards: { training_bests: [{ key: "rounds_bag", value: 12, prev: 8 }] } }).line).toBe("Most rounds of bag work: 12 (was 8)");
  // A technique score record is not celebrated; only training effort is.
  expect(peakMoment({ rewards: { personal_bests: { new: [{ name: "Jab" }] } } }).kind).toBe("done");
  expect(peakMoment({ scoreDiff: 0.4 }).kind).toBe("up");
  expect(peakMoment({ streak: 3 }).kind).toBe("streak");
  expect(peakMoment({}).kind).toBe("done");
});

test("a newly earned trait is the peak, never an invented one", () => {
  const identity = { name: "Iron Guard", count: 1, statement: "Your guard stayed up all round." };
  expect(peakMoment({ rewards: { identity } }).kind).toBe("identity");
  expect(peakMoment({ rewards: { identity: { ...identity, count: 3 } } }).kind).toBe("done");
  expect(peakMoment({ rewards: { identity, boss: { beaten: true } } }).kind).toBe("boss");
});
