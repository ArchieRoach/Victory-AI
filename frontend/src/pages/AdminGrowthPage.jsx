import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { ArrowLeft, Copy, Download } from "lucide-react";
import { API } from "@/App";

// Founders-only growth dashboard (backend/growth.py). Every post, creator and channel on its own,
// against the benchmark of 5 waitlist sign-ups per 1,000 views. Plain English: an internal tool.
const CHANNEL_TYPES = ["founder", "faceless", "founding_fighter", "paid_creator", "influencer", "meta_ad", "tiktok_ad",
  "chatgpt_ad", "gym_partner", "search", "other"];
const EMPTY = { channel_type: "founder", handle: "", ref: "", platform: "", post: "", url: "", hook: "", format: "", angle: "",
  published_at: "", cost: "", views: "", notes: "", test: false };
const pct = (v) => (v == null ? "–" : `${Math.round(v * 1000) / 10}%`);
const num = (v) => (v == null ? "–" : v);
const gbp = (v) => (v == null ? "–" : `£${Number(v).toFixed(2)}`);

function Table({ rows, cols }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-victory-border">
      <table className="w-full text-xs">
        <thead className="bg-victory-card-highlight text-victory-muted">
          <tr>{cols.map(([k, label]) => <th key={k} className="text-left font-semibold px-2 py-2 whitespace-nowrap">{label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={`border-t border-victory-border ${r.under_benchmark ? "bg-victory-danger/10" : ""}`}>
              {cols.map(([k, , fmt]) => <td key={k} className="px-2 py-2 whitespace-nowrap text-victory-text">{fmt ? fmt(r[k], r) : num(r[k])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const perfCols = (first) => [
  ...first,
  ["views_label", "Views"],
  ["landing_views", "Landing views"],
  ["signups", "Sign-ups"],
  ["signups_per_1k", "Per 1,000 views", (v, r) => (v == null ? (r.views_label === "views not entered" ? "views not entered" : "–") : v)],
  ["landing_conversion", "Landing conv.", pct],
  ["cost", "Cost", gbp],
  ["cost_per_signup", "Cost / sign-up", gbp],
  ["under_benchmark", "Under 5/1k", (v) => (v ? "UNDER" : "")],
];

export default function AdminGrowthPage() {
  const navigate = useNavigate();
  const [touch, setTouch] = useState("first");
  const [includeTest, setIncludeTest] = useState(false);
  const [report, setReport] = useState(null);
  const [sources, setSources] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    const q = `touch=${touch}&include_test=${includeTest}`;
    Promise.all([axios.get(`${API}/admin/growth/report?${q}`), axios.get(`${API}/admin/growth/sources`)])
      .then(([r, s]) => { setReport(r.data); setSources(s.data.sources); setError(null); })
      .catch((e) => setError(e?.response?.status === 403 ? "Founders only." : "Couldn't load the report."));
  }, [touch, includeTest]);
  useEffect(load, [load]);

  const add = async (e) => {
    e.preventDefault();
    const body = { ...form, cost: Number(form.cost || 0), views: form.views === "" ? null : Number(form.views) };
    try {
      const { data } = await axios.post(`${API}/admin/growth/sources`, body);
      await navigator.clipboard?.writeText(data.link).catch(() => {});
      toast.success(`Link ready (copied): ${data.link}`);
      setForm(EMPTY);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail?.toString() || "Couldn't save");
    }
  };
  const saveViews = async (s, views) => {
    if (views === "" || Number(views) === s.views) return;
    await axios.patch(`${API}/admin/growth/sources/${s.source_id}`, { views: Number(views) }).then(load)
      .catch(() => toast.error("Couldn't save the views"));
  };
  const csv = async () => {
    const r = await axios.get(`${API}/admin/growth/report.csv?touch=${touch}&include_test=${includeTest}`, { responseType: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(r.data);
    a.download = `victory-growth-${touch}-touch.csv`;
    a.click();
  };
  const purge = async () => {
    if (!window.confirm("Delete every row marked as test (links, visits, sign-ups)?")) return;
    const { data } = await axios.post(`${API}/admin/growth/test-data/purge`);
    toast.success(`Removed ${data.sources} test links, ${data.events} test events, ${data.waitlist} test sign-ups`);
    load();
  };
  const field = (k, label, props = {}) => (
    <label className="block text-xs text-victory-muted">{label}
      <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...props}
        className="mt-1 w-full px-2 min-h-[40px] rounded-lg bg-victory-card border border-victory-border text-victory-text text-sm" />
    </label>
  );

  return (
    <div className="min-h-screen bg-victory-bg pb-20" data-testid="admin-growth">
      <header className="sticky top-0 material-header z-10 px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label="Back" className="w-10 h-10 flex items-center justify-center text-victory-muted"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-heading font-extrabold text-victory-text">Growth: links, creators and posts</h1>
        <button type="button" onClick={() => navigate("/admin/network")} className="ml-auto text-victory-accent text-sm font-semibold min-h-[40px] px-2" data-testid="to-network">Network →</button>
      </header>
      <main className="px-4 max-w-6xl mx-auto space-y-6 pt-4">
        {error && <p className="victory-card p-4 text-victory-text">{error}</p>}

        <section className="victory-card p-4 space-y-3">
          <h2 className="font-heading font-bold text-victory-text">New tracking link</h2>
          <form onSubmit={add} className="grid grid-cols-2 md:grid-cols-4 gap-3" data-testid="growth-add">
            <label className="block text-xs text-victory-muted">Channel type
              <select value={form.channel_type} onChange={(e) => setForm({ ...form, channel_type: e.target.value })}
                className="mt-1 w-full px-2 min-h-[40px] rounded-lg bg-victory-card border border-victory-border text-victory-text text-sm">
                {CHANNEL_TYPES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            {field("handle", "Creator / channel name *", { required: true })}
            {field("ref", "ref in the link (blank = from name)")}
            {field("platform", "Platform")}
            {field("post", "Post / creative ID * (unique)", { required: true })}
            {field("url", "Post / ad URL")}
            {field("hook", "Hook")}
            {field("format", "Format")}
            {field("angle", "Angle")}
            {field("published_at", "Publish date", { type: "date" })}
            {field("cost", "Cost paid (£)", { inputMode: "decimal" })}
            {field("views", "Views (if known)", { inputMode: "numeric" })}
            {field("notes", "Notes")}
            <label className="flex items-center gap-2 text-xs text-victory-muted">
              <input type="checkbox" checked={form.test} onChange={(e) => setForm({ ...form, test: e.target.checked })} /> Test link
            </label>
            <button type="submit" className="victory-btn-primary col-span-2 md:col-span-1">Create link</button>
          </form>
        </section>

        {report && (
          <>
            <section className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-full bg-victory-card p-1" role="radiogroup" aria-label="Attribution">
                {["first", "last"].map((t) => (
                  <button key={t} role="radio" aria-checked={touch === t} onClick={() => setTouch(t)}
                    className={`px-3 min-h-[36px] rounded-full text-sm ${touch === t ? "bg-victory-accent text-victory-bg" : "text-victory-muted"}`}>
                    {t === "first" ? "First touch (default)" : "Last touch"}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-victory-muted">
                <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} /> Include test data
              </label>
              <button onClick={csv} className="victory-btn-secondary w-auto px-4 min-h-[40px] flex items-center gap-2"><Download className="w-4 h-4" />CSV</button>
              <button onClick={purge} className="victory-btn-ghost w-auto px-4 min-h-[40px]">Remove test data</button>
            </section>
            <p className="text-victory-muted text-sm" data-testid="growth-touch-label">
              {report.touch_label}{report.includes_test ? " · INCLUDES TEST DATA" : ""}. Benchmark: {report.benchmark_per_1k} sign-ups per 1,000 views.
              Unknown-ref sign-ups: <b className="text-victory-text">{report.unknown_signups}</b> · no-ref sign-ups: <b className="text-victory-text">{report.no_ref_signups}</b> ·
              repeat sign-ups not counted: <b className="text-victory-text">{report.repeat_signups_not_counted}</b>
            </p>

            <h2 className="font-heading font-bold text-victory-text">By channel</h2>
            <Table rows={report.channels} cols={perfCols([["channel_type", "Channel type"], ["posts", "Posts"]])} />
            <h2 className="font-heading font-bold text-victory-text">By creator / channel</h2>
            <Table rows={report.creators} cols={perfCols([["channel_type", "Type"], ["handle", "Creator"], ["posts", "Posts"]])} />
            <h2 className="font-heading font-bold text-victory-text">By post / creative</h2>
            <Table rows={report.posts} cols={perfCols([["channel_type", "Type"], ["handle", "Creator"], ["platform", "Platform"],
              ["post", "Post ID"], ["hook", "Hook"], ["status", "Status"]])} />

            <h2 className="font-heading font-bold text-victory-text">Links and views</h2>
            <div className="space-y-2">
              {sources.map((s) => (
                <div key={s.source_id} className="victory-card p-3 flex flex-wrap items-center gap-3 text-sm">
                  <span className="text-victory-muted">{s.channel_type}{s.test ? " · TEST" : ""}</span>
                  <span className="text-victory-text font-semibold">{s.handle} · {s.post}</span>
                  <button onClick={() => navigator.clipboard?.writeText(s.link).then(() => toast.success("Copied"))}
                    className="flex items-center gap-1 text-victory-accent font-mono text-xs break-all"><Copy className="w-3 h-3 flex-shrink-0" />{s.link}</button>
                  <label className="text-xs text-victory-muted flex items-center gap-2 ml-auto">Views
                    <input defaultValue={s.views ?? ""} inputMode="numeric" onBlur={(e) => saveViews(s, e.target.value)}
                      className="w-28 px-2 min-h-[36px] rounded-lg bg-victory-card-highlight border border-victory-border text-victory-text" />
                  </label>
                  <span className="text-xs text-victory-muted">{s.views_updated_at ? `updated ${s.views_updated_at.slice(0, 10)}` : "views not entered"}</span>
                </div>
              ))}
            </div>

            <h2 className="font-heading font-bold text-victory-text">App funnel by cohort (after launch)</h2>
            <p className="text-victory-muted text-xs">Accounts stand in for downloads until App Store campaign data is linked. Paywall rate benchmark 75%+, paywall conversion 10%. Revenue is what the store reported; sandbox and founder accounts never count.</p>
            <Table rows={report.app_cohorts} cols={[["channel_type", "Type"], ["handle", "Creator"], ["views_label", "Views"], ["accounts", "Accounts"],
              ["downloads_per_1k", "Per 1,000 views"], ["paywall_rate", "Paywall rate", pct], ["paywall_conversion", "Paywall conv.", pct],
              ["trials", "Trials"], ["paying", "Paying"], ["annual", "Annual"], ["monthly", "Monthly"],
              ["gross", "Gross", (v) => Object.entries(v || {}).map(([c, n]) => `${c} ${n}`).join(", ") || "–"],
              ["net", "Net", (v) => Object.entries(v || {}).map(([c, n]) => `${c} ${n}`).join(", ") || "–"],
              ["cost_per_download", "Cost / account", gbp], ["cost_per_paying_user", "Cost / payer", gbp],
              ["d1_retention", "D1", (v) => (typeof v === "number" ? pct(v) : v)], ["d7_retention", "D7", (v) => (typeof v === "number" ? pct(v) : v)],
              ["d30_retention", "D30", (v) => (typeof v === "number" ? pct(v) : v)]]} />
            <p className="text-victory-muted text-xs">Bots dropped by this rule (user agent): <code className="code-text">{report.bot_rule}</code></p>
          </>
        )}
      </main>
    </div>
  );
}
