import { createTracker, elbowAngle, ghostCount, createCueGate, BAG } from "./liveCoach";

// A fighter facing the camera: shoulders level at y=0.4, hands at chin height.
const pose = ({ leftArm = "guard", rightArm = "guard", noseX = 0.5, handsY = 0.38 } = {}) => {
  const image = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  image[0] = { x: noseX, y: 0.3, visibility: 1 };
  image[11] = { x: 0.6, y: 0.4, visibility: 1 };
  image[12] = { x: 0.4, y: 0.4, visibility: 1 };
  image[13] = { x: 0.62, y: 0.5, visibility: 1 };
  image[14] = { x: 0.38, y: 0.5, visibility: 1 };
  image[15] = { x: 0.58, y: handsY, visibility: 1 };
  image[16] = { x: 0.42, y: handsY, visibility: 1 };
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  const arm = (s, e, w, side, state) => {
    world[s] = { x: side * 0.2, y: -0.5, z: 0 };
    world[e] = { x: side * 0.25, y: -0.3, z: -0.1 };
    world[w] = state === "punch" ? { x: side * 0.3, y: -0.1, z: -0.2 } : { x: side * 0.22, y: -0.5, z: -0.15 };
  };
  arm(11, 13, 15, 1, leftArm);
  arm(12, 14, 16, -1, rightArm);
  return { image, world };
};

test("elbow angle is straight for an extended arm, bent in guard", () => {
  const p = pose({ leftArm: "punch" });
  expect(elbowAngle(p.world[11], p.world[13], p.world[15])).toBeGreaterThan(150);
  const g = pose();
  expect(elbowAngle(g.world[12], g.world[14], g.world[16])).toBeLessThan(115);
});

test("counts each punch once and chains fast ones into combos", () => {
  const tr = createTracker();
  const seq = ["guard", "punch", "punch", "guard", "punch", "guard", "punch", "guard", "punch", "guard"];
  const events = [];
  seq.forEach((arm, i) => {
    const p = pose({ leftArm: arm });
    events.push(...tr.update(p.image, p.world, i * 150));
  });
  const s = tr.snapshot();
  expect(s.punches).toBe(4);
  expect(s.left).toBe(4);
  expect(s.bestCombo).toBe(4);
  expect(events).toContain("combo");
  expect(s.timeline).toEqual([0.2, 0.6, 0.9, 1.2]);
});

test("a slow punch starts a new combo", () => {
  const tr = createTracker();
  [["punch", 0], ["guard", 100], ["punch", 2000]].forEach(([arm, t]) => {
    const p = pose({ rightArm: arm });
    tr.update(p.image, p.world, t);
  });
  expect(tr.snapshot().bestCombo).toBe(1);
});

test("guard drop counts once per drop, only after it's held down", () => {
  const tr = createTracker();
  const events = [];
  [[0, 0.38], [100, 0.6], [300, 0.6], [600, 0.6], [900, 0.6], [1000, 0.38], [1100, 0.6], [1700, 0.6]].forEach(([t, y]) => {
    const p = pose({ handsY: y });
    events.push(...tr.update(p.image, p.world, t));
  });
  expect(tr.snapshot().guardDrops).toBe(2);
  expect(events.filter((e) => e === "guard_drop")).toHaveLength(2);
});

test("head movement counts excursions off the centre line", () => {
  const tr = createTracker();
  [0.5, 0.58, 0.6, 0.5, 0.42, 0.5].forEach((x, i) => {
    const p = pose({ noseX: x });
    tr.update(p.image, p.world, i * 100);
  });
  expect(tr.snapshot().headMoves).toBe(2);
});

test("AirPods take over head counting", () => {
  const tr = createTracker();
  tr.addHeadMove();
  const p = pose({ noseX: 0.6 });
  tr.update(p.image, p.world, 0);
  expect(tr.snapshot().headMoves).toBe(1);
});

test("nothing counts when the fighter is out of frame", () => {
  const tr = createTracker();
  const p = pose({ leftArm: "punch" });
  p.image.forEach((pt) => { pt.visibility = 0.1; });
  tr.update(p.image, p.world, 0);
  expect(tr.snapshot()).toMatchObject({ punches: 0, inFrame: false });
});

// Side-on to the phone with a bag in front: the far shoulder and arm are hidden, and the near arm
// punches across the picture. The near arm bends to `angle` degrees.
const sideOn = (angle) => {
  const image = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.1 }));
  image[0] = { x: 0.5, y: 0.3, visibility: 0.9 };
  image[11] = { x: 0.5, y: 0.4, visibility: 0.95 };   // near shoulder
  image[12] = { x: 0.51, y: 0.4, visibility: 0.15 };  // far shoulder, hidden
  image[13] = { x: 0.58, y: 0.45, visibility: 0.6 };
  image[15] = { x: 0.66, y: 0.42, visibility: 0.4 };  // gloved wrist: low certainty
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  const rad = (angle * Math.PI) / 180;
  world[11] = { x: 0, y: -0.5, z: 0 };
  world[13] = { x: 0.28, y: -0.5, z: 0 };
  world[15] = { x: 0.28 - 0.26 * Math.cos(rad), y: -0.5 + 0.26 * Math.sin(rad), z: 0 };
  return { image, world };
};

test("a side-on bag round counts the near arm's punches, even with the far shoulder hidden", () => {
  const tr = createTracker(BAG);
  [90, 140, 95, 142, 90, 138, 92].forEach((a, i) => {
    const p = sideOn(a);
    tr.update(p.image, p.world, i * 300);
  });
  const s = tr.snapshot();
  expect(s.punches).toBe(3);
  expect(s.inFrame).toBe(true);
  expect(s.seen.armFrames).toBe(7);
  expect(s.seen.maxAngle).toBeGreaterThanOrEqual(141);
});

test("bag punches land before lockout: 140 degrees counts in Bag work, not in shadowboxing", () => {
  const bag = createTracker(BAG);
  const shadow = createTracker();
  [90, 140, 90].forEach((a, i) => {
    const p = sideOn(a);
    bag.update(p.image, p.world, i * 300);
    shadow.update(p.image, p.world, i * 300);
  });
  expect(bag.snapshot().punches).toBe(1);
  expect(shadow.snapshot().punches).toBe(0);
});

test("side-on, swapping shoulders in the picture never fakes head movement", () => {
  const tr = createTracker();
  const p = sideOn(90);
  p.image[12].visibility = 0.9;
  p.image[0].x = 0.7;
  tr.update(p.image, p.world, 0);
  expect(tr.snapshot().headMoves).toBe(0);
});

test("ghost count is punches thrown by that second of the best round", () => {
  const tl = [0.5, 1.0, 1.0, 2.4, 10];
  expect(ghostCount(tl, 0)).toBe(0);
  expect(ghostCount(tl, 1)).toBe(3);
  expect(ghostCount(tl, 60)).toBe(5);
  expect(ghostCount([], 5)).toBeNull();
});

test("cues are rate-limited per kind", () => {
  const gate = createCueGate(8000);
  expect(gate("guard", 0)).toBe(true);
  expect(gate("guard", 5000)).toBe(false);
  expect(gate("combo", 5000)).toBe(true);
  expect(gate("guard", 8000)).toBe(true);
});
