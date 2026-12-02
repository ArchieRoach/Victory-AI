import { roundPraise, ordinal } from "./identity";

test("praise comes from guard and head movement only, never a punch count", () => {
  expect(roundPraise(null)).toBeNull();
  expect(roundPraise({ punches: 90, guardPct: 85 })).toMatch(/^Guard up 85%/);
  expect(roundPraise({ punches: 70, guardPct: 60, headMoves: 20 })).toMatch(/20 head movements/);
  expect(roundPraise({ punches: 42, guardPct: 50, bestCombo: 6, headMoves: 3 })).toBeNull();
  expect(String(roundPraise({ punches: 90, guardPct: 90 }))).not.toMatch(/punch/);
});

test("ordinals", () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st"]);
});
