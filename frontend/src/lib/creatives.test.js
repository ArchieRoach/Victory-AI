import { activeIndex, bodySvg, comboToMoves, comboView, POSITION_KEYS, positionSvg, levelIndex, levelsOf, MOVE_KEYS, MUSCLE_KEYS, poseSvg, stripWindow } from "@/lib/creatives";

test("combo notation turns into moves, the same way the coach calls it", () => {
  expect(comboToMoves("1-2-slip-2-3b")).toEqual(["jab", "cross", "slip", "cross", "bhook"]);
  expect(comboToMoves("1, 2 ch pivot nonsense")).toEqual(["jab", "cross", "check", "pivot"]);
  expect(comboToMoves("1-".repeat(30))).toHaveLength(16);
});

test("the lit move follows the video clock", () => {
  const moves = [{ m: "jab", t: 1 }, { m: "cross", t: 1.5 }, { m: "slip" }];
  expect(activeIndex(moves, 0.5)).toBe(-1);
  expect(activeIndex(moves, 1.2)).toBe(0);
  expect(activeIndex(moves, 9)).toBe(1);
});

test("long combos show a window that follows the active move", () => {
  expect(stripWindow(4, 2)).toEqual([0, 4]);
  expect(stripWindow(10, 0)).toEqual([0, 6]);
  expect(stripWindow(10, 6)).toEqual([4, 10]);
});

test("every move and muscle draws", () => {
  MOVE_KEYS.forEach((k) => ["past", "active", "next"].forEach((s) => expect(poseSvg(k, s)).toMatch(/^<svg[\s\S]*<\/svg>$/)));
  expect(bodySvg(MUSCLE_KEYS).match(/<g /g).length).toBe(MUSCLE_KEYS.length + 1);
});

test("exercise levels follow the clock, and old one-level creatives still work", () => {
  const levels = [{ name: "Wall", t: 0 }, { name: "Knees", t: 10 }, { name: "Full" }];
  expect(levelIndex(levels, 3)).toBe(0);
  expect(levelIndex(levels, 12)).toBe(1);
  expect(levelIndex(levels, 99)).toBe(1);
  expect(levelsOf({ type: "sc", sets: 4, reps: "12" })).toEqual([{ name: "", sets: 4, reps: "12", t: 0 }]);
});

test("a repeated combo starts the strip over each rep", () => {
  const moves = ["jab", "cross", "roll", "jab", "cross", "roll"].map((m, i) => ({ m, t: i }));
  expect(comboView({ moves, rep: 3 }, 1.5)).toEqual({ moves: moves.slice(0, 3), act: 1 });
  expect(comboView({ moves, rep: 3 }, 3.2)).toEqual({ moves: moves.slice(3, 6), act: 0 });
  expect(comboView({ moves }, 4).act).toBe(4);
});

test("every position picture draws", () => {
  POSITION_KEYS.forEach((k) => expect(positionSvg(k)).toMatch(/^<svg[\s\S]*<\/svg>$/));
  expect(positionSvg("nope")).toBe("");
});

test("the body map on the white card shades the unworked parts dark", () => {
  expect(bodySvg(["abs"], true)).not.toEqual(bodySvg(["abs"]));
});
