import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { money } from "@/lib/billing";
import { API, useAuth } from "@/App";
import { toast } from "sonner";
import { Check, Zap, Trophy, Target, Shield, ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { analytics } from "@/lib/analytics";
import { destinationOf } from "@/lib/onboardingPitch";
import { HARD_PAYWALL } from "@/lib/paywallMode";
import { appEvent } from "@/lib/growthEvents";
import { tx } from "@/i18n/tx";
import { isNativeShell } from "@/lib/nativeShell";
import { nativeOfferings, nativePurchase, nativeRestore, nativePaywall, storePlans, priceLabel, PLAN_NAME } from "@/lib/nativeBridge";
import { PaywallScreenCards } from "@/components/PaywallScreenCards";
import { defaultPlan } from "@/lib/planDefault";
import { NativePurchaseNoticePage } from "@/components/NativePurchaseNotice";

const StepDots = ({ step }) => (
  <div className="flex items-center gap-1.5" aria-hidden="true">
    {[1, 2, 3].map((n) => (
      <span
        key={n}
        className={`h-1.5 rounded-full transition-all ${
          n === step ? "w-6 bg-victory-lime" : n < step ? "w-1.5 bg-victory-lime" : "w-1.5 bg-victory-border"
        }`}
      />
    ))}
  </div>
);



// Price anchoring, real numbers only: the yearly price next to twelve months of monthly,
// from the store's own prices. Shown only when there's an actual saving.
const saving = (plans) => {
  const y = plans.find((p) => p.plan === "annual"), m = plans.find((p) => p.plan === "monthly");
  if (!y?.price || !m?.price) return 0;
  const pct = Math.round((1 - y.price / (m.price * 12)) * 100);
  return pct >= 5 ? pct : 0;
};

function StorePlanList({ plans, selected, onSelect }) {
  if (!plans) {
    return <div className="space-y-3 mb-5">{[0, 1].map((i) => <div key={i} className="h-20 rounded-2xl skeleton-shimmer" />)}</div>;
  }
  if (!plans.length) {
    return <p className="victory-card p-4 mb-5 text-victory-muted text-sm">{tx("ui.paywallPage.plansUnavailable", "Plans aren't available right now. Try again in a minute.")}</p>;
  }
  return (
    <div className="space-y-3 mb-5" role="radiogroup" aria-label={tx("ui.paywallPage.choosePlan", "Choose a plan")}>
      {plans.map((p, i) => {
        const on = selected === p.id;
        return (
          <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => onSelect(p.id)}
            data-testid={`store-plan-${p.plan}`}
            className={`w-full p-4 rounded-2xl border text-left relative transition-colors ${on ? "bg-victory-card-highlight border-victory-lime" : "bg-victory-card border-victory-border"}`}>
            {i === 0 && p.plan === "annual" && plans.length > 1 && (
              <span className="absolute -top-2 right-4 bg-victory-lime text-victory-bg text-xs font-semibold px-2 py-0.5 rounded-md">
                {saving(plans) ? tx("ui.paywallPage.saveVsMonthly", "Save {{pct}}%", { pct: saving(plans) }) : tx("ui.paywallPage.bestValue", "Best value")}
              </span>
            )}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-victory-text flex items-center gap-2">
                  {on && <Check className="w-4 h-4 text-victory-lime" />}
                  {PLAN_NAME[p.plan] || p.plan}
                </p>
                {p.trialDays > 0 && (
                  <p className="text-victory-muted text-xs">{tx("ui.paywallPage.trialThen", "{{days}} days free, then {{price}}", { days: p.trialDays, price: priceLabel(p) })}</p>
                )}
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-lg font-heading font-bold text-victory-text">{priceLabel(p)}</p>
                {/* Lead with annual, priced monthly: the yearly plan's real cost per month makes it the obvious pick. */}
                {p.plan === "annual" && p.price > 0 && (
                  <p className="text-xs text-victory-lime font-semibold">
                    {money(p.price / 12, p.currency || "gbp", true)}{tx("ui.paywallPage.perMonth", "/month")}
                  </p>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export default function PaywallPage() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [selectedPlan, setSelectedPlan] = useState("annual");
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  // Personalisation: an offer built on what they've already done reads as advice, not a pitch,
  // and reminds them what they'd keep growing. Only real numbers; hidden for brand-new users.
  const [mine, setMine] = useState(null);
  useEffect(() => {
    Promise.all([axios.get(`${API}/users/stats`), axios.get(`${API}/usage`)])
      .then(([s, u]) => setMine({ sessions: s.data.total_sessions, best: s.data.best_score, used: u.data.tokens_used, limit: u.data.monthly_limit }))
      .catch(() => setMine(null));
  }, []);
  const [offer, setOffer] = useState(null);
  // The days they just committed to in onboarding ("they've already said yes"), repeated back.
  const [committedDays] = useState(() => { try { return Number(sessionStorage.getItem("victory_committed_days")) || null; } catch { return null; } });

  // Founders see the price checkout will actually charge them, and that it's theirs for life
  // (ownership is felt before purchase, not only after).
  useEffect(() => {
    axios.get(`${API}/payments/offer`).then((r) => setOffer(r.data)).catch(() => setOffer(null));
  }, []);
  // Inside the iPhone app everything is sold through Apple (Guideline 3.1.1): plans and prices
  // come live from the App Store, never from our server or a guess, so they can't disagree.
  const native = isNativeShell();
  const [plans, setPlans] = useState(null);
  const [oldApp, setOldApp] = useState(false);
  useEffect(() => {
    if (!native) return;
    nativeOfferings().then((reply) => {
      const list = storePlans(reply);
      if (list) { setPlans(list); setSelectedPlan(list[0]?.id || null); return; }
      // An app build from before this page: show Apple's own sheet, as it used to.
      nativePaywall().then((r) => (r?.shown ? navigate(-1) : setOldApp(true)));
    });
  }, [native]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = plans?.find((p) => p.id === selectedPlan);

  // Ladder-style offer from real training (lib/planDefault.js): which plan is picked first.
  // Only until they tap one themselves.
  const [touched, setTouched] = useState(false);
  const firstPlan = defaultPlan({ sessions: mine?.sessions, createdAt: user?.created_at });
  useEffect(() => {
    if (touched) return;
    if (native) {
      const match = plans?.find((p) => p.plan === firstPlan) || plans?.[0];
      if (match) setSelectedPlan(match.id);
    } else {
      setSelectedPlan(firstPlan);
    }
  }, [firstPlan, plans, native, touched]);
  const choosePlan = (id) => { setTouched(true); setSelectedPlan(id); };
  const founder = native ? null : offer?.founder;
  const trialDays = native ? (chosen?.trialDays || 0) : (offer?.trial_days ?? 14);
  const currency = offer?.currency || "gbp";
  const planPrice = (id, fallback) => offer?.plans?.[id]?.price ?? fallback;
  const regularPrice = (id, fallback) => offer?.plans?.[id]?.regular_price ?? fallback;
  const perMonth = (yearly) => `${money(yearly / 12, currency, true)}${tx("ui.paywallPage.perMonth", "/month")}`;

  // Growth funnel: one paywall_viewed per visit, server-side (backend/growth.py).
  useEffect(() => { appEvent("paywall_viewed"); }, []);
  // Close rate (trial starts ÷ paywall views) is what tells us whether the price is right.
  useEffect(() => {
    if (native) {
      if (!plans) return;
      const price = (id) => plans.find((p) => p.plan === id)?.price;
      analytics.capture("paywall_viewed", { monthly: price("monthly"), annual: price("annual"),
        currency: plans[0]?.currency?.toLowerCase(), founder: false, store: "app_store", default_plan: firstPlan });
      return;
    }
    if (!offer) return;
    analytics.capture("paywall_viewed", {
      monthly: offer.plans?.monthly?.price, annual: offer.plans?.annual?.price,
      currency: offer.currency, founder: !!offer.founder, default_plan: firstPlan,
    });
  }, [offer, plans]); // eslint-disable-line react-hooks/exhaustive-deps

  // Funnel: which of the 3 steps people actually reach.
  useEffect(() => {
    analytics.capture("paywall_step_viewed", { step, name: ["value", "concerns", "payment"][step - 1] });
  }, [step]);

  const handleStartTrial = async () => {
    setLoading(true);
    analytics.capture("checkout_started", { plan: native ? chosen?.plan : selectedPlan, store: native ? "app_store" : "stripe" });
    if (native) {
      const r = await nativePurchase(selectedPlan);
      setLoading(false);
      if (r?.pro) {
        await refreshUser();
        toast.success(tx("ui.paywallPage.welcomePro", "You're Pro. Let's go!"));
        navigate("/home", { replace: true });
      } else if (r && !r.cancelled) {
        toast.error(r.error || t("common.error"));
      }
      return;
    }
    try {
      const response = await axios.post(
        `${API}/payments/checkout`,
        { plan_id: selectedPlan, origin_url: window.location.origin },
        { withCredentials: true }
      );
      window.location.href = response.data.checkout_url;
    } catch (error) {
      toast.error(t("common.error"));
      setLoading(false);
    }
  };

  // For someone who already paid but isn't being recognised — matches their account
  // to a live Stripe subscription by email and re-syncs it. Read-only against Stripe.
  const handleRestore = async () => {
    setRestoring(true);
    if (native) {
      const r = await nativeRestore();
      setRestoring(false);
      if (r?.pro) { await refreshUser(); toast.success(t("paywall.restoreSuccess")); navigate("/home", { replace: true }); }
      else toast.error(r?.error || t("paywall.restoreNotFound"));
      return;
    }
    try {
      const res = await axios.post(`${API}/subscription/restore`, {}, { withCredentials: true });
      if (res.data.restored) {
        toast.success(t("paywall.restoreSuccess"));
        await refreshUser();
        navigate("/home");
      } else {
        toast.error(t("paywall.restoreNotFound"));
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || t("common.error"));
    } finally {
      setRestoring(false);
    }
  };

  const back = () => (step === 1 ? navigate(-1) : setStep((s) => s - 1));

  // ── Page 1 — communicate value (≤7 chunks: partner + preview + 4 points) ──
  const valuePoints = [
    { icon: Target, text: t("paywall.valuePoints.scores") },
    { icon: Zap, text: t("paywall.valuePoints.weakness") },
    { icon: Trophy, text: t("paywall.valuePoints.drills") },
    { icon: Shield, text: t("paywall.valuePoints.partner") },
  ];

  // ── Page 2 — address concerns (5 Q&A) ──
  const concerns = ["free", "cancel", "works", "secure", "forever"].map((k) => ({
    q: t(`paywall.concernsList.${k}Q`),
    a: t(`paywall.concernsList.${k}A`),
  }));

  // "No cap" and "ad-free" only mean something next to a free plan; with no free plan they go.
  const proAdds = HARD_PAYWALL ? [] : [t("paywall.features.unlimitedAi"), t("paywall.features.adFree")];

  if (oldApp) return <NativePurchaseNoticePage />;

  return (
    <div className="min-h-screen bg-victory-bg flex flex-col" data-testid="paywall-page">
      <header className="p-4 flex items-center gap-3 sticky top-0 material-header z-10">
        <button
          onClick={back}
          hidden={HARD_PAYWALL && step === 1}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-victory-card text-victory-muted hover:text-victory-text transition-colors touch-target"
          aria-label={t("paywall.back")}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <StepDots step={step} />
          <p className="text-victory-muted text-xs mt-1.5">
            {t(`paywall.steps.${["value", "concerns", "payment"][step - 1]}`)}
          </p>
        </div>
      </header>

      <main className="flex-1 px-6 pb-8 flex flex-col max-w-lg w-full mx-auto">

        {step === 1 && (
          <div className="flex flex-col animate-fade-in">
            {/* The pitch already happened in sign-up; this opens on their own plan, so paying
                reads as the next step towards their goal, not a toll booth. */}
            <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-victory-text mt-1">
              {user?.primary_goal && user?.training_partner?.name
                ? (committedDays
                  ? tx("ui.paywallPage.becomeReadyDays", "{{name}} has your {{days}}-day plan to make you {{destination}}", { name: user.training_partner.name, days: committedDays, destination: destinationOf(user.primary_goal) })
                  : tx("ui.paywallPage.becomeReady", "{{name}} has your plan to make you {{destination}}", { name: user.training_partner.name, destination: destinationOf(user.primary_goal) }))
                : t("paywall.valueHeadline")}
            </h1>
            <div className="mt-3 mb-6">
              <PaywallScreenCards user={user} />
            </div>

            {mine?.sessions > 0 && (
              <div className="victory-card p-4 mb-5 space-y-1" data-testid="paywall-your-progress">
                <p className="section-label">{tx("ui.paywallPage.yourTrainingSoFar", "Your training so far")}</p>
                <p className="text-victory-text text-sm">
                  {mine.sessions} {tx("ui.paywallPage.session", "session")}{mine.sessions === 1 ? "" : "s"}
                  {typeof mine.best === "number" ? tx("ui.paywallPage.bestScore", " · best score {{best}}", { best: mine.best }) : ""}
                  {mine.limit ? ` · ${Math.round((100 * (mine.used || 0)) / mine.limit)}% of this month's free AI used` : ""}
                </p>
                <p className="text-victory-muted text-xs">{tx("ui.paywallPage.proScoresEveryRound", "Pro scores every round from here on, with no monthly cap.")}</p>
              </div>
            )}


            <ul className="space-y-3 mb-8">
              {valuePoints.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
                    <Icon className="w-4 h-4 text-victory-lime" />
                  </div>
                  <span className="text-victory-text text-sm">{text}</span>
                </li>
              ))}
            </ul>

            <button onClick={() => setStep(2)} className="victory-btn-primary" data-testid="paywall-next-1">
              {t("paywall.next")}
            </button>
            {/* Reactance: a visible way out keeps the choice theirs, which makes yes more likely
                and keeps it honest. */}
            {HARD_PAYWALL ? (
              <button onClick={() => navigate("/profile")} className="text-victory-muted text-sm mt-3 min-h-[44px]" data-testid="paywall-account">
                {tx("ui.paywallPage.account", "Your account")}
              </button>
            ) : (
              <button onClick={() => navigate("/home")} className="text-victory-muted text-sm mt-3 min-h-[44px]" data-testid="paywall-not-now">
                {tx("ui.paywallPage.notNowStartFree", "Not now, start free")}
              </button>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col animate-fade-in">
            <h1 className="text-2xl font-heading font-extrabold text-victory-text mt-2 mb-6">
              {t("paywall.concernsHeadline")}
            </h1>

            <div className="space-y-3 mb-8">
              {concerns.map(({ q, a }) => (
                <div key={q} className="victory-card p-4">
                  <p className="text-victory-text font-semibold text-sm mb-1">{q}</p>
                  <p className="text-victory-muted text-sm leading-relaxed">{a}</p>
                </div>
              ))}
            </div>

            <button onClick={() => setStep(3)} className="victory-btn-primary" data-testid="paywall-next-2">
              {t("paywall.next")}
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col animate-fade-in">
            <h1 className="text-2xl font-heading font-extrabold text-victory-text mt-2 mb-6">
              {founder ? tx("ui.paywallPage.startYourDayFree", "Start your {{trialDays}}-day free trial", { trialDays }) : t("paywall.paymentHeadline")}
            </h1>

            {founder && (
              <div className="victory-card p-3 mb-4 border-victory-border bg-victory-card-highlight" data-testid="founder-offer">
                <p className="text-victory-lime text-sm font-semibold">
                  {tx("ui.paywallPage.foundingMember", "Founding member:")} {founder.percent_off}{tx("ui.paywallPage.offPro", "% off Pro")}{founder.lifetime ? tx("ui.paywallPage.lockedInForLife", ", locked in for life") : ""}
                </p>
                {founder.lifetime && (
                  <p className="text-victory-muted text-xs mt-0.5">{tx("ui.paywallPage.yoursForAsLong", "Yours for as long as you stay subscribed. If you cancel, it's gone for good.")}</p>
                )}
              </div>
            )}

            {native ? (
              <StorePlanList plans={plans} selected={selectedPlan} onSelect={choosePlan} />
            ) : (
            <>
            <div className="space-y-3 mb-5">
              <button
                onClick={() => choosePlan("annual")}
                className={`w-full p-4 rounded-lg border text-left relative transition-all ${
                  selectedPlan === "annual" ? "bg-victory-card-highlight border-victory-lime" : "bg-victory-card border-victory-border"
                }`}
                data-testid="plan-annual"
              >
                <div className="absolute -top-2 right-4 bg-victory-lime text-victory-bg text-xs font-semibold px-2 py-0.5 rounded">
                  {t("paywall.plans.bestValue")}
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-victory-text flex items-center gap-2">
                      {selectedPlan === "annual" && <Check className="w-4 h-4 text-victory-lime" />}
                      {t("paywall.plans.annual")}
                    </h3>
                    <p className="text-victory-muted text-sm">{t("paywall.plans.annualSavings")}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-heading font-bold text-victory-text">
                      {founder && <span className="text-victory-muted text-sm font-normal line-through mr-1.5">{money(regularPrice("annual", 59.99), currency)}</span>}
                      {money(planPrice("annual", 59.99), currency)}
                    </p>
                    <p className="text-victory-lime text-xs font-semibold">{perMonth(planPrice("annual", 59.99))}</p>
                  </div>
                </div>
              </button>

              <button
                onClick={() => choosePlan("monthly")}
                className={`w-full p-4 rounded-lg border text-left transition-all ${
                  selectedPlan === "monthly" ? "bg-victory-card-highlight border-victory-lime" : "bg-victory-card border-victory-border"
                }`}
                data-testid="plan-monthly"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-victory-text flex items-center gap-2">
                      {selectedPlan === "monthly" && <Check className="w-4 h-4 text-victory-lime" />}
                      {t("paywall.plans.monthly")}
                    </h3>
                    <p className="text-victory-muted text-sm">{t("paywall.plans.monthlyFlexible")}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-heading font-bold text-victory-text">
                      {founder && <span className="text-victory-muted text-sm font-normal line-through mr-1.5">{money(regularPrice("monthly", 7.99), currency)}</span>}
                      {money(planPrice("monthly", 7.99), currency)}
                    </p>
                    <p className="text-victory-muted text-xs">{tx("ui.paywallPage.billedMonthly", "billed monthly")}</p>
                  </div>
                </div>
              </button>
            </div>
            </>
            )}

            <div className="space-y-2 mb-5">
              {proAdds.map((text) => (
                <div key={text} className="flex items-center gap-3">
                  <Zap className="w-4 h-4 text-victory-lime flex-shrink-0" />
                  <span className="text-victory-text text-sm">{text}</span>
                </div>
              ))}
            </div>

            <p className="text-victory-muted text-xs mb-4 leading-relaxed">
              {native
                ? (trialDays
                  ? tx("ui.paywallPage.daysFreeThenYour", "{{trialDays}} days free, then your plan renews automatically. Cancel anytime before then and you pay nothing.", { trialDays })
                  : tx("ui.paywallPage.renewsUntilCancelled", "Your plan renews automatically. Cancel anytime in Settings."))
                  + " " + tx("ui.paywallPage.appleCharges", "Payment is charged to your Apple ID and renews unless cancelled at least 24 hours before the period ends.")
                : founder
                ? tx("ui.paywallPage.daysFreeThenYour", "{{trialDays}} days free, then your plan renews automatically. Cancel anytime before then and you pay nothing.", { trialDays })
                : t("paywall.paymentReassure")}
            </p>

            <button
              onClick={handleStartTrial}
              disabled={loading || (native && !chosen)}
              className="victory-btn-primary flex items-center justify-center gap-2"
              data-testid="start-trial-btn"
            >
              {loading ? (
                <span className="w-5 h-5 border-2 border-victory-bg border-t-transparent rounded-full animate-spin" />
              ) : (
                native
                  ? (trialDays ? tx("ui.paywallPage.startDayFreeTrial", "Start {{trialDays}}-day free trial", { trialDays }) : tx("ui.paywallPage.subscribe", "Subscribe"))
                  : founder ? tx("ui.paywallPage.startDayFreeTrial", "Start {{trialDays}}-day free trial", { trialDays }) : t("paywall.cta")
              )}
            </button>

            <button
              onClick={handleRestore}
              disabled={restoring}
              className="w-full touch-target flex items-center justify-center text-victory-muted text-sm mt-3 disabled:opacity-50"
            >
              {restoring ? t("paywall.restoring") : t("paywall.restore")}
            </button>

            {!HARD_PAYWALL && (
              <button
                onClick={() => navigate("/home")}
                className="w-full touch-target flex items-center justify-center text-victory-muted text-sm mt-1 hover:text-victory-text"
                data-testid="continue-free-btn"
              >
                {t("paywall.freePlan.cta")}
              </button>
            )}

            <p className="text-victory-muted text-[11px] text-center mt-4">
              <button onClick={() => navigate("/terms")} className="underline">{t("profile.termsOfService")}</button>
              {" · "}
              <button onClick={() => navigate("/privacy")} className="underline">{t("profile.privacyPolicy")}</button>
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
