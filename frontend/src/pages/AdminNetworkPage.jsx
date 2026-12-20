import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { ArrowLeft, Star } from "lucide-react";
import { API } from "@/App";

// Owner-only (English, like the growth dashboard): the jobs done by hand while the network is small
// (CLAUDE.md bootstrapping rule), and the numbers that show what to automate or test next.
function FirstRounds() {
  const navigate = useNavigate();
  const [rounds, setRounds] = useState(null);
  useEffect(() => { axios.get(`${API}/admin/first-rounds`).then((r) => setRounds(r.data.rounds)).catch(() => setRounds([])); }, []);
  const watch = async (id) => {
    try { const r = await axios.post(`${API}/admin/first-rounds/${id}/open`); navigate(r.data.url); }
    catch { toast.error("Couldn't open that round"); }
  };
  return (
    <section className="victory-card p-4 space-y-3" data-testid="admin-first-rounds">
      <p className="font-heading font-bold text-victory-text">First rounds waiting for your verdict</p>
      <p className="text-victory-muted text-xs">Adults who asked for you to watch one of their first rounds. Your stamp reaches them as you.</p>
      {rounds === null && <div className="skeleton-shimmer h-12 rounded-lg" />}
      {rounds?.length === 0 && <p className="text-victory-muted text-sm">None waiting.</p>}
      {rounds?.map((r) => (
        <button key={r.highlight_id} type="button" onClick={() => watch(r.highlight_id)} className="w-full flex items-center gap-3 text-left min-h-[48px]">
          {r.thumbnail_url ? <img src={r.thumbnail_url} alt="" className="w-10 h-14 object-cover rounded-md" /> : <span className="w-10 h-14 rounded-md bg-victory-card-highlight" />}
          <span className="flex-1 text-victory-text text-sm">{r.name}</span>
          <span className="text-victory-lime text-sm font-semibold">Watch</span>
        </button>
      ))}
    </section>
  );
}

function Founding() {
  const [data, setData] = useState(null);
  const [id, setId] = useState("");
  const load = () => axios.get(`${API}/admin/founding`).then((r) => setData(r.data)).catch(() => setData({ fighters: [], max: 0 }));
  useEffect(() => { load(); }, []);
  const set = async (user_id, on) => {
    try { await axios.post(`${API}/admin/founding`, { user_id, on }); setId(""); load(); }
    catch (e) { toast.error(e?.response?.data?.detail || "Couldn't save that"); }
  };
  return (
    <section className="victory-card p-4 space-y-3" data-testid="admin-founding">
      <p className="font-heading font-bold text-victory-text flex items-center gap-2"><Star className="w-4 h-4 text-victory-lime" /> Founding Fighters {data ? `(${data.fighters.length}/${data.max})` : ""}</p>
      <p className="text-victory-muted text-xs">Hand-picked early pros and streamers. They get the badge and a push. Their user ID is on their profile link (/profile/ID).</p>
      {data?.fighters.map((f) => (
        <div key={f.user_id} className="flex items-center justify-between text-sm">
          <span className="text-victory-text">{f.name}</span>
          <button type="button" onClick={() => set(f.user_id, false)} className="text-victory-muted underline min-h-[40px]">Remove</button>
        </div>
      ))}
      <div className="flex gap-2">
        <input value={id} onChange={(e) => setId(e.target.value.trim())} placeholder="User ID, e.g. user_abc123" className="victory-input flex-1" />
        <button type="button" disabled={!id} onClick={() => set(id, true)} className="victory-btn-secondary px-4">Add</button>
      </div>
    </section>
  );
}

function Cohorts() {
  const [data, setData] = useState(null);
  useEffect(() => { axios.get(`${API}/admin/insights/cohorts`).then((r) => setData(r.data)).catch(() => setData(false)); }, []);
  return (
    <section className="victory-card p-4 space-y-3" data-testid="admin-cohorts">
      <p className="font-heading font-bold text-victory-text">Who stays vs who leaves</p>
      <p className="text-victory-muted text-xs">People who joined 30 to 120 days ago. "Stayed" means active in the last 14 days. Biggest gap first: that's the habit to test getting more people doing.</p>
      {data === null && <div className="skeleton-shimmer h-24 rounded-lg" />}
      {data && (
        <>
          <p className="text-victory-text text-sm">{data.stayed} stayed · {data.left} left{!data.enough && " · not enough people yet to trust the gaps (10+ in each group)"}</p>
          <table className="w-full text-sm">
            <thead><tr className="text-victory-muted text-xs text-left"><th className="py-1">In week one they…</th><th>Stayed</th><th>Left</th><th>Gap</th></tr></thead>
            <tbody>
              {data.behaviours.map((b) => (
                <tr key={b.key} className="border-t border-victory-border">
                  <td className="py-2 pr-2 text-victory-text">{b.label}</td>
                  <td className="font-mono">{b.stayed_pct}%</td><td className="font-mono">{b.left_pct}%</td>
                  <td className={`font-mono ${b.gap > 0 ? "text-victory-lime" : "text-victory-muted"}`}>{b.gap > 0 ? "+" : ""}{b.gap}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

function Experiments() {
  const [data, setData] = useState(null);
  useEffect(() => { axios.get(`${API}/admin/experiments`).then((r) => setData(r.data.experiments)).catch(() => setData([])); }, []);
  return (
    <section className="victory-card p-4 space-y-3" data-testid="admin-experiments">
      <p className="font-heading font-bold text-victory-text">A/B tests</p>
      <p className="text-victory-muted text-xs">Each person always sees the same version. A winner is only called once every version has 100+ people.</p>
      {data === null && <div className="skeleton-shimmer h-16 rounded-lg" />}
      {data?.map((e) => (
        <div key={e.name} className="space-y-1">
          <p className="text-victory-text text-sm font-semibold">{e.label} <span className="text-victory-muted font-normal">· goal: {e.goal}{e.on ? "" : " · off"}</span></p>
          {e.variants.map((v) => (
            <p key={v.variant} className="text-sm text-victory-text font-mono">
              {v.label}: {v.converted}/{v.people}{v.rate_pct != null ? ` (${v.rate_pct}%)` : ""}{e.leader === v.variant ? "  ← leading" : ""}
            </p>
          ))}
          {!e.ready && <p className="text-victory-muted text-xs">Still collecting people.</p>}
        </div>
      ))}
    </section>
  );
}

export default function AdminNetworkPage() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-victory-bg pb-12" data-testid="admin-network">
      <header className="p-4 flex items-center gap-2">
        <button type="button" onClick={() => navigate("/admin/growth")} aria-label="Back" className="w-11 h-11 flex items-center justify-center text-victory-muted"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-heading font-extrabold text-victory-text text-lg">Network</h1>
      </header>
      <main className="px-4 space-y-4 max-w-2xl mx-auto">
        <FirstRounds />
        <Founding />
        <Cohorts />
        <Experiments />
      </main>
    </div>
  );
}
