import fs from "fs";
import path from "path";

// Straight after training the session is still saving. The page must show "Session complete",
// the save and the score on their way: never a blank screen (a real bug, Dec 2026, when this view
// slipped inside a helper function and the page fell through to `return null`).
const src = fs.readFileSync(path.join(__dirname, "SessionResultsPage.jsx"), "utf8");

test("the saving view is what the page shows while there's no session yet", () => {
  const guard = src.indexOf("if (!session) {\n    if (!fromSave) return null;");
  expect(guard).toBeGreaterThan(-1);
  const view = src.slice(guard, guard + 2000);
  expect(view).toContain('data-testid="saving-inline"');
  expect(view).toContain("<ScoreComing");
  expect(src).not.toMatch(/\n  if \(!session\) return null;/);
});

test("'Share your round' is on the results page, with the win", () => {
  const peak = src.indexOf('data-testid="peak-moment"');
  expect(peak).toBeGreaterThan(-1);
  expect(src.slice(peak, peak + 1500)).toContain("<ShareRound");
});

test("the saving view sits in the page itself, not inside a helper", () => {
  const helper = src.indexOf("const getCategoryAverage");
  const next = src.indexOf("\n  };", helper);
  expect(src.slice(helper, next)).not.toContain("saving-inline");
});
