import { tx } from "@/i18n/tx";
import { roleLabel } from "@/lib/team";

// One coach: a row of faces to tap, a name box and a few name ideas. Used in onboarding
// ("Meet your team") and later from each coach's page to change their name or face.
// Names we suggested before the named characters existed: a face may replace these, but never a
// name someone typed themselves.
export const OLD_SUGGESTED_NAMES = ["Coach", "Champ", "Ace", "Iron", "Duke", "Pops", "Dre", "Kai", "Jas", "Mo",
  "Don", "Lou", "Vee", "Sal", "S&C Coach", "Promoter", "Training Partner"];

export function CoachPicker({ role, line, value, faces, names, onChange, nameTestId }) {
  const swappable = (n) => !n.trim() || faces.some((x) => x.name === n) || names.includes(n) || OLD_SUGGESTED_NAMES.includes(n);
  return (
    <section className="victory-card p-4 space-y-3" data-testid={`team-setup-${role}`}>
      <div>
        <p className="font-heading font-bold text-victory-text">{roleLabel(role)}</p>
        {line && <p className="text-victory-muted text-xs">{line}</p>}
      </div>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1 py-1" role="radiogroup"
        aria-label={tx("ui.onboardingFlow.pickFace", "Pick a face for your {{role}}", { role: roleLabel(role) })}>
        {faces ? faces.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={value.portrait === f.id}
            // A face with its own name brings that name, unless you've typed your own.
            onClick={() => onChange({ ...value, portrait: f.id,
              name: f.name && swappable(value.name) ? f.name : value.name })}
            data-testid={`team-face-${role}-${f.id}`}
            className={`flex-shrink-0 w-14 h-14 rounded-full p-[2px] transition-transform active:scale-95 ${value.portrait === f.id ? "bg-victory-lime" : "bg-transparent"}`}>
            <img src={f.url} alt={f.name || ""} loading="lazy" className="w-full h-full rounded-full object-cover bg-victory-card-highlight" />
          </button>
        )) : Array.from({ length: 6 }, (_, i) => <span key={i} className="flex-shrink-0 w-14 h-14 rounded-full skeleton-shimmer" />)}
      </div>
      <input type="text" value={value.name} maxLength={20} onChange={(e) => onChange({ ...value, name: e.target.value })}
        placeholder={tx("ui.onboardingFlow.coachNamePlaceholder", "Give them a name")}
        className="victory-input" data-testid={nameTestId || `team-name-${role}`} />
      <div className="flex flex-wrap gap-2">
        {names.map((n) => (
          <button key={n} type="button" onClick={() => onChange({ ...value, name: n })}
            className={`touch-target px-3 flex items-center justify-center rounded-full text-sm transition-colors ${
              value.name === n ? "bg-victory-lime text-victory-bg" : "bg-victory-card border border-victory-border text-victory-text"}`}>
            {n}
          </button>
        ))}
      </div>
    </section>
  );
}

// The face someone already has, found by its picture address, so the sheet opens with it ticked.
export function currentPortraitId(faces, avatarUrl) {
  if (!avatarUrl || !faces) return null;
  const file = avatarUrl.split("/").pop();
  return faces.find((f) => f.url.split("/").pop() === file)?.id || null;
}
