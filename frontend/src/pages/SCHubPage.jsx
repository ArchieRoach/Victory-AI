import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Flame, Zap, Dumbbell, Repeat, Plus, RotateCw, BookOpen, PlayCircle } from "lucide-react";
import { API, useAuth } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { CoachHeader, CoachOption } from "@/components/CoachHeader";
import { COACH_FOR_TYPE } from "@/lib/coaches";
import { buildTimeline, clock, describe, totalSeconds } from "@/lib/workoutTimer";
import { tx } from "@/i18n/tx";
import { PartnerBuddy } from "@/components/PartnerBuddy";
import { useTutorialCount } from "@/lib/tutorials";

// The S&C Coach: live circuits, HIIT and Tabata. Each session runs on the workout timer, which
// calls every move and rest out loud in the coach's voice (lib/workoutTimer.js spokenLine).
const ICONS = { hiit: Zap, circuit: Repeat, strength: Dumbbell, skipping: Flame };

export default function SCHubPage() {
  const navigate = useNavigate();
  const videos = useTutorialCount({ kind: "exercise" });
  const { user } = useAuth();
  const [presets, setPresets] = useState(null);

  useEffect(() => {
    axios.get(`${API}/workouts/presets`)
      .then((r) => setPresets((r.data.presets || []).filter((p) => COACH_FOR_TYPE[p.type] === "sc")))
      .catch(() => setPresets([]));
  }, []);

  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="sc-hub">
      <CoachHeader id="sc" name={user?.team?.sc?.name} avatarUrl={user?.team?.sc?.avatar_url} />
      <main className="px-4 space-y-3 max-w-md mx-auto">
        <section className="victory-card p-4 space-y-3 border-victory-border" data-testid="sc-rotational">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl border flex items-center justify-center flex-shrink-0 bg-victory-card-highlight border-victory-border">
              <RotateCw className="w-5 h-5 text-victory-teal" />
            </div>
            <div className="min-w-0">
              <p className="text-victory-text font-heading font-bold text-lg leading-tight">{tx("ui.scHub.rotational", "Rotational strength")}</p>
              <p className="text-victory-muted text-xs leading-snug">{tx("ui.scHub.rotationalLine", "The turn behind every hook and cross. A 4-move circuit built for your kit and level.")}</p>
            </div>
          </div>
          <button type="button" onClick={() => navigate("/sc/rotational")} data-testid="sc-rotational-generate"
            className="victory-btn-primary w-full flex items-center justify-center gap-2">
            <Zap className="w-5 h-5" /> {tx("ui.scHub.generate", "Generate my rotational program")}
          </button>
        </section>
        <p className="section-label">{tx("ui.scHub.sessions", "Live sessions")}</p>
        {presets === null && <div className="skeleton-shimmer h-40 rounded-lg" />}
        {(presets || []).map((p) => (
          <CoachOption key={p.id} icon={ICONS[p.type] || Zap} tone="teal" testId={`sc-${p.id}`}
            onClick={() => navigate("/timer", { state: { start: p.id } })}
            title={p.name}
            line={`${describe(p)} · ${clock(totalSeconds(buildTimeline(p)))}`} />
        ))}
        <CoachOption icon={BookOpen} tone="teal" testId="sc-library" onClick={() => navigate("/sc/exercises")}
          title={tx("ui.scHub.library", "Exercise library")}
          line={tx("ui.scHub.libraryLine", "Every move, with how to do it and where it came from.")} />
        {(videos.count > 0 || videos.canEdit) && <CoachOption icon={PlayCircle} tone="teal" testId="sc-tutorials" onClick={() => navigate("/tutorials?kind=exercise")}
          title={tx("ui.scHub.tutorials", "How-to videos")}
          line={tx("ui.scHub.tutorialsLine", "Watch each move done properly before you start.")} />}
        <CoachOption icon={Plus} testId="sc-build" onClick={() => navigate("/timer")}
          title={tx("ui.scHub.build", "Build your own")}
          line={tx("ui.scHub.buildLine", "Pick your moves, work and rest times. Your coach calls them live.")} />
        {/* Chat with this coach, at the bottom of their page. */}
        <PartnerBuddy coach="sc" />
      </main>
      <BottomNav />
    </div>
  );
}
