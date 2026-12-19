// "Charge on day one": after onboarding, the app opens once a plan (with its free trial) has
// started. Hard paywalls convert about 5x better than freemium (10.7% vs 2.1%) and a year on
// both keep people the same, so free access wasn't buying loyalty.
// One switch: set to false to bring back "Not now, start free" and the free plan.
export const HARD_PAYWALL = true;

// Pages someone without a plan can still open: their account (sign out, delete it; Apple
// requires both to stay reachable) and blocked accounts. The paywall, legal pages and payment
// screens sit outside the lock already.
export const OPEN_WITHOUT_PLAN = ["/profile", "/blocked-accounts"];

export const needsPlan = (user, path) => HARD_PAYWALL && !!user?.onboarding_completed && !user?.has_subscription
  && !OPEN_WITHOUT_PLAN.includes(path);
