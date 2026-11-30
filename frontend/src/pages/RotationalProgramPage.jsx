import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { ArrowLeft, Sparkles, Play, Shuffle, Repeat, Info, ChevronRight, BookOpen } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";
import { analytics } from "@/lib/analytics";
import { clock } from "@/lib/workoutTimer";
import { ExerciseSheet } from "@/components/ExerciseSheet";
import { categoryLabel, equipmentLabel, levelLabel, noteLine, programSeconds, sourceLabel } from "@/lib/exerciseLabels";

// Goal: a rotational strength session that fits the fighter's kit and level, fresh each time.
// Psychology: a ready plan removes "what do I do today?" (make it easy); novelty on every shuffle;
//   an honest note when the plan compromises keeps trust.
// Design: pick kit, level and length once (remembered on this phone), tap Generate, then Start runs
//   it on the workout timer. Rules live in backend/exercises.py.
const KIT = ["dumbbell", "kettlebell", "plate", "medicine_ball", "band", "barbell", "pullup_bar"];
const LEVELS = ["beginner", "intermediate", "advanced"];
const STORE = "victory_rotational_prefs";

function loadPrefs() {
  try { return { equipment: [], level: "beginner", rounds: 4, ...JSON.parse(localStorage.getItem(STORE) || "{}") }; }
  catch { return { equipment: [], level: "beginner", rounds: 4 }; }
}

