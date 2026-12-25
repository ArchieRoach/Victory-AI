import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { Instagram } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";

// The Promoter reads your Instagram numbers (backend/social.py): followers, posts and likes on your
// latest posts, once a day. Read only, never posts. Hidden until the Meta app is set up.
export function SocialNumbers({ promoterName }) {
  const [data, setData] = useState(null);
  const [params, setParams] = useSearchParams();
  const name = promoterName || tx("ui.team.promoterRole", "Promoter");

  const load = () => axios.get(`${API}/promoter/social`).then((r) => setData(r.data)).catch(() => setData(null));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const ig = params.get("ig");
    if (!ig) return;
    if (ig === "connected") toast.success(tx("ui.socialNumbers.connected", "Instagram connected. {{name}} can see your numbers now.", { name }));
    else if (ig === "no_account") toast.error(tx("ui.socialNumbers.noAccount", "No Instagram account was shared. Connect again and tick your Instagram account when Meta asks."));
    else toast.error(tx("ui.socialNumbers.failed", "Instagram didn’t connect. It needs a professional (creator or business) account."));
    params.delete("ig");
    setParams(params, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data?.available) return null;

  const connect = async () => {
    try {
      const r = await axios.get(`${API}/promoter/instagram/connect`);
      window.location.assign(r.data.url);
    } catch {
      toast.error(tx("ui.socialNumbers.connectFailed", "Couldn’t open Instagram. Try again."));
    }
  };
  const disconnect = async () => {
    await axios.delete(`${API}/promoter/instagram`).catch(() => {});
    load();
  };

  const ig = data.instagram;
  return (
    <section className="victory-card p-4 space-y-3" data-testid="social-numbers">
      <div className="flex items-center gap-2">
        <Instagram className="w-5 h-5 text-victory-accent" aria-hidden="true" />
        <p className="font-heading font-bold text-victory-text">{tx("ui.socialNumbers.title", "Your numbers")}</p>
      </div>
      {data.connected && data.needs_reconnect && (
        <div className="space-y-2" data-testid="ig-reconnect">
          <p className="text-victory-muted text-sm">{tx("ui.socialNumbers.expired", "Instagram stopped sharing your numbers. Reconnect to keep them up to date.")}</p>
          <button type="button" onClick={connect} className="victory-btn-secondary w-full">{tx("ui.socialNumbers.reconnect", "Reconnect Instagram")}</button>
        </div>
      )}
      {!data.connected ? (
        <>
          <p className="text-victory-muted text-sm">{tx("ui.socialNumbers.why", "Connect Instagram and {{name}} tracks your followers and what your posts get, so the advice is about your real numbers. Read only: nothing is ever posted.", { name })}</p>
          <button type="button" onClick={connect} className="victory-btn-secondary w-full" data-testid="ig-connect">
            {tx("ui.socialNumbers.connect", "Connect Instagram")}
          </button>
        </>
      ) : ig ? (
        <>
          <p className="text-victory-muted text-xs">@{ig.username}</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><p className="font-mono text-xl text-victory-text">{ig.followers}</p><p className="text-victory-muted text-xs">{tx("ui.socialNumbers.followers", "Followers")}</p></div>
            <div>
              <p className="font-mono text-xl text-victory-text">{ig.change_7d == null ? "–" : `${ig.change_7d > 0 ? "+" : ""}${ig.change_7d}`}</p>
              <p className="text-victory-muted text-xs">{tx("ui.socialNumbers.week", "This week")}</p>
            </div>
            <div><p className="font-mono text-xl text-victory-text">{ig.recent_likes}</p><p className="text-victory-muted text-xs">{tx("ui.socialNumbers.likes", "Likes, last {{n}} posts", { n: ig.recent_posts })}</p></div>
          </div>
          <button type="button" onClick={disconnect} className="text-victory-muted text-xs underline min-h-[44px]" data-testid="ig-disconnect">
            {tx("ui.socialNumbers.disconnect", "Disconnect Instagram")}
          </button>
        </>
      ) : (
        <p className="text-victory-muted text-sm">{tx("ui.socialNumbers.loading", "Your first numbers arrive within a day.")}</p>
      )}
    </section>
  );
}
