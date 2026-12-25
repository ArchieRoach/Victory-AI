import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Zap, Lock } from "lucide-react";
import { API, useAuth } from "@/App";
import { tx } from "@/i18n/tx";
import { LIVE_STREAMING } from "@/lib/features";

const FREE_FEATURES = [
  "Round timer",
  "Live streaming",
  "Community feed",
  "Leaderboard",
  "Fighter profile",
];

const MONTHLY_LIMIT = 10_000;

function UsageBanner({ usage, onUpgrade }) {
  const pct = Math.round(((MONTHLY_LIMIT - usage.tokens_remaining) / MONTHLY_LIMIT) * 100);
  const low = usage.tokens_remaining < 2_000;

  return (
    <div className={`px-4 py-2 border-b flex items-center justify-between gap-3 ${low ? "bg-victory-danger/10 border-victory-danger/30" : "bg-victory-card/60 border-victory-border"}`}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-victory-muted">
            {low ? "⚡ " : ""}{usage.tokens_remaining.toLocaleString()} {tx("ui.subscriptionGate.aiCreditsLeftThis", "AI credits left this month")}
          </span>
          <span className="text-xs text-victory-muted">{pct}{tx("ui.subscriptionGate.used", "% used")}</span>
        </div>
        <div className="h-1 bg-victory-border rounded-full overflow-hidden">
          <div
            className={`bar-fill h-full rounded-full ${low ? "bg-victory-danger" : "bg-victory-accent"}`}
            style={{ "--pct": pct }}
          />
        </div>
      </div>
      <button
        onClick={onUpgrade}
        className="text-xs text-victory-accent font-semibold whitespace-nowrap border border-victory-border rounded-lg px-3 touch-target flex items-center justify-center hover:bg-victory-card-highlight transition-colors"
      >
        {tx("ui.subscriptionGate.goPro", "Go Pro")}
      </button>
    </div>
  );
}

function QuotaExceededScreen({ feature }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-victory-bg flex flex-col items-center justify-center p-6 text-center">
      <div className="w-20 h-20 rounded-full bg-victory-danger/10 border border-victory-danger/30 flex items-center justify-center mb-6">
        <Zap className="w-9 h-9 text-victory-danger" />
      </div>
      <h2 className="font-heading font-extrabold text-2xl text-victory-text mb-2">
        {tx("ui.subscriptionGate.monthlyLimitReached", "Monthly limit reached")}
      </h2>
      <p className="text-victory-muted text-sm mb-2 max-w-xs leading-relaxed">
        {tx("ui.subscriptionGate.youVeUsedYour", "You've used your 10,000 free AI credits for this month.")}
      </p>
        <p className="text-victory-muted text-xs mb-8 max-w-xs">
          {tx("ui.subscriptionGate.resetsOnThe1st", "Resets on the 1st. Upgrade to Pro for unlimited")}{" "}
          <span className="text-victory-accent">{feature}</span> {tx("ui.subscriptionGate.withNoMonthlyCap", "with no monthly cap.")}
        </p>
        <button
          onClick={() => navigate("/paywall")}
          className="victory-btn-primary w-full max-w-xs flex items-center justify-center gap-2 mb-3"
        >
          <Zap className="w-4 h-4" />
          {tx("ui.subscriptionGate.upgradeToPro", "Upgrade to Pro")}
        </button>
      <button
        onClick={() => navigate(-1)}
        className="text-victory-muted text-sm touch-target flex items-center justify-center"
      >
        {tx("ui.subscriptionGate.goBack", "Go back")}
      </button>
    </div>
  );
}

function NoSubscriptionScreen({ feature }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-victory-bg flex flex-col items-center justify-center p-6 text-center">
      <div className="w-20 h-20 rounded-full bg-victory-card-highlight flex items-center justify-center mb-6">
        <Lock className="w-9 h-9 text-victory-accent" />
      </div>
      <h2 className="font-heading font-extrabold text-2xl text-victory-text mb-2">
        {tx("ui.subscriptionGate.proFeature", "Pro Feature")}
      </h2>
      <p className="text-victory-muted text-sm mb-6 max-w-xs leading-relaxed">
        <span className="text-victory-accent font-semibold">{feature}</span> {tx("ui.subscriptionGate.usesAiCreditsFree", "uses AI credits. Free users get 10,000 credits per month — enough for ~5 full training analyses.")}
      </p>
      <div className="bg-victory-card rounded-xl p-4 mb-6 w-full max-w-xs text-left space-y-2">
        <p className="text-victory-muted text-xs font-semibold mb-3">
          {tx("ui.subscriptionGate.alwaysFree", "Always free")}
        </p>
        {FREE_FEATURES.filter((f) => LIVE_STREAMING || f !== "Live streaming").map((f) => (
          <div key={f} className="flex items-center gap-2 text-sm text-victory-text">
            <span className="w-1.5 h-1.5 rounded-full bg-victory-accent flex-shrink-0" />
            {f}
          </div>
        ))}
      </div>
      <button
        onClick={() => navigate("/paywall")}
        className="victory-btn-primary w-full max-w-xs flex items-center justify-center gap-2"
      >
        <Zap className="w-4 h-4" />
        {tx("ui.subscriptionGate.unlockPro", "Unlock Pro")}
      </button>
      <button onClick={() => navigate(-1)} className="text-victory-muted text-sm mt-4 touch-target flex items-center justify-center">
        {tx("ui.subscriptionGate.goBack", "Go back")}
      </button>
    </div>
  );
}

export default function SubscriptionGate({ children, feature = "AI coaching" }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(true);

  useEffect(() => {
    if (!user || user.has_subscription) {
      setUsageLoading(false);
      return;
    }
    axios
      .get(`${API}/usage`)
      .then((r) => setUsage(r.data))
      .catch(() => setUsage(null))
      .finally(() => setUsageLoading(false));
  }, [user]);

  if (loading || usageLoading) {
    return (
      <div className="min-h-screen bg-victory-bg flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-victory-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Pro user — full access, no gate
  if (user?.has_subscription) return children;

  // Usage fetch failed — fail open (don't block the user)
  if (!usage) return children;

  // Free user, quota exhausted
  if (usage.tokens_remaining <= 0) {
    return <QuotaExceededScreen feature={feature} />;
  }

  // Free user with credits remaining — show page + usage banner
  return (
    <div className="flex flex-col min-h-screen">
      <UsageBanner usage={usage} onUpgrade={() => navigate("/paywall")} />
      <div className="flex-1">{children}</div>
    </div>
  );
}
