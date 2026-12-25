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
          <span className="text-victory-accent text-sm font-semibold">Watch</span>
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
      <p className="font-heading font-bold text-victory-text flex items-center gap-2"><Star className="w-4 h-4 text-victory-accent" /> Founding Fighters {data ? `(${data.fighters.length}/${data.max})` : ""}</p>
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
                  <td className={`font-mono ${b.gap > 0 ? "text-victory-accent" : "text-victory-muted"}`}>{b.gap > 0 ? "+" : ""}{b.gap}</td>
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

function PushCheck() {
  const [res, setRes] = useState(null);
  const send = async () => {
    setRes("busy");
    try { setRes((await axios.post(`${API}/admin/test-push`)).data); }
    catch (e) { setRes({ error: e?.response?.data?.detail || "Couldn't send" }); }
  };
  const missing = res && res.settings ? Object.entries(res.settings).filter(([, ok]) => !ok).map(([k]) => k) : [];
  const ok = res?.results?.some((r) => r.status === 200);
  return (
    <section className="victory-card p-4 space-y-3" data-testid="admin-push-check">
      <p className="font-heading font-bold text-victory-text">Test push notifications</p>
      <p className="text-victory-muted text-xs">Sends a push to every iPhone you've allowed notifications on, and says what's wrong if it fails.</p>
      <button type="button" onClick={send} disabled={res === "busy"} className="victory-btn-secondary" data-testid="push-test">Send me a test push</button>
      {res && res !== "busy" && (res.error ? <p className="text-victory-danger text-sm">{res.error}</p> : (
        <div className="text-sm space-y-1" data-testid="push-check-result">
          {missing.length > 0 && <p className="text-victory-text">Missing in Railway: <b>{missing.join(", ")}</b></p>}
          {res.key_ok === false && <p className="text-victory-text">APNS_KEY doesn't read as a key. Paste the whole .p8 file, including the BEGIN and END lines. ({res.key_error})</p>}
          {res.key_ok && res.phones === 0 && <p className="text-victory-text">Settings look right, but no iPhone has allowed notifications on this account yet. Open the app on your iPhone, allow notifications, then try again.</p>}
          {res.results?.map((r, i) => (
            <p key={i} className="text-victory-muted font-mono text-xs">{r.environment} · {r.status === 200 ? "sent ✓" : `failed ${r.status} ${r.reason}`}</p>
          ))}
          {ok && <p className="text-victory-text">Sent. It should be on your phone now.</p>}
          {res.results?.some((r) => r.reason === "DeviceTokenNotForTopic") && <p className="text-victory-text">APNS_BUNDLE_ID ({res.bundle_id}) doesn't match the app. It should be the app's bundle ID.</p>}
          {res.results?.some((r) => ["InvalidProviderToken", "BadCertificateEnvironment"].includes(r.reason)) && <p className="text-victory-text">Apple refused the key: check APNS_KEY_ID and APNS_TEAM_ID match the key you made.</p>}
        </div>
      ))}
    </section>
  );
}

function PlanCheck() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null);
  const check = async () => {
    setRes("busy");
    try { setRes((await axios.get(`${API}/admin/plan-check`, { params: { q } })).data); }
    catch (e) { setRes({ error: e?.response?.data?.detail || "Couldn't check that" }); }
  };
  const live = res?.app_store_live;
  return (
    <section className="victory-card p-4 space-y-3" data-testid="admin-plan-check">
      <p className="font-heading font-bold text-victory-text">Why is this account on the paywall?</p>
      <p className="text-victory-muted text-xs">Type an email or user ID. It re-reads the App Store too, so the answer is live.</p>
      <div className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email or user ID" className="victory-input flex-1" />
        <button type="button" disabled={q.trim().length < 3 || res === "busy"} onClick={check} className="victory-btn-secondary px-4">Check</button>
      </div>
      {res && res !== "busy" && (res.error ? <p className="text-victory-danger text-sm">{res.error}</p> : (
        <div className="text-sm space-y-1" data-testid="plan-check-result">
          <p className="text-victory-text"><b>{res.name || res.user_id}</b>: {res.has_plan_now ? "has Pro now ✓" : "no active plan, so the paywall shows"}</p>
          {res.plans.length === 0 && <p className="text-victory-muted">No plan has ever been saved for this account.</p>}
          {res.plans.map((p, i) => (
            <p key={i} className="text-victory-muted font-mono text-xs">{p.source} · {p.status} · {p.plan_id || "?"}{p.current_period_end ? ` · ends ${p.current_period_end.slice(0, 16)}` : ""}</p>
          ))}
          {live && !live.error && (
            <p className="text-victory-muted text-xs">App Store now: {live.entitlement ? `Pro until ${live.expires || "forever"}` : "no Pro"}{live.sandbox ? " (test purchase: Apple ends these within about an hour)" : ""}</p>
          )}
          {live?.error && <p className="text-victory-muted text-xs">Couldn't reach the App Store service ({live.error}).</p>}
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
        <PlanCheck />
        <PushCheck />
        <FirstRounds />
        <Founding />
        <Cohorts />
        <Experiments />
      </main>
    </div>
  );
}
