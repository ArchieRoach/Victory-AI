import { useState } from "react";
import axios from "axios";
import { Gift, Zap, Info } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";

// Corner Surprises: a box you open after training. Not knowing what's inside is the fun
// (Core Drive 7). Earned only, never bought; the odds are one tap away.
export function CornerSurprise({ surprise }) {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  // Mask reveal: the prize opens as a circle from the spot you tapped (enter from the trigger).
  const [odds, setOdds] = useState(null);
  if (!surprise) return null;

  const showOdds = () => {
    if (odds) { setOdds(null); return; }
    axios.get(`${API}/surprises`).then((r) => setOdds(r.data)).catch(() => {});
  };

  return (
    <section className="victory-card p-4 space-y-3 border-victory-border" data-testid="corner-surprise">
      <div className="flex items-center justify-between">
        <p className="section-label flex items-center gap-1.5"><Gift className="w-3 h-3" /> {tx("ui.cornerSurprise.cornerSurprise", "Corner surprise")}</p>
        <button aria-label={tx("ui.cornerSurprise.seeTheOdds", "See the odds")} className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-victory-muted" onClick={showOdds}>
          <Info className="w-4 h-4" />
        </button>
      </div>
      {!open ? (
        <button onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            if (e.clientX) setOrigin(`${e.clientX - r.left}px ${e.clientY - r.top}px`);
            setOpen(true);
          }} className="w-full victory-card-highlight rounded-xl p-6 flex flex-col items-center gap-2 active:scale-[0.98] transition-transform">
          <Gift className="w-10 h-10 text-victory-orange" />
          <span className="text-victory-text font-heading font-bold">{tx("ui.cornerSurprise.yourCornerLeftYou", "Your corner left you something. Tap to open.")}</span>
        </button>
      ) : (
        <div className="rounded-xl bg-victory-card-highlight p-4 space-y-1 mask-reveal" style={{ "--reveal-at": origin }}>
          <p className="text-victory-text font-heading font-extrabold flex items-center gap-1.5"><Zap className="w-4 h-4 text-victory-orange" /> {surprise.title}</p>
          <p className="text-victory-text text-sm">{surprise.body}</p>
          {surprise.search && (
            <a className="text-[12px] text-victory-lime font-semibold inline-flex min-h-[44px] items-center" target="_blank" rel="noreferrer"
              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(surprise.search)}`}>{tx("ui.cornerSurprise.watchHowTheyDid", "Watch how they did it")}</a>
          )}
        </div>
      )}
      {odds && (
        <div className="text-[11px] text-victory-muted space-y-0.5">
          {odds.odds.map((o) => <p key={o.kind}>{o.label}: <span className="font-mono text-victory-text">{o.pct}%</span></p>)}
          <p>{tx("ui.cornerSurprise.upTo", "Up to")} {odds.daily_cap} {tx("ui.cornerSurprise.surprisesADaySurprises", "surprises a day. Surprises are earned by training, never sold.")}</p>
        </div>
      )}
    </section>
  );
}
