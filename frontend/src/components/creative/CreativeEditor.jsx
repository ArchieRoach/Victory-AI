import { useState } from "react";
import { tx } from "@/i18n/tx";
import { comboToMoves, MAX_LEVELS, MAX_MUSCLES, MOVES, MUSCLE_KEYS, MUSCLES, POSITION_KEYS, POSITIONS } from "@/lib/creatives";

export const emptyCreative = (kind) => (kind === "exercise"
  ? { type: "sc", name: "", muscles: [], levels: [{ name: "", sets: 3, reps: "10", t: 0 }] }
  : { type: "combo", moves: [] });

export const MAX_MARKS = 64;

export const creativeReady = (c) => (c?.type === "combo"
  ? c.moves.length > 0 && c.moves.every((m) => typeof m.t === "number")
  : c?.type === "sc" && c.name.trim().length > 1 && c.muscles.length > 0 && c.levels.length > 0
    && c.levels.every((l) => String(l.reps).trim() && typeof l.t === "number" && (c.levels.length === 1 || l.name.trim().length > 1)));

const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

// Technique: type the combo, then tap "Mark" as each move happens while the clip plays.
// Exercise: name, sets × reps, and the muscles it works.
export default function CreativeEditor({ value, onChange, videoRef }) {
  const [combo, setCombo] = useState("");
  if (value.type === "combo") {
    const rep = value.rep || value.moves.length;
    const first = value.moves.slice(0, rep);
    const open = first.findIndex((m) => typeof m.t !== "number");
    const count = Math.floor(value.moves.length / Math.max(rep, 1));
    const nextMove = open >= 0 ? first[open].m : first[value.moves.length % rep]?.m;
    const repNo = open >= 0 ? 1 : Math.floor(value.moves.length / rep) + 1;
    const mark = () => {
      const t = Math.round((videoRef.current?.currentTime || 0) * 10) / 10;
      const last = value.moves.filter((m) => typeof m.t === "number").at(-1);
      if (last && t <= last.t) return;
      const moves = open >= 0
        ? value.moves.map((m, i) => (i === open ? { ...m, t } : m))
        : [...value.moves, { m: nextMove, t }];
      onChange({ ...value, rep, moves: moves.slice(0, MAX_MARKS) });
    };
    return (
      <div className="space-y-2" data-testid="creative-editor">
        <input value={combo} maxLength={80} placeholder={tx("ui.creative.comboPh", "Combo, e.g. 1-2-slip-2-3")}
          onChange={(e) => { setCombo(e.target.value); const moves = comboToMoves(e.target.value).map((m) => ({ m })); onChange({ ...value, rep: moves.length, moves }); }}
          className="victory-input w-full" data-testid="creative-combo" />
        <p className="text-victory-muted text-xs">{tx("ui.creative.comboHelp", "1 jab, 2 cross, 3 hook, 4 rear hook, 5 and 6 uppercuts, add b for body (3b). Moves: slip, roll, bob, pull, in, back, pivot, angle, ch (check hook).")}</p>
        <button type="button" onClick={() => onChange({ ...value, flip: !value.flip })} aria-pressed={!!value.flip} data-testid="creative-flip"
          className={`rounded-full px-3 min-h-[36px] text-xs font-semibold ${value.flip ? "bg-victory-card-highlight text-victory-accent" : "border border-victory-border text-victory-muted"}`}>
          {tx("ui.creative.facingLeft", "I face left in the video")}
        </button>
        {first.length > 0 && (
          <>
            <ol className="flex flex-wrap gap-2">
              {first.map((m, i) => (
                <li key={i} className={`rounded-full px-3 py-1 text-xs font-semibold ${i === open ? "bg-victory-card-highlight text-victory-accent" : "border border-victory-border text-victory-text"}`}>
                  {MOVES[m.m].label()}{typeof m.t === "number" ? ` · ${fmt(m.t)}` : ""}
                </li>
              ))}
            </ol>
            <p className="text-victory-muted text-xs">
              {tx("ui.creative.markHelp2", "Play the video and tap Mark the moment each move lands. Repeat the combo in the clip? Keep tapping: each rep starts the graphic over.")}
              {open < 0 && count > 1 ? ` ${tx("ui.creative.repsMarked", "Reps marked: {{n}}", { n: count })}` : ""}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={mark} disabled={value.moves.length >= MAX_MARKS} className="flex-1 min-h-[44px] rounded-full bg-victory-card-highlight text-victory-text text-sm font-semibold disabled:opacity-40" data-testid="creative-mark">
                {repNo > 1
                  ? tx("ui.creative.markRep", "Mark {{move}} (rep {{n}})", { move: MOVES[nextMove].label(), n: repNo })
                  : tx("ui.creative.mark", "Mark {{move}}", { move: MOVES[nextMove].label() })}
              </button>
              <button type="button" onClick={() => onChange({ ...value, moves: first.map(({ m }) => ({ m })) })}
                className="min-h-[44px] px-4 rounded-full border border-victory-border text-victory-muted text-sm">
                {tx("ui.creative.reset", "Redo")}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }
  const set = (patch) => onChange({ ...value, ...patch });
  const toggle = (k) => set({ muscles: value.muscles.includes(k) ? value.muscles.filter((x) => x !== k) : [...value.muscles, k].slice(0, MAX_MUSCLES) });
  const setLevel = (i, patch) => set({ levels: value.levels.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const now = () => Math.round((videoRef.current?.currentTime || 0) * 10) / 10;
  const many = value.levels.length > 1;
  return (
    <div className="space-y-2" data-testid="creative-editor">
      <input value={value.name} maxLength={40} onChange={(e) => set({ name: e.target.value })}
        placeholder={tx("ui.creative.exercisePh", "Exercise, e.g. Neck bridges")} className="victory-input w-full" data-testid="creative-name" />
      <button type="button" onClick={() => set({ style: value.style === "card" ? undefined : "card" })} aria-pressed={value.style === "card"} data-testid="creative-card-style"
        className={`rounded-full px-3 min-h-[36px] text-xs font-semibold ${value.style === "card" ? "bg-victory-card-highlight text-victory-accent" : "border border-victory-border text-victory-muted"}`}>
        {tx("ui.creative.cardStyle", "White card with a picture of each position")}
      </button>
      <p className="text-victory-muted text-xs">{tx("ui.creative.levelsHelp", "Hard exercise? Show it as levels in one video: film the easiest first, then each harder one. Tap Mark start as each level begins.")}</p>
      <ol className="space-y-2">
        {value.levels.map((l, i) => (
          <li key={i} className="rounded-lg border border-victory-border p-2 space-y-2" data-testid="creative-level">
            {many && (
              <div className="flex items-center gap-2">
                <span className="text-victory-accent text-xs font-bold w-14 flex-shrink-0">{tx("ui.creative.level", "Level {{n}}", { n: i + 1 })}</span>
                <input value={l.name} maxLength={40} onChange={(e) => setLevel(i, { name: e.target.value })}
                  placeholder={tx("ui.creative.levelPh", "e.g. Wall bridge")} className="victory-input flex-1 min-w-0" data-testid="creative-level-name" />
              </div>
            )}
            {value.style === "card" && (
              <select value={l.icon || ""} onChange={(e) => setLevel(i, { icon: e.target.value || undefined })} data-testid="creative-level-icon"
                aria-label={tx("ui.creative.position", "Position picture")} className="victory-input w-full">
                <option value="">{tx("ui.creative.noPosition", "Body map (no position picture)")}</option>
                {POSITION_KEYS.map((k) => <option key={k} value={k}>{POSITIONS[k]()}</option>)}
              </select>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              <input type="number" min={1} max={20} value={l.sets} onChange={(e) => setLevel(i, { sets: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })}
                aria-label={tx("ui.creative.sets", "Sets")} className="victory-input w-16 text-center" data-testid="creative-sets" />
              <span className="text-victory-muted">×</span>
              <input value={l.reps} maxLength={10} onChange={(e) => setLevel(i, { reps: e.target.value })}
                aria-label={tx("ui.creative.reps", "Reps")} placeholder="10" className="victory-input w-20 text-center" data-testid="creative-reps" />
              {i > 0 && (
                <button type="button" onClick={() => setLevel(i, { t: now() })} data-testid="creative-level-mark"
                  className={`min-h-[40px] px-3 rounded-full text-xs font-semibold ${typeof l.t === "number" ? "border border-victory-border text-victory-text" : "bg-victory-card-highlight text-victory-accent"}`}>
                  {typeof l.t === "number" ? tx("ui.creative.startsAt", "Starts {{time}}", { time: fmt(l.t) }) : tx("ui.creative.markStart", "Mark start")}
                </button>
              )}
              {many && (
                <button type="button" onClick={() => set({ levels: value.levels.filter((_, j) => j !== i).map((x, j) => (j === 0 ? { ...x, t: 0 } : x)) })}
                  className="min-h-[40px] px-2 text-victory-muted text-xs ml-auto">{tx("ui.creative.remove", "Remove")}</button>
              )}
            </div>
          </li>
        ))}
      </ol>
      {value.levels.length < MAX_LEVELS && (
        <button type="button" onClick={() => set({ levels: [...value.levels, { name: "", sets: 3, reps: "8" }] })}
          className="w-full min-h-[40px] rounded-full border border-dashed border-victory-border text-victory-text text-xs" data-testid="creative-add-level">
          {tx("ui.creative.addLevel", "Add a harder level")}
        </button>
      )}
      <p className="text-victory-muted text-xs">{tx("ui.creative.repsHelp", "Reps, or a time like 30s")}</p>
      <p className="text-victory-muted text-xs">{tx("ui.creative.muscles", "What it works (up to {{n}})", { n: MAX_MUSCLES })}</p>
      <div className="flex flex-wrap gap-2">
        {MUSCLE_KEYS.map((k) => (
          <button key={k} type="button" onClick={() => toggle(k)} aria-pressed={value.muscles.includes(k)}
            className={`rounded-full px-3 min-h-[34px] text-xs ${value.muscles.includes(k) ? "bg-victory-card-highlight text-victory-accent" : "border border-victory-border text-victory-muted"}`}>
            {MUSCLES[k]()}
          </button>
        ))}
      </div>
    </div>
  );
}
