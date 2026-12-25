import { useState, useEffect, useRef } from "react";
import { ShareRound } from "@/components/ShareRound";
import { CopyWorkoutShare } from "@/components/CopyWorkoutShare";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { Confetti } from "@/components/Confetti";
import { BeltCelebration } from "@/components/BeltCelebration";
import { ArrowUp, ArrowDown, Share2, Home, Target, Swords, Shield, Footprints, Check, Trophy, Columns2, ChevronRight } from "lucide-react";
import { LevelBar } from "@/components/LevelBar";
import { CornerSurprise } from "@/components/progress/CornerSurprise";
import { BookNextRound } from "@/components/BookNextRound";
import { fixNext, todaysWin, peakMoment } from "@/lib/resultsSummary";
import { normaliseGoal, goalLabel } from "@/lib/goals";
import { ScoreComing } from "@/components/ScoreComing";
import { getScoringProgress, subscribeScoringProgress } from "@/lib/scoringProgress";
import { saveSession, pendingSave } from "@/lib/sessionSave";
import { isStruggle, progressLine, struggleLabel } from "@/lib/struggles";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { dark as SHARE_CARD } from "@/theme/theme";
import { tx } from "@/i18n/tx";
import { useReveal, useSeen, shakeAt } from "@/lib/useReveal";
import { SPRING } from "@/lib/motion";
import { haptic } from "@/lib/haptics";
import { DrawCheck } from "@/components/DrawCheck";

// Goal: the end of a session feels like a result, not a report (peak-end rule).
// Psychology: count-up and line draw give a number weight: you watch it being reached, so it
//   reads as earned. A stamp with a small impact lands the biggest real win of the session.
// Design: rings draw and numbers count up to the real score (springs, no bounce); real wins
//   (boss, unlock, belt, level, PB, callout) stamp in with one overshoot, a short shake and a
//   haptic on the same frame. Reduced motion shows the final state at once.
const BIG_WINS = new Set(["boss", "unlock", "identity", "belt", "level", "pb", "callout"]);

function ScoreRing({ score }) {
  const p = Math.min(1, useReveal({ delay: 150 }));
  return (
    <div className="relative inline-flex items-center justify-center w-32 h-32 mb-4" data-testid="score-ring"
      role="img" aria-label={`${score.toFixed(1)} / 10`}>
      <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
        <circle cx="64" cy="64" r="56" fill="none" className="stroke-victory-border" strokeWidth="6"/>
        <circle cx="64" cy="64" r="56" fill="none" className="stroke-victory-accent" strokeWidth="6"
          strokeLinecap="round" strokeDasharray={`${(score / 10) * 351.86 * p} 351.86`} />
      </svg>
      <div aria-hidden="true">
        <p className="font-heading font-extrabold text-4xl leading-none text-victory-accent font-mono">{(score * p).toFixed(1)}</p>
        <p className="text-victory-muted text-xs text-center font-mono">/10</p>
      </div>
    </div>
  );
}

function CategoryRing({ avg, icon: Icon, index }) {
  const p = Math.min(1, useReveal({ delay: 450 + index * 120 }));
  const circumference = 2 * Math.PI * 28;
  return (
    <>
      <div className="relative w-14 h-14 mb-1">
        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="28" fill="none" className="stroke-victory-border" strokeWidth="5" />
          <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"
            strokeDasharray={`${((avg || 0) / 10) * circumference * p} ${circumference}`} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center"><Icon className="w-5 h-5" /></div>
      </div>
      <p className="font-mono font-bold text-lg text-victory-text" aria-label={avg?.toFixed(1) ?? "—"}>
        {avg == null ? "—" : (avg * p).toFixed(1)}
      </p>
    </>
  );
}

