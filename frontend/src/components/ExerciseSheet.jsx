import { ExternalLink, Info } from "lucide-react";
import { tx } from "@/i18n/tx";
import { BottomSheet } from "@/components/BottomSheet";
import { categoryLabel, equipmentLabel, levelLabel, sourceLabel } from "@/lib/exerciseLabels";

// One exercise in full: what it is, how to do it, why it helps a boxer, and where it came from.
export function ExerciseSheet({ exercise: e, onClose }) {
  if (!e) return null;
  const derived = (e.derived_fields || []).length > 0;
  return (
    <BottomSheet onClose={onClose} label={e.name} testId="exercise-sheet">
      <div className="p-5 pb-8 space-y-4 max-w-md mx-auto">
        <div>
          <p className="section-label text-victory-teal">{categoryLabel(e.category)}</p>
          <h2 className="text-xl font-heading font-extrabold text-victory-text leading-tight">{e.name}</h2>
          <p className="text-victory-muted text-sm mt-1">
            {levelLabel(e.level)} · {e.equipment.map(equipmentLabel).join(", ")}
            {e.unilateral && ` · ${tx("ui.exercises.oneSide", "one side at a time")}`}
          </p>
          {e.tags?.length > 0 && (
            <div className="flex gap-1.5 flex-wrap mt-2">
              {e.tags.map((t) => <span key={t} className="text-[11px] px-2 py-0.5 rounded-full border border-victory-border text-victory-muted">{t}</span>)}
            </div>
          )}
        </div>
        <p className="text-victory-text text-sm leading-relaxed">{e.description}</p>
        <div className="victory-card p-3 space-y-2 text-sm">
          <p><span className="text-victory-muted">{tx("ui.exercises.cue", "Coach's cue")}: </span><span className="text-victory-text">{e.coaching_cue}</span></p>
          <p><span className="text-victory-muted">{tx("ui.exercises.transfer", "Why it helps your boxing")}: </span><span className="text-victory-text">{e.boxing_transfer}</span></p>
          <p><span className="text-victory-muted">{tx("ui.exercises.muscles", "Main muscles")}: </span><span className="text-victory-text">{e.primary_muscles.join(", ")}</span></p>
        </div>
        <div className="space-y-2" data-testid="exercise-sources">
          {e.sources.map((s, i) => (
            <div key={i} className="text-sm">
              <p className="text-victory-text font-semibold">{sourceLabel(s)}</p>
              {s.url && (
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-victory-lime inline-flex items-center gap-1 min-h-[40px]" data-testid="exercise-source-link">
                  {tx("ui.exercises.viewPost", "See the original post")}{s.date ? ` (${s.date})` : ""} <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
        {(e.inferred_from_video || derived) && (
          <div className="flex gap-2 text-xs text-victory-muted">
            <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <p>
              {e.inferred_from_video && tx("ui.exercises.inferred", "The name is our description of the move in the video. The post doesn't name it.")}{" "}
              {derived && tx("ui.exercises.derived", "Level, cue, muscles and boxing tip are Victory AI's notes, not the creator's.")}{" "}
              {e.sources.some((s) => s.source === "gym_cumados") && tx("ui.exercises.notOfficial", "This isn't an official @gym_cumados programme or an endorsement.")}
            </p>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
