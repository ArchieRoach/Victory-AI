import { useState, useEffect, useRef } from "react";
import { ShareRound } from "@/components/ShareRound";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { DrillCard } from "@/components/DrillCard";
import { Confetti } from "@/components/Confetti";
import { BeltCelebration } from "@/components/BeltCelebration";
import { ArrowUp, ArrowDown, Share2, Home, Target, Swords, Shield, Footprints, ChevronDown, Film, ChevronRight, Check, Trophy } from "lucide-react";
import { fixNext, todaysWin, peakMoment } from "@/lib/resultsSummary";
import { normaliseGoal, goalLabel } from "@/lib/goals";
import { ScoreComing } from "@/components/ScoreComing";
import { HighlightShareSheet } from "@/components/HighlightShareSheet";
import { SessionRewards } from "@/components/SessionRewards";
import { BookNextRound } from "@/components/BookNextRound";
import { LiveSessionStats } from "@/components/LiveCoachPanel";
import { analytics } from "@/lib/analytics";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { usePalette } from "@/hooks/useColorScheme";
import { dark as SHARE_CARD } from "@/theme/theme";
import { tx } from "@/i18n/tx";

// Real grouping already used server-side (see /dimensions) — reused here so the
// scorecard's categories match the rest of the app, not an invented split.
// `tone` indexes the active palette (usePalette) for on-screen UI; the shared
// PNG scorecard is always rendered in the dark brand palette (SHARE_CARD).
const CATEGORY_GROUPS = [
  { key: "Offensive", get label() { return tx("ui.sessionResultsPage.offense", "Offense"); },  icon: Swords,     tone: "lime",   dims: ["Jab", "Cross", "Left Hook", "Right Hook", "Uppercut", "Combination Flow", "Punch Balance", "Punch Accuracy"] },
  { key: "Defensive", get label() { return tx("ui.sessionResultsPage.defense", "Defense"); },  icon: Shield,     tone: "teal",   dims: ["Guard Position", "Head Movement", "Slip", "Roll", "Parry", "Body Movement"] },
  { key: "Movement",  get label() { return tx("ui.sessionResultsPage.movement", "Movement"); }, icon: Footprints, tone: "orange", dims: ["Footwork", "Ring Generalship"] },
];

