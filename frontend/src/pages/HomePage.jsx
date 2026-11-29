import { WelcomeBack } from "@/components/home/WelcomeBack";
import { TeamCards } from "@/components/TeamCards";
import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { formatDistanceToNow } from "date-fns";
import { API, useAuth } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { toast } from "sonner";
import {
  Bell, Heart, MessageCircle, Users,
  Send, Tv, ChevronDown, ChevronUp, Zap, Gift, Share2, Flame, Flag, Footprints,
} from "lucide-react";
import { ShareSheet } from "@/components/ShareSheet";
import { Walkthrough } from "@/components/Walkthrough";
import { StreakFlame } from "@/components/StreakFlame";
import { ReportModal } from "@/components/ReportModal";
import { PartnerCondition } from "@/components/PartnerCondition";
import { PartnerBuddy } from "@/components/PartnerBuddy";
import { JourneyCard } from "@/components/JourneyCard";
import { OneRoundButton } from "@/components/home/OneRoundButton";
import { TimerCard } from "@/components/home/TimerCard";
import { WeekPlanCard } from "@/components/home/WeekPlanCard";
import { EpicWinCard } from "@/components/home/EpicWinCard";
import { DriveCards } from "@/components/home/DriveCards";
import { NextUnlock, TipForNewcomer, PassItOn } from "@/components/home/NewcomerCards";
import { ComingUp, OracleCard, WrappedCard } from "@/components/home/ComingUp";
import { useUnlocks, isUnlocked } from "@/lib/unlocks";
import { CoachMark } from "@/components/CoachMark";
import { STYLE_STORAGE_KEY, withArticle } from "@/lib/fighterStyle";
import { tx } from "@/i18n/tx";

// ── Helpers ───────────────────────────────────────────────────────────────────
function timeAgo(str) {
  try { return formatDistanceToNow(new Date(str), { addSuffix: true }); }
  catch { return ""; }
}

function fmtViewers(n = 0) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

// ── Training tips injected into the For You feed every 8 posts ───────────────
const TRAINING_TIPS = [
  { get title() { return tx("ui.homePage.stanceCheck", "Stance Check"); },       get body() { return tx("ui.homePage.feetShoulderWidthApart", "Feet shoulder-width apart. Lead foot pointed forward, rear foot turned 45°. Weight on the balls of your feet."); } },
  { get title() { return tx("ui.homePage.theJabIsKing", "The Jab is King"); },    get body() { return tx("ui.homePage.yourJabSetsEverything", "Your jab sets everything up. Throw it with your shoulder, not just your arm — rotate and snap."); } },
  { get title() { return tx("ui.homePage.breatheOut", "Breathe Out"); },        get body() { return tx("ui.homePage.exhaleSharplyOnEvery", "Exhale sharply on every punch. It engages your core and resets your breathing rhythm automatically."); } },
  { get title() { return tx("ui.homePage.eyesOnTheChest", "Eyes on the Chest"); },  get body() { return tx("ui.homePage.watchTheChestNot", "Watch the chest, not the eyes. The chest telegraphs every punch and you'll see the whole body in peripheral vision."); } },
  { get title() { return tx("ui.homePage.returnToGuard", "Return to Guard"); },    get body() { return tx("ui.homePage.everyCombinationShouldEnd", "Every combination should end with both hands back at your chin. Punching out then dropping them costs you."); } },
  { get title() { return tx("ui.homePage.useYourLegs", "Use Your Legs"); },      get body() { return tx("ui.homePage.powerComesFromThe", "Power comes from the ground up — push off your rear foot on the cross, pivot on your lead foot on the hook."); } },
  { get title() { return tx("ui.homePage.headMovement", "Head Movement"); },      get body() { return tx("ui.homePage.afterYouPunchMove", "After you punch, move your head. A stationary fighter is an easy target."); } },
];

// ── Notification icon + copy ──────────────────────────────────────────────────
const NOTIF_META = {
  like:    { icon: Heart,   color: "text-red-400",          text: (n) => `${n.actor_name} liked your post` },
  comment: { icon: MessageCircle, color: "text-sky-400",    text: (n) => `${n.actor_name} commented: "${n.text?.slice(0, 60)}${n.text?.length > 60 ? "…" : ""}"` },
  tip:     { icon: Zap,     color: "text-victory-lime",     text: (n) => `${n.actor_name} tipped you ${n.amount?.toLocaleString()} tokens${n.message ? ` · "${n.message}"` : ""}` },
  gift_sub:{ icon: Gift,    color: "text-violet-400",       text: (n) => `${n.actor_name} gifted ${n.count || 1} sub${(n.count || 1) > 1 ? "s" : ""}` },
  streak_cheer: { icon: Flame, color: "text-orange-400",    text: (n) => `${n.actor_name} cheered your streak` },
  run_club_invite: { icon: Footprints, color: "text-victory-lime", text: (n) => tx("ui.homePage.runClubInvite", "{{name}} invited you to a run club. Tap to see it.", { name: n.actor_name || tx("ui.homePage.yourCoach", "Your coach") }) },
};

