import { secondsLeft, needsFresh, freshNativeToken } from "./mobileToken";

const jwt = (exp) => `h.${btoa(JSON.stringify({ exp })).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")}.s`;
const NOW = 1_800_000_000_000;

afterEach(() => { delete window.webkit; });

test("a token about to run out is swapped before use, a fresh one isn't", () => {
  expect(secondsLeft(jwt(NOW / 1000 + 50), NOW)).toBeCloseTo(50);
  expect(needsFresh(jwt(NOW / 1000 + 50), NOW)).toBe(false);
  expect(needsFresh(jwt(NOW / 1000 + 8), NOW)).toBe(true);
  expect(needsFresh(jwt(NOW / 1000 - 5), NOW)).toBe(true);
  expect(needsFresh(null, NOW)).toBe(true);
  expect(needsFresh("not-a-jwt", NOW)).toBe(false);
});

test("asks the iPhone app for a fresh token; older builds just say nothing", async () => {
  await expect(freshNativeToken()).resolves.toBeNull();
  const postMessage = jest.fn().mockResolvedValue({ token: "fresh" });
  window.webkit = { messageHandlers: { victoryAuth: { postMessage } } };
  await expect(freshNativeToken()).resolves.toBe("fresh");
  expect(postMessage).toHaveBeenCalledWith({ action: "token" });
});

test("the app's 401 retry and token check are wired into every request", () => {
  const app = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
  expect(app).toMatch(/_freshTokenTried/);
  expect(app).toMatch(/needsFresh\(mobileToken\)/);
  expect(app).not.toMatch(/animate-spin"><\/div>\s*<\/div>\s*\);\s*\n\s*const ProtectedRoute/);
});
