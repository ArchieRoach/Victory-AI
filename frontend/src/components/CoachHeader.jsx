import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { API, useAuth } from "@/App";
import { tx } from "@/i18n/tx";
import { coach, TONE_BG, TONE_TEXT } from "@/lib/coaches";
import { roleLabel } from "@/lib/team";
import { BottomSheet } from "@/components/BottomSheet";
import { CoachPicker, currentPortraitId } from "@/components/CoachPicker";

// The top of each coach's screen: who they are and what they do. Tap the face to change it.
// Goal: identity expression; people who joined before the named characters existed can still pick one.
// Psychology: ownership (IKEA effect): a coach you chose and renamed yourself is one you come back to.
// Design: the face carries a small pencil badge (like a profile photo) and opens a sheet with the same
//   picker as onboarding, so it's one familiar tap, never a settings hunt.
export function CoachHeader({ id, name, avatarUrl }) {
  const c = coach(id);
  const Icon = c.icon;
  const [editing, setEditing] = useState(false);
  return (
    <header className="px-4 pt-6 pb-4 flex items-center gap-3" data-testid={`coach-header-${id}`}>
      <button type="button" onClick={() => setEditing(true)} data-testid={`coach-edit-${id}`}
        aria-label={tx("ui.coachHeader.change", "Change your {{role}}'s name and face", { role: roleLabel(id) })}
        className="relative flex-shrink-0 active:scale-[0.97] motion-safe:transition-transform">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-14 h-14 rounded-2xl object-cover border border-victory-border" />
        ) : (
          <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${TONE_BG[c.tone]}`}>
            <Icon className={`w-7 h-7 ${TONE_TEXT[c.tone]}`} />
          </div>
        )}
        <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-victory-card-highlight text-victory-text border-2 border-victory-bg flex items-center justify-center">
          <Pencil className="w-3 h-3" />
        </span>
      </button>
      <div className="min-w-0">
        <h1 className="text-2xl font-heading font-extrabold text-victory-text leading-tight">
          {c.title}{name && <span className="text-victory-muted font-bold text-lg"> · {name}</span>}
        </h1>
        <p className="text-victory-muted text-sm leading-snug">{c.line}</p>
      </div>
      {editing && <EditCoachSheet role={id} name={name} avatarUrl={avatarUrl} onClose={() => setEditing(false)} />}
    </header>
  );
}

// A big tappable choice on a coach screen.
export function CoachOption({ icon: Icon, title, line, onClick, tone = "lime", testId }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId}
      className="victory-card w-full p-4 flex items-center gap-3 text-left active:scale-[0.99] motion-safe:transition-transform">
      <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center flex-shrink-0 ${TONE_BG[tone]}`}>
        <Icon className={`w-5 h-5 ${TONE_TEXT[tone]}`} />
      </div>
      <div className="min-w-0">
        <p className="text-victory-text font-heading font-bold">{title}</p>
        {line && <p className="text-victory-muted text-xs leading-snug">{line}</p>}
      </div>
    </button>
  );
}

function EditCoachSheet({ role, name, avatarUrl, onClose }) {
  const { refreshUser } = useAuth();
  const [faces, setFaces] = useState(null);
  const [value, setValue] = useState({ name: name || "", portrait: null });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    axios.get(`${API}/team/portraits`).then((r) => {
      if (!live) return;
      const list = r.data?.[role] || [];
      setFaces(list);
      setValue((v) => ({ ...v, portrait: v.portrait || currentPortraitId(list, avatarUrl) }));
    }).catch(() => live && setFaces([]));
    return () => { live = false; };
  }, [role, avatarUrl]);
  const names = (faces || []).map((f) => f.name).filter(Boolean);

  const save = async (close) => {
    setSaving(true);
    try {
      await axios.put(`${API}/team`, { [role]: { name: value.name.trim(), portrait: value.portrait || null } });
      await refreshUser?.();
      toast.success(tx("ui.coachHeader.saved", "Say hello to {{name}}!", { name: value.name.trim() }));
      close();
    } catch (e) {
      toast.error(e?.response?.data?.detail || tx("ui.coachHeader.failed", "Couldn't save that. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet onClose={onClose} label={tx("ui.coachHeader.title", "Your {{role}}", { role: roleLabel(role) })} testId={`coach-edit-sheet-${role}`}>
      {({ close }) => (
        <div className="px-4 pb-4 pt-1 space-y-3 overflow-y-auto">
          <CoachPicker role={role} value={value} faces={faces} names={names} onChange={setValue}
            line={tx("ui.coachHeader.line", "Pick a face, then keep their name or give them your own.")} />
          <button type="button" onClick={() => save(close)} disabled={!value.name.trim() || saving}
            className="victory-btn-primary" data-testid={`coach-edit-save-${role}`}>
            {saving ? tx("ui.coachHeader.saving", "Saving…") : tx("ui.coachHeader.save", "Save")}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