// ── Feed card: Live Stream ────────────────────────────────────────────────────
function LiveStreamFeedCard({ stream }) {
  const navigate = useNavigate();
  const isLive   = stream.status === "live";
  const name     = stream.display_name || stream.user_name || "Fighter";

  return (
    <button
      onClick={() => navigate(`/stream/${stream.stream_id}`)}
      className="w-full text-left group"
    >
      <div className="relative w-full aspect-video bg-gradient-to-br from-[#1a1a2e] to-black overflow-hidden rounded-none">
        {stream.user_avatar ? (
          <img src={stream.user_avatar} alt={name}
            className="absolute inset-0 w-full h-full object-cover opacity-30 group-hover:opacity-40 transition-opacity"
            onError={(e) => { e.target.style.display = "none"; }}
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />

        {/* Centre avatar */}
        <div className="absolute inset-0 flex items-center justify-center">
          {stream.user_avatar ? (
            <img src={stream.user_avatar} alt={name} className="w-16 h-16 rounded-full object-cover border-2 border-white/30 shadow-xl" onError={(e) => { e.target.style.display = "none"; }} />
          ) : (
            <div className="w-16 h-16 rounded-full bg-victory-lime/20 flex items-center justify-center text-victory-lime text-2xl font-bold">
              {name[0].toUpperCase()}
            </div>
          )}
        </div>

        {/* Badges */}
        <div className="absolute top-3 left-3 flex items-center gap-2">
          {isLive ? (
            <span className="flex items-center gap-1.5 bg-red-500 text-white text-xs font-bold px-2.5 py-1 rounded shadow">
              <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />{tx("ui.homePage.live", "LIVE")}
            </span>
          ) : (
            <span className="bg-white/20 backdrop-blur-sm text-white text-xs font-semibold px-2.5 py-1 rounded">
              {tx("ui.homePage.recent", "Recent")}
            </span>
          )}
          {stream.category && (
            <span className={`text-xs font-semibold px-2 py-0.5 rounded backdrop-blur-sm ${
              stream.category === "Professional" ? "bg-victory-lime text-black" : "bg-white/20 text-white"
            }`}>{stream.category}</span>
          )}
          {stream.weight_class && (
            <span className="bg-black/50 backdrop-blur-sm text-white text-xs px-2 py-0.5 rounded">
              {stream.weight_class}
            </span>
          )}
        </div>

        {/* Viewer count */}
        {isLive && (
          <div className="absolute top-3 right-3 flex items-center gap-1 bg-black/60 backdrop-blur-sm text-white text-xs px-2 py-1 rounded">
            <Users className="w-3 h-3" />
            {fmtViewers(stream.viewer_count)}
          </div>
        )}
      </div>

      {/* Info row */}
      <div className="flex items-center gap-3 px-4 py-3 bg-victory-card border-b border-victory-border">
        {stream.user_avatar ? (
          <img src={stream.user_avatar} alt={name} className="w-9 h-9 rounded-full object-cover border border-victory-border flex-shrink-0" onError={(e) => { e.target.style.display = "none"; }} />
        ) : (
          <div className="w-9 h-9 rounded-full bg-victory-lime/20 flex items-center justify-center text-victory-lime text-sm font-bold flex-shrink-0">
            {name[0].toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-victory-text font-semibold text-sm truncate">{stream.title || tx("ui.homePage.liveBoxingSession", "Live Boxing Session")}</p>
          <p className="text-victory-muted text-xs truncate">{name}</p>
        </div>
        <span className={`flex-shrink-0 text-xs font-bold px-2.5 py-1 rounded ${
          isLive ? "bg-red-500/20 text-red-400 border border-red-500/30" : "bg-victory-border text-victory-muted"
        }`}>
          {isLive ? tx("ui.homePage.watchNow", "Watch Now") : tx("ui.homePage.replay", "Replay")}
        </span>
      </div>
    </button>
  );
}

// ── Feed card: Post / Clip ────────────────────────────────────────────────────
function PostFeedCard({ post, onLike, onShareUpdate, currentUserId }) {
  const navigate = useNavigate();
  const [showComments, setShowComments] = useState(false);
  const [comments,     setComments]     = useState([]);
  const [loadingCmts,  setLoadingCmts]  = useState(false);
  const [commentText,  setCommentText]  = useState("");
  const [submitting,   setSubmitting]   = useState(false);
  const [shareTarget,  setShareTarget]  = useState(null);
  const [reportTarget, setReportTarget] = useState(null); // { type, id } | null

  const authorName  = post.author?.display_name || post.author?.name || "Fighter";
  const shareCount  = post.share_count || 0;
  const isViral     = shareCount >= 50;

  const toggleComments = async () => {
    if (!showComments && comments.length === 0) {
      setLoadingCmts(true);
      try {
        const res = await axios.get(`${API}/posts/${post.post_id}/comments`);
        setComments(res.data);
      } catch {} finally { setLoadingCmts(false); }
    }
    setShowComments((v) => !v);
  };

  const submitComment = async () => {
    if (!commentText.trim()) return;
    setSubmitting(true);
    try {
      const res = await axios.post(`${API}/posts/${post.post_id}/comments`, { text: commentText.trim() });
      setComments((c) => [...c, res.data]);
      setCommentText("");
    } catch { toast.error(tx("ui.homePage.couldNotPostComment", "Could not post comment")); }
    finally { setSubmitting(false); }
  };

  return (
    <article className="bg-victory-card border-b border-victory-border">
      {shareTarget && (
        <ShareSheet
          post={shareTarget}
          onClose={() => setShareTarget(null)}
          onShared={(count) => onShareUpdate?.(post.post_id, count)}
        />
      )}
      {reportTarget && (
        <ReportModal
          contentType={reportTarget.type}
          contentId={reportTarget.id}
          onClose={() => setReportTarget(null)}
        />
      )}
      {/* Author */}
      <div className="flex items-center gap-3 px-4 py-3">
        <button onClick={() => navigate(`/profile/${post.user_id}`)} className="flex items-center gap-3 flex-1 min-w-0">
          {post.author?.avatar_url ? (
            <img src={post.author.avatar_url} alt={authorName} className="w-9 h-9 rounded-full object-cover border border-victory-border flex-shrink-0" onError={(e) => { e.target.style.display = "none"; }} />
          ) : (
            <div className="w-9 h-9 rounded-full bg-victory-lime/20 flex items-center justify-center flex-shrink-0">
              <span className="text-victory-lime font-bold text-sm">{authorName[0]?.toUpperCase()}</span>
            </div>
          )}
          <div className="min-w-0">
            <p className="font-semibold text-victory-text text-sm truncate">{authorName}</p>
            <p className="text-xs text-victory-muted">{timeAgo(post.created_at)}</p>
          </div>
        </button>
        {post.tags?.slice(0, 1).map((tag) => (
          <span key={tag} className="text-[10px] bg-victory-lime/10 text-victory-lime px-2 py-0.5 rounded-full flex-shrink-0">
            #{tag}
          </span>
        ))}
        <button
          onClick={() => setReportTarget({ type: "post", id: post.post_id })}
          aria-label={tx("ui.homePage.reportPost", "Report post")}
          className="w-11 h-11 flex items-center justify-center touch-target text-victory-muted hover:text-victory-danger flex-shrink-0 -mr-2"
        >
          <Flag className="w-4 h-4" />
        </button>
      </div>

      {/* Caption */}
      {post.caption && (
        <p className="px-4 pb-3 text-victory-text text-sm leading-relaxed">{post.caption}</p>
      )}

      {/* Video */}
      {post.video_url && (
        <div className="bg-black aspect-video">
          <video src={post.video_url} poster={post.thumbnail_url} controls className="w-full h-full object-contain" preload="metadata" />
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-5 px-4 py-3">
        <button onClick={() => onLike(post.post_id)}
          className={`flex items-center gap-1.5 touch-target transition-colors ${post.liked_by_me ? "text-red-400" : "text-victory-muted hover:text-red-400"}`}>
          <Heart className={`w-5 h-5 ${post.liked_by_me ? "fill-current" : ""}`} />
          <span className="text-sm">{post.like_count || 0}</span>
        </button>
        <button onClick={toggleComments}
          className="flex items-center gap-1.5 touch-target text-victory-muted hover:text-victory-text transition-colors">
          <MessageCircle className="w-5 h-5" />
          <span className="text-sm">{post.comment_count || 0}</span>
          {showComments ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
        {post.video_url && (
          <button
            onClick={() => setShareTarget(post)}
            className={`flex items-center gap-1.5 touch-target transition-colors ${shareCount > 0 ? "text-victory-orange" : "text-victory-muted hover:text-victory-orange"}`}
          >
            {isViral ? <Flame className="w-5 h-5" /> : <Share2 className="w-5 h-5" />}
            <span className="text-sm">{shareCount > 0 ? shareCount.toLocaleString() : ""}</span>
          </button>
        )}
      </div>

      {showComments && (
        <div className="border-t border-victory-border px-4 py-3 space-y-3">
          {loadingCmts ? (
            <div className="flex justify-center py-2">
              <div className="w-4 h-4 border-2 border-victory-lime border-t-transparent rounded-full animate-spin" />
            </div>
          ) : comments.length === 0 ? (
            <p className="text-victory-muted text-xs text-center">{tx("ui.homePage.noCommentsYet", "No comments yet")}</p>
          ) : comments.map((c) => (
            <div key={c.comment_id} className="flex gap-2">
              <div className="w-6 h-6 rounded-full bg-victory-lime/20 flex items-center justify-center flex-shrink-0">
                <span className="text-victory-lime text-[10px] font-bold">
                  {(c.author?.display_name || c.author?.name || "?")[0].toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-victory-lime text-xs font-semibold mr-1">{c.author?.display_name || c.author?.name}</span>
                <span className="text-victory-text text-sm">{c.text}</span>
              </div>
              <button
                onClick={() => setReportTarget({ type: "comment", id: c.comment_id })}
                aria-label={tx("ui.homePage.reportComment", "Report comment")}
                className="w-11 h-11 -my-2.5 flex items-center justify-center touch-target text-victory-muted hover:text-victory-danger flex-shrink-0"
              >
                <Flag className="w-3 h-3" />
              </button>
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <input value={commentText} onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitComment()}
              placeholder={tx("ui.homePage.addAComment", "Add a comment…")} className="victory-input flex-1 text-sm py-1.5" maxLength={300} />
            <button onClick={submitComment} disabled={submitting || !commentText.trim()}
              aria-label={tx("ui.homePage.postComment", "Post comment")}
              className="w-11 h-11 rounded-full bg-victory-lime flex items-center justify-center disabled:opacity-40 flex-shrink-0 touch-target">
              <Send className="w-4 h-4 text-victory-bg" />
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

// ── Training tip card ─────────────────────────────────────────────────────────
function TipFeedCard({ tip }) {
  return (
    <div className="mx-4 my-2 bg-victory-card-highlight border border-victory-lime/20 rounded-2xl px-4 py-4 flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-victory-lime flex items-center justify-center flex-shrink-0 text-victory-bg text-base">
        🥊
      </div>
      <div className="flex-1 min-w-0">
        <p className="section-label mb-1">{tx("ui.homePage.coachSCorner", "Coach's Corner")}</p>
        <p className="text-victory-text text-sm font-semibold leading-snug">{tip.title}</p>
        <p className="text-victory-muted text-xs mt-1.5 leading-relaxed">{tip.body}</p>
      </div>
    </div>
  );
}

// ── Notification item ─────────────────────────────────────────────────────────
function NotifItem({ notif }) {
  const meta = NOTIF_META[notif.type] || NOTIF_META.like;
  const Icon = meta.icon;
  const navigate = useNavigate();
  const open = notif.club_id ? () => navigate(`/run-clubs/${notif.club_id}`) : undefined;

  return (
    <div onClick={open} role={open ? "link" : undefined} tabIndex={open ? 0 : undefined}
      onKeyDown={open ? (e) => { if (e.key === "Enter") open(); } : undefined}
      className={`flex items-start gap-3 px-4 py-3.5 border-b border-victory-border ${open ? "cursor-pointer" : ""} ${!notif.read ? "bg-victory-lime/5" : ""}`}>
      {/* Actor avatar */}
      {notif.actor_avatar ? (
        <img src={notif.actor_avatar} alt={notif.actor_name}
          className="w-9 h-9 rounded-full object-cover flex-shrink-0 border border-victory-border"
          onError={(e) => { e.target.style.display = "none"; }} />
      ) : (
        <div className="w-9 h-9 rounded-full bg-victory-card-highlight flex items-center justify-center flex-shrink-0 border border-victory-border">
          <span className="text-victory-text text-sm font-bold">
            {(notif.actor_name || "?")[0].toUpperCase()}
          </span>
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className="text-victory-text text-sm leading-snug">{meta.text(notif)}</p>
        <p className="text-victory-muted text-xs mt-0.5">{timeAgo(notif.created_at)}</p>
      </div>

      <div className={`flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${
        notif.read ? "bg-victory-card" : "bg-victory-card-highlight"
      }`}>
        <Icon className={`w-3.5 h-3.5 ${meta.color}`} />
      </div>
    </div>
  );
}

// ── Empty states ──────────────────────────────────────────────────────────────
function FeedEmpty({ onGoLive }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
      <div className="w-16 h-16 rounded-full bg-victory-lime/10 border border-victory-lime/20 flex items-center justify-center">
        <Tv className="w-8 h-8 text-victory-lime/50" />
      </div>
      <div className="space-y-1.5">
        <p className="text-victory-text font-bold text-lg">{tx("ui.homePage.yourFeedIsEmpty", "Your feed is empty")}</p>
        <p className="text-victory-muted text-sm">{tx("ui.homePage.followFightersOrBe", "Follow fighters or be the first to go live today.")}</p>
      </div>
      <div className="flex gap-3">
        <button onClick={() => navigate("/live")} className="victory-btn-ghost px-5 py-2.5 text-sm">{tx("ui.homePage.browseLive", "Browse Live")}</button>
        <button onClick={onGoLive} className="victory-btn-primary px-5 py-2.5 text-sm">{tx("ui.homePage.goLive", "Go Live")}</button>
      </div>
    </div>
  );
}

function NotifEmpty() {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
      <div className="w-20 h-20 rounded-full bg-victory-card border border-victory-border flex items-center justify-center">
        <Bell className="w-10 h-10 text-victory-muted" />
      </div>
      <div className="space-y-2">
        <p className="text-victory-text font-bold text-xl">{tx("ui.homePage.youReAllCaught", "You're all caught up")}</p>
        <p className="text-victory-muted text-sm">{tx("ui.homePage.likesCommentsTipsAnd", "Likes, comments, tips and gift subs will appear here.")}</p>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function HomePage() {
  const navigate  = useNavigate();
  const { user }  = useAuth();

  // A quiz taken before signing up is applied once the fighter is in: their partner then
  // coaches that style from the very first session.
  useEffect(() => {
    let pending = null;
    try { pending = localStorage.getItem(STYLE_STORAGE_KEY); } catch { return; }
    if (!pending || !user?.user_id) return;
    axios.put(`${API}/users/me/style`, { style: pending, train_it: true })
      .then(({ data }) => toast.success(`Your partner will coach you as ${withArticle(data.name)}.`))
      .catch(() => {})
      .finally(() => { try { localStorage.removeItem(STYLE_STORAGE_KEY); } catch { /* ignore */ } });
  }, [user?.user_id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Newcomers see a short Home; features arrive one at a time as they train (lib/unlocks.js).
  const unlocks = useUnlocks(API);
  const [tab,             setTab]            = useState("foryou"); // "foryou" | "following" | "notifications"
  const [feed,            setFeed]            = useState([]);
  const [followingFeed,   setFollowingFeed]   = useState([]);
  const [notifs,          setNotifs]          = useState([]);
  const [unread,          setUnread]          = useState(0);
  const [loadingFeed,     setLoadingFeed]     = useState(true);
  const [loadingFollowing,setLoadingFollowing] = useState(false);
  const [loadingNotif,    setLoadingNotif]    = useState(false);
  const [streakAtRisk,    setStreakAtRisk]    = useState(0); // days at risk of being lost today, 0 = none
  const markedReadRef = useRef(false);
  const followingFetchedRef = useRef(false);
  const likingRef = useRef(new Set());

  const fetchFeed = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const res = await axios.get(`${API}/home/feed`);
      setFeed(res.data);
    } catch { toast.error(tx("ui.homePage.couldnTLoadFeed", "Couldn't load feed — try again.")); }
    finally { setLoadingFeed(false); }
  }, []);

  const fetchFollowingFeed = useCallback(async () => {
    setLoadingFollowing(true);
    try {
      const res = await axios.get(`${API}/home/following`);
      setFollowingFeed(res.data);
    } catch { toast.error(tx("ui.homePage.couldnTLoadFeed", "Couldn't load feed — try again.")); }
    finally { setLoadingFollowing(false); }
  }, []);

  const fetchNotifs = useCallback(async () => {
    setLoadingNotif(true);
    try {
      const res = await axios.get(`${API}/notifications`);
      setNotifs(res.data.notifications || []);
      setUnread(res.data.unread_count  || 0);
    } catch {}
    finally { setLoadingNotif(false); }
  }, []);

  const fetchStreakStatus = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/users/stats`);
      // One rest day never breaks a streak (backend _compute_streaks), so it's only at risk
      // when neither today nor yesterday has a session.
      const days = res.data.week_activity || [];
      const [yesterday, today] = days.slice(-2);
      setStreakAtRisk(res.data.current_streak > 0 && today && yesterday && !today.active && !yesterday.active ? res.data.current_streak : 0);
    } catch {}
  }, []);

  useEffect(() => { fetchFeed(); fetchNotifs(); fetchStreakStatus(); }, [fetchFeed, fetchNotifs, fetchStreakStatus]);

  // Lazy-load the following feed the first time the tab is opened
  useEffect(() => {
    if (tab === "following" && !followingFetchedRef.current) {
      followingFetchedRef.current = true;
      fetchFollowingFeed();
    }
  }, [tab, fetchFollowingFeed]);

  // Mark notifications read when user opens the tab
  useEffect(() => {
    if (tab === "notifications" && unread > 0 && !markedReadRef.current) {
      markedReadRef.current = true;
      axios.post(`${API}/notifications/mark-read`).then(() => setUnread(0)).catch(() => {});
    }
  }, [tab, unread]);

  const handleLike = async (postId) => {
    if (likingRef.current.has(postId)) return; // ignore rapid double-taps
    likingRef.current.add(postId);

    // Optimistic toggle — flip immediately rather than waiting on the round-trip
    // (Doherty threshold: perceived response should land well under 400ms).
    const toggle = (item) =>
      item.type === "post" && item.data.post_id === postId
        ? { ...item, data: { ...item.data, liked_by_me: !item.data.liked_by_me, like_count: item.data.like_count + (item.data.liked_by_me ? -1 : 1) } }
        : item;
    setFeed((prev) => prev.map(toggle));
    setFollowingFeed((prev) => prev.map(toggle));

    try {
      const res = await axios.post(`${API}/posts/${postId}/like`);
      const reconcile = (item) =>
        item.type === "post" && item.data.post_id === postId
          ? { ...item, data: { ...item.data, liked_by_me: res.data.liked, like_count: res.data.like_count ?? item.data.like_count } }
          : item;
      setFeed((prev) => prev.map(reconcile));
      setFollowingFeed((prev) => prev.map(reconcile));
    } catch {
      setFeed((prev) => prev.map(toggle)); // revert the optimistic flip
      setFollowingFeed((prev) => prev.map(toggle));
      toast.error(tx("ui.homePage.couldnTUpdateLike", "Couldn't update like — try again."));
    } finally {
      likingRef.current.delete(postId);
    }
  };

  const handleShareUpdate = (postId, newCount) => {
    const update = (prev) =>
      prev.map((item) =>
        item.type === "post" && item.data.post_id === postId
          ? { ...item, data: { ...item.data, share_count: newCount } }
          : item
      );
    setFeed(update);
    setFollowingFeed(update);
  };

  // Interleave training tips into the feed every 8 real items
  const feedWithTips = feed.reduce((acc, item, i) => {
    acc.push(item);
    if ((i + 1) % 8 === 0) {
      const tip = TRAINING_TIPS[Math.floor((i + 1) / 8 - 1) % TRAINING_TIPS.length];
      acc.push({ type: "tip", data: tip });
    }
    return acc;
  }, []);

  const name = user?.name?.split(" ")[0] || "Champ";

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Morning";
    if (h < 17) return "Afternoon";
    return "Evening";
  })();

  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="home-page">

      {/* ── Sticky header ────────────────────────────────────────────────── */}
      <header className="sticky top-0 material-header z-20">
        <div className="flex items-center justify-between px-4 pt-4 pb-0">
          <div>
            <p className="text-victory-muted text-xs font-medium">{greeting},</p>
            <h1 className="text-xl font-heading font-extrabold text-victory-text leading-tight">{name} 🥊</h1>
          </div>
          <div className="flex items-center gap-3">
            {/* Trending clips link */}
            <button
              onClick={() => navigate("/clips")}
              className="flex items-center gap-1 touch-target text-victory-orange text-xs font-bold px-2.5 rounded-full border border-victory-orange/30 bg-victory-orange/10 hover:bg-victory-orange/20 transition-colors"
            >
              <Flame className="w-3.5 h-3.5" />
              {tx("ui.homePage.trending", "Trending")}
            </button>
            {/* Notification bell */}
            <button
              onClick={() => setTab("notifications")}
              aria-label={tx("ui.homePage.notifications", "Notifications")}
              className="relative w-11 h-11 flex items-center justify-center text-victory-muted hover:text-victory-text touch-target"
            >
              <Bell className="w-5 h-5" />
              {unread > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[9px] font-extrabold rounded-full flex items-center justify-center">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </button>
            {/* User avatar */}
            <button
              onClick={() => navigate("/profile")}
              aria-label={tx("ui.homePage.myProfile", "My profile")}
              className="w-11 h-11 rounded-full bg-victory-card-highlight border border-victory-border flex items-center justify-center text-victory-text font-semibold text-sm touch-target"
            >
              {user?.name?.[0]?.toUpperCase() || "U"}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex px-4 pt-3">
          <button
            onClick={() => setTab("foryou")}
            className={`pb-3 pt-3 pr-6 text-sm font-semibold border-b-2 transition-colors ${
              tab === "foryou"
                ? "border-victory-lime text-victory-lime"
                : "border-transparent text-victory-muted hover:text-victory-text"
            }`}
          >
            {tx("ui.homePage.forYou", "For You")}
          </button>
          <button
            onClick={() => setTab("following")}
            className={`pb-3 pt-3 pr-6 text-sm font-semibold border-b-2 transition-colors ${
              tab === "following"
                ? "border-victory-lime text-victory-lime"
                : "border-transparent text-victory-muted hover:text-victory-text"
            }`}
          >
            {tx("ui.homePage.following", "Following")}
          </button>
          <button
            onClick={() => setTab("notifications")}
            className={`pb-3 pt-3 pr-6 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              tab === "notifications"
                ? "border-victory-lime text-victory-lime"
                : "border-transparent text-victory-muted hover:text-victory-text"
            }`}
          >
            {tx("ui.homePage.notifications", "Notifications")}
            {unread > 0 && (
              <span className="bg-red-500 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
        </div>
      </header>

      <Walkthrough enabled={tab === "foryou" && !!unlocks?.newcomer} />
      {tab === "foryou" && (
        <div className="px-4 pt-3 space-y-3">
          {unlocks && !unlocks.newcomer && <WelcomeBack />}
          <WrappedCard />
          <CoachMark id="home_one_round" position="bottom" block hold={!unlocks?.newcomer}>
            <OneRoundButton />
          </CoachMark>
          {unlocks && !unlocks.newcomer && <StreakFlame />}
          {unlocks && !unlocks.newcomer && <TeamCards />}
          {unlocks && !unlocks.newcomer && <TimerCard />}
          <CoachMark id="home_partner" position="bottom" block hold={!unlocks?.newcomer}>
            <PartnerCondition />
          </CoachMark>
          {unlocks && !unlocks.newcomer && <PartnerBuddy />}
          <OracleCard />
          {isUnlocked(unlocks, "week_plan") && <CoachMark id="home_week_plan" position="bottom" block><WeekPlanCard /></CoachMark>}
          <JourneyCard />
          {unlocks?.newcomer && <TipForNewcomer />}
          {isUnlocked(unlocks, "crew") && <CoachMark id="home_drive_cards" block><DriveCards unlocks={unlocks} /></CoachMark>}
          {unlocks && !unlocks.newcomer && <EpicWinCard />}
          {isUnlocked(unlocks, "give_tips") && <PassItOn />}
          {unlocks?.newcomer ? <NextUnlock next={unlocks?.next} /> : <CoachMark id="home_coming_up" block><ComingUp /></CoachMark>}
        </div>
      )}

      {/* Streak-break warning — loss aversion, honest: only shown when a real streak is
          actually at risk. Styled as a native content card (like every other important
          card in the app), not a full-bleed top strip — that shape reads as an ad slot
          and trains users to skip it (banner blindness). */}
      {streakAtRisk > 0 && (
        <div className="px-4 pt-3">
          <button
            onClick={() => navigate("/train")}
            className="victory-card border-l-2 border-orange-400 w-full flex items-center gap-3 p-3 text-left touch-target"
          >
            <Flame className="w-6 h-6 text-orange-400 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-victory-text text-sm font-semibold">
                {tx("ui.homePage.donTLoseYour", "Don't lose your")} {streakAtRisk}{tx("ui.homePage.dayStreak", "-day streak")}
              </p>
              <p className="text-victory-muted text-xs">{tx("ui.homePage.oneRestDayIs", "One rest day is fine. Two in a row ends it, so one round today keeps it alive.")}</p>
            </div>
            <span className="text-orange-400 text-xs font-bold flex-shrink-0">{tx("ui.homePage.trainNow", "Train now")}</span>
          </button>
        </div>
      )}

      {/* ── For You feed ─────────────────────────────────────────────────── */}
      {tab === "foryou" && (
        <main>
          {loadingFeed ? (
            <div className="space-y-1 mt-1">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-victory-card border-b border-victory-border">
                  <div className="skeleton-shimmer w-full aspect-video" />
                  <div className="p-4 space-y-2">
                    <div className="skeleton-shimmer h-4 w-3/4 rounded" />
                    <div className="skeleton-shimmer h-3 w-1/2 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : feed.length === 0 ? (
            <FeedEmpty onGoLive={() => navigate("/go-live")} />
          ) : (
            <div>
              {feedWithTips.map((item, i) => {
                if (item.type === "stream") {
                  return <LiveStreamFeedCard key={`s-${item.data.stream_id}-${i}`} stream={item.data} />;
                }
                if (item.type === "post") {
                  return (
                    <PostFeedCard
                      key={`p-${item.data.post_id}-${i}`}
                      post={item.data}
                      onLike={handleLike}
                      onShareUpdate={handleShareUpdate}
                      currentUserId={user?.user_id}
                    />
                  );
                }
                if (item.type === "tip") {
                  return <TipFeedCard key={`tip-${i}`} tip={item.data} />;
                }
                return null;
              })}
            </div>
          )}
        </main>
      )}

      {/* ── Following feed ───────────────────────────────────────────────── */}
      {tab === "following" && (
        <main>
          {loadingFollowing ? (
            <div className="space-y-1 mt-1">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-victory-card border-b border-victory-border">
                  <div className="skeleton-shimmer w-full aspect-video" />
                  <div className="p-4 space-y-2">
                    <div className="skeleton-shimmer h-4 w-3/4 rounded" />
                    <div className="skeleton-shimmer h-3 w-1/2 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : followingFeed.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
              <div className="w-16 h-16 rounded-full bg-victory-lime/10 border border-victory-lime/20 flex items-center justify-center">
                <Users className="w-8 h-8 text-victory-lime/50" />
              </div>
              <div className="space-y-1.5">
                <p className="text-victory-text font-bold text-lg">{tx("ui.homePage.noPostsYet", "No posts yet")}</p>
                <p className="text-victory-muted text-sm">{tx("ui.homePage.followFightersOnDiscover", "Follow fighters on Discover to see their content here.")}</p>
              </div>
              <button onClick={() => navigate("/discover")} className="victory-btn-primary px-5 py-2.5 text-sm">
                {tx("ui.homePage.findFighters", "Find Fighters")}
              </button>
            </div>
          ) : (
            <div>
              {followingFeed.map((item, i) => {
                if (item.type === "stream") {
                  return <LiveStreamFeedCard key={`sf-${item.data.stream_id}-${i}`} stream={item.data} />;
                }
                if (item.type === "post") {
                  return (
                    <PostFeedCard
                      key={`pf-${item.data.post_id}-${i}`}
                      post={item.data}
                      onLike={handleLike}
                      onShareUpdate={handleShareUpdate}
                      currentUserId={user?.user_id}
                    />
                  );
                }
                return null;
              })}
            </div>
          )}
        </main>
      )}

      {/* ── Notifications ────────────────────────────────────────────────── */}
      {tab === "notifications" && (
        <main>
          {loadingNotif ? (
            <div className="space-y-px mt-1">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-victory-border">
                  <div className="skeleton-shimmer w-9 h-9 rounded-full flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
                    <div className="skeleton-shimmer h-3 w-1/3 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifs.length === 0 ? (
            <NotifEmpty />
          ) : (
            <div>
              {notifs.map((n) => (
                <NotifItem key={n.notification_id} notif={n} />
              ))}
            </div>
          )}
        </main>
      )}

      <BottomNav />
    </div>
  );
}
