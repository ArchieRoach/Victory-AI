import { nativePaywall } from "./nativeBridge";

afterEach(() => { delete window.webkit; });

test("Pro upgrades in the iOS app ask the native layer for Apple's paywall", async () => {
  const postMessage = jest.fn().mockResolvedValue({ shown: true });
  window.webkit = { messageHandlers: { victoryStore: { postMessage } } };
  await expect(nativePaywall()).resolves.toEqual({ shown: true });
  expect(postMessage).toHaveBeenCalledWith({ action: "paywall" });
});

test("on the web it quietly does nothing", async () => {
  await expect(nativePaywall()).resolves.toBeNull();
});

const { storePlans, nativePurchase, priceLabel } = require("./nativeBridge");

const APPLE = { available: true, packages: [
  { id: "$rc_monthly", plan: "monthly", price: 7.99, price_string: "£7.99", currency: "GBP", period_unit: "month", period_value: 1, trial_unit: "week", trial_value: 2 },
  { id: "$rc_annual", plan: "annual", price: 59.99, price_string: "£59.99", currency: "GBP", period_unit: "year", period_value: 1, trial_unit: "day", trial_value: 14 },
] };

test("prices come only from Apple, yearly first, each with its real period", () => {
  const plans = storePlans(APPLE);
  expect(plans.map((p) => p.plan)).toEqual(["annual", "monthly"]);
  expect(plans.map(priceLabel)).toEqual(["£59.99/year", "£7.99/month"]);
  expect(plans.map(priceLabel).join(" ")).not.toMatch(/month\/mo|\/mo\b/);
  expect(plans[0].perWeek).toBeCloseTo(59.99 / 52);
  expect(plans.map((p) => p.trialDays)).toEqual([14, 14]);
});

test("an older app build (no plans in its answer) is told apart from 'no plans'", () => {
  expect(storePlans({ shown: false })).toBeNull();
  expect(storePlans(null)).toBeNull();
  expect(storePlans({ available: true, packages: [] })).toEqual([]);
});

test("buying sends the chosen Apple plan to the native layer", async () => {
  const postMessage = jest.fn().mockResolvedValue({ pro: true });
  window.webkit = { messageHandlers: { victoryStore: { postMessage } } };
  await expect(nativePurchase("$rc_annual")).resolves.toEqual({ pro: true });
  expect(postMessage).toHaveBeenCalledWith({ action: "purchase", package: "$rc_annual" });
});
