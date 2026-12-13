import { defaultPlan } from "./planDefault";
import { suggestedFightCoach } from "./coachMatch";

const NOW = Date.parse("2026-12-13T12:00:00Z");
const daysAgo = (d) => new Date(NOW - d * 86400000).toISOString();

test("brand-new people and regular trainers see yearly first; settled light trainers see monthly", () => {
  expect(defaultPlan({ sessions: 0, createdAt: daysAgo(0), now: NOW })).toBe("annual");
  expect(defaultPlan({ sessions: 0, createdAt: daysAgo(3), now: NOW })).toBe("annual");
  expect(defaultPlan({ sessions: 1, createdAt: daysAgo(10), now: NOW })).toBe("monthly");
  expect(defaultPlan({ sessions: 3, createdAt: daysAgo(10), now: NOW })).toBe("annual");
  expect(defaultPlan({ sessions: undefined, createdAt: undefined, now: NOW })).toBe("annual");
});

test("the chosen coaching style suggests a fight coach face, only from the faces offered", () => {
  const faces = [{ id: "c1", name: "Tank" }, { id: "c3", name: "Pops" }];
  expect(suggestedFightCoach("tough_love", faces).name).toBe("Tank");
  expect(suggestedFightCoach("old_school_trainer", faces).name).toBe("Pops");
  expect(suggestedFightCoach("hype_man", faces)).toBeNull();
  expect(suggestedFightCoach("unknown", faces)).toBeNull();
});
