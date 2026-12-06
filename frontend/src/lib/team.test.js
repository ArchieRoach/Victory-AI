import { coachFor, roleLabel } from "./team";

test("each coach shows the name and face picked in onboarding", () => {
  const user = { training_partner: { name: "Rocky", avatar_url: "/team/fight-m1.jpg" }, team: { sc: { name: "Dre", avatar_url: "/team/sc-f1.jpg" } } };
  expect(coachFor(user, "fight")).toEqual({ name: "Rocky", avatar: "/team/fight-m1.jpg" });
  expect(coachFor(user, "sc")).toEqual({ name: "Dre", avatar: "/team/sc-f1.jpg" });
});

test("someone who skipped it gets plain role names, never a blank", () => {
  expect(coachFor({}, "promoter")).toEqual({ name: "Promoter", avatar: null });
  expect(coachFor(null, "sc").name).toBe("S&C Coach");
  expect(roleLabel("fight")).toBe("Fight Coach");
});
