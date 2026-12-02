import { Activity, Headphones } from "lucide-react";
import { roundPraise } from "@/lib/identity";
import { tx } from "@/i18n/tx";

// During the round: only camera status, plus guard and head movement outside Creator Mode.
// Punch counts are never shown (they only steer the combo calls, silently).
export function LiveCoachOverlay({ status, stats, airpods, minimal = false }) {
  if (status === "loading") {
    return <span className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-2 py-1 rounded-full">{tx("ui.liveCoachPanel.liveCoachWarmingUp", "Live Coach warming up…")}</span>;
  }
  if (status === "error") {
    return <span className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-2 py-1 rounded-full">{tx("ui.liveCoachPanel.liveCoachUnavailableOn", "Live Coach unavailable on this device")}</span>;
  }
  if (status !== "ready") return null;
  if (stats && !stats.inFrame) {
    return <span className={`absolute ${minimal ? "top-11" : "bottom-2"} left-2 bg-black/70 text-victory-orange text-xs font-bold px-2 py-1 rounded-full`}>{tx("ui.liveCoachPanel.stepBackSoYour", "Step back so your shoulders and hands are in frame")}</span>;
  }
  if (minimal) return null;
  return (
    <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/80 to-transparent flex items-end justify-end gap-2" data-testid="live-coach-overlay">
      <div className="text-right text-[10px] text-white/80 leading-tight">
        <p>{tx("ui.liveCoachPanel.guard", "Guard")} <span className="font-mono text-white">{stats?.guardPct ?? "–"}{stats?.guardPct != null ? "%" : ""}</span></p>
        <p className="flex items-center justify-end gap-0.5">
          {airpods && <Headphones className="w-3 h-3 text-victory-teal" />}{tx("ui.liveCoachPanel.head", "Head")} <span className="font-mono text-white">{stats?.headMoves ?? 0}</span>
        </p>
      </div>
    </div>
  );
}

// Between rounds: what the last round looked like.
export function LiveRoundSummary({ round }) {
  if (!round) return null;
  const praise = roundPraise(round);
  return (
    <div className="victory-card p-3 mb-3 space-y-2" data-testid="live-round-summary">
    {praise && <p className="text-victory-lime text-sm font-semibold">{praise}</p>}
    <div className="flex items-center gap-3">
      <Activity className="w-5 h-5 text-victory-lime flex-shrink-0" />
      <div className="flex-1 grid grid-cols-2 gap-2 text-center">
        <Stat label={tx("ui.liveCoachPanel.guard2", "guard")} value={round.guardPct != null ? `${round.guardPct}%` : "–"} />
        <Stat label={tx("ui.liveCoachPanel.headMoves", "head moves")} value={round.headMoves} />
      </div>
    </div>
    </div>
  );
}

const Stat = ({ label, value }) => (
  <div>
    <p className="font-mono font-bold text-victory-text">{value}</p>
    <p className="text-victory-muted text-[10px]">{label}</p>
  </div>
);
