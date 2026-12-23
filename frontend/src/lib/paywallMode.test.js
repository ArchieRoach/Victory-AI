import { needsPlan, HARD_PAYWALL } from "./paywallMode";

test("after onboarding, no plan means the paywall, except the account pages", () => {
  const free = { onboarding_completed: true, has_subscription: false };
  expect(needsPlan(free, "/home")).toBe(HARD_PAYWALL);
  expect(needsPlan(free, "/profile")).toBe(false);
  expect(needsPlan({ ...free, has_subscription: true }, "/home")).toBe(false);
  // Onboarding comes first; the gate never interrupts it.
  expect(needsPlan({ onboarding_completed: false }, "/home")).toBe(false);
});

test("Film Rooms open without a plan, so a friend can always get their clip", () => {
  const free = { onboarding_completed: true, has_subscription: false };
  expect(needsPlan(free, "/film-room/join/ABC234")).toBe(false);
  expect(needsPlan(free, "/film-room")).toBe(false);
});
