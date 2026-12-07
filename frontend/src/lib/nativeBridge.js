import { tx } from "@/i18n/tx";

// Fire-and-forget messages to the App Store app's native layer
// (ios/VictoryAI/App/NativeBridges.swift). Outside the app these do nothing.
export const post = (name, body) => {
  try {
    const handler = typeof window !== "undefined" && window.webkit?.messageHandlers?.[name];
    return handler ? Promise.resolve(handler.postMessage(body)).catch(() => null) : Promise.resolve(null);
  } catch {
    return Promise.resolve(null);
  }
};

export const nativeRound = (action, payload = {}) => post("victoryRound", { action, ...payload });

// App Store subscribers manage, cancel or request refunds in RevenueCat's Customer Center.
export const nativeCustomerCenter = () => post("victoryStore", { action: "customerCenter" });

// Pro upgrades inside the iOS app go through the App Store paywall (Guideline 3.1.1).
// Resolves { shown: true } when the native sheet opened.
export const nativePaywall = () => post("victoryStore", { action: "paywall" });

// Our own paywall page inside the iOS app: Apple's live plans and prices, then buy or restore
// through the App Store. Older app builds answer without `packages`, so callers fall back to
// nativePaywall().
export const nativeOfferings = () => post("victoryStore", { action: "offerings" });
export const nativePurchase = (pkg) => post("victoryStore", { action: "purchase", package: pkg });
export const nativeRestore = () => post("victoryStore", { action: "restore" });

const UNIT_WEEKS = { day: 1 / 7, week: 1, month: 52 / 12, year: 52 };

// Turns Apple's plans into what the page shows. Prices come only from Apple, never guessed.
export function storePlans(reply) {
  const packages = Array.isArray(reply?.packages) ? reply.packages : null;
  if (!packages) return null;
  return packages
    .filter((p) => p.id && p.price_string)
    .map((p) => {
      const weeks = p.period_unit ? UNIT_WEEKS[p.period_unit] * (p.period_value || 1) : null;
      return {
        id: p.id,
        plan: p.plan,
        priceString: p.price_string,
        price: p.price,
        currency: p.currency,
        periodUnit: p.period_unit || null,
        periodValue: p.period_value || 1,
        perWeek: weeks && p.price ? p.price / weeks : null,
        trialDays: p.trial_unit ? Math.round((UNIT_WEEKS[p.trial_unit] || 0) * 7 * (p.trial_value || 1)) : 0,
      };
    })
    .sort((a, b) => (a.plan === "annual" ? -1 : b.plan === "annual" ? 1 : 0));
}

const PERIOD = {
  get year() { return tx("ui.paywallPage.perYear", "/year"); },
  get month() { return tx("ui.paywallPage.perMonth", "/month"); },
  get week() { return tx("ui.paywallPage.perWeek", "/week"); },
  get day() { return tx("ui.paywallPage.perDay", "/day"); },
};
export const PLAN_NAME = {
  get annual() { return tx("ui.paywallPage.planYearly", "Yearly"); },
  get monthly() { return tx("ui.paywallPage.planMonthly", "Monthly"); },
  get lifetime() { return tx("ui.paywallPage.planLifetime", "Lifetime"); },
  get weekly() { return tx("ui.paywallPage.planWeekly", "Weekly"); },
};

// Apple's plans, priced exactly as Apple will charge: "£59.99/year", never "/month/mo".
export function priceLabel(p) {
  if (!p.periodUnit) return p.priceString;
  const unit = PERIOD[p.periodUnit] || "";
  return p.periodValue > 1 ? `${p.priceString} / ${p.periodValue} ${p.periodUnit}s` : `${p.priceString}${unit}`;
}

