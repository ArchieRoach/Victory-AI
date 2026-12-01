import { tx } from "@/i18n/tx";

// Goal-gradient effect: every session ends showing the level and how close the next one is,
// so even an ordinary session visibly moves the fighter forward.
export function LevelBar({ level }) {
  if (!level?.level) return null;
  const pct = Math.max(3, Math.min(100, level.pct ?? 0));
  return (
    <div className="pt-3 space-y-1.5 text-left" data-testid="level-bar">
      <div className="flex items-baseline justify-between">
        <p className="font-heading font-bold text-victory-text">
          {tx("ui.results.level.title", "Level {{level}}", { level: level.level })}
        </p>
        {level.earned > 0 && (
          <p className="font-mono text-sm text-victory-lime">+{level.earned}</p>
        )}
      </div>
      <div className="h-2 rounded-full bg-victory-border overflow-hidden">
        <div className="h-full bg-victory-lime rounded-full transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-victory-muted text-xs">
        {tx("ui.results.level.toNext", "{{n}} points to level {{next}}", { n: level.to_next, next: level.level + 1 })}
      </p>
    </div>
  );
}
