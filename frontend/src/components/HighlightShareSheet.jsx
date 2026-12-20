import { useEffect, useRef, useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import axios from "axios";
import { API, useAuth } from "@/App";
import { toast } from "sonner";
import { X, Share2, Download, Link, Scissors, Flame, RotateCcw, Send, Users, Dumbbell, TrendingUp, Film } from "lucide-react";
import { analytics } from "@/lib/analytics";
import { fetchVideoFile, canShareFile, shareVideoFile, downloadFile, highlightCaption } from "@/lib/shareVideo";
import { SquadVerdict } from "@/components/SquadVerdict";
import { AskFounder } from "@/components/AskFounder";
import { tx } from "@/i18n/tx";

const POLL_MS = 4000;
const PENDING = ["clipping", "processing"];

export function HighlightShareSheet({ highlightId, initial = null, onClose, onChange }) {
  const { user } = useAuth();
  const [hl,        setHl]        = useState(initial);
  const [file,      setFile]      = useState(null);
  const [fileError, setFileError] = useState(false);
  const [busy,      setBusy]      = useState(null); // "share" | "save" | "post" | "retry"
  const [copied,    setCopied]    = useState(false);
  const [pollKey,   setPollKey]   = useState(0);
  const pollRef = useRef(null);

  const isOwner = hl && user && hl.streamer_id === user.user_id;
  const status  = hl?.status || "clipping";

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await axios.get(`${API}/highlights/${highlightId}`);
        if (cancelled) return;
        setHl(res.data);
        onChange?.(res.data);
        if (PENDING.includes(res.data.status)) pollRef.current = setTimeout(load, POLL_MS);
      } catch {
        if (!cancelled) pollRef.current = setTimeout(load, POLL_MS * 2);
      }
    };
    load();
    return () => { cancelled = true; clearTimeout(pollRef.current); };
    // onChange is a parent callback; re-polling on its identity would restart the loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightId, pollKey]);

  useEffect(() => {
    if (status !== "ready" || !hl?.share_video_url) return;
    let cancelled = false;
    setFileError(false);
    fetchVideoFile(hl.share_video_url, `victory-${hl.highlight_id}.mp4`)
      .then((f) => { if (!cancelled) setFile(f); })
      .catch(() => { if (!cancelled) setFileError(true); });
    return () => { cancelled = true; };
  }, [status, hl?.share_video_url, hl?.highlight_id]);

  const recordShare = async (target) => {
    analytics.capture("highlight_shared", { target, source: hl?.source });
    try {
      const res = await axios.post(`${API}/highlights/${highlightId}/share`, { target });
      setHl((h) => h && { ...h, share_count: res.data.share_count });
    } catch {}
  };

  const handleShare = async () => {
    if (!file) return;
    setBusy("share");
    try {
      const result = await shareVideoFile(file, { title: hl.stream_title || "Victory AI highlight", text: highlightCaption(hl) });
      if (result === "shared") await recordShare("native");
      if (result === "downloaded") {
        toast.success(tx("ui.highlightShareSheet.savedPostItFrom", "Saved — post it from your camera roll"));
        await recordShare("download");
      }
    } catch {
      toast.error(tx("ui.highlightShareSheet.couldnTOpenThe", "Couldn't open the share sheet — try Save video instead"));
    }
    setBusy(null);
  };

  const handleSave = async () => {
    if (!file) return;
    setBusy("save");
    downloadFile(file);
    toast.success(tx("ui.highlightShareSheet.videoSaved", "Video saved"));
    await recordShare("download");
    setBusy(null);
  };

  const handlePost = async () => {
    setBusy("post");
    try {
      const res = await axios.post(`${API}/highlights/${highlightId}/publish`, { caption: "" });
      setHl((h) => ({ ...h, post_id: res.data.post_id }));
      onChange?.({ ...hl, post_id: res.data.post_id });
      analytics.capture("highlight_posted", { source: hl?.source });
      toast.success(tx("ui.highlightShareSheet.postedToYourProfile", "Posted to your profile"));
    } catch (err) {
      toast.error(err?.response?.data?.detail || tx("ui.highlightShareSheet.couldnTPostTry", "Couldn't post — try again"));
    }
    setBusy(null);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/clip/${hl.post_id}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      await recordShare("link");
    } catch {
      toast.error(tx("ui.highlightShareSheet.couldNotCopyLink", "Could not copy link"));
    }
  };

  const toggleFilm = async () => {
    setBusy("film");
    try {
      const res = hl.on_fight_film
        ? await axios.delete(`${API}/fight-film/${highlightId}`)
        : await axios.post(`${API}/fight-film/${highlightId}`);
      setHl((h) => ({ ...h, on_fight_film: res.data.on_fight_film }));
      if (res.data.on_fight_film) {
        toast.success(tx("ui.highlightShareSheet.addedToYourFight", "Added to your Fight Film"));
        analytics.capture("fight_film_added", { source: hl?.source });
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || tx("ui.highlightShareSheet.couldnTUpdateYour", "Couldn't update your Fight Film"));
    }
    setBusy(null);
  };

  const handleRetry = async () => {
    setBusy("retry");
    try {
      await axios.post(`${API}/highlights/${highlightId}/retry`);
      setHl((h) => ({ ...h, status: "processing" }));
      setPollKey((k) => k + 1);
    } catch (err) {
      toast.error(err?.response?.data?.detail || tx("ui.highlightShareSheet.retryFailed", "Retry failed"));
    }
    setBusy(null);
  };

  const shareLabel = file && !canShareFile(file) ? "Download to share" : "Share video";

  return (
    <BottomSheet onClose={onClose} label={tx("ui.highlightShareSheet.shareHighlight", "Share highlight")} className="w-full max-w-lg mx-auto">
      {({ close }) => (
      <div className="overflow-y-auto min-h-0 flex-1">

        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-2 min-w-0">
            {hl?.source === "auto" ? (
              <span className="flex items-center gap-1 bg-victory-card-highlight text-victory-lime text-[10px] font-heading font-bold px-2 py-0.5 rounded-md border border-victory-border">
                <Flame className="w-3 h-3" /> {tx("ui.highlightShareSheet.autoHighlight", "AUTO HIGHLIGHT")}
              </span>
            ) : hl?.source === "training" ? (
              <span className="flex items-center gap-1 bg-victory-card-highlight text-victory-teal text-[10px] font-heading font-bold px-2 py-0.5 rounded-md border border-victory-border">
                <Dumbbell className="w-3 h-3" /> {tx("ui.highlightShareSheet.yourRound", "YOUR ROUND")}
              </span>
            ) : (
              <span className="flex items-center gap-1 bg-victory-card-highlight text-victory-muted text-[10px] font-heading font-bold px-2 py-0.5 rounded-md border border-victory-border">
                <Scissors className="w-3 h-3" /> {tx("ui.highlightShareSheet.clip", "CLIP")}
              </span>
            )}
            <p className="text-victory-muted text-xs truncate">{hl?.stream_title}</p>
          </div>
          <button onClick={() => close()} aria-label={tx("ui.highlightShareSheet.close", "Close")} className="w-11 h-11 -mr-2 flex items-center justify-center touch-target text-victory-muted hover:text-victory-text">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4">
          <div className="relative mx-auto w-full max-w-[240px] aspect-[9/16] rounded-2xl overflow-hidden bg-victory-card">
            {status === "ready" && hl?.share_video_url ? (
              <video
                src={hl.share_video_url}
                poster={hl.thumbnail_url}
                className="w-full h-full object-cover"
                autoPlay
                muted
                loop
                playsInline
              />
            ) : status === "failed" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 gap-3">
                <div className="w-12 h-12 rounded-2xl bg-victory-danger/10 border border-victory-danger/30 flex items-center justify-center">
                  <RotateCcw className="w-6 h-6 text-victory-danger" />
                </div>
                <p className="text-victory-text text-sm font-bold">{tx("ui.highlightShareSheet.thisOneDidnT", "This one didn't render")}</p>
                {isOwner && (
                  <button onClick={handleRetry} disabled={busy === "retry"} className="victory-btn-ghost w-auto px-4 text-sm min-h-[44px]">
                    {busy === "retry" ? tx("ui.highlightShareSheet.retrying", "Retrying…") : tx("ui.highlightShareSheet.tryAgain", "Try again")}
                  </button>
                )}
              </div>
            ) : (
              <div className="absolute inset-0">
                <div className="skeleton-shimmer absolute inset-0" />
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 gap-2">
                  <Scissors className="w-7 h-7 text-victory-lime" />
                  <p className="text-victory-text text-sm font-heading font-bold">
                    {status === "clipping" ? tx("ui.highlightShareSheet.capturingTheMoment", "Capturing the moment…") : tx("ui.highlightShareSheet.addingYourWatermark", "Adding your watermark…")}
                  </p>
                  <p className="text-victory-muted text-xs">{tx("ui.highlightShareSheet.usuallyUnderAMinute", "Usually under a minute. You can close this — it'll be in Highlights.")}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {hl?.source === "training" && hl.round_score != null && (
          <div className="flex items-center justify-center gap-4 px-4 pt-4">
            <div className="text-center">
              <p className="font-mono font-bold text-2xl text-victory-lime">{Number(hl.round_score).toFixed(1)}</p>
              <p className="text-victory-muted text-[11px]">{tx("ui.highlightShareSheet.aiScore", "AI score")}</p>
            </div>
            {hl.score_delta > 0 && (
              <>
                <div className="w-px h-8 bg-victory-border" />
                <div className="text-center">
                  <p className="font-mono font-bold text-2xl text-victory-teal flex items-center gap-1 justify-center">
                    <TrendingUp className="w-4 h-4" />+{Number(hl.score_delta).toFixed(1)}
                  </p>
                  <p className="text-victory-muted text-[11px]">{tx("ui.highlightShareSheet.sinceLastSession", "since last session")}</p>
                </div>
              </>
            )}
            <div className="w-px h-8 bg-victory-border" />
            <div className="text-center">
              <p className="font-mono font-bold text-2xl text-victory-text">{hl.share_count || 0}</p>
              <p className="text-victory-muted text-[11px]">{tx("ui.highlightShareSheet.shares", "shares")}</p>
            </div>
          </div>
        )}

        {hl?.peak_reactions > 0 && (
          <div className="flex items-center justify-center gap-4 px-4 pt-4">
            <div className="text-center">
              <p className="font-mono font-bold text-2xl text-victory-lime">{hl.peak_reactions}</p>
              <p className="text-victory-muted text-[11px]">{tx("ui.highlightShareSheet.reactionsAtOnce", "reactions at once")}</p>
            </div>
            <div className="w-px h-8 bg-victory-border" />
            <div className="text-center">
              <p className="font-mono font-bold text-2xl text-victory-text flex items-center gap-1 justify-center">
                <Users className="w-4 h-4 text-victory-muted" />{hl.peak_reactors}
              </p>
              <p className="text-victory-muted text-[11px]">{tx("ui.highlightShareSheet.peopleHyped", "people hyped")}</p>
            </div>
            <div className="w-px h-8 bg-victory-border" />
            <div className="text-center">
              <p className="font-mono font-bold text-2xl text-victory-text">{hl.share_count || 0}</p>
              <p className="text-victory-muted text-[11px]">{tx("ui.highlightShareSheet.shares", "shares")}</p>
            </div>
          </div>
        )}

        <div className="p-4 space-y-3 pb-8">
          <button
            onClick={handleShare}
            disabled={status !== "ready" || !file || busy === "share"}
            className="victory-btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Share2 className="w-5 h-5" />
            {status !== "ready" ? tx("ui.highlightShareSheet.rendering", "Rendering…") : !file && !fileError ? tx("ui.highlightShareSheet.preparingVideo", "Preparing video…") : shareLabel}
          </button>
          {fileError && (
            <p className="text-victory-muted text-xs text-center">{tx("ui.highlightShareSheet.couldnTLoadThe", "Couldn't load the video file. Check your connection and reopen this sheet.")}</p>
          )}
          <p className="text-victory-muted text-[11px] text-center">
            {tx("ui.highlightShareSheet.opensYourShareSheet", "Opens your share sheet: TikTok, Instagram, Snapchat, YouTube Shorts and more")}
          </p>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleSave}
              disabled={!file || busy === "save"}
              className="victory-btn-ghost flex items-center justify-center gap-2 min-h-[48px] text-sm disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> {tx("ui.highlightShareSheet.saveVideo", "Save video")}
            </button>
            {hl?.post_id ? (
              <button onClick={handleCopyLink} className="victory-btn-ghost flex items-center justify-center gap-2 min-h-[48px] text-sm">
                <Link className="w-4 h-4" /> {copied ? tx("ui.highlightShareSheet.copied", "Copied!") : tx("ui.highlightShareSheet.copyLink", "Copy link")}
              </button>
            ) : isOwner ? (
              <button
                onClick={handlePost}
                disabled={status !== "ready" || busy === "post"}
                className="victory-btn-ghost flex items-center justify-center gap-2 min-h-[48px] text-sm disabled:opacity-50"
              >
                <Send className="w-4 h-4" /> {busy === "post" ? tx("ui.highlightShareSheet.posting", "Posting…") : tx("ui.highlightShareSheet.postToFeed", "Post to feed")}
              </button>
            ) : (
              <div />
            )}
          </div>

          {isOwner && status === "ready" && (
            <button
              onClick={toggleFilm}
              disabled={busy === "film"}
              aria-pressed={!!hl.on_fight_film}
              className={`w-full min-h-[48px] rounded-xl border flex items-center justify-center gap-2 font-heading font-bold text-sm transition-colors disabled:opacity-50 ${
                hl.on_fight_film ? "bg-victory-card-highlight border-victory-lime text-victory-lime" : "bg-victory-card border-victory-border text-victory-text"
              }`}
            >
              <Film className="w-4 h-4" /> {hl.on_fight_film ? tx("ui.highlightShareSheet.onYourFightFilm", "On your Fight Film") : tx("ui.highlightShareSheet.addToYourFight", "Add to your Fight Film")}
            </button>
          )}

          {isOwner && status === "ready" && (
            <SquadVerdict highlightId={highlightId} sentToSquad={hl.sent_to_squad || 0} />
          )}
          {isOwner && status === "ready" && hl.source === "training" && (
            <AskFounder highlightId={highlightId} user={user} asked={!!hl.founder_requested_at} />
          )}
        </div>
      </div>
      )}
    </BottomSheet>
  );
}