export default function RotationalProgramPage() {
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState(loadPrefs);
  const [program, setProgram] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);

  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch {} }, [prefs]);

  const generate = async (fresh = false) => {
    setBusy(true);
    try {
      const avoid = fresh && program ? program.exercises.map((e) => e.id) : [];
      const { data } = await axios.post(`${API}/sc/rotational-program`, { ...prefs, avoid });
      setProgram(data);
      analytics.capture("rotational_program_generated", { level: prefs.level, kit: prefs.equipment.length, rounds: prefs.rounds, again: fresh, notes: data.notes.length });
    } catch {
      toast.error(tx("ui.rotational.failed", "Couldn't build a program. Try again."));
    } finally { setBusy(false); }
  };

  const toggleKit = (k) => setPrefs((p) => ({ ...p, equipment: p.equipment.includes(k) ? p.equipment.filter((x) => x !== k) : [...p.equipment, k] }));

  return (
    <div className="min-h-screen bg-victory-bg pb-28" data-testid="rotational-page">
      <header className="p-4 flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label={tx("ui.rotational.back", "Go back")}
          className="w-11 h-11 rounded-full flex items-center justify-center text-victory-text active:scale-90 motion-safe:transition-transform">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-heading font-extrabold text-victory-text leading-tight">{tx("ui.rotational.title", "Rotational strength")}</h1>
          <p className="text-victory-muted text-xs">{tx("ui.rotational.line", "Your S&C Coach builds a 4-move circuit for your kit and level.")}</p>
        </div>
      </header>

      <main className="px-4 max-w-md mx-auto space-y-4">
        <section className="space-y-2">
          <p className="section-label">{tx("ui.rotational.kit", "What have you got?")}</p>
          <div className="flex gap-2 flex-wrap" data-testid="rotational-kit">
            <span className="px-3 min-h-[40px] inline-flex items-center rounded-full border border-victory-lime bg-victory-lime/10 text-victory-lime text-sm font-semibold">{equipmentLabel("bodyweight")}</span>
            {KIT.map((k) => (
              <button key={k} type="button" onClick={() => toggleKit(k)} aria-pressed={prefs.equipment.includes(k)}
                className={`px-3 min-h-[40px] rounded-full border text-sm font-semibold active:scale-95 motion-safe:transition-transform ${
                  prefs.equipment.includes(k) ? "border-victory-lime bg-victory-lime/10 text-victory-lime" : "border-victory-border text-victory-muted"}`}>
                {equipmentLabel(k)}
              </button>
            ))}
          </div>
        </section>
        <section className="space-y-2">
          <p className="section-label">{tx("ui.rotational.level", "Your level")}</p>
          <div className="flex p-1 rounded-full bg-victory-card border border-victory-border">
            {LEVELS.map((l) => (
              <button key={l} type="button" onClick={() => setPrefs((p) => ({ ...p, level: l }))} aria-pressed={prefs.level === l}
                className={`flex-1 min-h-[40px] rounded-full text-sm font-bold ${prefs.level === l ? "bg-victory-lime text-victory-bg" : "text-victory-muted"}`}>{levelLabel(l)}</button>
            ))}
          </div>
        </section>
        <section className="space-y-2">
          <p className="section-label">{tx("ui.rotational.length", "Session length")}</p>
          <div className="flex gap-2">
            {[3, 4, 5].map((r) => (
              <button key={r} type="button" onClick={() => setPrefs((p) => ({ ...p, rounds: r }))} aria-pressed={prefs.rounds === r}
                className={`flex-1 min-h-[52px] rounded-2xl border text-sm font-semibold ${prefs.rounds === r ? "border-victory-lime bg-victory-lime/10 text-victory-lime" : "border-victory-border text-victory-muted"}`}>
                {tx("ui.rotational.rounds", "{{n}} rounds", { n: r })}<br /><span className="font-mono text-xs">{clock(programSeconds(r))}</span>
              </button>
            ))}
          </div>
        </section>

        <button type="button" onClick={() => generate(!!program)} disabled={busy} data-testid="rotational-generate"
          className="victory-btn-primary w-full flex items-center justify-center gap-2">
          {program ? <Shuffle className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
          {program ? tx("ui.rotational.again", "Generate a new one") : tx("ui.rotational.generate", "Generate my rotational program")}
        </button>

        {program && (
          <section className="space-y-3" data-testid="rotational-result">
            <p className="text-victory-muted text-sm">
              {tx("ui.rotational.summary", "{{moves}} moves × {{rounds}} rounds · 40s work, 20s change-over, 90s rest", { moves: program.exercises.length, rounds: program.settings.rounds })}
              {" · "}<b className="text-victory-text font-mono">{clock(program.total_seconds)}</b>
            </p>
            {program.exercises.map((e, i) => (
              <button key={e.id} type="button" onClick={() => setOpen(e)} data-testid={`rotational-move-${i}`}
                className="victory-card w-full p-4 flex items-center gap-3 text-left active:scale-[0.99] motion-safe:transition-transform">
                <span className="w-9 h-9 rounded-xl bg-victory-teal/10 border border-victory-teal/25 text-victory-teal font-mono font-bold flex items-center justify-center flex-shrink-0">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-wider text-victory-teal font-bold">{categoryLabel(e.category)}</p>
                  <p className="text-victory-text font-heading font-bold leading-tight">{e.name}</p>
                  <p className="text-victory-muted text-xs">{sourceLabel(e.sources[e.sources.length - 1])}{e.sides ? ` · ${tx("ui.rotational.swap", "swap sides each round")}` : ""}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-victory-muted" />
              </button>
            ))}
            {program.notes.length > 0 && (
              <div className="victory-card p-3 flex gap-2 border-victory-orange/30" data-testid="rotational-notes">
                <Info className="w-4 h-4 text-victory-orange flex-shrink-0 mt-0.5" />
                <div className="space-y-1">{program.notes.map((n, i) => <p key={i} className="text-victory-text text-sm">{noteLine(n)}</p>)}</div>
              </div>
            )}
            <button type="button" onClick={() => navigate("/timer", { state: { preset: { ...program.preset, name: tx("ui.rotational.title", "Rotational strength") } } })}
              disabled={!program.exercises.length} data-testid="rotational-start" className="victory-btn-primary w-full flex items-center justify-center gap-2">
              <Play className="w-5 h-5" /> {tx("ui.rotational.start", "Start")}
            </button>
          </section>
        )}

        <button type="button" onClick={() => navigate("/sc/exercises")} className="victory-btn-ghost w-full flex items-center justify-center gap-2">
          <BookOpen className="w-4 h-4" /> {tx("ui.rotational.library", "See every exercise")}
        </button>
        <p className="text-victory-muted text-xs flex items-center gap-1.5"><Repeat className="w-3.5 h-3.5" /> {tx("ui.rotational.sidesNote", "Moves that work one side switch sides each round.")}</p>
      </main>
      {open && <ExerciseSheet exercise={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
