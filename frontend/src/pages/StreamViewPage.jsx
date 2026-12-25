import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "@/App";
import { toast } from "sonner";
import { optimistic } from "@/lib/optimistic";
import { ArrowLeft, Radio, Users, Scissors, Zap, Gift, Smile, UserPlus, UserCheck, X, Share2, Flag } from "lucide-react";
import { ShareSheet } from "@/components/ShareSheet";
import { ReportModal } from "@/components/ReportModal";
import LivePlayer from "@/components/LivePlayer";
import LiveChat from "@/components/LiveChat";
import { FantasySidecar, fantasyEnabled, fantasyAdminAllowed } from "@/components/fantasy/FantasySidecar";
import { TipModal }           from "@/components/streaming/TipModal";
import { PunchAlert }         from "@/components/streaming/PunchAlert";
import { TopKnockouts }       from "@/components/streaming/TopKnockouts";
import { GiftSubModal }       from "@/components/streaming/GiftSubModal";
import { SponsorBanner }      from "@/components/streaming/SponsorBanner";
import { TokenPurchaseModal } from "@/components/streaming/TokenPurchaseModal";
import { EmoteShop }          from "@/components/streaming/EmoteShop";
import { HypeOverlay }        from "@/components/streaming/HypeOverlay";
import { HighlightShareSheet } from "@/components/HighlightShareSheet";
import { tx } from "@/i18n/tx";
import { RollingNumber } from "@/components/RollingNumber";

const TYPE_COLORS = {
  training: "bg-victory-card-highlight text-victory-teal",
  sparring:  "bg-victory-card-highlight text-victory-accent",
  smoker:    "bg-victory-card-highlight text-victory-orange",
  bout:      "bg-victory-card-highlight text-victory-danger",
};

