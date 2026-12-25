import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { API } from "@/App";
import { toast } from "sonner";
import { ArrowLeft, Swords, Check } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { STAMPS } from "@/lib/stamps";
import { analytics } from "@/lib/analytics";
import { tx } from "@/i18n/tx";
import { enterTo } from "@/lib/enterTo";
import { MerchStrip } from "@/components/pro/MerchStrip";

export default function RateRoundPage() {
  const { highlightId } = useParams();
  const navigate = useNavigate();
  const [hl,       setHl]       = useState(null);
  const [summary,  setSummary]  = useState(null);
  const [picked,   setPicked]   = useState(null);
  const [comment,  setComment]  = useState("");
  const [sending,  setSending]  = useState(false);
  const [done,     setDone]     = useState(false);
  const [missing,  setMissing]  = useState(false);
  const [params]  = useSearchParams();
  const autoDone  = useRef(false);

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/highlights/${highlightId}`),
      axios.get(`${API}/highlights/${highlightId}/stamps`),
    ]).then(([h, s]) => {
      setHl(h.data);
      setSummary(s.data);
      if (s.data.my_stamp) { setPicked(s.data.my_stamp); setDone(true); }
    }).catch(() => setMissing(true));
  }, [highlightId]);

  // One tap: tapping a stamp sends it. The optional line can follow and updates the same verdict.
  const submit = async (stamp = picked) => {
    if (!stamp) return;
    setPicked(stamp);
    setSending(true);
    try {
      const res = await axios.post(`${API}/highlights/${highlightId}/stamps`, { stamp, comment });
      setSummary((s) => ({ ...s, ...res.data }));
      setDone(true);
      analytics.capture("round_stamped", { stamp, with_comment: !!comment.trim() });
    } catch (err) {
      toast.error(err?.response?.data?.detail || tx("ui.rateRoundPage.couldnTSendYour", "Couldn't send your verdict"));
    }
    setSending(false);
  };

  // A quick-reply button on the push ("Clean") lands here with ?stamp=clean and sends it straight away.
  useEffect(() => {
    const k = params.get("stamp");
    if (!hl || done || autoDone.current || !STAMPS.some((x) => x.key === k)) return;
    autoDone.current = true;
    submit(k);
  }, [hl, done]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen bg-victory-bg pb-nav">
      <div className="sticky top-0 z-20 material-header">
        <header className="p-4 flex items-center gap-2 max-w-lg mx-auto">
          <button onClick={() => navigate(-1)} aria-label={tx("ui.rateRoundPage.goBack", "Go back")} className="w-11 h-11 -ml-2 flex items-center justify-center touch-target text-victory-muted hover:text-victory-text">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl font-heading font-extrabold text-victory-text">{tx("ui.rateRoundPage.rateTheRound", "Rate the round")}</h1>
            <p className="text-victory-muted text-sm truncate">
              {hl ? `${hl.streamer_name || "Your squad mate"} · ${hl.stream_title || "Round"}` : tx("ui.rateRoundPage.yourSquadWantsA", "Your squad wants a verdict")}
            </p>
          </div>
        </header>
      </div>

      <main className="max-w-lg mx-auto px-4 py-4 space-y-4">
        {missing && (
          <div className="flex flex-col items-center justify-center py-16 text-center px-6">
            <div className="w-16 h-16 rounded-2xl bg-victory-card-highlight flex items-center justify-center mb-4">
              <Swords className="w-8 h-8 text-victory-accent/60" />
            </div>
            <p className="text-victory-text font-bold text-lg mb-1">{tx("ui.rateRoundPage.thisRoundIsnT", "This round isn't available")}</p>
            <p className="text-victory-muted text-sm">{tx("ui.rateRoundPage.itMayHaveBeen", "It may have been deleted, or it wasn't sent to your squad.")}</p>
          </div>
        )}

        {!missing && !hl && <div className="skeleton-shimmer mx-auto w-full max-w-[240px] aspect-[9/16] rounded-2xl" />}

        {hl && (
          <>
            <div className="mx-auto w-full max-w-[240px] aspect-[9/16] rounded-2xl overflow-hidden bg-victory-card">
              <video src={hl.share_video_url} poster={hl.thumbnail_url} className="w-full h-full object-cover" autoPlay muted loop playsInline controls />
            </div>

            <p className="section-label">{tx("ui.rateRoundPage.yourVerdict", "Your verdict")}</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={tx("ui.rateRoundPage.pickAStamp", "Pick a stamp")}>
              {STAMPS.map(({ key, label, icon: Icon }) => {
                const active = picked === key;
                return (
                  <button
                    key={key}
                    role="radio"
                    aria-checked={active}
                    onClick={() => submit(key)}
                    disabled={sending}
                    className={`min-h-[52px] rounded-xl border flex items-center justify-center gap-2 font-heading font-bold text-sm transition-colors ${
                      active ? "bg-victory-card-highlight border-victory-accent text-victory-accent" : "bg-victory-card border-victory-border text-victory-text"
                    }`}
                  >
                    <Icon className="w-4 h-4" /> {label}
                  </button>
                );
              })}
            </div>

            <input
              className="victory-input w-full"
              placeholder={tx("ui.rateRoundPage.addALineOptional", "Add a line (optional)")}
              maxLength={80}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              onKeyDown={enterTo(() => submit(), !picked || sending)} enterKeyHint="send"
            />

            {done && comment.trim() && (
              <button onClick={() => submit()} disabled={sending} className="victory-btn-secondary disabled:opacity-50 flex items-center justify-center gap-2">
                <Check className="w-5 h-5" /> {sending ? tx("ui.rateRoundPage.sending", "Sending…") : tx("ui.rateRoundPage.sendLine", "Send your line")}
              </button>
            )}
            {!done && <p className="text-victory-muted text-xs text-center">{tx("ui.rateRoundPage.tapToSend", "Tap a stamp to send it.")}</p>}

            {done && summary && (
              <p className="text-victory-muted text-sm text-center animate-fade-in">
                <span className="font-mono text-victory-accent font-bold">{summary.count}</span> {tx("ui.rateRoundPage.of", "of")} {summary.sent_to} {tx("ui.rateRoundPage.squad", "squad")} {summary.sent_to === 1 ? tx("ui.rateRoundPage.mateHas", "mate has") : tx("ui.rateRoundPage.matesHave", "mates have")} {tx("ui.rateRoundPage.weighedIn", "weighed in")}
                {summary.verdict_in > 0 ? tx("ui.rateRoundPage.moreForTheVerdict", " · {{verdict_in}} more for the verdict", { verdict_in: summary.verdict_in }) : tx("ui.rateRoundPage.verdictRevealed", " · verdict revealed")}
              </p>
            )}
            {done && <MerchStrip sellerId={hl.streamer_id} />}
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
