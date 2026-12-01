import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Download, Lock } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";
import { waitlistCsv } from "@/lib/waitlistCsv";

// Who joined the waitlist, for the founders only (backend: GET /api/admin/waitlist).
export default function AdminWaitlistPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    axios.get(`${API}/admin/waitlist`).then((r) => setData(r.data))
      .catch((e) => setData({ error: e?.response?.status === 403 ? "forbidden" : "failed" }));
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.entries || []).filter((e) => !s || e.email.toLowerCase().includes(s) || e.name.toLowerCase().includes(s));
  }, [data, q]);

  const download = () => {
    const blob = new Blob([waitlistCsv(data.entries)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `victory-waitlist-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="min-h-screen bg-victory-bg pb-16" data-testid="admin-waitlist">
      <header className="p-4 flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label={tx("ui.adminWaitlist.back", "Go back")}
          className="w-11 h-11 rounded-full flex items-center justify-center text-victory-text active:scale-90 motion-safe:transition-transform">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-heading font-extrabold text-victory-text leading-tight">{tx("ui.adminWaitlist.title", "Waitlist")}</h1>
          {data?.signups && (
            <p className="text-victory-muted text-xs">
              {tx("ui.adminWaitlist.counts", "{{total}} total · {{day}} in the last 24 hours · {{week}} this week",
                { total: data.signups.total, day: data.signups.last_24h, week: data.signups.last_7d })}
            </p>
          )}
        </div>
      </header>
      <main className="px-4 max-w-2xl mx-auto space-y-3">
        {data === null && <div className="skeleton-shimmer h-64 rounded-2xl" />}
        {data?.error === "forbidden" && (
          <div className="victory-card p-6 text-center space-y-2">
            <Lock className="w-6 h-6 text-victory-muted mx-auto" />
            <p className="text-victory-text font-semibold">{tx("ui.adminWaitlist.forbidden", "Only the founders can see this list.")}</p>
          </div>
        )}
        {data?.error === "failed" && <p className="text-victory-muted text-sm">{tx("ui.adminWaitlist.failed", "Couldn't load the list. Try again.")}</p>}
        {data?.entries && (
          <>
            <p className="text-victory-muted text-xs flex gap-2"><Lock className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              {tx("ui.adminWaitlist.privacy", "Private: people gave us these details to hear about the launch. Don't share them or add them to other lists. Every look at this page is logged.")}</p>
            {data.sources && (
              <div className="grid grid-cols-2 gap-3" data-testid="admin-waitlist-sources">
                {[["last_7d", tx("ui.adminWaitlist.sourcesWeek", "Where they came from: this week")],
                  ["all_time", tx("ui.adminWaitlist.sourcesAll", "Where they came from: all time")]].map(([k, label]) => (
                  <div key={k} className="victory-card p-3">
                    <p className="section-label mb-2">{label}</p>
                    {(data.sources[k] || []).length === 0 && <p className="text-victory-muted text-sm">{tx("ui.adminWaitlist.nobodyYet", "Nobody yet")}</p>}
                    {(data.sources[k] || []).map((r) => (
                      <div key={r.channel} className="flex justify-between text-sm py-0.5">
                        <span className="text-victory-text truncate">{r.channel}</span>
                        <span className="text-victory-lime font-mono font-bold">{r.count}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("ui.adminWaitlist.search", "Search name or email")}
                className="victory-input flex-1" data-testid="admin-waitlist-search" />
              <button type="button" onClick={download} className="victory-btn-secondary flex items-center gap-2 px-4" data-testid="admin-waitlist-csv">
                <Download className="w-4 h-4" /> CSV
              </button>
            </div>
            <div className="victory-card divide-y divide-victory-border">
              {list.map((e) => (
                <div key={e.email} className="p-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-victory-text font-semibold truncate">{e.name || tx("ui.adminWaitlist.noName", "No name given")}</p>
                    <p className="text-victory-muted text-sm truncate">{e.email}{e.phone ? ` · ${e.phone}` : ""}</p>
                    <p className="text-victory-teal text-xs truncate">
                      {tx("ui.adminWaitlist.from", "From")}: {e.source?.channel || tx("ui.adminWaitlist.unknownSource", "unknown (joined before tracking)")}
                      {e.source?.utm_campaign ? ` · ${e.source.utm_campaign}` : ""}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-victory-muted text-xs font-mono">{e.joined.slice(0, 10)}</p>
                    {e.founder && <p className="text-victory-lime text-[11px] font-bold">{tx("ui.adminWaitlist.founder", "Founder spot")}</p>}
                    {e.unsubscribed && <p className="text-victory-muted text-[11px]">{tx("ui.adminWaitlist.unsubscribed", "Unsubscribed")}</p>}
                  </div>
                </div>
              ))}
              {list.length === 0 && <p className="p-4 text-victory-muted text-sm">{tx("ui.adminWaitlist.none", "Nobody matches that search.")}</p>}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