export default function StreamViewPage() {
  const { streamId } = useParams();
  const navigate     = useNavigate();
  const { user }     = useAuth();

  const [stream,       setStream]       = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [loadError,    setLoadError]    = useState(null);
  const [clipping,     setClipping]     = useState(false);
  const [tokenBalance, setTokenBalance] = useState(0);
  const [following,    setFollowing]    = useState(false);
  const [followBusy,   setFollowBusy]   = useState(false);

  // Clip + share flow
  const [clipPost,       setClipPost]       = useState(null);   // saved clip post
  const [showClipModal,  setShowClipModal]  = useState(false);
  const [clipCaption,    setClipCaption]    = useState("");
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [openHighlightId, setOpenHighlightId] = useState(null);

  // Hype taps + auto highlights
  const hypeSendRef = useRef(null);
  const [hypeBurst,     setHypeBurst]     = useState(null);
  const [lastHighlight, setLastHighlight] = useState(null);

  // Modal visibility
  const [showTip,     setShowTip]     = useState(false);
  const [showGift,    setShowGift]    = useState(false);
  const [showTopUp,   setShowTopUp]   = useState(false);
  const [showEmotes,  setShowEmotes]  = useState(false);
  const [showReport,  setShowReport]  = useState(false);
  // Chat | Fantasy switcher under the player (Fantasy only when the flag is on).
  const [sideTab,     setSideTab]     = useState("chat");
  const showFantasy = fantasyEnabled();

  // PunchAlert queue: array of tip/gift events awaiting display
  const [alertQueue, setAlertQueue] = useState([]);
  // Trigger for leaderboard refresh on each new tip
  const [tipTick, setTipTick] = useState(0);

  const streamStartRef = useRef(Date.now());

  // ── Fetch stream + token balance ──────────────────────────────────────────
  useEffect(() => {
    const fetchAll = async () => {
      try {
        // Stream is required; the token balance is best-effort and must not block the page.
        const streamRes = await axios.get(`${API}/streams/${streamId}`);
        setStream(streamRes.data);
        setLoadError(null);
        streamStartRef.current = Date.now();
        axios.get(`${API}/tokens/balance`)
          .then((r) => setTokenBalance(r.data.balance))
          .catch(() => {});
        // Load follow state for this streamer
        if (streamRes.data.user_id && streamRes.data.user_id !== user?.user_id) {
          try {
            const profileRes = await axios.get(`${API}/users/${streamRes.data.user_id}/profile`);
            setFollowing(profileRes.data.is_following);
          } catch {}
        }
      } catch (err) {
        const status = err?.response?.status;
        if (status === 404) {
          toast.error(tx("ui.streamViewPage.streamNotFound", "Stream not found."));
          navigate("/live");
        } else if (status === 403) {
          setLoadError("This stream is private.");
        } else {
          setLoadError("Couldn't load this stream. Check your connection and try again.");
        }
      } finally {
        setLoading(false);
      }
    };
    fetchAll();

    const poll = setInterval(async () => {
      try {
        const res = await axios.get(`${API}/streams/${streamId}`);
        setStream((prev) => prev ? { ...prev, viewer_count: res.data.viewer_count, status: res.data.status } : prev);
      } catch {}
    }, 30_000);
    return () => clearInterval(poll);
  }, [streamId, navigate]);

  // ── WebSocket event handlers ──────────────────────────────────────────────
  const handleTipEvent = useCallback((data) => {
    setAlertQueue((q) => [...q, { ...data, _key: data.tip_id || Date.now() }]);
    setTipTick((n) => n + 1);
    // Balance is refreshed via handleTipSuccess after the API call confirms — no optimistic deduction
  }, []);

  const handleGiftEvent = useCallback((data) => {
    setAlertQueue((q) => [...q, { ...data, type: "gift_sub", _key: `gift-${Date.now()}` }]);
  }, []);

  const handleHypeBurst = useCallback((data) => {
    setHypeBurst({ count: data.count || 0, meter: data.meter || null, key: Date.now() });
  }, []);

  const handleHighlight = useCallback((data) => {
    setLastHighlight({ ...data, key: Date.now() });
  }, []);

  const sendHype = useCallback(() => hypeSendRef.current?.() ?? false, []);

  const dismissAlert = useCallback((event) => {
    setAlertQueue((q) => q.filter((e) => e._key !== event._key));
  }, []);

  // ── Clip handler ──────────────────────────────────────────────────────────
  const handleClip = async () => {
    if (!stream?.playback_id) return;
    setClipping(true);
    const end = Date.now();
    try {
      const res = await axios.post(`${API}/streams/${streamId}/clip`, null, {
        params: { start_time: end - 30_000, end_time: end },
      });
      setClipPost(res.data);
      setClipCaption(res.data.caption || "");
      setShowClipModal(true);
    } catch {
      toast.error(tx("ui.streamViewPage.clipFailedTryAgain", "Clip failed — try again."));
    } finally {
      setClipping(false);
    }
  };

  const handleClipShare = async () => {
    setShowClipModal(false);
    if (clipPost?.highlight_id) setOpenHighlightId(clipPost.highlight_id);
    else setShowShareSheet(true);
  };

  const handleClipDismiss = () => {
    setShowClipModal(false);
    toast.success(tx("ui.streamViewPage.clipSavedToYour", "Clip saved to your profile!"));
  };

  // ── Follow / unfollow the streamer ───────────────────────────────────────
  const handleFollow = async () => {
    if (!stream?.user_id || followBusy) return;
    setFollowBusy(true);
    const was = following;
    await optimistic({
      apply: () => setFollowing(!was),
      rollback: () => setFollowing(was),
      request: () => (was ? axios.delete(`${API}/follows/${stream.user_id}`) : axios.post(`${API}/follows/${stream.user_id}`)),
      onError: (err) => toast.error(err?.response?.data?.detail || (was ? tx("ui.streamViewPage.couldnTUnfollowTry", "Couldn't unfollow. Try again.") : tx("ui.streamViewPage.couldnTFollowTry", "Couldn't follow. Try again."))),
    });
    setFollowBusy(false);
  };

  // ── After successful tip, refresh balance ─────────────────────────────────
  const handleTipSuccess = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/tokens/balance`);
      setTokenBalance(res.data.balance);
    } catch {}
  }, []);

  // ── Render ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-victory-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!stream) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-victory-muted">{loadError || tx("ui.streamViewPage.streamUnavailable", "Stream unavailable.")}</p>
        <button
          onClick={() => navigate("/live")}
          className="px-6 py-2 rounded-full bg-victory-accent text-black font-semibold"
        >
          {tx("ui.streamViewPage.backToLive", "Back to live")}
        </button>
      </div>
    );
  }

  const isLive = stream.status === "live";

  return (
    <div className="min-h-screen bg-black flex flex-col">

      {/* ── Punch alert overlay (renders above everything) ── */}
      <PunchAlert events={alertQueue} onDismiss={dismissAlert} />

      {/* ── Clip saved modal ── */}
      {showClipModal && clipPost && (
        <div className="fixed inset-0 z-50 flex items-end" onClick={handleClipDismiss}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className="relative w-full bg-victory-bg rounded-t-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-victory-border mx-auto" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
                <Scissors className="w-5 h-5 text-victory-accent" />
              </div>
              <div>
                <p className="text-victory-text font-bold">{tx("ui.streamViewPage.clipSaved", "Clip saved!")}</p>
                <p className="text-victory-muted text-xs">{tx("ui.streamViewPage.shareItToStart", "Share it to start trending")}</p>
              </div>
              <button onClick={handleClipDismiss} aria-label={tx("ui.streamViewPage.dismiss", "Dismiss")} className="w-11 h-11 -my-3 -mr-2 ml-auto flex items-center justify-center touch-target text-victory-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex gap-3">
              <button
                onClick={handleClipShare}
                className="flex-1 flex items-center justify-center gap-2 bg-victory-accent text-victory-bg font-bold py-3 rounded-xl"
              >
                <Share2 className="w-4 h-4" /> {tx("ui.streamViewPage.shareNow", "Share Now")}
              </button>
              <button
                onClick={handleClipDismiss}
                className="flex-1 victory-btn-ghost py-3 text-sm"
              >
                {tx("ui.streamViewPage.later", "Later")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Share sheet ── */}
      {showShareSheet && clipPost && (
        <ShareSheet
          post={clipPost}
          onClose={() => { setShowShareSheet(false); toast.success(tx("ui.streamViewPage.clipShared", "Clip shared!")); }}
          onShared={() => {}}
        />
      )}

      {openHighlightId && (
        <HighlightShareSheet highlightId={openHighlightId} onClose={() => setOpenHighlightId(null)} />
      )}

      {/* ── Top bar ── */}
      <div className="flex items-center gap-3 px-4 py-3 bg-black/80">
        <button onClick={() => navigate("/live")} aria-label={tx("ui.streamViewPage.goBack", "Go back")} className="w-11 h-11 -mx-2 flex items-center justify-center touch-target text-victory-muted hover:text-victory-text flex-shrink-0">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {isLive && (
              <span className="flex items-center gap-1 bg-victory-danger text-white text-xs font-bold px-2 py-1 rounded">
                <Radio className="w-3 h-3" /> {tx("ui.streamViewPage.live", "LIVE")}
              </span>
            )}
            {stream.type && (
              <span className={`text-xs font-medium px-2 py-1 rounded capitalize ${TYPE_COLORS[stream.type] || "bg-victory-border text-victory-muted"}`}>
                {stream.type}
              </span>
            )}
          </div>
          <h1 className="text-victory-text font-semibold text-sm truncate mt-1">{stream.title}</h1>
        </div>
        <div className="flex items-center gap-1 text-victory-muted text-xs flex-shrink-0">
          <Users className="w-3.5 h-3.5" />
          {/* Rolls on change so viewers see the count move (change blindness), without a pop. */}
          <RollingNumber value={stream.viewer_count} />
        </div>
        <button
          onClick={() => setShowReport(true)}
          aria-label={tx("ui.streamViewPage.reportStream", "Report stream")}
          className="w-11 h-11 -mx-2 flex items-center justify-center touch-target text-victory-muted hover:text-victory-danger flex-shrink-0"
        >
          <Flag className="w-4 h-4" />
        </button>
      </div>

      {showReport && (
        <ReportModal contentType="stream" contentId={streamId} onClose={() => setShowReport(false)} />
      )}

      {/* ── Sponsor banner (above video) — Pro subscribers are ad-free ── */}
      {!user?.has_subscription && <SponsorBanner simulateAd={false} />}

      {/* ── Video player ── */}
      <div className="relative">
        <LivePlayer playbackId={stream.playback_id} autoPlay />
        {isLive && (
          <HypeOverlay
            onHype={sendHype}
            burst={hypeBurst}
            highlight={lastHighlight}
            onOpenHighlight={setOpenHighlightId}
            disabled={stream.user_id === user?.user_id}
          />
        )}
      </div>

      {/* ── Stream info bar ── */}
      <div className="bg-victory-bg px-4 py-3 border-b border-victory-border">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {stream.user_avatar ? (
              <img src={stream.user_avatar} alt={stream.user_name} className="w-8 h-8 rounded-full object-cover border border-victory-border flex-shrink-0" onError={(e) => { e.target.style.display = "none"; }} />
            ) : (
              <div className="w-8 h-8 rounded-full bg-victory-card-highlight flex items-center justify-center text-victory-accent text-sm font-bold flex-shrink-0">
                {(stream.display_name || stream.user_name || "F")[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-victory-text text-sm font-semibold truncate">{stream.display_name || stream.user_name}</p>
              {stream.weight_class && (
                <p className="text-victory-muted text-xs">{stream.weight_class} · {stream.category}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Follow button — only shown for other people's streams */}
            {stream.user_id !== user?.user_id && (
              <button
                onClick={handleFollow}
                className={`flex items-center gap-1 touch-target px-3 rounded-xl border transition-colors disabled:opacity-50 text-xs font-bold ${
                  following
                    ? "border-victory-border text-victory-muted hover:border-victory-danger hover:text-victory-danger"
                    : "border-victory-accent text-victory-accent hover:bg-victory-card-highlight"
                }`}
              >
                {following ? <UserCheck className="w-3 h-3" /> : <UserPlus className="w-3 h-3" />}
                {following ? tx("ui.streamViewPage.following", "Following") : tx("ui.streamViewPage.follow", "Follow")}
              </button>
            )}

            {/* Token balance chip — tap to top up */}
            <button
              onClick={() => setShowTopUp(true)}
              className="flex items-center gap-1 touch-target bg-victory-card-highlight text-victory-accent text-xs font-mono font-bold px-3 rounded-full hover:bg-victory-card-highlight transition-colors"
            >
              <Zap className="w-3 h-3" />
              {tokenBalance.toLocaleString()}
            </button>

            {/* Emotes shop button */}
            <button
              onClick={() => setShowEmotes(true)}
              className="flex items-center gap-2 touch-target border border-victory-border text-victory-text text-xs rounded-lg px-3 hover:border-victory-accent transition-colors"
            >
              <Smile className="w-3.5 h-3.5" />
              {tx("ui.streamViewPage.emotes", "Emotes")}
            </button>

            {isLive && user?.has_subscription && (
              <button
                onClick={handleClip}
                disabled={clipping}
                className="flex items-center gap-2 touch-target border border-victory-border text-victory-text text-xs rounded-lg px-3 hover:border-victory-accent transition-colors disabled:opacity-50"
              >
                <Scissors className="w-3.5 h-3.5" />
                {clipping ? tx("ui.streamViewPage.saving", "Saving...") : tx("ui.streamViewPage.clip30s", "Clip 30s")}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Chat / Fantasy section ── */}
      <div className="flex-1 bg-victory-bg p-3 space-y-3">
        {showFantasy && (
          <div className="flex gap-2" role="tablist" aria-label={tx("ui.streamViewPage.sidePanel", "Side panel")}>
            {[["chat", "Chat"], ["fantasy", "Fantasy"]].map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={sideTab === key}
                onClick={() => setSideTab(key)}
                className={`filter-pill ${sideTab === key ? "filter-pill-active" : "filter-pill-inactive"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Fantasy sidecar. REAL BACKEND: pass the card this stream is showing, e.g.
            cardId={stream.fight_card_id}, and forward "fantasy.*" WebSocket messages
            (see lib/fantasyService.js). */}
        {showFantasy && sideTab === "fantasy" && (
          <FantasySidecar user={user} showAdmin={fantasyAdminAllowed()} />
        )}

        {/* Chat stays mounted while Fantasy is open so its WebSocket, tips and hype keep working. */}
        <div className={showFantasy && sideTab === "fantasy" ? "hidden" : "space-y-3"}>
        {/* Leaderboard widget */}
        <TopKnockouts streamId={streamId} refreshTrigger={tipTick} />

        {/* Chat */}
        <LiveChat
          streamId={streamId}
          streamOwnerId={stream?.user_id}
          user={user}
          className="h-full"
          onTipEvent={handleTipEvent}
          onGiftEvent={handleGiftEvent}
          onTipClick={() => setShowTip(true)}
          onGiftClick={() => setShowGift(true)}
          hypeSendRef={hypeSendRef}
          onHypeBurst={handleHypeBurst}
          onHighlight={handleHighlight}
        />

        {/* Token top-up prompt if balance is low */}
        {tokenBalance < 50 && (
          <button
            onClick={() => setShowTopUp(true)}
            className="w-full touch-target rounded-xl border border-victory-border text-victory-accent text-xs font-semibold flex items-center justify-center gap-2 hover:bg-victory-card-highlight transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            {tx("ui.streamViewPage.topUpTokensTo", "Top up tokens to tip the streamer")}
          </button>
        )}
        </div>
      </div>

      {/* ── Modals ── */}
      {showTip && (
        <TipModal
          streamId={streamId}
          balance={tokenBalance}
          onClose={() => setShowTip(false)}
          onSuccess={handleTipSuccess}
          onTopUp={() => setShowTopUp(true)}
        />
      )}
      {showGift && (
        <GiftSubModal
          streamId={streamId}
          onClose={() => setShowGift(false)}
        />
      )}
      {showTopUp && (
        <TokenPurchaseModal
          onClose={() => setShowTopUp(false)}
        />
      )}
      {showEmotes && stream && (
        <EmoteShop
          streamOwnerId={stream.user_id}
          tokenBalance={tokenBalance}
          onClose={() => setShowEmotes(false)}
          onBalanceChange={(delta) => setTokenBalance((b) => Math.max(0, b + delta))}
        />
      )}
    </div>
  );
}
