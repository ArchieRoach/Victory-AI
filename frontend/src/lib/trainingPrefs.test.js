import { mirrorView, setMirrorView, MIRROR_KEY } from "./trainingPrefs";

test("the front camera is mirrored until the fighter turns it off, and that choice is remembered", () => {
  localStorage.removeItem(MIRROR_KEY);
  expect(mirrorView()).toBe(true);
  setMirrorView(false);
  expect(mirrorView()).toBe(false);
  setMirrorView(true);
  expect(mirrorView()).toBe(true);
});
