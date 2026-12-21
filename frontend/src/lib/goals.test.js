import { GOALS, normaliseGoal, recordInput, recordNumber } from "./goals";

test("a short goal list covering each kind of boxer: record, skills, fitness, name and fun", () => {
  expect(GOALS.length).toBeLessThanOrEqual(8);
  for (const g of ["Compete in fights", "Get fitter", "Build my name", "Just for fun"]) expect(GOALS).toContain(g);
});

test("old goals move to the nearest new one", () => {
  expect(normaliseGoal("Just having fun")).toBe("Just for fun");
  expect(normaliseGoal("Win a world title")).toBe("Compete in fights");
  expect(normaliseGoal("Build my following online")).toBe("Get better overall");
  expect(normaliseGoal("Get fitter")).toBe("Get fitter");
});

test("a fight record box can be emptied while typing, and saves as a number", () => {
  expect(recordInput("")).toBe("");
  expect(recordInput("012")).toBe("012");
  expect(recordInput("12a")).toBe("12");
  expect(recordInput("12345")).toBe("123");
  expect(recordNumber("")).toBe(0);
  expect(recordNumber("07")).toBe(7);
});
