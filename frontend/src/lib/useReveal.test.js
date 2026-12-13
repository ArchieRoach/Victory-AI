import { levelStart, shakeAt } from "./useReveal";

test("level bar starts where it was before this session", () => {
  // 50% in, 50 to go → a 100-point level; 20 earned means it was at 30%.
  expect(levelStart({ pct: 50, earned: 20, to_next: 50 })).toBeCloseTo(30);
  expect(levelStart({ pct: 10, earned: 40, to_next: 90 })).toBe(0);
  expect(levelStart({ pct: 40, earned: 0, to_next: 60 })).toBe(40);
});

test("impact shake starts and ends still", () => {
  expect(shakeAt(0)).toBe(0);
  expect(shakeAt(1)).toBe(0);
  expect(Math.abs(shakeAt(0.08))).toBeGreaterThan(0);
});
