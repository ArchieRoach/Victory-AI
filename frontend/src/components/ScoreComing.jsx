import { useEffect, useState } from "react";
import { tx } from "@/i18n/tx";
import { getScoringProgress, subscribeScoringProgress } from "@/lib/scoringProgress";

// Doherty threshold: while the score is on its way, say exactly what's happening (sending, then
// watching) with a moving bar, so a wait never looks like a freeze.
export function ScoreComing({ sessionId }) {
  const [progress, setProgress] = useState(getScoringProgress);
  useEffect(() => subscribeScoringProgress(setProgress), []);
  const mine = progress.sessionId === sessionId ? progress : { stage: "watching", percent: 100 };
  const sending = mine.stage === "sending";
  const percent = sending ? Math.max(4, mine.percent || 0) : 100;
  return (
    <section className="victory-card p-4 space-y-2" data-testid="score-coming" aria-live="polite">
      <div className="flex items-center justify-between">
        <p className="text-victory-text font-heading font-bold text-sm">
          {sending
            ? tx("ui.results.sending", "Sending your round… {{percent}}%", { percent: mine.percent || 0 })
            : tx("ui.results.watching", "Your coach is watching your round…")}
        </p>
      </div>
      <div className="h-1.5 rounded-full bg-victory-border overflow-hidden">
        <div className={`h-full bg-victory-lime rounded-full transition-[width] duration-300 ${sending ? "" : "animate-pulse"}`}
          style={{ width: `${percent}%` }} />
      </div>
      <p className="text-victory-muted text-xs">{tx("ui.results.scoreDropsIn", "Your score drops in here by itself.")}</p>
    </section>
  );
}
