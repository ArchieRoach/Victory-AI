import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "@/App";
import { BadgeCheck } from "lucide-react";
import { analytics } from "@/lib/analytics";
import { savePendingCopy } from "@/lib/pendingInvite";
import { tx } from "@/i18n/tx";

// Goal: a pro's post turns watchers into fighters (reach, and permission to show off).
// Psychology: modelling: people copy those they admire, and one named, doable thing
//   ("Copy my workout") beats a page of features (Hick's law).
// Design: public page, the pro's real card and real numbers, one button. Signed out, the
//   workout waits through sign-up and opens once onboarding is done.
export default function CopyWorkoutPage() {
  const { workoutId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user, loading } = useAuth();
  const [w, setW] = useState(undefined);

  useEffect(() => {
    axios.get(`${API}/workouts/${encodeURIComponent(workoutId)}`)
      .then((r) => setW(r.data))
      .catch(() => setW(null));
  }, [workoutId]);

  const copy = () => {
    analytics.capture("workout_copy_tapped", { signed_in: isAuthenticated });
    if (!isAuthenticated || !user?.onboarding_completed) {
      savePendingCopy(w.workout_id);
      navigate(isAuthenticated ? "/onboarding" : "/login");
      return;
    }
    navigate(`/train?copy=${w.workout_id}`);
  };

  const f = w?.fighter;
  const name = f?.ring_name || f?.alias;
  return (
    <div className="min-h-screen bg-victory-bg flex flex-col items-center justify-center p-6" data-testid="copy-workout-page">
      <div className="w-full max-w-md text-center animate-fade-in">
        {w === undefined && <div className="skeleton-shimmer h-72 rounded-lg" />}

        {w === null && (
          <div className="victory-card p-6 space-y-3">
            <p className="text-victory-text font-heading font-bold text-lg">{tx("ui.copyWorkout.gone", "This workout isn’t here any more")}</p>
            <button onClick={() => navigate("/")} className="victory-btn-secondary w-full">{tx("ui.joinSquadPage.openVictoryAi", "Open Victory AI")}</button>
          </div>
        )}

        {w && (
          <div className="victory-card p-6 space-y-6">
            {f.picture ? (
              <img src={f.picture} alt="" className="w-28 h-28 rounded-full object-cover mx-auto border-2 border-victory-accent" />
            ) : (
              <div className="w-28 h-28 rounded-full bg-victory-card-highlight mx-auto flex items-center justify-center font-heading font-extrabold text-4xl text-victory-accent">{name?.charAt(0)}</div>
            )}
            <div className="space-y-1">
              <h1 className="font-heading font-extrabold text-2xl text-victory-text text-balance">{name}</h1>
              {f.alias && f.alias !== name && <p className="text-victory-muted text-sm">“{f.alias}”</p>}
              <p className="text-victory-muted text-sm flex items-center justify-center gap-2">
                <BadgeCheck className="w-4 h-4 text-victory-accent" />
                {[f.division, f.record].filter(Boolean).join(" · ") || tx("ui.copyWorkout.verified", "Verified pro")}
              </p>
              {f.titles?.[0] && <p className="text-victory-text text-sm">{f.titles[0]}</p>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                [w.rounds, tx("ui.copyWorkout.rounds", "rounds")],
                [Math.round(w.round_duration / 6) / 10, tx("ui.copyWorkout.minEach", "min each")],
                [w.combos, tx("ui.copyWorkout.combos", "combos")],
              ].map(([n, label]) => (
                <div key={label} className="rounded-xl bg-victory-card-highlight py-3">
                  <p className="font-mono font-bold text-xl text-victory-text">{n}</p>
                  <p className="text-victory-muted text-xs">{label}</p>
                </div>
              ))}
            </div>
            <p className="text-victory-muted text-sm">{tx("ui.copyWorkout.line", "The exact combos {{name}} threw, called out at the same moments. Can you keep up?", { name })}</p>
            <button onClick={copy} disabled={loading} className="victory-btn-primary w-full disabled:opacity-50" data-testid="copy-workout-btn">
              {tx("ui.copyWorkout.button", "Copy my workout")}
            </button>
            {w.copies > 0 && (
              <p className="text-victory-muted text-xs">{tx("ui.copyWorkout.copies", "Copied {{count}} times", { count: w.copies })}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
