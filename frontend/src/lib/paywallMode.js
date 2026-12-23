// "Charge on day one": after onboarding, the app opens once a plan (with its free trial) has
// started. Hard paywalls convert about 5x better than freemium (10.7% vs 2.1%) and a year on
// both keep people the same, so free access wasn't buying loyalty.
// One switch: set to false to bring back "Not now, start free" and the free plan.
export const HARD_PAYWALL = true;

// Pages someone without a plan can still open: their account (sign out, delete it; Apple
// requires both to stay reachable), blocked accounts, and the founders' admin pages (the server checks
// admin rights itself). The paywall, legal pages and payment
// screens sit outside the lock already.
export const OPEN_WITHOUT_PLAN = ["/profile", "/blocked-accounts", "/admin/waitlist", "/admin/growth", "/admin/network"];

// Film Rooms stay open too: a friend joining to get their sparring clip is how new people find the
// app, so getting your clip never waits on a plan (the invite rides on a real moment).
export const OPEN_PREFIXES = ["/film-room"];

export const needsPlan = (user, path) => HARD_PAYWALL && !!user?.onboarding_completed && !user?.has_subscription
  && !OPEN_WITHOUT_PLAN.includes(path) && !OPEN_PREFIXES.some((p) => (path || "").startsWith(p));

// A Film Room link opened while signed out (or before onboarding) is remembered and opened once
// they're in, so scanning the code always ends in the room.
const AFTER_KEY = "victory_after_signin";
export function rememberReturn(path) {
  try { if (OPEN_PREFIXES.some((p) => path.startsWith(p))) localStorage.setItem(AFTER_KEY, path); } catch {}
}
export function takeReturn() {
  try { const p = localStorage.getItem(AFTER_KEY); localStorage.removeItem(AFTER_KEY); return p; } catch { return null; }
}
