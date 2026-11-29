import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Copy, Instagram, Music2 } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";

// Sell your merch on Instagram/Facebook and TikTok Shop from the listings you already have.
// Instagram reads the feed link on a schedule; TikTok Shop takes the file as a bulk upload.
// Checkout stays in Victory AI, so Buyer Protection still applies.
export function MerchFeeds() {
  const [feeds, setFeeds] = useState(null);
  useEffect(() => {
    axios.get(`${API}/promoter/merch-feeds`).then((r) => setFeeds(r.data)).catch(() => setFeeds(false));
  }, []);
  if (!feeds) return null;

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast.success(tx("ui.merchFeeds.copied", "Link copied")); } catch {}
  };

  return (
    <section className="victory-card p-4 space-y-3" data-testid="merch-feeds">
      <div>
        <p className="text-victory-text font-heading font-bold">{tx("ui.merchFeeds.title", "Sell on Instagram and TikTok")}</p>
        <p className="text-victory-muted text-xs">{tx("ui.merchFeeds.line", "Your {{count}} listings, ready for Instagram Shopping and TikTok Shop. People buy here, so Buyer Protection still applies.", { count: feeds.items })}</p>
      </div>
      <div className="space-y-1">
        <p className="text-victory-text text-sm font-semibold flex items-center gap-2"><Instagram className="w-4 h-4" /> {tx("ui.merchFeeds.meta", "Instagram and Facebook")}</p>
        <p className="text-victory-muted text-xs">{tx("ui.merchFeeds.metaHow", "Commerce Manager → Catalogue → Data sources → Data feed → Scheduled feed. Paste this link and pick daily.")}</p>
        <button type="button" onClick={() => copy(feeds.meta_url)} className="victory-btn-ghost w-full flex items-center justify-center gap-2 text-sm" data-testid="feed-meta">
          <Copy className="w-4 h-4" /> {tx("ui.merchFeeds.copyMeta", "Copy Instagram feed link")}
        </button>
      </div>
      <div className="space-y-1">
        <p className="text-victory-text text-sm font-semibold flex items-center gap-2"><Music2 className="w-4 h-4" /> {tx("ui.merchFeeds.tiktok", "TikTok Shop")}</p>
        <p className="text-victory-muted text-xs">{tx("ui.merchFeeds.tiktokHow", "Seller Center → Products → Add products in bulk. Download this file and copy each column into TikTok's template.")}</p>
        <a href={feeds.tiktok_url} download className="victory-btn-ghost w-full flex items-center justify-center gap-2 text-sm" data-testid="feed-tiktok">
          <Copy className="w-4 h-4" /> {tx("ui.merchFeeds.downloadTiktok", "Download TikTok Shop file")}
        </a>
      </div>
    </section>
  );
}
