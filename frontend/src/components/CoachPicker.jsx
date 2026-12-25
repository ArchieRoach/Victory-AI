import { useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { tx } from "@/i18n/tx";
import { roleLabel } from "@/lib/team";

// One coach: a row of faces, each with its own name under it, so picking a face picks its name
// (the two can never disagree), and a last "Your own" tile to type any name. Used in onboarding
// ("Meet your team") and later from each coach's page to change their name or face.
// Names we suggested before the named characters existed: a face may replace these, but never a
// name someone typed themselves.
export const OLD_SUGGESTED_NAMES = ["Coach", "Champ", "Ace", "Iron", "Duke", "Pops", "Dre", "Kai", "Jas", "Mo",
  "Don", "Lou", "Vee", "Sal", "S&C Coach", "Promoter", "Training Partner"];

// Their own name: something typed that isn't the picked face's name.
export const isCustomName = (faces, value) => {
  const face = faces?.find((f) => f.id === value.portrait);
  return !!value.name.trim() && !!face?.name && value.name !== face.name;
};

export function CoachPicker({ role, line, value, faces, names, onChange, nameTestId }) {
  const [typing, setTyping] = useState(false);
  const input = useRef(null);
  const custom = typing || isCustomName(faces, value);
  const pickFace = (f) => { setTyping(false); onChange({ ...value, portrait: f.id, name: f.name || value.name }); };
  const pickOwn = () => {
    setTyping(true);
    if (!custom) onChange({ ...value, name: "" });
    setTimeout(() => input.current?.focus(), 0);
  };
  const hasFaces = !!faces?.length;
  return (
    <section className="victory-card p-4 space-y-3" data-testid={`team-setup-${role}`}>
      <div>
        <p className="font-heading font-bold text-victory-text">{roleLabel(role)}</p>
        {line && <p className="text-victory-muted text-xs">{line}</p>}
      </div>
      <div className="flex gap-3 overflow-x-auto scrollbar-hide -mx-1 px-1 py-1" role="radiogroup"
        aria-label={tx("ui.onboardingFlow.pickFace", "Pick a face for your {{role}}", { role: roleLabel(role) })}>
        {hasFaces ? faces.map((f) => {
          const on = value.portrait === f.id;
          return (
            <button key={f.id} type="button" role="radio" aria-checked={on && !custom} onClick={() => pickFace(f)}
              data-testid={`team-face-${role}-${f.id}`}
              className="flex-shrink-0 w-16 flex flex-col items-center gap-1 transition-transform active:scale-[0.97]">
              <span className={`w-14 h-14 rounded-full p-[2px] ${on ? "bg-victory-accent" : "bg-transparent"}`}>
                <img src={f.url} alt="" loading="lazy" className="w-full h-full rounded-full object-cover bg-victory-card-highlight" />
              </span>
              <span className={`text-xs font-semibold truncate max-w-full ${on && !custom ? "text-victory-accent" : "text-victory-muted"}`}>{f.name}</span>
            </button>
          );
        }) : faces === null || faces === undefined
          ? Array.from({ length: 5 }, (_, i) => <span key={i} className="flex-shrink-0 w-14 h-14 rounded-full skeleton-shimmer" />)
          : null}
        {hasFaces && (
          <button type="button" role="radio" aria-checked={custom} onClick={pickOwn} data-testid={`team-own-${role}`}
            className="flex-shrink-0 w-16 flex flex-col items-center gap-1 transition-transform active:scale-[0.97]">
            <span className={`w-14 h-14 rounded-full flex items-center justify-center border-2 ${custom ? "border-victory-accent text-victory-accent" : "border-dashed border-victory-border text-victory-muted"}`}>
              <Pencil className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className={`text-xs font-semibold ${custom ? "text-victory-accent" : "text-victory-muted"}`}>{tx("ui.onboardingFlow.ownName", "Your own")}</span>
          </button>
        )}
      </div>
      {(custom || !hasFaces) && (
        <input ref={input} type="text" value={value.name} maxLength={20} onChange={(e) => onChange({ ...value, name: e.target.value })}
          placeholder={tx("ui.onboardingFlow.coachNamePlaceholder", "Give them a name")}
          className="victory-input" data-testid={nameTestId || `team-name-${role}`} />
      )}
      {!hasFaces && names?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {names.map((n) => (
            <button key={n} type="button" onClick={() => onChange({ ...value, name: n })}
              className={`touch-target px-3 flex items-center justify-center rounded-full text-sm transition-colors ${
                value.name === n ? "bg-victory-accent text-victory-bg" : "bg-victory-card text-victory-text"}`}>
              {n}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

// The face someone already has, found by its picture address, so the sheet opens with it ticked.
export function currentPortraitId(faces, avatarUrl) {
  if (!avatarUrl || !faces) return null;
  const file = avatarUrl.split("/").pop();
  return faces.find((f) => f.url.split("/").pop() === file)?.id || null;
}
