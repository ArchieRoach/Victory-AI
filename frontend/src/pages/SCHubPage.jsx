import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Flame, Zap, Dumbbell, Repeat, Plus } from "lucide-react";
import { API } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { CoachHeader, CoachOption } from "@/components/CoachHeader";
import { COACH_FOR_TYPE } from "@/lib/coaches";
import { buildTimeline, clock, describe, totalSeconds } from "@/lib/workoutTimer";
import { tx } from "@/i18n/tx";

// The S&C Coach: live circuits, HIIT and Tabata. Each session runs on the workout timer, which
// calls every move and rest out loud in the coach's voice (lib/workoutTimer.js spokenLine).
const ICONS = { hiit: Zap, circuit: Repeat, strength: Dumbbell, skipping: Flame };

export default function SCHubPage() {
  const navigate = useNavigate();
  const [presets, setPresets] = useState(null);

  useEffect(() => {
    axios.get(`${API}/workouts/presets`)
      .then((r) => setPresets((r.data.presets || []).filter((p) => COACH_FOR_TYPE[p.type] === "sc")))
      .catch(() => setPresets([]));
  }, []);

  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="sc-hub">
      <CoachHeader id="sc" />
      <main className="px-4 space-y-3 max-w-md mx-auto">
        <p className="section-label">{tx("ui.scHub.sessions", "Live sessions")}</p>
        {presets === null && <div className="skeleton-shimmer h-40 rounded-lg" />}
        {(presets || []).map((p) => (
          <CoachOption key={p.id} icon={ICONS[p.type] || Zap} tone="teal" testId={`sc-${p.id}`}
            onClick={() => navigate("/timer", { state: { start: p.id } })}
            title={p.name}
            line={`${describe(p)} · ${clock(totalSeconds(buildTimeline(p)))}`} />
        ))}
        <CoachOption icon={Plus} testId="sc-build" onClick={() => navigate("/timer")}
          title={tx("ui.scHub.build", "Build your own")}
          line={tx("ui.scHub.buildLine", "Pick your moves, work and rest times. Your coach calls them live.")} />
      </main>
      <BottomNav />
    </div>
  );
}
