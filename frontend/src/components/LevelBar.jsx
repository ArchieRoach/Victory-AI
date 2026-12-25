import { useRef } from "react";
import { tx } from "@/i18n/tx";
import { useReveal, useSeen, levelStart } from "@/lib/useReveal";

// Goal-gradient effect: every session ends showing the level and how close the next one is,
// so even an ordinary session visibly moves the fighter forward. The bar fills from where it
// stood before this session and the points count up, so you watch what you just earned land.
export function LevelBar({ level }) {
  const ref = useRef(null);
  const p = Math.min(1, useReveal({ start: useSeen(ref), delay: 200 }));
  if (!level?.level) return null;
  const end = Math.max(3, Math.min(100, level.pct ?? 0));
  const from = Math.max(3, Math.min(end, levelStart(level)));
  const pct = from + (end - from) * p;
  return (
    <div ref={ref} className="pt-3 space-y-2 text-left" data-testid="level-bar">
      <div className="flex items-baseline justify-between">
        <p className="font-heading font-bold text-victory-text">
          {tx("ui.results.level.title", "Level {{level}}", { level: level.level })}
        </p>
        {level.earned > 0 && (
          <p className="font-mono text-sm text-victory-accent" aria-label={`+${level.earned}`}>+{Math.round(level.earned * p)}</p>
        )}
      </div>
      <div className="h-2 rounded-full bg-victory-border overflow-hidden">
        <div className="bar-fill h-full bg-victory-accent rounded-full" style={{ "--pct": pct }} />
      </div>
      <p className="text-victory-muted text-xs">
        {tx("ui.results.level.toNext", "{{n}} points to level {{next}}", { n: level.to_next, next: level.level + 1 })}
      </p>
    </div>
  );
}
