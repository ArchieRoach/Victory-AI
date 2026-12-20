import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { API } from "@/App";
import { tx } from "@/i18n/tx";
import { analytics } from "@/lib/analytics";
import { NextFightCard } from "@/components/NextFightCard";
import { Ticket } from "lucide-react";
import { MerchStrip } from "@/components/pro/MerchStrip";

// The public fight page a fighter shares (and the poster's QR code opens). No sign-in needed:
// a fan who scanned a poster should reach the ticket button in one step.
export default function TicketsPage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [page, setPage] = useState(undefined);

  useEffect(() => {
    fetch(`${API}/fights/${encodeURIComponent(userId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) => { setPage(data); analytics.capture("fight_page_opened"); })
      .catch(() => setPage(null));
  }, [userId]);

  return (
    <div className="min-h-screen bg-victory-bg flex flex-col items-center justify-center p-6" data-testid="tickets-page">
      <div className="w-full max-w-md space-y-4">
        {page === undefined && <div className="skeleton-shimmer h-64 rounded-2xl" />}
        {page === null && (
          <div className="victory-card p-6 text-center space-y-3">
            <p className="text-victory-text font-heading font-bold text-lg">{tx("ui.ticketsPage.gone", "This fight isn't on sale here any more")}</p>
            <button onClick={() => navigate("/")} className="victory-btn-secondary w-full">{tx("ui.ticketsPage.openApp", "Open Victory AI")}</button>
          </div>
        )}
        {page && (
          <>
            <div className="flex items-center gap-3">
              {page.picture
                ? <img src={page.picture} alt="" className="w-16 h-16 rounded-2xl object-cover border border-victory-border flex-shrink-0" />
                : <div className="w-16 h-16 rounded-2xl border flex items-center justify-center bg-victory-card-highlight border-victory-border flex-shrink-0"><Ticket className="w-7 h-7 text-victory-orange" /></div>}
              <div className="min-w-0">
                <h1 className="text-2xl font-heading font-extrabold text-victory-text leading-tight truncate">{page.fighter}</h1>
                <p className="text-victory-muted text-sm">{tx("ui.ticketsPage.line", "Come and watch me fight")}</p>
              </div>
            </div>
            <NextFightCard userId={page.user_id} fight={page.fight} fighterName={page.fighter} />
            <MerchStrip sellerId={page.user_id} items={page.merch || []} title={tx("ui.ticketsPage.merch", "Wear their colours on fight night")} />
            <button type="button" onClick={() => navigate(`/profile/${encodeURIComponent(page.user_id)}`)} className="victory-btn-ghost w-full">
              {tx("ui.ticketsPage.train", "See {{name}}'s training on Victory AI", { name: page.fighter })}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
