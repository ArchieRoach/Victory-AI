import fs from "fs";
import path from "path";
import { STRUGGLE_IDS, STRUGGLES, localOptions, progressLine } from "./struggles";
import { comboSpeech, comboWords, createComboCaller, punchCount } from "./comboCaller";

const backend = fs.readFileSync(path.join(__dirname, "../../../backend/struggles.py"), "utf8");
const MOVE = /^([1-6]b?|ch|slip|roll|bob|pull|in|back|pivot|angle)$/;

test("the app and the server know the same struggles", () => {
  const block = /STRUGGLES = \{([\s\S]*?)\n\}/.exec(backend)[1];
  const ids = [...block.matchAll(/^\s+"(\w+)":/gm)].map((m) => m[1]);
  expect(ids).toEqual(STRUGGLE_IDS);
});

test("every struggle's combos use real moves, lead with the jab and never end on it", () => {
  for (const [id, s] of Object.entries(STRUGGLES)) {
    expect(s.combos.length).toBeGreaterThanOrEqual(5);
    for (const c of s.combos) {
      const moves = c.split("-");
      expect(moves.every((m) => MOVE.test(m))).toBe(true);
      expect(moves.find((m) => /^[1-6]/.test(m))).toMatch(/^1b?$/);
      expect(moves[moves.length - 1]).not.toMatch(/^1b?$/);
      expect(punchCount(c)).toBeGreaterThanOrEqual(1);
    }
    expect(id).toBeTruthy();
  }
});

test("Archie's angle combos are called the way a coach says them", () => {
  expect(STRUGGLES.angles.combos).toContain("1-2-3-ch-2");
  expect(STRUGGLES.angles.combos).toContain("1-2-pivot-2-3-3b");
  expect(comboSpeech("1-2-3-ch-2", "orthodox", true)).toBe("1, 2, 3, check hook, 2");
  expect(comboWords("1-2-3-ch-2", "orthodox")).toEqual(["Jab", "Cross", "Left hook", "Left check hook", "Cross"]);
  expect(punchCount("1-2-3-ch-2")).toBe(5);
});

test("a focused round only calls that struggle's combos", () => {
  const caller = createComboCaller({ combos: STRUGGLES.angles.combos, pick: () => 0.5 });
  const seen = new Set();
  for (let t = 0; t < 120000; t += 200) {
    const call = caller.tick(t);
    if (call) seen.add(call.combo);
  }
  expect([...seen].every((c) => STRUGGLES.angles.combos.includes(c))).toBe(true);
  expect(seen.size).toBeGreaterThan(1);
});

test("three options before the server answers, from their own answer", () => {
  expect(localOptions({ biggest_frustration: "footwork" })).toEqual(["angles", "footwork", "hit_back"]);
  expect(localOptions({})).toHaveLength(3);
});

test("progress lines only say what the numbers show", () => {
  expect(progressLine(null)).toBeNull();
  expect(progressLine({ sessions: 2, rounds: 4, first_rate: 30, last_rate: 70 })).toMatch(/30% .*70%/);
  expect(progressLine({ sessions: 1, rounds: 1 })).toMatch(/First session/);
  expect(progressLine({ sessions: 3, rounds: 6 })).toMatch(/3 sessions and 6 rounds/);
});