export default function SessionResultsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { sessionId: routeSessionId } = useParams();
  const { t } = useTranslation();
  const p = usePalette();
  const [sessions, setSessions] = useState([]);
  const [showConfetti, setShowConfetti] = useState(false);
  const [beltQueue, setBeltQueue] = useState([]);
  const [beltsReady, setBeltsReady] = useState(false);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [session, setSession] = useState(location.state?.session || null);
  const [sessionNotFound, setSessionNotFound] = useState(false);
  const [scoreComing, setScoreComing] = useState(!!location.state?.pendingScore);

  // Doherty threshold: the results open the moment the round ends, and the last round's
  // score drops in here when the video is done (checked every few seconds, up to 3 minutes).
  useEffect(() => {
    if (!scoreComing || !session?.session_id) return;
    let tries = 0;
    const id = setInterval(() => {
      tries += 1;
      axios.get(`${API}/sessions/${session.session_id}`, { withCredentials: true })
        .then((res) => {
          if (!res.data?.scored) return;
          setSession((s) => ({ ...s, ...res.data, rewards: s.rewards, new_belts: s.new_belts }));
          setScoreComing(false);
        })
        .catch(() => {});
      if (tries >= 60) setScoreComing(false);
    }, 3000);
    return () => clearInterval(id);
  }, [scoreComing, session?.session_id]);

  const lastAnalysis = [...(session?.rounds || [])].reverse().find((r) => r?.analysis)?.analysis;
  const coachNotes = location.state?.coachNotes
    || (lastAnalysis && { what_to_tighten: lastAnalysis.what_to_improve, what_you_did_well: lastAnalysis.what_did_well, partner_name: lastAnalysis.partner_name });
  const navButtonsRef = useRef(null);
  const [roundClip,     setRoundClip]     = useState(null);
  const [clipStarting,  setClipStarting]  = useState(false);

  // Tesler's Law: the results screen only worked before for a fighter who never
  // refreshes, backgrounds the tab, or reopens a saved link — real people do all
  // three. If we didn't arrive with the session already in route state (the
  // normal "just finished training" path), refetch the real, durable record by
  // ID instead of silently bouncing home.
  useEffect(() => {
    if (session || !routeSessionId) return;
    axios.get(`${API}/sessions/${routeSessionId}`, { withCredentials: true })
      .then((res) => setSession(res.data))
      .catch(() => setSessionNotFound(true));
  }, [session, routeSessionId]);

  useEffect(() => {
    if (session?.new_belts?.length) setBeltQueue(session.new_belts);
  }, [session]);

  // Peak-end rule: hold the belt celebration until the fighter actually reaches
  // the end of the results (the nav buttons scroll into view), instead of
  // interrupting the page the instant it loads. IntersectionObserver fires
  // immediately if the target is already on-screen, so short pages that don't
  // need scrolling still work with no extra fallback logic.
  useEffect(() => {
    if (beltQueue.length === 0 || !navButtonsRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setBeltsReady(true); observer.disconnect(); } },
      { threshold: 0.4 }
    );
    observer.observe(navButtonsRef.current);
    return () => observer.disconnect();
  }, [beltQueue.length]);

  useEffect(() => {
    if (sessionNotFound) {
      toast.error(t("results.sessionExpired", "Couldn't find that session — it may have expired."));
      navigate("/home", { replace: true });
      return;
    }
    if (!session) {
      if (routeSessionId) return; // still fetching by ID, not actually missing
      navigate("/home", { replace: true });
      return;
    }
    fetchSessions();
    checkFirstSession();
    fetchStreak();
  }, [session, sessionNotFound, routeSessionId, navigate, t]);

  const fetchStreak = async () => {
    try {
      const response = await axios.get(`${API}/users/stats`, { withCredentials: true });
      setCurrentStreak(response.data.current_streak || 0);
    } catch {
      // streak line is supplementary — result page still works without it
    }
  };

  const fetchSessions = async () => {
    try {
      const response = await axios.get(`${API}/sessions?limit=10`, { withCredentials: true });
      setSessions(response.data);
    } catch {
      // comparison data is supplementary — result page still works without it
    }
  };

  const checkFirstSession = async () => {
    try {
      const response = await axios.get(`${API}/sessions?limit=2`, { withCredentials: true });
      if (response.data.length === 1) {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 3000);
      }
    } catch {
      // confetti is decorative — failure is acceptable
    }
  };

  const isScored = typeof session?.overall_score === "number";
  const previousSession = sessions.find(
    (s) => s.session_id !== session?.session_id && typeof s.overall_score === "number",
  );

  const getCategoryAverage = (dims) => {
    if (!session) return null;
    const scores = session.dimension_scores.filter((d) => dims.includes(d.dimension_name) && d.score !== null).map((d) => d.score);
    if (!scores.length) return null;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  };

  const getScoreDifference = () => {
    if (!previousSession || !isScored) return null;
    return session.overall_score - previousSession.overall_score;
  };

  const getDimensionChange = (dimensionName) => {
    if (!previousSession) return null;
    const current = session.dimension_scores.find((d) => d.dimension_name === dimensionName)?.score;
    const previous = previousSession.dimension_scores.find((d) => d.dimension_name === dimensionName)?.score;
    // Guard against undefined (dimension missing from a prior session) → avoids a NaN "change".
    if (current == null || previous == null) return null;
    return current - previous;
  };

  const getLowestDimensions = () => {
    if (!session) return [];
    return session.dimension_scores
      .filter((d) => d.score !== null)
      .sort((a, b) => (a.score || 0) - (b.score || 0))
      .slice(0, 3);
  };

  const handleRoundClip = async () => {
    const id = session?.session_id || routeSessionId;
    if (!id || clipStarting) return;
    setClipStarting(true);
    try {
      const res = await axios.post(`${API}/sessions/${id}/highlight`, {});
      setRoundClip(res.data);
      analytics.capture("training_clip_started", { round: res.data.round_number });
    } catch (err) {
      toast.error(err?.response?.data?.detail || t("results.roundClipFailed", "Couldn't make your clip — try again"));
    } finally {
      setClipStarting(false);
    }
  };

  const handleShare = async () => {
    if (!isScored) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 760;
      const ctx = canvas.getContext("2d");

      const grad = ctx.createLinearGradient(0, 0, 0, 760);
      grad.addColorStop(0, "#0D0D15");
      grad.addColorStop(1, "#0A0A0F");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 600, 760);

      ctx.fillStyle = "#E8FF47";
      ctx.fillRect(0, 0, 600, 4);

      ctx.fillStyle = "#E8FF47";
      ctx.font = "bold 20px Arial";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("VICTORY AI", 32, 24);

      ctx.fillStyle = "#8888A0";
      ctx.font = "14px Arial";
      ctx.textAlign = "right";
      ctx.fillText(new Date(session.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), 568, 26);

      ctx.fillStyle = "#F0F0F5";
      ctx.font = "bold 28px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("My Boxing Scorecard", 300, 80);

      // Overall score — big and simple, no 16-point radar polygon to squint at
      ctx.fillStyle = "#E8FF47";
      ctx.font = "bold 56px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(session.overall_score.toFixed(1), 300, 150);
      ctx.fillStyle = "#8888A0";
      ctx.font = "bold 14px Arial";
      ctx.fillText("OVERALL / 10", 300, 188);

      // Three real category rings — same Offense/Defense/Movement grouping as the
      // on-screen results page, not sixteen tiny unreadable spokes.
      const ringR = 62;
      const centers = [150, 300, 450];
      CATEGORY_GROUPS.forEach(({ label, tone, dims }, i) => {
        const color = SHARE_CARD[tone];
        const avg = getCategoryAverage(dims) || 0;
        const rcx = centers[i], rcy = 320;

        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(rcx, rcy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(rcx, rcy, ringR, -Math.PI / 2, -Math.PI / 2 + (avg / 10) * Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#F0F0F5";
        ctx.font = "bold 26px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(avg.toFixed(1), rcx, rcy);

        ctx.fillStyle = "#8888A0";
        ctx.font = "bold 13px Arial";
        ctx.fillText(label.toUpperCase(), rcx, rcy + ringR + 26);
      });

      ctx.strokeStyle = "#2A2A3A";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(32, 440);
      ctx.lineTo(568, 440);
      ctx.stroke();

      const scored = session.dimension_scores.filter(d => d.score !== null).sort((a, b) => b.score - a.score);
      const top3 = scored.slice(0, 3);
      const bottom3 = scored.slice(-3).reverse();

      ctx.font = "bold 13px Arial";
      ctx.textAlign = "left";
      ctx.fillStyle = "#8888A0";
      ctx.fillText("STRENGTHS", 32, 464);
      ctx.fillStyle = "#8888A0";
      ctx.textAlign = "right";
      ctx.fillText("FOCUS AREAS", 568, 464);

      top3.forEach((d, i) => {
        const y = 490 + i * 28;
        ctx.fillStyle = "#E8FF47";
        ctx.textAlign = "left";
        ctx.font = "bold 13px Arial";
        ctx.fillText(`${d.score}/10`, 32, y);
        ctx.fillStyle = "#F0F0F5";
        ctx.font = "13px Arial";
        ctx.fillText(d.dimension_name, 72, y);
      });

      bottom3.forEach((d, i) => {
        const y = 490 + i * 28;
        ctx.fillStyle = "#F0F0F5";
        ctx.textAlign = "right";
        ctx.font = "13px Arial";
        ctx.fillText(d.dimension_name, 528, y);
        ctx.fillStyle = "#FF6B35";
        ctx.font = "bold 13px Arial";
        ctx.fillText(`${d.score}/10`, 568, y);
      });

      ctx.fillStyle = "#2A2A3A";
      ctx.fillRect(0, 726, 600, 34);
      ctx.fillStyle = "#E8FF47";
      ctx.font = "bold 13px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("victoryai.app", 300, 743);

      canvas.toBlob(async (blob) => {
        const file = new File([blob], "victory-scorecard.png", { type: "image/png" });
        if (navigator.share && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: "My Victory AI Scorecard",
              text: `Check out my boxing scorecard! Overall score: ${session.overall_score.toFixed(1)}/10 — tracked with Victory AI`,
            });
          } catch (error) {
            if (error.name !== "AbortError") downloadImage(canvas);
          }
        } else {
          downloadImage(canvas);
        }
      }, "image/png");
    } catch (error) {
      toast.error(t("common.error"));
    }
  };

  const downloadImage = (canvas) => {
    const link = document.createElement("a");
    link.download = "victory-scorecard.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success(tx("ui.sessionResultsPage.scorecardSaved", "Scorecard saved!"));
  };

  if (!session) return null;

  const scoreDiff = getScoreDifference();
  const lowestDimensions = getLowestDimensions();
  const isFirstSession = sessions.length <= 1;
  const goal = normaliseGoal(user?.primary_goal);
  const fixes = fixNext({
    dimensions: session.dimension_scores || [],
    coachFix: coachNotes?.what_to_tighten,
    goal,
    focusAreas: user?.training_partner?.focus_areas,
    live: session.live_stats,
  });
  const win = todaysWin({ coachWin: coachNotes?.what_you_did_well, dimensions: session.dimension_scores || [], live: session.live_stats, scoreDiff });
  const peak = peakMoment({ rewards: session.rewards, newBelts: session.new_belts, scoreDiff, streak: currentStreak, live: session.live_stats });

  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="session-results-page">
      {showConfetti && <Confetti />}
      {beltsReady && beltQueue.length > 0 && (
        <BeltCelebration belts={beltQueue} onDone={() => setBeltQueue((q) => q.slice(1))} />
      )}

      <main className="p-4 space-y-6">
        {/* Header Message */}
        <section className="text-center py-2">
          <div className="relative inline-flex items-center justify-center w-32 h-32 mb-4">
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 128 128">
              <circle cx="64" cy="64" r="56" fill="none" className="stroke-victory-lime/10" strokeWidth="6"/>
              <circle
                cx="64" cy="64" r="56"
                fill="none" className="stroke-victory-lime" strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${((isScored ? session.overall_score : 0) / 10) * 351.86} 351.86`}
              />
            </svg>
            <div>
              <p className={`font-heading font-extrabold text-4xl leading-none ${isScored ? "text-victory-lime" : "text-victory-muted"}`}>
                {isScored ? session.overall_score.toFixed(1) : "—"}
              </p>
              <p className="text-victory-muted text-[10px] text-center font-mono">{isScored ? "/10" : tx("ui.sessionResultsPage.logged", "logged")}</p>
            </div>
          </div>
          {isFirstSession ? (
            <>
              <h1 className="text-2xl font-heading font-extrabold text-victory-text mb-2">
                {t("results.baselineTitle")}
              </h1>
              <p className="text-victory-muted text-sm">{t("results.baselineSubtitle")}</p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-heading font-extrabold text-victory-text mb-2">
                {t("results.sessionComplete")}
              </h1>
              {scoreDiff !== null && (
                <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold ${
                  scoreDiff >= 0 ? "bg-victory-lime/15 text-victory-lime" : "bg-red-500/15 text-red-400"
                }`}>
                  {scoreDiff >= 0 ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
                  {t("results.pointsUp", { points: Math.abs(scoreDiff).toFixed(1) })}
                  {scoreDiff < 0 && <> — {t("results.letsLookWhy")}</>}
                </span>
              )}
            </>
          )}
        </section>

        {!isScored && !session.record_video && (
          <p className="text-victory-muted text-sm text-center -mt-2" data-testid="unscored-note">
            {t("results.unscoredNote", "No AI score this time — nothing watched this session. Turn on video in Train and the AI will score every round.")}
          </p>
        )}

        {scoreComing && <ScoreComing sessionId={session.session_id} />}

        {/* The whole result in five seconds: one win, up to three fixes for the fighter's goal. */}
        <section className="victory-card p-4 space-y-4" data-testid="results-summary">
          <div className="flex items-start gap-3" data-testid="todays-win">
            <span className="w-7 h-7 rounded-full bg-victory-lime flex items-center justify-center flex-shrink-0">
              <Check className="w-4 h-4 text-victory-bg" />
            </span>
            <div className="min-w-0">
              <p className="section-label">{tx("ui.results.todaysWin", "Today's win")}</p>
              <p className="text-victory-text font-semibold">{win}</p>
            </div>
          </div>
          {fixes.length > 0 && (
            <div className="border-t border-victory-border pt-4">
              <p className="section-label mb-2">{goal ? tx("ui.results.fixNextFor", "Fix next · {{goal}}", { goal: goalLabel(goal) }) : tx("ui.results.fixNext", "Fix next")}</p>
              <ol className="space-y-2" data-testid="fix-next">
                {fixes.map((f, i) => (
                  <li key={f.text} className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-victory-orange/15 text-victory-orange text-xs font-bold flex items-center justify-center flex-shrink-0">{i + 1}</span>
                    <span className="text-victory-text text-sm leading-6">{f.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        {/* Everything else is real, but one tap away, so the page stays short. */}
        <details className="victory-card p-3 group" data-testid="all-numbers">
          <summary className="text-sm text-victory-muted cursor-pointer min-h-[44px] flex items-center justify-between">
            {tx("ui.sessionRewards.seeAllYourNumbers", "See all your numbers")}
            <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-6 mt-3">
            <ShareRound sessionId={session.session_id} score={isScored ? session.overall_score : null} />
            <SessionRewards rewards={session.rewards} scoutingReport={scoreComing ? false : session.scouting_report} overall={session.overall_score} liveStats={session.live_stats} sessionId={session.session_id} calls={location.state?.calls} />
            <LiveSessionStats stats={session.live_stats} records={session.live_records} />

            {isScored && (
            <section className="grid grid-cols-3 gap-3" data-testid="results-categories">
              {CATEGORY_GROUPS.map(({ key, label, icon: Icon, tone, dims }) => {
                const avg = getCategoryAverage(dims);
                const color = p[tone];
                const circumference = 2 * Math.PI * 28;
                return (
                  <div key={key} className="victory-card p-3 flex flex-col items-center text-center">
                    <div className="relative w-16 h-16 mb-2">
                      <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 64 64">
                        <circle cx="32" cy="32" r="28" fill="none" className="stroke-victory-border" strokeWidth="5" />
                        <circle
                          cx="32" cy="32" r="28" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round"
                          strokeDasharray={`${((avg || 0) / 10) * circumference} ${circumference}`}
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Icon className="w-6 h-6" style={{ color }} />
                      </div>
                    </div>
                    <p className="font-mono font-bold text-xl text-victory-text">{avg?.toFixed(1) ?? "—"}</p>
                    <p className="text-victory-muted text-xs">{label}</p>
                  </div>
                );
              })}
            </section>
            )}

            {!scoreComing && !session.dimension_scores?.some((d) => d.score !== null) && (
              <div className="victory-card p-4" data-testid="breakdown-empty">
                <p className="text-victory-text text-sm font-semibold">{tx("ui.sessionResultsPage.noScoresForThis", "No scores for this session")}</p>
                <p className="text-victory-muted text-xs mt-1">
                  {session.record_video
                    ? tx("ui.sessionResultsPage.yourVideoDidnT", "Your video didn't get scored this time, so there's nothing honest to show. Your next filmed round will fill this in.")
                    : tx("ui.sessionResultsPage.theBreakdownComesFrom", "The breakdown comes from your round videos. Turn on video next session and the AI scores 16 parts of your boxing.")}
                </p>
              </div>
            )}
            {CATEGORY_GROUPS.map(({ key, label, dims }) => {
              const groupScores = (session.dimension_scores || []).filter((d) => dims.includes(d.dimension_name) && d.score !== null);
              if (!groupScores.length) return null;
              return (
                <div key={key} className="victory-card p-4">
                  <p className="text-victory-muted text-xs uppercase tracking-wider font-semibold mb-3">{label}</p>
                  <div className="space-y-3">
                    {groupScores.map((dim) => {
                      const change = getDimensionChange(dim.dimension_name);
                      return (
                        <div key={dim.dimension_name} className="flex items-center gap-3" data-testid={`dimension-${dim.dimension_name}`}>
                          <span className="text-victory-text text-sm w-28 flex-shrink-0 truncate">{dim.dimension_name}</span>
                          <div className="flex-1 h-2 bg-victory-border rounded-full overflow-hidden">
                            <div className="h-full bg-victory-lime rounded-full" style={{ width: `${(dim.score / 10) * 100}%` }} />
                          </div>
                          <span className="font-mono text-sm font-semibold text-victory-lime w-5 text-right flex-shrink-0">{dim.score}</span>
                          {change !== null && change !== 0 && (
                            change > 0
                              ? <ArrowUp className="w-3.5 h-3.5 text-victory-lime flex-shrink-0" />
                              : <ArrowDown className="w-3.5 h-3.5 text-victory-orange flex-shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {lowestDimensions.length > 0 && (
              <section>
                <p className="section-label mb-3">{t("results.homework")}</p>
                <div className="space-y-3">
                  {lowestDimensions.map((dim) => (
                    <DrillCard key={dim.dimension_name} dimension={dim.dimension_name} score={dim.score} />
                  ))}
                </div>
              </section>
            )}

            {session.rounds?.some((r) => r.video_url) && (
              <button
                onClick={handleRoundClip}
                disabled={clipStarting}
                className="w-full victory-card p-4 flex items-center gap-3 border-victory-lime/30 bg-victory-lime/5 active:scale-[0.99] transition-transform text-left disabled:opacity-60"
                data-testid="round-clip-btn"
              >
                <div className="w-11 h-11 rounded-2xl bg-victory-lime/10 border border-victory-lime/20 flex items-center justify-center flex-shrink-0">
                  <Film className="w-5 h-5 text-victory-lime" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-victory-text font-heading font-bold text-sm">
                    {t("results.roundClipTitle", "Post your best round")}
                  </p>
                  <p className="text-victory-muted text-xs">
                    {clipStarting
                      ? t("results.roundClipStarting", "Cutting your clip…")
                      : t("results.roundClipBody", "30s vertical clip with your AI score on it, ready for TikTok and Reels")}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-victory-muted" />
              </button>
            )}

            <BookNextRound
              focusOptions={[
                ...(session.scouting_report?.type === "weakness" ? [session.scouting_report.dimension] : []),
                ...getLowestDimensions().map((d) => d.dimension_name),
              ].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 3)}
            />
          </div>
        </details>

        {/* Peak-end rule: the last thing on the page is the biggest real moment of the session. */}
        <section ref={navButtonsRef} className={`victory-card p-5 text-center space-y-1 animate-scale-in ${
          peak.kind === "done" ? "" : "border-victory-lime/50 bg-victory-lime/10"}`} data-testid="peak-moment">
          <Trophy className="w-8 h-8 text-victory-lime mx-auto mb-1" />
          <p className="font-heading font-extrabold text-2xl text-victory-text">{peak.title}</p>
          {peak.line && <p className="text-victory-muted text-sm">{peak.line}</p>}
          {isScored && (
            <button onClick={handleShare} className="victory-btn-secondary w-full mt-3 flex items-center justify-center gap-2" data-testid="share-btn">
              <Share2 className="w-5 h-5" /> {t("results.shareBtn")}
            </button>
          )}
        </section>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => navigate("/home")}
            className="victory-btn-ghost flex items-center justify-center gap-2"
            data-testid="back-home-btn"
          >
            <Home className="w-5 h-5" />
            {t("results.backHome")}
          </button>
          <button
            onClick={() => navigate("/train")}
            className="victory-btn-primary flex items-center justify-center gap-2"
            data-testid="score-another-btn"
          >
            <Target className="w-5 h-5" />
            {tx("ui.results.trainAgain", "Train again")}
          </button>
        </div>
      </main>

      {roundClip && (
        <HighlightShareSheet
          highlightId={roundClip.highlight_id}
          initial={roundClip}
          onClose={() => setRoundClip(null)}
        />
      )}

      <BottomNav />
    </div>
  );
}
