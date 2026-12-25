import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { tx } from "@/i18n/tx";
import { getScoringProgress, subscribeScoringProgress } from "@/lib/scoringProgress";

// Doherty threshold: while the score is on its way, say exactly what's happening (sending, then
// watching) with a moving bar, so a wait never looks like a freeze. If it can't be scored, say
// why in plain words and offer a retry where one can help. Never a silent wait.
const FAILURES = {
  get not_recorded() { return { line: tx("ui.results.fail.notRecorded", "This round wasn't recorded, so there's no AI score. Check video is on and allow the camera."), retry: false }; },
  get send_failed() { return { line: tx("ui.results.fail.sendFailed", "Your round couldn't be sent: the signal dropped. It's saved on your phone."), retry: false }; },
  get not_visible() { return { line: tx("ui.results.fail.notVisible", "Your coach couldn't see you clearly enough to score. Stand 1.5 to 2 m from the phone with your whole upper body in shot."), retry: true }; },
  get timeout() { return { line: tx("ui.results.fail.timeout", "Scoring is taking too long."), retry: true }; },
  get service() { return { line: tx("ui.results.fail.service", "The scoring service is busy right now."), retry: true }; },
  get billing() { return { line: tx("ui.results.fail.billing", "Scoring is paused right now. We've been told and we're fixing it, so try again a bit later."), retry: true }; },
  get paused() { return FAILURES.billing; },
  get expired() { return { line: tx("ui.results.fail.expired", "This round's video was only kept for 3 days, so it can't be scored now. Film a new round and your coach will score it."), retry: false }; },
};

export function ScoreComing({ sessionId, state = "pending", reason, onRetry, retrying = false }) {
  const [progress, setProgress] = useState(getScoringProgress);
  useEffect(() => subscribeScoringProgress(setProgress), []);

  if (state === "failed") {
    const f = FAILURES[reason] || FAILURES.service;
    return (
      <section className="victory-card p-4 space-y-3 border-victory-border" data-testid="score-failed" role="alert">
        <p className="text-victory-text font-heading font-bold text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-victory-orange" /> {tx("ui.results.fail.title", "We couldn't score this round")}
        </p>
        <p className="text-victory-muted text-sm">{f.line}</p>
        {f.retry && onRetry && (
          <button type="button" onClick={onRetry} disabled={retrying} data-testid="score-retry"
            className="victory-btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-60">
            <RefreshCw className={`w-4 h-4 ${retrying ? "animate-spin" : ""}`} /> {tx("ui.results.fail.retry", "Try again")}
          </button>
        )}
      </section>
    );
  }

  const mine = progress.sessionId === sessionId ? progress : { stage: "watching", percent: 100 };
  const sending = mine.stage === "sending";
  const percent = sending ? Math.max(4, mine.percent || 0) : 100;
  return (
    <section className="victory-card p-4 space-y-2" data-testid="score-coming" aria-live="polite">
      <p className="text-victory-text font-heading font-bold text-sm">
        <span className="text-shimmer">{sending
          ? tx("ui.results.sending", "Sending your round… {{percent}}%", { percent: mine.percent || 0 })
          : tx("ui.results.watching", "Your coach is watching your round…")}</span>
      </p>
      <div className="h-1.5 rounded-full bg-victory-border overflow-hidden">
        <div className={`bar-fill h-full bg-victory-accent rounded-full ${sending ? "" : "animate-pulse"}`}
          style={{ "--pct": percent }} />
      </div>
      <p className="text-victory-muted text-xs">{tx("ui.results.scoreDropsIn", "Your score drops in here by itself.")}</p>
    </section>
  );
}
