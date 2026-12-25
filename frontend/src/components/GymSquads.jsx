import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Users } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";

// The people you already train with are the ones whose stamp matters. Members of a gym see its
// squads (same age group only) and join in one tap, or start the first one (backend /squads/gym).
export function GymSquads() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { axios.get(`${API}/squads/gym`).then((r) => setData(r.data)).catch(() => setData(null)); }, []);
  if (!data?.gym) return null;
  const go = async (squadId) => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}/squads/gym`, squadId ? { squad_id: squadId } : {});
      navigate(`/squads/${r.data.squad_id}`);
    } catch (e) {
      toast.error(e?.response?.data?.detail || tx("ui.gymSquads.failed", "Couldn't do that. Try again."));
    }
    setBusy(false);
  };
  return (
    <section className="victory-card p-4 space-y-3" data-testid="gym-squads">
      <div className="flex items-center gap-2">
        <Users className="w-5 h-5 text-victory-accent" aria-hidden="true" />
        <p className="font-heading font-bold text-victory-text">{tx("ui.gymSquads.title", "Squads at {{gym}}", { gym: data.gym })}</p>
      </div>
      {data.squads.map((s) => (
        <div key={s.squad_id} className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-victory-text text-sm font-semibold truncate">{s.name}</p>
            <p className="text-victory-muted text-xs">{tx("ui.gymSquads.members", "{{n}} training together", { n: s.member_count })}</p>
          </div>
          <button type="button" disabled={busy} onClick={() => go(s.squad_id)} className="rounded-full px-4 min-h-[40px] text-sm font-semibold border border-victory-accent text-victory-accent" data-testid="gym-squad-join">
            {tx("ui.gymSquads.join", "Join")}
          </button>
        </div>
      ))}
      {!data.squads.length && <p className="text-victory-muted text-sm">{tx("ui.gymSquads.none", "No squad here yet. Start one and the next person from your gym can join in one tap.")}</p>}
      <button type="button" disabled={busy} onClick={() => go(null)} className="w-full min-h-[40px] rounded-full border border-dashed border-victory-border text-victory-text text-sm" data-testid="gym-squad-start">
        {tx("ui.gymSquads.start", "Start a squad for {{gym}}", { gym: data.gym })}
      </button>
    </section>
  );
}