function PeakStamp({ kind, children }) {
  const ref = useRef(null);
  const seen = useSeen(ref);
  const big = BIG_WINS.has(kind);
  const stamp = useReveal({ start: seen, delay: 120, config: big ? SPRING.stamp : SPRING.default });
  const landed = useRef(false);
  const [shakeT, setShakeT] = useState(0);
  const shakeFrame = useRef(null);
  useEffect(() => () => cancelAnimationFrame(shakeFrame.current), []);
  useEffect(() => {
    if (!big || landed.current || stamp < 0.98) return;
    landed.current = true;
    haptic("success");
    let start = null;
    const step = (now) => {
      if (start === null) start = now;
      const t = Math.min(1, (now - start) / 300);
      setShakeT(t);
      if (t < 1) shakeFrame.current = requestAnimationFrame(step);
    };
    shakeFrame.current = requestAnimationFrame(step);
  }, [stamp, big]);
  // Only real big wins move; an ordinary result just sits there (no fade-in on scroll).
  if (!big) return <div ref={ref} data-testid="peak-stamp">{children}</div>;
  const scale = 1.5 - 0.5 * stamp;
  return (
    <div ref={ref} style={{ transform: `translateX(${shakeAt(shakeT)}px) scale(${scale})`, opacity: Math.min(1, stamp * 1.6),
        willChange: stamp < 1 || shakeT < 1 ? "transform" : "auto" }}
      data-testid="peak-stamp">
      {children}
    </div>
  );
}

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
  const [sessions, setSessions] = useState([]);
  const [showConfetti, setShowConfetti] = useState(false);
  const [beltQueue, setBeltQueue] = useState([]);
  const [beltsReady, setBeltsReady] = useState(false);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [session, setSession] = useState(location.state?.session || null);
  const [sessionNotFound, setSessionNotFound] = useState(false);
  // Where this session's AI score is: null (none expected), "pending", or a failure with a reason.
  // Never a silent wait and never a self-score form instead: a failure says why and offers a retry.
  const [score, setScore] = useState(() => (location.state?.pendingScore || location.state?.session?.video_scoring === "pending"
    ? { state: "pending" } : location.state?.session?.video_scoring === "failed"
      ? { state: "failed", reason: location.state.session.video_scoring_reason } : null));
  const scoreComing = score?.state === "pending";
  const [retrying, setRetrying] = useState(false);

  // The phone's own upload: a round that was never recorded or never sent fails straight away.
  useEffect(() => {
    if (!scoreComing || !session?.session_id) return undefined;
    const check = (p) => {
      if (p.sessionId !== session.session_id) return;
      if (p.stage === "not_recorded") setScore({ state: "failed", reason: "not_recorded" });
      if (p.stage === "send_failed") setScore({ state: "failed", reason: "send_failed" });
    };
    check(getScoringProgress());
    return subscribeScoringProgress(check);
  }, [scoreComing, session?.session_id]);

  // Doherty threshold: the results open the moment the round ends and the score drops in here
  // (checked every 3 s). After 4 minutes with no answer it's treated as failed, with a retry.
  useEffect(() => {
    if (!scoreComing || !session?.session_id) return undefined;
    let tries = 0;
    const id = setInterval(() => {
      tries += 1;
      axios.get(`${API}/sessions/${session.session_id}`, { withCredentials: true })
        .then((res) => {
          const d = res.data || {};
          if (d.scored || d.video_scoring === "done") {
            setSession((s) => ({ ...s, ...d, rewards: s.rewards, new_belts: s.new_belts }));
            setScore(null);
          } else if (d.video_scoring === "failed") {
            setSession((s) => ({ ...s, ...d, rewards: s.rewards, new_belts: s.new_belts }));
            setScore({ state: "failed", reason: d.video_scoring_reason || "service" });
          }
        })
        .catch(() => {});
      if (tries >= 80) setScore({ state: "failed", reason: "timeout" });
    }, 3000);
    return () => clearInterval(id);
  }, [scoreComing, session?.session_id]);

  const retryScore = async () => {
    setRetrying(true);
    try {
      await axios.post(`${API}/sessions/${session.session_id}/score-again`);
      setScore({ state: "pending" });
    } catch (err) {
      toast.error(err?.response?.status === 404
        ? tx("ui.results.noVideoToScore", "There's no video of this round to score.")
        : tx("ui.results.retryFailed", "Couldn't start scoring again. Try in a minute."));
    } finally {
      setRetrying(false);
    }
  };

  const lastAnalysis = [...(session?.rounds || [])].reverse().find((r) => r?.analysis)?.analysis;
  const coachNotes = location.state?.coachNotes
    || (lastAnalysis && { what_to_tighten: lastAnalysis.what_to_improve, what_you_did_well: lastAnalysis.what_did_well, partner_name: lastAnalysis.partner_name });
  const navButtonsRef = useRef(null);

  // Tesler's Law: the results screen only worked before for a fighter who never
  // refreshes, backgrounds the tab, or reopens a saved link — real people do all
  // three. If we didn't arrive with the session already in route state (the
  // normal "just finished training" path), refetch the real, durable record by
  // ID instead of silently bouncing home.
  // Straight from training the save may still be running (lib/sessionSave.js): wait for it here,
  // not on a full-screen spinner. If it fails, say so and offer to try again.
  const [saveFailed, setSaveFailed] = useState(false);
  const fromSave = location.state?.saving && routeSessionId;
  useEffect(() => {
    if (session || !routeSessionId) return;
    const saving = fromSave ? pendingSave(routeSessionId) : null;
    if (saving) {
      saving.then((data) => setSession(data)).catch(() => setSaveFailed(true));
      return;
    }
    axios.get(`${API}/sessions/${routeSessionId}`, { withCredentials: true })
      .then((res) => setSession(res.data))
      .catch(() => setSessionNotFound(true));
  }, [session, routeSessionId, fromSave]);

  const retrySave = () => {
    setSaveFailed(false);
    saveSession(API, routeSessionId, location.state?.body || (location.state?.calls ? { calls: location.state.calls } : {}))
      .then((data) => setSession(data))
      .catch(() => setSaveFailed(true));
  };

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
    const scores = session.dimension_scores.filter((d) => dims.includes(d.dimension_name) && d.score !== null).map((d) => d.score);
    if (!scores.length) return null;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  };

  const getScoreDifference = () => {
    if (!previousSession || !isScored) return null;
    return session.overall_score - previousSession.overall_score;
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

      ctx.fillStyle = "#FFCD00";
      ctx.fillRect(0, 0, 600, 4);

      ctx.fillStyle = "#FFCD00";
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
      ctx.fillStyle = "#FFCD00";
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
        ctx.fillText(label, rcx, rcy + ringR + 26);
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
        ctx.fillStyle = "#FFCD00";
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
      ctx.fillStyle = "#FFCD00";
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

  // Straight from training the save can take a few seconds. Never a blank screen: say the session
  // is done straight away, and show the save and the score on their way.
  if (!session) {
    if (!fromSave) return null;
    return (
      <div className="min-h-screen bg-victory-bg pb-nav" data-testid="session-results-page">
        <main className="p-4 space-y-4">
          <h1 className="text-2xl font-heading font-extrabold text-victory-text text-center pt-6">{t("results.sessionComplete")}</h1>
          {saveFailed ? (
            <section className="victory-card p-4 space-y-3 border-victory-border" role="alert" data-testid="save-failed">
              <p className="text-victory-text font-heading font-bold text-sm">{tx("ui.results.saveFailed", "Couldn't save your session yet: the signal dropped.")}</p>
              <button type="button" onClick={retrySave} className="victory-btn-primary w-full">{tx("ui.results.fail.retry", "Try again")}</button>
            </section>
          ) : (
            <p className="text-center text-victory-muted text-sm" aria-live="polite" data-testid="saving-inline">{tx("ui.results.savingInline", "Saving your session…")}</p>
          )}
          {location.state?.pendingScore && <ScoreComing sessionId={routeSessionId} />}
          {/* The win is real the moment the round ends, so it shows while the save finishes. */}
          <section className="victory-card p-4 flex items-start gap-3" data-testid="saving-win">
            <span className="w-7 h-7 rounded-full bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
              <DrawCheck className="w-4 h-4 text-victory-accent" />
            </span>
            <div className="min-w-0">
              <p className="section-label">{tx("ui.results.todaysWin", "Today's win")}</p>
              <p className="text-victory-text font-semibold">{todaysWin({ dimensions: [] })}</p>
            </div>
          </section>
        </main>
        <BottomNav />
      </div>
    );
  }

  const scoreDiff = getScoreDifference();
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
  const level = session.rewards?.level;
  const lastRound = [...(session.rounds || [])].reverse().find((r) => r?.clip_url || r?.video_url);
  const roundVideo = lastRound?.clip_url || lastRound?.video_url || null;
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
          {/* The ring only appears once there's a score to put in it; an empty ring is space
              that says nothing (the score-on-its-way card below covers the wait). */}
          {isScored && (
            <ScoreRing score={session.overall_score} />
          )}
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
                <span className={`inline-flex items-center gap-2 px-3 py-2 rounded-full text-sm font-bold ${
                  scoreDiff >= 0 ? "bg-victory-card-highlight text-victory-accent" : "bg-victory-card-highlight text-victory-danger"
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

        {score && <ScoreComing sessionId={session.session_id} state={score.state} reason={score.reason} onRetry={retryScore} retrying={retrying} />}

        {/* The whole result in five seconds: one win, up to three fixes for the fighter's goal. */}
        <section className="victory-card p-4 space-y-4" data-testid="results-summary">
          <div className="flex items-start gap-3" data-testid="todays-win">
            <span className="w-7 h-7 rounded-full bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
              <DrawCheck className="w-4 h-4 text-victory-accent" />
            </span>
            <div className="min-w-0">
              <p className="section-label">{tx("ui.results.todaysWin", "Today's win")}</p>
              <p className="text-victory-text font-semibold">{win}</p>
            </div>
          </div>
          {fixes.length > 0 && (
            <div className="pt-4">
              <p className="section-label mb-2">{goal ? tx("ui.results.fixNextFor", "Fix next · {{goal}}", { goal: goalLabel(goal) }) : tx("ui.results.fixNext", "Fix next")}</p>
              <ol className="space-y-2 stagger-rows" data-testid="fix-next">
                {fixes.map((f, i) => (
                  <li key={f.text} className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-victory-card-highlight text-victory-orange text-xs font-bold flex items-center justify-center flex-shrink-0">{i + 1}</span>
                    <span className="text-victory-text text-sm leading-6">{f.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        {/* What they told the coach they're struggling with: honest progress on it (lib/struggles.js). */}
        {session?.work && isStruggle(session.work) && (
          <section className="victory-card p-4 space-y-1" data-testid="work-progress">
            <p className="section-label">{tx("ui.results.workingOn", "Working on")}</p>
            <p className="text-victory-text font-semibold">{struggleLabel(session.work)}</p>
            {progressLine(session.work_progress) && <p className="text-victory-muted text-sm">{progressLine(session.work_progress)}</p>}
          </section>
        )}

        {/* The AI breakdown in three chunks (Miller's law) rather than sixteen rows. */}
        {isScored && (
          <section className="grid grid-cols-3 gap-3" data-testid="results-categories">
            {CATEGORY_GROUPS.map(({ key, label, icon: Icon, tone, dims }, i) => {
              const avg = getCategoryAverage(dims);
              return (
                <div key={key} className={`victory-card p-3 flex flex-col items-center text-center text-victory-${tone}`}>
                  <CategoryRing avg={avg} icon={Icon} index={i} />
                  <p className="text-victory-muted text-xs">{label}</p>
                </div>
              );
            })}
          </section>
        )}

        {/* Side by side with a pro: the round they just did, next to a fighter they look up to. */}
        {roundVideo && (
          <button type="button" onClick={() => navigate(`/compare?video=${encodeURIComponent(roundVideo)}`)} data-testid="side-by-side-btn"
            className="w-full victory-card p-4 flex items-center gap-3 text-left active:scale-[0.99] transition-transform">
            <Columns2 className="w-5 h-5 text-victory-teal flex-shrink-0" />
            <span className="flex-1">
              <span className="block text-victory-text font-heading font-bold text-sm">{tx("ui.fightHub.compare", "Side by side with a pro")}</span>
              <span className="block text-victory-muted text-xs">{tx("ui.results.compareLine", "Watch this round next to a pro's.")}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-victory-muted" />
          </button>
        )}

        {/* Variable reward: an earned surprise box, opened by a tap (odds one tap away). */}
        <CornerSurprise surprise={session.rewards?.surprise} />

        {/* Peak-end rule: the last thing on the page is the biggest real moment, then the level bar.
            Von Restorff: one lime button per screen. After a big win it's Share (the invite rule);
            otherwise it's Train again. */}
        <section ref={navButtonsRef} className={`victory-card p-6 text-center space-y-1 ${
          peak.kind === "done" ? "" : "border-victory-border bg-victory-card-highlight"}`} data-testid="peak-moment">
          <PeakStamp kind={peak.kind}>
            <Trophy className="w-8 h-8 text-victory-accent mx-auto mb-1" />
            <p className="font-heading font-extrabold text-2xl text-victory-text">{peak.title}</p>
          </PeakStamp>
          {peak.line && <p className="text-victory-muted text-sm">{peak.line}</p>}
          {/* Identity-based habits: every session that shows a trait again says so, with the real count. */}
          {session.rewards?.identity && peak.kind !== "identity" && (
            <p className="text-victory-text text-sm pt-1" data-testid="identity-line">
              {tx("ui.results.identityAgain", "{{name}} again: {{count}} times now", { name: session.rewards.identity.name, count: session.rewards.identity.count })}
            </p>
          )}
          {level && <LevelBar level={level} />}
          {/* Share straight after the win (the invite rule): the round's own clip, ready for Reels. */}
          <div className="pt-3"><ShareRound sessionId={session.session_id} score={isScored ? session.overall_score : null} primary={BIG_WINS.has(peak.kind)} /></div>
          <CopyWorkoutShare session={session} style={location.state?.style} copied={location.state?.copied} />
          {isScored && (
            <button onClick={handleShare} className="victory-btn-secondary w-full mt-3 flex items-center justify-center gap-2" data-testid="share-btn">
              <Share2 className="w-5 h-5" /> {t("results.shareBtn")}
            </button>
          )}
        </section>

        {/* Loading the trigger: at the high point, pick when the next round is. The push comes
            at the time they chose, about the thing they chose to work on. */}
        <BookNextRound focusOptions={fixes.map((f) => f.skill).filter(Boolean)} />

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
            className={`${BIG_WINS.has(peak.kind) ? "victory-btn-secondary" : "victory-btn-primary"} flex items-center justify-center gap-2`}
            data-testid="score-another-btn"
          >
            <Target className="w-5 h-5" />
            {tx("ui.results.trainAgain", "Train again")}
          </button>
        </div>
      </main>


      <BottomNav />
    </div>
  );
}
