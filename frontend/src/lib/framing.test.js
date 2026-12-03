import { framingFrom } from "./framing";

const pose = (points) => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  Object.entries(points).forEach(([i, p]) => { lm[i] = { visibility: 0.9, ...p }; });
  return lm;
};

test("shoulders and hands in the picture means in frame", () => {
  expect(framingFrom(pose({ 11: { x: 0.62, y: 0.3 }, 12: { x: 0.38, y: 0.3 }, 15: { x: 0.55, y: 0.25 }, 16: { x: 0.45, y: 0.25 } }))).toBe("ok");
});

test("a hand off the edge means step back, a tiny body means step closer", () => {
  expect(framingFrom(pose({ 11: { x: 0.7, y: 0.3 }, 12: { x: 0.3, y: 0.3 }, 15: { x: 0.99, y: 0.25 }, 16: { x: 0.45, y: 0.25 } }))).toBe("back");
  expect(framingFrom(pose({ 11: { x: 0.53, y: 0.4 }, 12: { x: 0.47, y: 0.4 }, 15: { x: 0.52, y: 0.38 }, 16: { x: 0.48, y: 0.38 } }))).toBe("closer");
});

test("nobody seen yet means still looking", () => {
  expect(framingFrom(null)).toBe("searching");
  expect(framingFrom(pose({ 11: { x: 0.6, y: 0.3, visibility: 0.1 } }))).toBe("searching");
});

test("gloves hiding the wrists still count as in frame when the elbows are clearly seen", () => {
  const gloved = pose({ 11: { x: 0.62, y: 0.3 }, 12: { x: 0.38, y: 0.3 }, 13: { x: 0.66, y: 0.42 }, 14: { x: 0.34, y: 0.42 },
    15: { x: 0.55, y: 0.25, visibility: 0.2 }, 16: { x: 0.45, y: 0.25, visibility: 0.1 } });
  expect(framingFrom(gloved)).toBe("ok");
  const armOut = pose({ 11: { x: 0.62, y: 0.3 }, 12: { x: 0.38, y: 0.3 }, 13: { x: 0.99, y: 0.42 }, 14: { x: 0.34, y: 0.42 },
    15: { x: 0.55, y: 0.25, visibility: 0.2 }, 16: { x: 0.45, y: 0.25, visibility: 0.1 } });
  expect(framingFrom(armOut)).toBe("back");
});

test("a side-on boxing stance at a good distance is in frame, not 'step closer'", () => {
  const sideOn = pose({ 11: { x: 0.52, y: 0.3 }, 12: { x: 0.48, y: 0.31 }, 23: { x: 0.51, y: 0.52 }, 24: { x: 0.49, y: 0.53 },
    15: { x: 0.6, y: 0.28 }, 16: { x: 0.5, y: 0.3, visibility: 0.1 }, 14: { x: 0.47, y: 0.4, visibility: 0.2 } });
  expect(framingFrom(sideOn)).toBe("ok");
});

test("far away side-on is still 'step closer'", () => {
  const far = pose({ 11: { x: 0.51, y: 0.45 }, 12: { x: 0.49, y: 0.45 }, 23: { x: 0.5, y: 0.53 }, 24: { x: 0.5, y: 0.53 },
    15: { x: 0.54, y: 0.44 }, 16: { x: 0.47, y: 0.44 } });
  expect(framingFrom(far)).toBe("closer");
});
