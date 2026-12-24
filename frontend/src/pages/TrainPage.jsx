import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { toast } from "sonner";
import {
  Pause, Play, SkipForward, Square, CheckCircle,
  Volume2, VolumeX, Lock, Radio, Zap, Video, VideoOff, Target, ScanEye, Skull, Music, Megaphone, Swords, Hash, SwitchCamera, Clapperboard, Headphones,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Progress } from "@/components/ui/progress";
import { withMinDuration } from "@/utils/async";
import { currentEntry } from "@/lib/entrySource";
import { getVideoPref, setVideoPref } from "@/lib/videoPref";
import { analytics } from "@/lib/analytics";
import { FirstUseTip } from "@/components/FirstUseTip";
import { CoachMark } from "@/components/CoachMark";
import { useLiveCoach, preloadLiveCoach, CUES as COACH_CUES } from "@/hooks/useLiveCoach";
import { LiveCoachOverlay, LiveRoundSummary } from "@/components/LiveCoachPanel";
import { nativeRound } from "@/lib/nativeBridge";
import { createComboCaller, createScriptCaller, sayCombo, saveLevel, startingLevel, levelRange, comboWords, comboSpeech, numberLegend, callsNumbers, setCallsNumbers, callPace, setCallPace, CALL_PACES, CALL_LEVELS } from "@/lib/comboCaller";
import { unlockTimerSounds, playTimerSound, setSoundLevel } from "@/lib/timerSounds";
import { unlockSpeech, setVoiceSource, primeVoice, sayNatural, say, hasClip, waitForVoice, onVoiceProblem } from "@/lib/speech";
import { ToggleRow } from "@/components/ToggleRow";
import { TimerCard } from "@/components/home/TimerCard";
import { withCue } from "@/lib/verbalCues";
import { useUnlocks, isUnlocked } from "@/lib/unlocks";
import { tx } from "@/i18n/tx";
import { CornerOrb } from "@/components/CornerOrb";
import { ComboDisplay } from "@/components/ComboDisplay";
import { StrugglePicker } from "@/components/StrugglePicker";
import { useTutorialCount } from "@/lib/tutorials";
import { isStruggle, struggleCombos, struggleGap, struggleLabel } from "@/lib/struggles";
import { FramingCheck } from "@/components/FramingCheck";
import { openTrainingCamera } from "@/lib/camera";
import { creatorMode, setCreatorMode, videoShape, setVideoShape, voiceBoost, setVoiceBoost, earbudsTipHidden, hideEarbudsTip } from "@/lib/trainingPrefs";
import { roundStyle, setRoundStyle } from "@/lib/trainingPrefs";
import { startScoringRecorder, SCORE_COPY_MAX_BYTES } from "@/lib/scoringRecorder";
import { setScoringProgress } from "@/lib/scoringProgress";
import { saveSession } from "@/lib/sessionSave";
import { saveRoundClip } from "@/lib/roundClips";
import { earbudsConnected } from "@/lib/audioRoute";
import { uploadMedia } from "@/lib/upload";
import { IconSwap } from "@/components/IconSwap";
import { LIVE_STREAMING } from "@/lib/features";

const LIVE_COACH_KEY = "victory_live_coach";
// On unless the fighter switched it off: it runs on the phone and uploads nothing, so it's
// safe as a default, and it means every session ends with something to show for it.
const readLiveCoach = () => { try { return localStorage.getItem(LIVE_COACH_KEY) !== "0"; } catch { return true; } };
// Two-minute rounds (the junior amateur standard) make a first session easy to finish.
const DEFAULT_ROUND_SECONDS = 120;
// One round and Boss Rounds are always three minutes, so a boss target means the same for everyone.
const FIXED_ROUND_SECONDS = 180;
// Long enough for a typical upload and score; a slow network still reaches the results.
const ROUND_VIDEO_BITRATE = 1_800_000;
// Video scoring runs as a background job; check back every 2s for up to 90s, then carry on
// without it (the score still lands on the round when the job finishes).
const waitForJob = async (jobId, { everyMs = 1500, maxMs = 90_000 } = {}) => {
  const until = Date.now() + maxMs;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, everyMs));
    const { data } = await axios.get(`${API}/ai/jobs/${jobId}`);
    if (data.status === "done") return data.result;
  }
  return null;
};
const CALLS_KEY = "victory_combo_calls";
const readCalls = () => { try { return localStorage.getItem(CALLS_KEY) !== "0"; } catch { return true; } };

// Round types. Freestyle is Easy Fun (no score, positive cues only); Boss is Hard Fun (one
// tough round a week). Reasoning and rules: backend/gamification.py.
const KINDS = [
  { key: "standard", get label() { return tx("ui.trainPage.normal", "Normal"); }, icon: Target, get desc() { return tx("ui.trainPage.scoredWhenVideoIs", "Scored when video is on"); } },
  { key: "freestyle", get label() { return tx("ui.trainPage.freestyle", "Freestyle"); }, icon: Music, get desc() { return tx("ui.trainPage.noScoreJustPlay", "No score. Just play."); } },
  { key: "boss", get label() { return tx("ui.trainPage.boss", "Boss"); }, icon: Skull, get desc() { return tx("ui.trainPage.thisWeekSTough", "This week's tough round"); } },
];
const FREESTYLE_CUES = { combo: "Nice combination", head_move: "Clean" };


// Mid-round hype lines cycled during the Private AI Room session
// "validate" lines are generic encouragement, not claims about this user's specific
// technique right now — nothing is actually watching them mid-round, so nothing here
// should read as an observation (see the between-rounds feedback fix for the same rule).
// None of these reference a specific time remaining — the real countdown warning is
// handled separately by showTenSecWarning, driven by the actual timer.
const HYPE_LINES = [
  { type: "motivate", get text() { return tx("ui.trainPage.handsUpYouRe", "Hands UP — you're dropping the right again!"); } },
  { type: "joke",     get text() { return tx("ui.trainPage.youReSweatingLike", "You're sweating like you've seen my jab. Good."); } },
  { type: "tip",      get text() { return tx("ui.trainPage.breatheOutOnEach", "Breathe out on each punch — keeps your core tight."); } },
  { type: "validate", get text() { return tx("ui.trainPage.stayLightOnYour", "Stay light on your feet — footwork wins rounds."); } },
  { type: "motivate", get text() { return tx("ui.trainPage.stayInYourStance", "Stay in your stance, don't lean forward."); } },
  { type: "joke",     get text() { return tx("ui.trainPage.iVeSeenSlower", "I've seen slower footwork… on my nan. You're improving though."); } },
  { type: "tip",      get text() { return tx("ui.trainPage.doubleUpThatJab", "Double up that jab — don't just poke, commit."); } },
  { type: "validate", get text() { return tx("ui.trainPage.trustYourShotsDon", "Trust your shots — don't rush them."); } },
  { type: "motivate", get text() { return tx("ui.trainPage.championsDonTStop", "Champions don't stop when it hurts — they stop when it's done."); } },
  { type: "tip",      get text() { return tx("ui.trainPage.turnYourHipOn", "Turn your hip on the cross — get the full power transfer."); } },
  { type: "joke",     get text() { return tx("ui.trainPage.youLookTiredGood", "You look tired. Good. That means you're working."); } },
  { type: "validate", get text() { return tx("ui.trainPage.keepThatHeadMoving", "Keep that head moving — don't be a stationary target."); } },
  { type: "motivate", get text() { return tx("ui.trainPage.pushThePaceMake", "Push the pace — make every second count."); } },
  { type: "tip",      get text() { return tx("ui.trainPage.returnYourHandsTo", "Return your hands to guard after every combination."); } },
  { type: "validate", get text() { return tx("ui.trainPage.stayBalancedThroughYour", "Stay balanced through your combinations."); } },
  { type: "joke",     get text() { return tx("ui.trainPage.myCircuitsAreOverheating", "My circuits are overheating just watching you. Push harder."); } },
];

const HYPE_COLORS = {
  motivate: "text-victory-lime",
  joke:     "text-victory-orange",
  tip:      "text-victory-teal",
  validate: "text-victory-lime",
};

// What the fighter reads next to the coach's name (the type keys above are code, not words).
const HYPE_LABEL = {
  get motivate() { return tx("ui.trainPage.hypeMotivate", "Push"); },
  get joke() { return tx("ui.trainPage.hypeJoke", "Banter"); },
  get tip() { return tx("ui.trainPage.hypeTip", "Tip"); },
  get validate() { return tx("ui.trainPage.hypeValidate", "Good work"); },
};

const HYPE_EMOJI = {
  motivate: "🔥",
  joke:     "😅",
  tip:      "📋",
  validate: "✅",
};

export default function TrainPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation();
  // Set by a booked-round or callout push: "/train?focus=Footwork".
  const [searchParams] = useSearchParams();
  const focus = searchParams.get("focus");
  // What they told the Fight Coach they're struggling with (lib/struggles.js): "/train?work=angles"
  // from the check-in, or their latest answer. The calls go after it and the results show progress.
  const urlWork = searchParams.get("work");
  const [work, setWork] = useState(() => (isStruggle(urlWork) ? urlWork : null));
  const [workOptions, setWorkOptions] = useState([]);
  const [pickingWork, setPickingWork] = useState(false);
  const workVideos = useTutorialCount({ topic: work });
  useEffect(() => {
    axios.get(`${API}/struggles`).then((r) => {
      setWorkOptions(r.data?.options || []);
      if (!isStruggle(urlWork) && isStruggle(r.data?.current)) setWork(r.data.current);
    }).catch(() => {});
  }, [urlWork]);
  const chooseWork = (id) => {
    setWork(id);
    setPickingWork(false);
    axios.post(`${API}/struggles`, { id, source: "train" }).catch(() => {});
  };
  // Picked on the Fight Coach's screen: shadowboxing, bag work or sparring (no calls in sparring).
  const urlStyle = ["shadow", "bag", "sparring"].includes(searchParams.get("style")) ? searchParams.get("style") : null;
  // Remembered quietly so Live Coach uses the bag rules when you hit the bag (it steers the combo calls).
  const [style] = useState(() => urlStyle || roundStyle());
  useEffect(() => { if (urlStyle) setRoundStyle(urlStyle); }, [urlStyle]);
  // "/train?quick=1" is the Just One Round button; "/train?mode=boss|freestyle" picks a round type.
  const quick = searchParams.get("quick") === "1";
  // "/train?copy=wk_…": a verified pro's shared workout. Same combos, same moments, same rounds.
  const copyId = searchParams.get("copy");
  const [copying, setCopying] = useState(null);
  // New fighters get a simple setup; round types, combo calls and going live arrive as they
  // train (lib/unlocks.js), so the first session is one clear thing to do.
  const unlocks = useUnlocks(API);
  const [kind, setKind] = useState(() => (["freestyle", "boss"].includes(searchParams.get("mode")) ? searchParams.get("mode") : "standard"));
  const canPickKind = isUnlocked(unlocks, "round_types");
  const canCall = isUnlocked(unlocks, "combo_calls");
  const canGoLive = LIVE_STREAMING && isUnlocked(unlocks, "go_live");
  const kindsOpen = KINDS.filter((k) => k.key !== "boss" || isUnlocked(unlocks, "boss"));
  const [boss, setBoss] = useState(null);
  const [callsOn, setCallsOn] = useState(() => (style === "sparring" ? false : readCalls()));
  const [currentCall, setCurrentCall] = useState(null);
  const callerRef = useRef(null);
  // The round's own clock (pauses and rests don't count) and every call made on it, so a pro's
  // round can be shared and replayed call for call.
  const roundClockRef = useRef({ round: 0, ms: 0, last: null });
  const scriptRef = useRef([]);
  const currentRoundRef = useRef(1);
  const roundWorkRef = useRef(null);
  const finishedRef = useRef(false);
  // Training with a pro's alias ("The Reaper"): their approved talking clips play at key moments.
  const aliasProId = user?.training_partner?.alias_pro_id;
  const [proClips, setProClips] = useState({});
  const [clip, setClip] = useState(null);
  useEffect(() => {
    if (!aliasProId) return;
    axios.get(`${API}/pros/${aliasProId}`).then((r) => setProClips(r.data.clips || {})).catch(() => setProClips({}));
  }, [aliasProId]);
  const playClip = (moment) => { if (proClips[moment]) setClip(proClips[moment]); };
  // The combo you chose in the combo builder this week: shown here and called during rounds.
  const [weeklyCombo, setWeeklyCombo] = useState(null);
  const [numbersOn, setNumbersOn] = useState(callsNumbers);
  const [pace, setPace] = useState(callPace);
  const [voiceTest, setVoiceTest] = useState(null);
  // Hear the coach before the bell. The tap also wakes up the phone's audio, and the result says
  // whether the coach's voice is ready (there's no robot fallback: lib/speech.js).
  const testVoice = async () => {
    unlockSpeech();
    const line = tx("ui.trainPage.voiceTestLine", "Hands up, chin down. Let's work.");
    setVoiceTest("loading");
    await Promise.race([primeVoice([line]), new Promise((r) => setTimeout(r, 6000))]);
    say(line, { interrupt: true });
    setVoiceTest(hasClip(line) ? "natural" : "missing");
  };
  const stance = user?.stance;

  // Natural voice clips for every line the coach can say this session, fetched before the
  // bell so calls play instantly (lib/speech.js).
  useEffect(() => {
    setVoiceSource((texts) => axios.post(`${API}/voice/clips`, { texts }).then((r) => r.data));
    const combos = CALL_LEVELS.flatMap((l) => l.combos);
    if (weeklyCombo?.label) combos.push(weeklyCombo.label);
    if (work) combos.push(...struggleCombos(work));
    primeVoice([
      ...combos.map((c) => comboSpeech(c, stance, numbersOn)),
      ...Object.values(COACH_CUES),
      ...Object.values(FREESTYLE_CUES),
    ]);
  }, [stance, numbersOn, weeklyCombo, work]);
  useEffect(() => {
    axios.get(`${API}/combos`).then((r) => setWeeklyCombo(r.data.active || null)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!unlocks) return;
    if (!isUnlocked(unlocks, "go_live")) setSessionMode("private");
    if ((kind === "boss" && !isUnlocked(unlocks, "boss")) || (kind === "freestyle" && !isUnlocked(unlocks, "round_types"))) setKind("standard");
  }, [unlocks, kind]);
  useEffect(() => {
    if (kind !== "boss") return;
    axios.get(`${API}/boss`, { params: { round_duration: FIXED_ROUND_SECONDS } }).then((r) => setBoss(r.data)).catch(() => setBoss(null));
  }, [kind]);
  const [focusPb, setFocusPb] = useState(null);
  useEffect(() => {
    if (!focus) return;
    axios.get(`${API}/users/me/personal-bests`)
      .then((r) => setFocusPb(r.data?.[focus.replace(/[^A-Za-z0-9 ]/g, "")] ?? null))
      .catch(() => {});
  }, [focus]);

  // ── Config state ────────────────────────────────────────────────────────────
  const [isConfiguring, setIsConfiguring] = useState(true);
  const [roundDuration, setRoundDuration] = useState(DEFAULT_ROUND_SECONDS);
  const [restDuration,  setRestDuration]  = useState(60);
  const [totalRounds,   setTotalRounds]   = useState(3);
  const [sessionMode,   setSessionMode]   = useState("private"); // "private" | "public"
  const [voiceEnabled,  setVoiceEnabled]  = useState(true);
  // Opt-in, off by default (privacy by default) — but remembered once the fighter answers.
  const [videoPref,     setVideoPrefState] = useState(() => getVideoPref());
  const [recordVideo,   setRecordVideo]   = useState(() => getVideoPref() === "on");
  const [liveCoach,     setLiveCoach]     = useState(readLiveCoach);
  const [lastLiveRound, setLastLiveRound] = useState(null);
  const [cameraReady,   setCameraReady]   = useState(false);
  // Always starts on the front camera (the one on the screen side), whatever was used last time.
  const [facing,        setFacing]        = useState("user");
  const mirrored = facing === "user";
  const [cameraError,   setCameraError]   = useState(null);
  const [startingSession, setStartingSession] = useState(false);
  // Creator Mode (on unless switched off), portrait video, voice boost: lib/trainingPrefs.js.
  const [creator,       setCreatorState]  = useState(creatorMode);
  const [shape,         setShapeState]    = useState(videoShape);
  const [boost,         setBoostState]    = useState(voiceBoost);
  const [earbuds,       setEarbuds]       = useState(null);
  const [earbudsTip,    setEarbudsTip]    = useState(() => !earbudsTipHidden());
  // Before the clock starts: check shoulders and hands are in the picture (FramingCheck).
  const [framingStep,   setFramingStep]   = useState(false);
  // Anticipation: a 3-2-1 count-in before the bell, so the fighter can get their hands up after
  // tapping Start (the wind-up before the punch). Tap anywhere to skip it.
  const [countIn,       setCountIn]       = useState(null);
  // What the share clip needs from each round: when each combo was called and each punch landed,
  // timed from the start of that round's recording.
  const recStartRef = useRef(0);
  const filmingRef = useRef(false);
  const cameraOkRef = useRef(false);
  const callLogRef = useRef([]);
  const punchLogRef = useRef([]);
  const [callStartedAt, setCallStartedAt] = useState(0);

  // ── Training state ───────────────────────────────────────────────────────────
  const [sessionId,         setSessionId]         = useState(null);
  const [currentRound,      setCurrentRound]      = useState(1);
  currentRoundRef.current = currentRound;
  const [timeLeft,          setTimeLeft]           = useState(DEFAULT_ROUND_SECONDS);
  const [isResting,         setIsResting]          = useState(false);
  const [isPaused,          setIsPaused]           = useState(true);
  const [isComplete,        setIsComplete]         = useState(false);
  const [flashClass,        setFlashClass]         = useState("");
  const [showTenSecWarning, setShowTenSecWarning]  = useState(false);
  const [currentHype,       setCurrentHype]        = useState(null);
  const [hypeQueue,         setHypeQueue]          = useState([]);

  // ── AI Feedback state ────────────────────────────────────────────────────────
  const [feedback,        setFeedback]        = useState(null);
  const [loadingFeedback, setLoadingFeedback] = useState(false);
  const [feedbackProgress, setFeedbackProgress] = useState(0);

  const intervalRef = useRef(null);
  const endsAtRef = useRef(null);
  const hypeTimerRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const scoringRecorderRef = useRef(null);
  const sessionPunchesRef = useRef(0);
  const recordedChunksRef = useRef([]);
  const recordedSizeRef = useRef(0);
  const recordedTypeRef = useRef("");
  const videoPreviewRef = useRef(null);

  const coach = useLiveCoach({
    // The pose model also runs for the pre-round framing check, so the round starts by itself when
    // you're in frame even with Live Coach off (no tapping the screen with gloves on).
    enabled: (liveCoach || framingStep) && cameraReady && !isConfiguring,
    videoRef: videoPreviewRef,
    running: !isPaused && !isResting && !isComplete && !isConfiguring && !framingStep,
    voice: voiceEnabled,
    cues: kind === "freestyle" ? FREESTYLE_CUES : undefined,
    checkFraming: framingStep,
    bag: style === "bag",
    onEvent: (e) => {
      if (e !== "punch") return;
      callerRef.current?.punch(performance.now());
      if (recStartRef.current) punchLogRef.current.push(performance.now() - recStartRef.current);
    },
  });

  // Combo calls: adapt only when the camera can see whether they landed (lib/comboCaller.js).
  const adaptiveCalls = kind === "standard" && liveCoach && coach.status === "ready";
  useEffect(() => {
    const caller = callerRef.current;
    if (!caller || isPaused || isResting || isComplete || isConfiguring) {
      caller?.pause();
      roundClockRef.current.last = null;
      setCurrentCall(null);
      return undefined;
    }
    const id = setInterval(() => {
      const now = performance.now();
      const clock = roundClockRef.current;
      if (clock.round !== currentRoundRef.current) Object.assign(clock, { round: currentRoundRef.current, ms: 0, last: null });
      if (clock.last != null) clock.ms += now - clock.last;
      clock.last = now;
      const c = caller.tick(now, { adaptive: adaptiveCalls, round: clock.round, ms: clock.ms });
      if (c) {
        if (!caller.scripted && scriptRef.current.length < 1200) scriptRef.current.push({ r: clock.round, t: Math.round(clock.ms), c: c.combo });
        setCurrentCall(c);
        setCallStartedAt(performance.now());
        if (recStartRef.current) callLogRef.current.push({ t: performance.now() - recStartRef.current, combo: c.combo, text: comboSpeech(c.combo, stance) });
        if (voiceEnabled) sayCombo(c.combo, stance);
      }
    }, 250);
    return () => clearInterval(id);
  }, [isPaused, isResting, isComplete, isConfiguring, adaptiveCalls, voiceEnabled, stance]);

  // Simulated progress while waiting on AI round feedback — caps at 90% so
  // it never looks "done" before the response actually lands.
  useEffect(() => {
    if (!loadingFeedback) { setFeedbackProgress(0); return; }
    const progressTimer = setInterval(() => {
      setFeedbackProgress((p) => (p >= 90 ? 90 : p + 6));
    }, 200);
    return () => clearInterval(progressTimer);
  }, [loadingFeedback]);

  useEffect(() => {
    const saved = localStorage.getItem("victory_train_config");
    if (saved) {
      const c = JSON.parse(saved);
      setRoundDuration(c.roundDuration || DEFAULT_ROUND_SECONDS);
      setRestDuration(c.restDuration   || 60);
      setTotalRounds(c.totalRounds     || 3);
      setSessionMode(c.sessionMode     || "private");
    }
    if (quick || kind === "boss") {
      setRoundDuration(FIXED_ROUND_SECONDS);
      setTotalRounds(1);
    }
    if (kind !== "standard") setSessionMode("private");
    return () => {
      if (intervalRef.current)  clearInterval(intervalRef.current);
      if (hypeTimerRef.current) clearInterval(hypeTimerRef.current);
      // Release the camera if the user navigates away mid-session.
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // Boost: the bell and clapper drop back so the coach's calls stand out.
  useEffect(() => { setSoundLevel(boost ? 0.45 : 1); }, [boost]);
  // Earbuds tip: only when the coach would play from the phone speaker (or we can't tell).
  useEffect(() => {
    if (!isConfiguring) return;
    earbudsConnected().then(setEarbuds).catch(() => setEarbuds(null));
  }, [isConfiguring]);

  // Start loading the pose model while the fighter is still on the setup screen. It also powers
  // the hands-free start on the framing screen, so it loads whenever the camera will be on, not
  // only with Live Coach (otherwise it downloads after "get in frame" and looks like it can't see you).
  const cameraPlanned = liveCoach || kind === "boss" || (recordVideo && kind !== "freestyle");
  useEffect(() => {
    if (isConfiguring && cameraPlanned) preloadLiveCoach();
  }, [isConfiguring, cameraPlanned]);

  // Attach the live stream once the preview <video> actually exists — it only
  // mounts on the active-session screen, which appears after the stream is
  // already obtained on the configuring screen.
  useEffect(() => {
    if (videoPreviewRef.current && cameraStreamRef.current) {
      const v = videoPreviewRef.current;
      if (v.srcObject !== cameraStreamRef.current) v.srcObject = cameraStreamRef.current;
      v.play?.().catch(() => {});
    }
  }, [cameraReady, isConfiguring, framingStep]);

  // The App Store app mirrors the round clock to the Lock Screen and Dynamic Island, so
  // the timer stays visible when the fighter switches to their music.
  useEffect(() => {
    if (isConfiguring || isComplete) return;
    nativeRound(isPaused ? "pause" : "update", {
      round: currentRound, total: totalRounds, resting: isResting,
      ends_at: Date.now() + timeLeft * 1000, seconds_left: timeLeft,
    });
    // timeLeft is read at each phase change only; the native timer counts down itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfiguring, isComplete, isPaused, isResting, currentRound, totalRounds]);

  const chooseLiveCoach = (on) => {
    setLiveCoach(on);
    try { localStorage.setItem(LIVE_COACH_KEY, on ? "1" : "0"); } catch {}
    analytics.capture("live_coach_choice", { on });
  };

  const chooseVideo = (on) => {
    setRecordVideo(on);
    setVideoPref(on);
    setVideoPrefState(on ? "on" : "off");
    analytics.capture("record_video_choice", { on, asked: videoPref === null });
  };

  const saveConfig = useCallback(() => {
    if (quick || copyId || kind !== "standard") return; // a one-off round never changes your usual setup
    localStorage.setItem("victory_train_config", JSON.stringify({
      roundDuration, restDuration, totalRounds, sessionMode,
    }));
  }, [roundDuration, restDuration, totalRounds, sessionMode, quick, copyId, kind]);

  useEffect(() => {
    if (!copyId) return;
    axios.get(`${API}/workouts/${encodeURIComponent(copyId)}`).then(({ data }) => {
      setCopying(data);
      setKind("standard");
      setSessionMode("private");
      setRoundDuration(data.round_duration);
      setRestDuration(data.rest_duration);
      setTotalRounds(data.rounds);
    }).catch(() => toast.error(tx("ui.trainPage.copyMissing", "That workout link doesn’t work any more.")));
  }, [copyId]);

  // Made in the app, not loaded from the web, so they play on a weak gym signal too.
  // One bell starts a round, three end it, and the wooden clapper means 10 seconds left.
  const playBell = useCallback((type = "start") => playTimerSound(type), []);

  const flashScreen = useCallback((type) => {
    setFlashClass(type === "round" ? "flash-lime" : "flash-teal");
    setTimeout(() => setFlashClass(""), 300);
  }, []);

  // ── TTS voice ────────────────────────────────────────────────────────────────
  // Round notes aren't timed to a punch, so wait (up to 20 s) for the natural voice to be made
  // rather than reading them out in the phone's robot voice.
  const playVoiceFeedback = (text) => sayNatural(text, 20000);

  // ── Camera / round video capture ────────────────────────────────────────────
  const requestCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t("train.cameraUnsupported"));
      return false;
    }
    try {
      const stream = await openTrainingCamera(facing, shape);
      cameraStreamRef.current = stream;
      setCameraReady(true);
      setCameraError(null);
      return true;
    } catch {
      setCameraError(t("train.cameraDenied"));
      return false;
    }
  };

  // Leaving the training screen always turns the camera off, whatever state the session was in.
  useEffect(() => () => {
    finishedRef.current = true;
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
  }, []);

  const stopCamera = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try { mediaRecorderRef.current.stop(); } catch {}
    }
    mediaRecorderRef.current = null;
    scoringRecorderRef.current?.stop();
    scoringRecorderRef.current = null;
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraReady(false);
  };

  // Front camera (you can see yourself) or back camera (better picture, and the 0.5x ultra-wide
  // where the phone has one). Recording restarts
  // on the new camera; Live Coach keeps counting from the same preview.
  const swapCamera = async (facingMode) => {
    const stream = await openTrainingCamera(facingMode, shape);
    if (finishedRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
    const wasRecording = mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive";
    if (wasRecording) { try { mediaRecorderRef.current.stop(); } catch {} }
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = stream;
    const v = videoPreviewRef.current;
    if (v) { v.srcObject = stream; v.play?.().catch(() => {}); }
    if (wasRecording && !isResting) startRoundRecording();
  };

  const flipCamera = async () => {
    const next = facing === "user" ? "environment" : "user";
    try {
      await swapCamera(next);
      setFacing(next);
    } catch {
      toast.error(tx("ui.trainPage.cantSwitchCamera", "Couldn't switch camera on this phone."));
    }
  };

  // ── Watchdog: if the phone stops the camera or freezes mid-round, start the camera again and
  // tell the server what happened (seen at /api/health/video-scoring), so a frozen round can be
  // traced instead of guessed at.
  const reportProblem = useCallback((stage, detail) => {
    if (!sessionId) return;
    axios.post(`${API}/training/${sessionId}/video-problem`, { round_number: currentRound, stage, detail: String(detail).slice(0, 300) }).catch(() => {});
  }, [sessionId, currentRound]);
  useEffect(() => {
    if (isConfiguring || isComplete) return undefined;
    let lastFrame = performance.now();
    let raf = 0;
    let mutedSince = 0;
    let fixing = false;
    const frame = (now) => {
      const gap = now - lastFrame;
      if (gap > 2500 && document.visibilityState === "visible") reportProblem("freeze", `page froze for ${Math.round(gap / 1000)}s`);
      lastFrame = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const onHide = () => { if (document.visibilityState === "hidden") reportProblem("hidden", "app went to the background mid-round"); };
    document.addEventListener("visibilitychange", onHide);
    const offVoice = onVoiceProblem((what) => reportProblem("voice", what));
    const check = setInterval(async () => {
      const track = cameraStreamRef.current?.getVideoTracks?.()[0];
      const v = videoPreviewRef.current;
      // Once the session is over the camera is meant to be off: never "rescue" it, or it keeps
      // running in the background on the results page.
      if (!track || fixing || finishedRef.current) return;
      const stuck = track.readyState === "ended" || (track.muted && (mutedSince = mutedSince || Date.now()) && Date.now() - mutedSince > 3000);
      if (!track.muted) mutedSince = 0;
      if (stuck) {
        fixing = true;
        reportProblem("camera", track.readyState === "ended" ? "camera stopped (ended)" : "camera stopped sending (muted)");
        try { await swapCamera(facing); reportProblem("camera", "camera restarted"); } catch (e) { reportProblem("camera", `couldn't restart: ${e?.name || e}`); }
        mutedSince = 0;
        fixing = false;
      } else if (v && v.paused && v.srcObject) {
        v.play?.().catch(() => {});
      }
    }, 2000);
    return () => { cancelAnimationFrame(raf); clearInterval(check); document.removeEventListener("visibilitychange", onHide); offVoice(); };
  }, [isConfiguring, isComplete, reportProblem, facing]); // eslint-disable-line react-hooks/exhaustive-deps

  const startRoundRecording = () => {
    const stream = cameraStreamRef.current;
    if (!stream) return;
    recordedChunksRef.current = [];
    recStartRef.current = performance.now();
    callLogRef.current = [];
    punchLogRef.current = [];
    // iPhones record MP4; others WebM. A capped bitrate keeps a 3-minute round around 40 MB
    // (an iPhone's default can pass Cloudinary's 100 MB limit, and the upload then fails).
    const mimeType = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => window.MediaRecorder?.isTypeSupported?.(t));
    try {
      const options = { videoBitsPerSecond: ROUND_VIDEO_BITRATE, ...(mimeType ? { mimeType } : {}) };
      let recorder;
      try { recorder = new MediaRecorder(stream, options); } catch { recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream); }
      recorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunksRef.current.push(e.data); };
      recorder.start();
      mediaRecorderRef.current = recorder;
      scoringRecorderRef.current?.stop();
      scoringRecorderRef.current = startScoringRecorder(() => videoPreviewRef.current);
    } catch {
      mediaRecorderRef.current = null;
    }
  };

  // Resolves the just-finished round's full recording as a Blob (null if nothing was recording),
  // and its small scoring copy (see lib/scoringRecorder.js) as scoringBlobRef.
  const scoringBlobRef = useRef(null);
  const stopRoundRecording = () => new Promise((resolve) => {
    const recorder = mediaRecorderRef.current;
    const scoring = scoringRecorderRef.current;
    scoringRecorderRef.current = null;
    scoringBlobRef.current = scoring ? scoring.stop() : Promise.resolve(null);
    if (!recorder || recorder.state === "inactive") { resolve(null); return; }
    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || "video/webm" });
      recordedSizeRef.current = blob.size;
      recordedTypeRef.current = blob.type;
      recordedChunksRef.current = [];
      resolve(blob.size > 0 ? blob : null);
    };
    recorder.stop();
  });

  const sendScoreCopy = async (sid, roundNum, small, onProgress) => {
    const form = new FormData();
    form.append("session_id", sid);
    form.append("round_number", String(roundNum));
    form.append("file", small, /mp4/.test(small.type) ? "round.mp4" : "round.webm");
    const send = () => axios.post(`${API}/videos/score-copy`, form, { timeout: 120_000,
      onUploadProgress: (e) => { if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100)); } });
    // One retry on a dropped connection; a real refusal (4xx) is not retried.
    return send().catch((err) => { if (err?.response?.status < 500) throw err; return send(); });
  };

  const uploadRoundVideo = async (blob, onProgress) => {
    const send = () => uploadMedia(axios, API, blob, { kind: "video", folder: "victory_rounds", onProgress, timeout: 120_000 });
    // One retry: a gym's Wi-Fi often drops for a moment.
    const { url, key } = await send().catch(() => send());
    return { video_url: url, public_id: key };
  };

  // ── AI Feedback ──────────────────────────────────────────────────────────────
  const saveLiveRound = (roundNum) => {
    if (!liveCoach) return;
    const snap = coach.takeRound();
    sessionPunchesRef.current += snap.punches || 0;
    setLastLiveRound(snap);
    if (!sessionId) return;
    axios.post(`${API}/training/${sessionId}/live-round`, {
      round_number: roundNum, punches: snap.punches, left: snap.left, right: snap.right,
      best_combo: snap.bestCombo, guard_drops: snap.guardDrops, guard_pct: snap.guardPct,
      head_moves: snap.headMoves, airpods: coach.airpods, timeline: snap.timeline,
      frames: snap.seen?.frames || 0, arm_frames: snap.seen?.armFrames || 0, max_angle: Math.min(180, snap.seen?.maxAngle || 0), style,
    }).catch(() => {});
  };

  const generateFeedback = async (roundNum) => {
    setLoadingFeedback(true);
    let feedbackOut = null;

    // Video pipeline is best-effort — any failure here just means feedback falls
    // back to the non-video path, never blocks the round from ending.
    let videoAnalysis = null;
    if (recordVideo && sessionId && mediaRecorderRef.current) {
      // Each step is named, so if scoring fails the server log says which one (upload,
      // register, scoring) instead of a vague "couldn't score".
      let stage = "record";
      const problem = (detail) => axios.post(`${API}/training/${sessionId}/video-problem`,
        { round_number: roundNum, stage, detail: String(detail || "").slice(0, 300) }).catch(() => {});
      try {
        const stoppedAt = performance.now();
        const blob = await stopRoundRecording();
        if (blob) {
          saveRoundClip(sessionId, { round: roundNum, blob, durationMs: stoppedAt - recStartRef.current,
            calls: [...callLogRef.current], punches: [...punchLogRef.current], facing });
        }
        recStartRef.current = 0;
        if (!blob) { setScoringProgress({ sessionId, stage: "not_recorded" }); problem("no video recorded"); }
        else {
          stage = "upload";
          // The small copy goes to the scorer; the full one stays on the phone for posting.
          const small = await scoringBlobRef.current?.catch(() => null);
          const progress = (next) => setScoringProgress({ sessionId, ...next });
          progress({ stage: "sending", percent: 0 });
          const onSend = (percent) => progress({ stage: "sending", percent });
          // The scoring copy goes straight to our server, so a video-host outage can't stop the score.
          // Only if that fails do we go the old way, through Cloudinary.
          let analysisRes = small && small.size <= SCORE_COPY_MAX_BYTES
            ? await sendScoreCopy(sessionId, roundNum, small, onSend).catch((err) => {
                const status = err?.response?.status;
                if (status && status < 500 && status !== 413) { stage = "scoring"; throw err; }
                problem(`direct send failed, trying Cloudinary: ${err?.response?.status || err?.message}`);
                return null;
              })
            : null;
          if (!analysisRes) {
            const { video_url, public_id } = await uploadRoundVideo(small || blob, onSend);
            progress({ stage: "watching", percent: 100 });
            stage = "register";
            await axios.post(`${API}/videos/register`, {
              session_id: sessionId, round_number: roundNum, video_url, public_id,
            }, { withCredentials: true });
            stage = "scoring";
            analysisRes = await axios.post(`${API}/ai/analyze-video`, {
              video_url, round_number: roundNum, background: true,
            }, { withCredentials: true });
          }
          progress({ stage: "watching", percent: 100 });
          stage = "scoring";
          if (small) {
            // While the coach watches, send the full-quality round for highlight clips. Never blocks the score.
            uploadRoundVideo(blob)
              .then((full) => axios.post(`${API}/videos/full`, { session_id: sessionId, round_number: roundNum, ...full }))
              .catch(() => {});
          }
          videoAnalysis = analysisRes.data.job_id
            ? (await waitForJob(analysisRes.data.job_id))?.analysis
            : analysisRes.data.analysis;
          // Still scoring after the wait: the results page keeps checking the server, which knows for sure.
          if (!videoAnalysis) problem("no analysis came back in time");
          progress({ stage: videoAnalysis ? "done" : "watching" });
        }
      } catch (err) {
        const size = recordedSizeRef.current ? ` (${(recordedSizeRef.current / 1e6).toFixed(1)} MB, ${recordedTypeRef.current})` : "";
        setScoringProgress({ sessionId, stage: stage === "upload" ? "send_failed" : "failed" });
        problem((err?.response ? `${err.response.status} ${JSON.stringify(err.response.data || "").slice(0, 200)}` : err?.message) + size);
      }
    } else if (recordVideo && sessionId) {
      // Video was on but the phone never started recording: say so, never promise a score.
      setScoringProgress({ sessionId, stage: "not_recorded" });
      axios.post(`${API}/training/${sessionId}/video-problem`, { round_number: roundNum, stage: "record", detail: "recorder never started" }).catch(() => {});
    }

    // After the last round the fighter is on the results page, which has its own score and notes:
    // spoken between-round feedback there would be an AI call nobody hears.
    if (finishedRef.current) { setLoadingFeedback(false); return feedbackOut; }
    try {
      const res = await axios.post(`${API}/ai/generate-feedback`, {
        round_number:  roundNum,
        total_rounds:  totalRounds,
        session_mode:  "conversational",
        ...(videoAnalysis ? { video_analysis: videoAnalysis } : {}),
      }, { withCredentials: true });
      setFeedback(res.data);
      feedbackOut = res.data;
      if (voiceEnabled && !finishedRef.current && res.data?.what_you_did_well) {
        // Recency effect: end on the affirming line, not the critique — that's
        // what's still in the fighter's head when the next round starts.
        // A verbal cue first ("Okay.", "Hmm.") so it sounds like your partner watched, then spoke.
        playVoiceFeedback(withCue(`${res.data.what_to_tighten} ${res.data.what_you_did_well}`, `round:${roundNum}`));
      }
    } catch {
      if (!finishedRef.current) toast.error(t("train.feedbackFailed", "Couldn't generate feedback for this round."));
    }
    finally { setLoadingFeedback(false); }
    return feedbackOut;
  };

  // ── Hype message cycling (during rounds) ─────────────────────────────────────
  const startHypeCycle = useCallback(() => {
    // Clear any existing cycle first so intervals can't stack (pause/resume during rest).
    if (hypeTimerRef.current) clearInterval(hypeTimerRef.current);
    // Shuffle HYPE_LINES
    const pool = kind === "freestyle" ? HYPE_LINES.filter((l) => l.type === "validate" || l.type === "joke") : HYPE_LINES;
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    setHypeQueue(shuffled);
    let idx = 0;
    setCurrentHype(shuffled[0]);
    hypeTimerRef.current = setInterval(() => {
      idx = (idx + 1) % shuffled.length;
      setCurrentHype(shuffled[idx]);
    }, 18_000); // new quip every 18s
  }, [kind]);

  const stopHypeCycle = useCallback(() => {
    if (hypeTimerRef.current) { clearInterval(hypeTimerRef.current); hypeTimerRef.current = null; }
    setCurrentHype(null);
  }, []);

  // ── Start training ───────────────────────────────────────────────────────────
  const startTraining = async () => {
    unlockTimerSounds();
    sessionPunchesRef.current = 0;
    if (voiceEnabled) unlockSpeech();
    saveConfig();

    if (sessionMode === "public") {
      navigate("/go-live");
      return;
    }

    setStartingSession(true);
    const filming = recordVideo && kind !== "freestyle";
    const watching = liveCoach || kind === "boss";
    filmingRef.current = false;
    cameraOkRef.current = false;
    if (kind === "boss" && !liveCoach) chooseLiveCoach(true);
    try {
      const res = await withMinDuration(axios.post(`${API}/training/start`, {
        round_duration: roundDuration,
        rest_duration:  restDuration,
        total_rounds:   totalRounds,
        record_video:   filming,
        kind,
        ...currentEntry(),
      }, { withCredentials: true }));
      setSessionId(res.data.session_id);
      analytics.capture("training_started", { entry_source: currentEntry().entry_source, record_video: filming, kind, quick });
    } catch (e) {
      const detail = e?.response?.data?.detail;
      if (kind === "boss" && typeof detail === "string") {
        toast.error(detail);
        setStartingSession(false);
        return;
      }
      toast.error(t("train.startOffline", "Couldn't reach the server — this session won't be saved."));
    }

    if (filming !== recordVideo) setRecordVideo(false);
    if (filming || watching) {
      const granted = await requestCamera();
      filmingRef.current = granted && filming;
      cameraOkRef.current = granted;
      if (!granted && kind === "boss") toast.error(tx("ui.trainPage.bossRoundsNeedThe", "Boss Rounds need the camera to count. This try won't count."));
    }
    scriptRef.current = [];
    roundClockRef.current = { round: 0, ms: 0, last: null };
    const focused = work && kind === "standard" && style !== "sparring";
    callerRef.current = copying ? createScriptCaller(copying.script) : focused
      ? createComboCaller({ combos: struggleCombos(work), gapScale: CALL_PACES[pace] * struggleGap(work) })
      : callsOn && canCall && kind !== "boss"
      ? createComboCaller({ level: startingLevel(user?.experience_level), floor: levelRange(user?.experience_level).floor, gapScale: CALL_PACES[pace] * (kind === "freestyle" ? 1.4 : 1), weekly: weeklyCombo?.label || null })
      : null;
    // Start once Live Coach and the coach's natural voice are ready (each waits a few seconds at most).
    await Promise.all([liveCoach || cameraOkRef.current ? preloadLiveCoach() : null, voiceEnabled ? waitForVoice(10000) : null]);

    finishedRef.current = false;
    setStartingSession(false);
    setIsConfiguring(false);
    setTimeLeft(roundDuration);
    setCurrentRound(1);
    setIsResting(false);
    setIsComplete(false);
    setFeedback(null);
    // With the camera watching, check the framing first; the clock (and the recording) start after.
    if (cameraOkRef.current) {
      setIsPaused(true);
      setFramingStep(true);
      return;
    }
    startCountIn();
  };

  const startCountIn = () => {
    setFramingStep(false);
    setIsPaused(true);
    setCountIn(3);
  };

  useEffect(() => {
    if (countIn == null) return undefined;
    if (countIn === 0) { setCountIn(null); beginRound(); return undefined; }
    playBell("tick");
    const t = setTimeout(() => setCountIn((n) => (n == null ? n : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [countIn]); // eslint-disable-line react-hooks/exhaustive-deps

  const speakFramingCue = (text) => say(text, { interrupt: true });

  const beginRound = () => {
    setFramingStep(false);
    if (filmingRef.current && cameraStreamRef.current) startRoundRecording();
    setIsPaused(false);
    playBell();
    flashScreen("round");
    startHypeCycle();
    playClip("round_start");
  };

  // ── Timer ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (isPaused || isComplete || isConfiguring) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }
    // The clock follows real time (a deadline), not a count of ticks: if the phone freezes for a
    // moment, or the screen locks, the round still ends on time instead of stalling.
    endsAtRef.current = Date.now() + timeLeft * 1000;
    intervalRef.current = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000));
      setTimeLeft((prev) => {
        if (!isResting && prev > 10 && left <= 10 && left > 0) {
          playBell("warning");
          setShowTenSecWarning(true);
          setTimeout(() => setShowTenSecWarning(false), 3500);
        }
        if (left <= 0) {
          playBell(isResting ? (currentRound < totalRounds ? "start" : "done") : "end");
          if (isResting) {
            if (currentRound < totalRounds) {
              flashScreen("round");
              setCurrentRound((r) => r + 1);
              setIsResting(false);
              setFeedback(null);
              startHypeCycle();
              if (recordVideo && cameraStreamRef.current) startRoundRecording();
              return roundDuration;
            } else {
              handleComplete();
              return 0;
            }
          } else {
            flashScreen("rest");
            stopHypeCycle();
            handleRoundEnd();
            if (currentRound < totalRounds) {
              setIsResting(true);
              return restDuration;
            } else {
              handleComplete();
              return 0;
            }
          }
        }
        return left;
      });
    }, 250);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isPaused, isComplete, isConfiguring, isResting, currentRound, totalRounds, roundDuration, restDuration]);

  useEffect(() => {
    if (isConfiguring || isPaused || isResting || !aliasProId) return;
    if (timeLeft === 10) playClip("last_10");
    else if (timeLeft === Math.floor(roundDuration / 2) && roundDuration > 40) playClip("halfway");
  }, [timeLeft]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRoundEnd = () => {
    saveLiveRound(currentRound);
    roundWorkRef.current = generateFeedback(currentRound);
    playClip("round_end");
  };

  const handleComplete = async () => {
    setIsComplete(true);
    nativeRound("end");
    const caller = callerRef.current;
    const calls = caller ? caller.summary() : null;
    // A round where the camera saw no punches says nothing about the fighter's level, so it never moves it.
    if (caller && kind === "standard" && calls.checked > 0 && sessionPunchesRef.current > 0) saveLevel(caller.level());
    stopHypeCycle();
    // Doherty threshold: people leave when an app makes them wait. The results open straight
    // away; the last round's video keeps uploading and scoring in the background, and the
    // server adds the score to the saved session when it lands (the results page checks back).
    // A filmed round: the results page follows the upload live (lib/scoringProgress.js) and the
    // server's scoring state, so it shows the score, or exactly why there isn't one.
    const scoring = recordVideo && filmingRef.current;
    finishedRef.current = true;
    roundWorkRef.current = null;
    stopCamera();
    if (sessionId) {
      // The save runs in the background; the results page opens now and fills in when it lands.
      const script = !copying && scriptRef.current.length ? scriptRef.current : null;
      const worked = work && kind === "standard" && style !== "sparring" && !copying ? work : null;
      const body = { ...(calls ? { calls } : {}), ...(script ? { script } : {}), ...(worked ? { work: worked } : {}) };
      saveSession(API, sessionId, body);
      if (copying) axios.post(`${API}/workouts/${copying.workout_id}/copied`).catch(() => {});
      const copied = copying ? { workout_id: copying.workout_id, name: copying.fighter?.ring_name || copying.fighter?.alias, alias: copying.fighter?.alias } : null;
      navigate(`/score/results/${sessionId}`, { state: { saving: true, fromTraining: true, calls, body, style, copied, pendingScore: scoring } });
      return;
    }
    // No session was saved (offline / failed start or complete) — don't strand the user on a
    // frozen 0:00 screen; return them home.
    navigate("/home");
  };

  const togglePause = () => {
    setIsPaused((p) => {
      if (p) startHypeCycle(); else stopHypeCycle();
      return !p;
    });
  };

  const skipToNext = () => {
    playBell(isResting && currentRound < totalRounds ? "start" : "end");
    if (isResting) {
      if (currentRound < totalRounds) {
        flashScreen("round");
        setCurrentRound((r) => r + 1);
        setIsResting(false);
        setFeedback(null);
        setTimeLeft(roundDuration);
        startHypeCycle();
        if (recordVideo && cameraStreamRef.current) startRoundRecording();
      } else { handleComplete(); }
    } else {
      flashScreen("rest");
      stopHypeCycle();
      handleRoundEnd();
      if (currentRound < totalRounds) {
        setIsResting(true);
        setTimeLeft(restDuration);
      } else { handleComplete(); }
    }
  };

  // Ending mid-round still keeps that round: its video and Live Coach counts are saved first.
  const endTimer  = () => { setIsPaused(true); if (!isResting) handleRoundEnd(); handleComplete(); };
  const resetTimer = () => {
    stopHypeCycle();
    stopCamera();
    setIsConfiguring(true);
    setIsPaused(true);
    setIsComplete(false);
    setCurrentRound(1);
    setIsResting(false);
    setTimeLeft(roundDuration);
    setFeedback(null);
    setSessionId(null);
  };

  const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const getTotalWorkoutTime = () => {
    const s = totalRounds * roundDuration + (totalRounds - 1) * restDuration;
    return `${Math.floor(s / 60)} min`;
  };

  const partner = user?.training_partner;
  const showCam = (recordVideo || liveCoach) && cameraReady;
  // One cue at a time keeps the fighter in flow. With the camera on it sits right under the
  // picture, so you can watch yourself and read the call without looking away.
  // One cue at a time keeps the fighter in flow: the call in big colour-coded numbers
  // (components/ComboDisplay.jsx). In Creator Mode it sits over the bottom third of the camera.
  const comboOverlay = showCam && creator;
  // Creator Mode, mid-round: the camera fills the whole screen (ready to screen-record for Reels);
  // timer and combo sit small on top. Pausing or resting brings the full controls back.
  const fullFrame = comboOverlay && shape !== "landscape" && !isResting && !isPaused && !framingStep;
  const comboCaption = kind === "freestyle" ? tx("ui.trainPage.riffOnIt", "Riff on it") : currentCall ? `${currentCall.levelName}${adaptiveCalls ? ` · ${tx("ui.trainPage.adaptsToYou", "adapts to you")}` : ""}` : "";
  const comboCall = (!isResting && !isPaused && currentCall && (
    <ComboDisplay key={`${currentCall.combo}-${callStartedAt}`} combo={currentCall.combo} stance={stance} startedAt={callStartedAt}
      getPunches={adaptiveCalls ? () => callerRef.current?.progress()?.punches ?? 0 : null}
      overlay={comboOverlay} caption={comboOverlay ? null : comboCaption} />
  ));

  // ── Render ───────────────────────────────────────────────────────────────────
  return (
    <div className={`min-h-screen bg-victory-bg ${isConfiguring ? "pb-nav" : "safe-bottom"} flex flex-col ${flashClass}`} data-testid="train-page">
      {clip && (
        <video key={clip} src={clip} autoPlay playsInline onEnded={() => setClip(null)} onError={() => setClip(null)}
          className="fixed right-4 bottom-28 w-32 aspect-[9/16] object-cover rounded-2xl shadow-2xl z-40 border border-victory-border"
          data-testid="pro-clip" />
      )}
      {framingStep && (
        <FramingCheck videoRef={videoPreviewRef} stream={cameraStreamRef.current} framing={coach.status === "ready" ? coach.framing : "searching"} coachStatus={coach.status}
          mirror={mirrored} portrait={shape !== "landscape"}
          facing={facing} onFlip={flipCamera} onReopen={() => swapCamera(facing).catch(() => {})} speak={voiceEnabled ? speakFramingCue : null}
          onStart={startCountIn} onCancel={() => { setFramingStep(false); resetTimer(); }} />
      )}
      {countIn != null && countIn > 0 && (
        <button type="button" onClick={() => setCountIn(0)} data-testid="count-in"
          aria-label={tx("ui.trainPage.countInSkip", "Get ready. Tap to start now")}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-victory-bg/90 backdrop-blur-sm">
          <span key={countIn} className="count-in-digit font-mono font-bold text-victory-lime leading-none" style={{ fontSize: "min(40vw, 12rem)" }}>{countIn}</span>
          <span className="text-victory-muted text-sm mt-6">{tx("ui.trainPage.countInHint", "Hands up. Tap to start now")}</span>
        </button>
      )}

      {isConfiguring ? (
        /* ── Config screen ──────────────────────────────────────────────────── */
        <div className="flex-1 flex flex-col justify-center p-6">
          <div className="text-center mb-8">
            <p className="text-victory-lime text-xs font-bold mb-2">{style === "shadow" ? tx("ui.trainPage.styleShadow", "Fight Coach · Shadowboxing")
              : style === "bag" ? tx("ui.trainPage.styleBag", "Fight Coach · Bag work")
              : style === "sparring" ? tx("ui.trainPage.styleSparring", "Fight Coach · Sparring")
              : tx("ui.trainPage.readyToWork", "Ready to work")}</p>
            <h1 className="text-3xl font-heading font-extrabold text-victory-text leading-tight">
              {t("train.title")}
            </h1>
            <p className="text-victory-muted text-sm mt-2">{tx("ui.trainPage.setYourSessionThen", "Set your session, then step into the ring.")}</p>
          </div>

          <div className="space-y-6 max-w-md mx-auto w-full">

            {copying && (
              <div className="victory-card p-4 flex items-center gap-3" data-testid="copy-workout">
                {copying.fighter?.picture && <img src={copying.fighter.picture} alt="" className="w-12 h-12 rounded-full object-cover flex-shrink-0" />}
                <div className="min-w-0">
                  <p className="text-victory-text font-heading font-bold">{tx("ui.trainPage.copyingTitle", "Copying {{name}}’s workout", { name: copying.fighter?.ring_name || copying.fighter?.alias })}</p>
                  <p className="text-victory-muted text-xs">{tx("ui.trainPage.copyingLine", "{{rounds}} rounds of {{minutes}} min. The same {{count}} combos, called at the same moments.", { rounds: copying.rounds, minutes: Math.round(copying.round_duration / 6) / 10, count: copying.combos })}</p>
                </div>
              </div>
            )}

            {quick && kind === "standard" && !copying && (
              <div className="victory-card p-4 border-victory-border bg-victory-card-highlight text-center" data-testid="quick-round">
                <p className="text-victory-text font-heading font-bold">{tx("ui.trainPage.oneRoundThreeMinutes", "One round. Three minutes. That's it.")}</p>
                <p className="text-victory-muted text-xs mt-1">{tx("ui.trainPage.smallDaysStillCount", "Small days still count for your week and your partner.")}</p>
              </div>
            )}

            {!copying && <TimerCard />}

            {canPickKind && !copying && (
            <CoachMark id="train_round_types" position="bottom" block>
            <div>
              <p className="text-victory-muted text-sm font-semibold mb-3">{tx("ui.trainPage.roundType", "Round type")}</p>
              <div className={`grid gap-2 ${kindsOpen.length === 3 ? "grid-cols-3" : "grid-cols-2"}`} role="radiogroup" aria-label={tx("ui.trainPage.roundType", "Round type")}>
                {kindsOpen.map(({ key, label, icon: Icon, desc }) => (
                  <button key={key} role="radio" aria-checked={kind === key}
                    onClick={() => {
                      setKind(key);
                      if (key !== "standard") setSessionMode("private");
                      if (key === "boss") { setRoundDuration(FIXED_ROUND_SECONDS); setTotalRounds(1); }
                    }}
                    className={`flex flex-col items-center gap-1 p-3 rounded-2xl border-2 text-center min-h-[88px] transition-all ${
                      kind === key ? "border-victory-lime bg-victory-card-highlight" : "border-victory-border bg-victory-card"
                    }`}>
                    <Icon className={`w-5 h-5 ${kind === key ? "text-victory-lime" : "text-victory-muted"}`} />
                    <span className="text-victory-text text-sm font-bold">{label}</span>
                    <span className="text-victory-muted text-[10px] leading-tight">{desc}</span>
                  </button>
                ))}
              </div>
            </div>
            </CoachMark>
            )}

            {weeklyCombo && kind !== "boss" && !copying && (
              <div className="victory-card p-4 flex items-center gap-3" data-testid="weekly-combo">
                <Swords className="w-5 h-5 text-victory-lime flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-victory-text text-sm font-semibold">{tx("ui.trainPage.thisWeekSCombo", "This week's combo:")} <span className="font-mono">{weeklyCombo.label}</span>{weeklyCombo.name ? ` (${weeklyCombo.name})` : ""}</p>
                  <p className="text-victory-muted text-xs">{canCall && callsOn ? tx("ui.trainPage.yourCoachCallsIt", "Your coach calls it every third combo.") : tx("ui.trainPage.yourPartnerWatchesFor", "Your partner watches for it in recorded rounds.")}</p>
                </div>
              </div>
            )}

            {kind === "freestyle" && (
              <div className="victory-card p-4" data-testid="freestyle-note">
                <p className="text-victory-text text-sm font-semibold">{tx("ui.trainPage.putYourOwnMusic", "Put your own music on and move.")}</p>
                <p className="text-victory-muted text-xs mt-1">{tx("ui.trainPage.noScoreNoRank", "No score, no rank, nothing filmed. Your coach only points out the good bits. It still counts for your week and your partner.")}</p>
              </div>
            )}

            {kind === "boss" && (
              <div className="victory-card p-4 space-y-2 border-victory-border" data-testid="boss-card">
                {boss ? (
                  <>
                    <p className="section-label flex items-center gap-1.5"><Skull className="w-3 h-3" /> {tx("ui.trainPage.thisWeekSBoss", "This week's boss")}</p>
                    <p className="text-victory-text font-heading font-extrabold text-lg">{boss.name}</p>
                    <p className="text-victory-text text-sm">{boss.target.line} {tx("ui.trainPage.inOne3Minute", "in one 3-minute round.")}</p>
                    <p className="text-victory-muted text-xs">
                      {boss.beaten ? tx("ui.trainPage.beatenThisWeekA", "Beaten this week. A new boss arrives on Monday.")
                        : tx("ui.trainPage.ofTriesLeftThis", "{{attempts_left}} of {{attempts}} tries left this week. Live Coach counts it on your phone.", { attempts_left: boss.attempts_left, attempts: boss.attempts })}
                    </p>
                  </>
                ) : <div className="skeleton-shimmer h-16 rounded-lg" />}
              </div>
            )}

            {canCall && kind !== "boss" && sessionMode === "private" && (
              <CoachMark id="train_combo_calls" block>
              <div className="victory-card p-4" data-testid="combo-calls-toggle">
                <ToggleRow on={callsOn} iconOn={Megaphone} title={tx("ui.trainPage.comboCalls", "Combo calls")}
                  onToggle={(next) => { setCallsOn(next); try { localStorage.setItem(CALLS_KEY, next ? "1" : "0"); } catch {} }}
                  description={kind === "freestyle" ? tx("ui.trainPage.looseCallsToRiff", "Loose calls to riff on.") : tx("ui.trainPage.comboCallsShort", "Combos called at your level")} />
                {callsOn && (
                  <ToggleRow on={numbersOn} iconOn={Hash} title={tx("ui.trainPage.callNumbers", "Call numbers")}
                    onToggle={(next) => { setNumbersOn(next); setCallsNumbers(next); }}
                    description={numbersOn ? tx("ui.trainPage.callsLike12", "Calls like \"1, 2, 3\".") : tx("ui.trainPage.callsLikeWordsShort", "Calls like \"{{example}}\"", { example: comboSpeech("1-2-3", stance, false) })} />
                )}
                {callsOn && numbersOn && (
                  <div className="mt-3 rounded-xl bg-victory-card-highlight p-3" data-testid="numbers-legend">
                    <p className="text-victory-text text-sm font-semibold">{tx("ui.trainPage.learnTheNumbers", "Learn the numbers")}</p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2">
                      {numberLegend(stance).map(([n, name]) => (
                        <p key={n} className="text-sm text-victory-muted"><span className="font-mono font-bold text-victory-lime mr-2">{n}</span>{name}</p>
                      ))}
                    </div>
                    <p className="text-victory-muted text-xs mt-2">{tx("ui.trainPage.bMeansBody", "\"b\" means to the body: 3b is a body hook. The names show under every call while you learn.")}</p>
                  </div>
                )}
                <div className="mt-3 flex items-center gap-3" data-testid="voice-test">
                  <button type="button" onClick={testVoice} disabled={voiceTest === "loading"}
                    className="min-h-[40px] px-4 rounded-full bg-victory-card-highlight text-victory-text text-sm font-semibold flex items-center gap-2 disabled:opacity-60">
                    <Volume2 className="w-4 h-4" /> {voiceTest === "loading" ? tx("ui.trainPage.voiceTestLoading", "Getting the voice ready…") : tx("ui.trainPage.voiceTest", "Test the coach's voice")}
                  </button>
                  {voiceTest === "natural" && <span className="text-victory-lime text-xs">{tx("ui.trainPage.voiceNatural", "Natural voice ✓")}</span>}
                  {voiceTest === "missing" && <span className="text-victory-orange text-xs">{tx("ui.trainPage.voiceMissing", "Your coach’s voice is still loading. Check your connection and try again.")}</span>}
                </div>
                {callsOn && (
                  <div className="mt-3" data-testid="call-pace">
                    <p className="text-victory-text text-sm font-semibold">{tx("ui.trainPage.callSpeed", "Call speed")}</p>
                    <div className="grid grid-cols-3 gap-2 mt-2" role="radiogroup" aria-label={tx("ui.trainPage.callSpeed", "Call speed")}>
                      {[["slow", tx("ui.trainPage.paceSlow", "Slow")], ["normal", tx("ui.trainPage.paceNormal", "Normal")], ["fast", tx("ui.trainPage.paceFast", "Fast")]].map(([key, label]) => (
                        <button key={key} type="button" role="radio" aria-checked={pace === key}
                          onClick={() => { setPace(key); setCallPace(key); }}
                          className={`min-h-[40px] rounded-full text-sm font-semibold ${pace === key ? "bg-victory-lime text-victory-bg" : "bg-victory-card-highlight text-victory-muted"}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              </CoachMark>
            )}

            {kind === "standard" && style !== "sparring" && !copying && (work || workOptions.length > 0) && (
              <div className="victory-card p-4 space-y-3" data-testid="train-work">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
                    <Target className="w-5 h-5 text-victory-lime" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-victory-muted text-xs">{tx("ui.trainPage.workingOn", "Working on")}</p>
                    <p className="text-victory-text font-heading font-bold text-sm">{work ? struggleLabel(work) : tx("ui.trainPage.workNone", "Nothing picked yet")}</p>
                  </div>
                  <button type="button" onClick={() => setPickingWork((o) => !o)} className="text-victory-lime text-sm font-semibold min-h-[44px] px-2" data-testid="train-work-change">
                    {work ? tx("ui.trainPage.workChange", "Change") : tx("ui.trainPage.workPick", "Pick")}
                  </button>
                </div>
                {work && !pickingWork && (
                  <p className="text-victory-muted text-xs">
                    {tx("ui.trainPage.workLine", "Your coach calls combos built for this, every round.")}{" "}
                    {workVideos.count > 0 && <button type="button" onClick={() => navigate(`/tutorials?topic=${work}`)} className="text-victory-lime underline min-h-[32px]" data-testid="train-work-watch">
                      {tx("ui.trainPage.workWatch", "Watch how")}
                    </button>}
                  </p>
                )}
                {pickingWork && (
                  <>
                    <p className="text-victory-text text-sm font-semibold">{tx("ui.trainPage.workQ", "What do you feel like you’re struggling with?")}</p>
                    <StrugglePicker options={workOptions.length ? workOptions : ["guard", "angles", "flow"]} onPick={chooseWork} />
                    {work && (
                      <button type="button" onClick={() => { setWork(null); setPickingWork(false); }} className="text-victory-muted text-xs underline min-h-[44px]" data-testid="train-work-off">
                        {tx("ui.trainPage.workOff", "No focus this time")}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {focus && (
              <div className="victory-card p-4 flex items-center gap-3 border-victory-border bg-victory-card-highlight" data-testid="train-focus">
                <div className="w-10 h-10 rounded-2xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
                  <Target className="w-5 h-5 text-victory-lime" />
                </div>
                <div>
                  <p className="text-victory-text font-heading font-bold text-sm">{tx("ui.trainPage.todaySFocus", "Today's focus:")} {focus}</p>
                  <p className="text-victory-muted text-xs">
                    {focusPb != null ? <>{tx("ui.trainPage.personalBestToBeat", "Personal best to beat:")} <span className="font-mono text-victory-lime">{focusPb}</span></> : tx("ui.trainPage.turnOnVideoSo", "Turn on video so the AI can score it")}
                  </p>
                </div>
              </div>
            )}

            {/* Round duration */}
            {!(quick && kind === "standard") && kind !== "boss" && (<>
            <div>
              <div className="flex justify-between items-center mb-3">
                <label className="text-victory-muted text-sm font-medium">{t("train.roundDuration")}</label>
                <span className="font-mono text-xl font-semibold text-victory-lime">{formatTime(roundDuration)}</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 snap-x snap-mandatory" style={{ scrollbarWidth: "none" }}>
                {[60, 90, 120, 150, 180, 210, 240, 270, 300].map((val) => (
                  <button
                    key={val}
                    onClick={() => setRoundDuration(val)}
                    className={`snap-center flex-shrink-0 touch-target px-4 flex items-center justify-center rounded-full text-sm font-semibold border transition-all ${
                      roundDuration === val
                        ? "bg-victory-lime text-victory-bg border-victory-lime shadow-lg"
                        : "bg-victory-card text-victory-muted border-victory-border"
                    }`}
                  >
                    {formatTime(val)}
                  </button>
                ))}
              </div>
            </div>

            {/* Rest duration */}
            <div>
              <div className="flex justify-between items-center mb-3">
                <label className="text-victory-muted text-sm font-medium">{t("train.restDuration")}</label>
                <span className="font-mono text-xl font-semibold text-victory-teal">{formatTime(restDuration)}</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 snap-x snap-mandatory" style={{ scrollbarWidth: "none" }}>
                {[30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180].map((val) => (
                  <button
                    key={val}
                    onClick={() => setRestDuration(val)}
                    className={`snap-center flex-shrink-0 touch-target px-4 flex items-center justify-center rounded-full text-sm font-semibold border transition-all ${
                      restDuration === val
                        ? "bg-victory-teal text-victory-bg border-victory-teal shadow-lg"
                        : "bg-victory-card text-victory-muted border-victory-border"
                    }`}
                  >
                    {formatTime(val)}
                  </button>
                ))}
              </div>
            </div>

            {/* Rounds */}
            <div>
              <label className="text-victory-muted text-sm font-medium block mb-4">{t("train.numRounds")}</label>
              <div className="flex items-center justify-between gap-4">
                <button
                  onClick={() => setTotalRounds((r) => Math.max(1, r - 1))}
                  disabled={totalRounds <= 1}
                  className="w-14 h-14 rounded-2xl bg-victory-card flex items-center justify-center text-2xl text-victory-text touch-target disabled:opacity-30 transition-all active:scale-[0.97]"
                >−</button>
                <div className="flex-1 flex flex-col items-center gap-3">
                  <span className="font-mono text-5xl font-extrabold text-victory-text leading-none">{totalRounds}</span>
                  <div className="flex gap-1.5">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 rounded-full transition-all duration-150 ${
                          i < totalRounds ? "bg-victory-lime w-3" : "bg-victory-border w-1.5"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <button
                  onClick={() => setTotalRounds((r) => Math.min(12, r + 1))}
                  disabled={totalRounds >= 12}
                  className="w-14 h-14 rounded-2xl bg-victory-card flex items-center justify-center text-2xl text-victory-text touch-target disabled:opacity-30 transition-all active:scale-[0.97]"
                >+</button>
              </div>
            </div>
            </>)}

            {/* ── Mode toggle — replaces Record & Analyse ────────────────────── */}
            {kind === "standard" && canGoLive && (
            <div>
              <p className="text-victory-muted text-sm font-semibold mb-3">{tx("ui.trainPage.sessionMode", "Session Mode")}</p>
              <div className="grid grid-cols-2 gap-3">

                {/* Private AI Room */}
                <button
                  onClick={() => setSessionMode("private")}
                  className={`relative flex flex-col items-start gap-2 p-4 rounded-2xl border-2 text-left transition-all ${
                    sessionMode === "private"
                      ? "border-victory-lime bg-victory-card-highlight ring-1 ring-victory-lime/30"
                      : "border-victory-border bg-victory-card hover:border-victory-border"
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    sessionMode === "private" ? "bg-victory-lime" : "bg-victory-border/50"
                  }`}>
                    <Lock className={`w-5 h-5 ${sessionMode === "private" ? "text-black" : "text-victory-muted"}`} />
                  </div>
                  <div>
                    <p className={`font-bold text-sm leading-tight ${sessionMode === "private" ? "text-victory-text" : "text-victory-muted"}`}>
                      {tx("ui.trainPage.privateAiRoom", "Private AI Room")}
                    </p>
                    <p className="text-victory-muted text-[11px] mt-0.5 leading-snug">
                      {tx("ui.trainPage.trainWithYourAi", "Train with your AI partner — focused & private")}
                    </p>
                  </div>
                  {sessionMode === "private" && (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-victory-lime" />
                  )}
                </button>

                {/* Public Livestream */}
                <button
                  onClick={() => setSessionMode("public")}
                  className={`relative flex flex-col items-start gap-2 p-4 rounded-2xl border-2 text-left transition-all ${
                    sessionMode === "public"
                      ? "border-victory-danger bg-victory-card-highlight ring-1 ring-victory-danger"
                      : "border-victory-border bg-victory-card hover:border-victory-danger"
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    sessionMode === "public" ? "bg-victory-danger" : "bg-victory-border/50"
                  }`}>
                    <Radio className={`w-5 h-5 ${sessionMode === "public" ? "text-white" : "text-victory-muted"}`} />
                  </div>
                  <div>
                    <p className={`font-bold text-sm leading-tight ${sessionMode === "public" ? "text-victory-text" : "text-victory-muted"}`}>
                      {tx("ui.trainPage.publicLivestream", "Public Livestream")}
                    </p>
                    <p className="text-victory-muted text-[11px] mt-0.5 leading-snug">
                      {tx("ui.trainPage.goLiveLetThe", "Go live — let the community watch")}
                    </p>
                  </div>
                  {sessionMode === "public" && (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-victory-danger" />
                  )}
                </button>
              </div>

              {/* Mode description */}
              {sessionMode === "public" && (
                <p className="mt-3 text-sm text-victory-danger/80 text-center">
                  {tx("ui.trainPage.tappingStartWillOpen", "Tapping Start will open the Go Live screen.")}
                </p>
              )}
              {sessionMode === "private" && (
                <p className="mt-3 text-sm text-victory-lime/70 text-center">
                  {tx("ui.trainPage.yourAiPartnerWill", "Your AI partner will motivate, coach, and banter with you between rounds.")}
                </p>
              )}
            </div>
            )}

            {/* Voice toggle (private mode only) */}
            {sessionMode === "private" && (
              <div className="victory-card p-4">
                <ToggleRow on={voiceEnabled} onToggle={setVoiceEnabled} iconOn={Volume2} iconOff={VolumeX}
                  title={t("train.voiceFeedback")} description={tx("ui.trainPage.voiceShort", "Your partner talks you through it")} />
                {voiceEnabled && (
                  <div className="mt-4 pt-4">
                    <ToggleRow on={boost} onToggle={(next) => { setBoostState(next); setVoiceBoost(next); }} iconOn={Megaphone}
                      title={tx("ui.trainPage.boostVoice", "Boost the coach")}
                      description={tx("ui.trainPage.boostShort", "Quieter bell, louder coach")} testId="boost-toggle" />
                  </div>
                )}
              </div>
            )}

            {/* Video recording toggle — opt-in, off by default. Enabling it is what
                makes AI feedback based on your real technique instead of banter. */}
            {sessionMode === "private" && kind !== "freestyle" && videoPref === null && (
              <div className="victory-card p-4 space-y-3 border-victory-border bg-victory-card-highlight" data-testid="video-ask">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
                    <Video className="w-5 h-5 text-victory-lime" />
                  </div>
                  <div>
                    <p className="text-victory-text font-heading font-bold">{t("train.videoAskTitle", "Get scored by AI?")}</p>
                    <p className="text-victory-muted text-sm">
                      {t("train.videoAskBody", "Recording is how the AI scores you, finds your personal bests and writes your scouting report. Clips stay private unless you share them.")}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => chooseVideo(false)} className="victory-btn-ghost min-h-[48px] text-sm">{t("train.videoAskNo", "Not now")}</button>
                  <button onClick={() => chooseVideo(true)} className="victory-btn-primary min-h-[48px] text-sm">{t("train.videoAskYes", "Turn on")}</button>
                </div>
              </div>
            )}

            {/* Law of uniform connectedness: the camera switches live in one card, one line each. */}
            {sessionMode === "private" && ((kind !== "freestyle" && videoPref !== null) || kind !== "boss") && (
            <div className="victory-card p-4 space-y-4 [&>*+*]:pt-4 [&>*+*]:border-t [&>*+*]:border-victory-border" data-testid="camera-settings">
            {sessionMode === "private" && kind !== "freestyle" && videoPref !== null && (
              <CoachMark id="train_video" block>
              <div>
                <ToggleRow on={recordVideo} onToggle={chooseVideo} iconOn={Video} iconOff={VideoOff}
                  title={t("train.recordVideo")} description={tx("ui.trainPage.recordShort", "Needed for your AI score")} testId="video-toggle" />
                {cameraError && (
                  <p className="text-victory-danger text-xs mt-2">{cameraError}</p>
                )}
                {!recordVideo && (
                  <p className="text-victory-muted text-xs mt-2" data-testid="video-off-note">
                    {t("train.videoOffNote", "Video's off — this session won't get an AI score, personal bests or a scouting report.")}
                  </p>
                )}
              </div>
              </CoachMark>
            )}

            {sessionMode === "private" && kind !== "boss" && (
              <div data-testid="live-coach-toggle">
                <ToggleRow on={liveCoach} onToggle={chooseLiveCoach} iconOn={ScanEye}
                  title={t("train.liveCoach", "Live Coach")}
                  description={tx("ui.trainPage.liveCoachShortCalls", "Combo calls adapt to you, on your phone")} />
              </div>
            )}

            {sessionMode === "private" && (recordVideo || liveCoach) && (
              <div className="space-y-3" data-testid="creator-settings">
                <ToggleRow on={creator} onToggle={(next) => { setCreatorState(next); setCreatorMode(next); }} iconOn={Clapperboard}
                  title={tx("ui.trainPage.creatorMode", "Creator Mode")}
                  description={creator
                    ? tx("ui.trainPage.creatorShortOn", "Video ready to post")
                    : tx("ui.trainPage.creatorShortOff", "Every stat on screen")} testId="creator-toggle" />
                <div>
                  <p className="text-victory-text text-sm font-semibold">{tx("ui.trainPage.videoShape", "Video shape")}</p>
                  <div className="grid grid-cols-2 gap-2 mt-2" role="radiogroup" aria-label={tx("ui.trainPage.videoShape", "Video shape")}>
                    {[["portrait", tx("ui.trainPage.portrait", "Portrait (Reels)")], ["landscape", tx("ui.trainPage.landscape", "Landscape")]].map(([key, label]) => (
                      <button key={key} type="button" role="radio" aria-checked={shape === key}
                        onClick={() => { setShapeState(key); setVideoShape(key); }}
                        className={`min-h-[40px] rounded-full text-sm font-semibold ${shape === key ? "bg-victory-lime text-victory-bg" : "bg-victory-card-highlight text-victory-muted"}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            </div>
            )}

            {sessionMode === "private" && voiceEnabled && earbudsTip && earbuds !== true && (
              <div className="flex items-center gap-3 rounded-2xl bg-victory-card-highlight px-4 py-3" data-testid="earbuds-tip">
                <Headphones className="w-5 h-5 text-victory-teal flex-shrink-0" />
                <p className="text-victory-text text-sm flex-1">{tx("ui.trainPage.earbudsTip", "Connect earbuds for best experience — callouts go straight to your ears.")}</p>
                <button type="button" onClick={() => { hideEarbudsTip(); setEarbudsTip(false); }} className="text-victory-muted text-xs font-semibold whitespace-nowrap min-h-[40px]">
                  {tx("ui.trainPage.dontShowAgain", "Don't show again")}
                </button>
              </div>
            )}

            {/* Hick's law: one next step, always in reach, however far down the options go. */}
            <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 px-4 pt-3 pb-2 bg-victory-bg border-t border-victory-border" data-testid="start-bar">

            <button onClick={startTraining} disabled={startingSession || (kind === "boss" && (!boss || boss.beaten || boss.attempts_left <= 0))} className="victory-btn-primary font-heading text-base disabled:opacity-60 flex items-center justify-center gap-2" data-testid="start-training-btn">
              {startingSession ? (
                <span className="w-5 h-5 border-2 border-victory-bg border-t-transparent rounded-full animate-spin" />
              ) : (
                sessionMode === "public" ? tx("ui.trainPage.goLive", "🔴 Go Live") : kind === "boss" ? tx("ui.trainPage.faceTheBoss", "💀 Face the boss") : `🥊 ${t("train.startBtn")}`
              )}
              {!startingSession && <span className="font-mono text-sm opacity-70" data-testid="total-time">· {getTotalWorkoutTime()}</span>}
            </button>
            </div>
          </div>
        </div>

      ) : (
        /* ── Active session screen ────────────────────────────────────────────── */
        <div className="flex-1 flex flex-col">

          {/* Phase progress bar — full width, shrinks as time runs down */}
          <div className="h-1 w-full bg-victory-border overflow-hidden">
            <div
              className={`bar-fill bar-fill-linear h-full rounded-r-full ${isResting ? "bg-victory-teal" : "bg-victory-lime"}`}
              style={{ "--pct": (timeLeft / (isResting ? restDuration : roundDuration)) * 100 }}
            />
          </div>

          <div className="flex-1 flex flex-col items-center justify-center p-6">

            {/* Live camera preview — only when the fighter opted in on the config
                screen. Mirrored like a gym mirror; visibly on so recording is never
                a surprise. */}
            {showCam && !framingStep && (
              <div className={fullFrame ? "fixed inset-0 z-50 overflow-hidden bg-black" : "relative max-w-full rounded-2xl overflow-hidden bg-black mb-3"}
                style={fullFrame ? undefined : { aspectRatio: shape === "landscape" ? "16 / 9" : "9 / 16", height: shape === "landscape" ? undefined : creator ? "66vh" : "46vh", width: shape === "landscape" ? "100%" : undefined }}
                data-testid="camera-box" data-full-frame={fullFrame ? "1" : undefined}>
                <video
                  ref={videoPreviewRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                  style={mirrored ? { transform: "scaleX(-1)" } : undefined}
                />
                <button type="button" onClick={flipCamera} data-testid="flip-camera"
                  aria-label={facing === "user" ? tx("ui.trainPage.useBackCamera", "Use back camera") : tx("ui.trainPage.useFrontCamera", "Use front camera")}
                  className="absolute top-2 right-2 w-10 h-10 rounded-full bg-black/60 backdrop-blur-sm text-white flex items-center justify-center active:scale-[0.97] transition-transform">
                  <SwitchCamera className="w-5 h-5" />
                </button>
                {!isResting && recordVideo && (
                  <span className="absolute top-2 left-2 flex items-center gap-1.5 bg-black/60 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded-md">
                    <span className="w-1.5 h-1.5 bg-victory-danger rounded-full" />
                    {t("train.recording")}
                  </span>
                )}
                {!recordVideo && (
                  <span className="absolute top-2 left-2 bg-black/60 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded-md">
                    {t("train.liveCoachOnly", "Live Coach · nothing is recorded")}
                  </span>
                )}
                {liveCoach && !isResting && (
                  <LiveCoachOverlay
                    status={coach.status}
                    stats={coach.stats}
                    airpods={coach.airpods}
                    minimal={creator}
                  />
                )}
                {fullFrame && (
                  <>
                    <div className="absolute top-[max(0.5rem,env(safe-area-inset-top))] inset-x-0 flex flex-col items-center gap-1 pointer-events-none" data-testid="full-frame-timer">
                      <span className="bg-black/55 backdrop-blur-sm rounded-full px-3 py-1 font-mono font-bold text-xl text-white">
                        {formatTime(timeLeft)} <span className="text-white/60 text-sm">· {currentRound}/{totalRounds}</span>
                      </span>
                      {currentRound === totalRounds && <span className="text-victory-lime text-[11px] font-bold bg-black/55 rounded-md px-2 py-0.5">{t("train.finalRound")}</span>}
                      {showTenSecWarning && <span className="text-victory-lime text-[11px] font-bold bg-black/55 rounded-md px-2 py-0.5">{tx("ui.trainPage.last10Short", "Last 10 — finish strong!")}</span>}
                    </div>
                    <button type="button" onClick={togglePause} data-testid="full-frame-pause"
                      aria-label={tx("ui.trainPage.pause", "Pause")}
                      className="absolute top-14 right-2 w-10 h-10 rounded-full bg-black/60 backdrop-blur-sm text-white flex items-center justify-center active:scale-[0.97] transition-transform">
                      <Pause className="w-5 h-5" />
                    </button>
                  </>
                )}
                {comboOverlay && comboCall}
              </div>
            )}

            {showCam && !comboOverlay && <div className="w-full max-w-sm min-h-[72px] flex items-start justify-center">{comboCall}</div>}

            {/* Round dots */}
            <div className={`flex items-center gap-2 ${showCam ? "mb-3" : "mb-6"}`}>
              {Array.from({ length: totalRounds }).map((_, i) => {
                const isDone = i < currentRound - 1;
                const isCurrent = i === currentRound - 1;
                return (
                  <div key={i} className={`h-1.5 rounded-full transition-all duration-300 ${
                    isCurrent
                      ? `w-5 ${isResting ? "bg-victory-teal" : "bg-victory-lime"}`
                      : isDone
                      ? "w-2 bg-victory-lime/40"
                      : "w-2 bg-victory-border"
                  }`} />
                );
              })}
              <span className="text-victory-muted text-xs ml-2 font-mono">
                {currentRound}/{totalRounds}
              </span>
            </div>

            {!showCam && (
              <CornerOrb thinking={loadingFeedback} paused={isPaused} resting={isResting} complete={isComplete}
                watching={liveCoach && coach.status === "ready"} label={partner?.name || tx("ui.trainPage.coach", "Coach")} size={40} />
            )}

            {/* Phase label (with the coach's orb beside it when the camera takes the space) */}
            <div className={`flex items-center gap-2 ${showCam ? "mb-1" : "mb-3"}`}>
              {showCam && (
                <CornerOrb compact thinking={loadingFeedback} paused={isPaused} resting={isResting} complete={isComplete}
                  watching={liveCoach && coach.status === "ready"} label={partner?.name || tx("ui.trainPage.coach", "Coach")} size={18} />
              )}
              <p className={`text-sm font-bold ${isResting ? "text-victory-teal" : "text-victory-lime"}`}>
                {isResting ? t("train.restLabel") : t("train.roundLabel")}
              </p>
            </div>

            {/* Timer */}
            <div className={`timer-display mb-2 transition-colors ${isResting ? "text-victory-teal" : "text-victory-text"}`} data-testid="timer-display"
              style={showCam ? { fontSize: "clamp(52px, 17vw, 76px)" } : undefined}>
              {formatTime(timeLeft)}
            </div>

            {/* Goal gradient effect: proximity to the finish should read as more
                urgent/motivating the closer the fighter actually is to it. */}
            <p className={`text-sm ${showCam ? "mb-3" : "mb-6"} ${!isResting && currentRound === totalRounds ? "text-victory-lime font-bold" : "text-victory-muted"}`}>
              {!isResting && currentRound === totalRounds
                ? t("train.finalRound")
                : t("train.roundOf", { current: currentRound, total: totalRounds })}
            </p>

            {!showCam && comboCall}

            {kind === "boss" && boss && !isResting && (
              <p className="text-victory-orange text-sm font-semibold mb-4" data-testid="boss-goal">{boss.name}: {boss.target.line}</p>
            )}

            {/* ── Mid-round hype bubble (private mode, not resting) ──────────── */}
            {!isResting && currentHype && !isPaused && !currentCall && (
              <div className="w-full max-w-sm mb-4">
                <div className="bg-victory-card rounded-2xl p-4 flex items-start gap-3">
                  {/* Partner avatar */}
                  {partner?.avatar_url ? (
                    <img src={partner.avatar_url} alt={partner.name}
                      className="w-9 h-9 rounded-full object-cover border border-victory-lime flex-shrink-0"
                      onError={(e) => { e.target.style.display = "none"; }} />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-victory-lime flex items-center justify-center text-victory-bg font-bold text-sm flex-shrink-0">
                      {partner?.name?.[0] || "C"}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-victory-muted text-[11px] font-semibold mb-1">
                      {partner?.name || tx("ui.trainPage.coach", "Coach")} · <span className={`${HYPE_COLORS[currentHype.type] || "text-victory-lime"}`}>
                        {HYPE_LABEL[currentHype.type] || ""}
                      </span>
                    </p>
                    <p className="text-victory-text text-sm leading-snug">
                      <span className="mr-1">{HYPE_EMOJI[currentHype.type]}</span>
                      {currentHype.text}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 10-second warning */}
            {showTenSecWarning && (
              <div className="victory-card px-4 py-2 mb-4 animate-pulse">
                <p className="text-victory-lime text-sm font-semibold">
                  💥 {partner?.name || tx("ui.trainPage.coach", "Coach")}{tx("ui.trainPage.last10FinishStrong", ": Last 10 — finish strong!")}
                </p>
              </div>
            )}

            {/* ── Rest period: AI feedback card ──────────────────────────────── */}
            {isResting && (
              <div className="w-full max-w-md">
                {liveCoach && <LiveRoundSummary round={lastLiveRound} />}
                <div className="victory-card p-4">
                  {/* Partner header */}
                  <div className="flex items-center gap-3 mb-4">
                    {partner?.avatar_url ? (
                      <img src={partner.avatar_url} alt={partner.name}
                        className="w-10 h-10 rounded-full object-cover border border-victory-lime"
                        onError={(e) => { e.target.style.display = "none"; }} />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-victory-lime flex items-center justify-center text-victory-bg font-bold">
                        {partner?.name?.[0] || "C"}
                      </div>
                    )}
                    <div className="flex-1">
                      <p className="text-victory-lime font-semibold text-sm">
                        {partner?.name || t("common.champ")} {t("train.says")}
                      </p>
                      <p className="text-victory-muted text-xs">{tx("ui.trainPage.round", "Round")} {currentRound} {tx("ui.trainPage.debrief", "debrief")}</p>
                    </div>
                    <FirstUseTip id="train_voice_toggle" position="top">
                      <button onClick={() => setVoiceEnabled((v) => !v)}
                        aria-label={voiceEnabled ? tx("ui.trainPage.disableVoice", "Disable voice") : tx("ui.trainPage.enableVoice", "Enable voice")}
                        className="w-11 h-11 flex items-center justify-center text-victory-muted hover:text-victory-text">
                        <IconSwap on={voiceEnabled} onIcon={<Volume2 className="w-4 h-4" />} offIcon={<VolumeX className="w-4 h-4" />} />
                      </button>
                    </FirstUseTip>
                  </div>

                  {loadingFeedback ? (
                    <div className="py-3 space-y-3">
                      <div className="relative aspect-video rounded-xl overflow-hidden bg-black">
                        <img
                          src="/images/ring-card-girl.jpg"
                          alt={tx("ui.trainPage.ringCardGirl", "Ring card girl")}
                          className="absolute inset-0 w-full h-full object-cover animate-sway"
                          style={{ transformOrigin: "50% 92%" }}
                        />
                      </div>
                      <p className="text-victory-muted text-sm text-center">
                        {t(`train.ringCardGirl.line${(currentRound - 1) % 6}`, { round: currentRound + 1 })}
                      </p>
                      <Progress value={feedbackProgress} className="h-1.5" />
                      {/* Operational transparency: names what's actually happening (your
                          configured coach forming notes on this round) rather than fake
                          "analyzing footwork..." stage theater — nothing here is literal
                          computer-vision analysis of your live video. */}
                      <p className="text-victory-muted text-xs text-center">
                        {t("train.reviewingRound", { partner: partner?.name || t("train.yourCoach"), round: currentRound })}
                      </p>
                    </div>
                  ) : feedback ? (
                    // Peak-end / recency: critique and homework first, affirmation last —
                    // that's the line still fresh in the fighter's head at the bell.
                    <div className="space-y-3">
                      <div className="flex items-start gap-2">
                        <Zap className="w-4 h-4 text-victory-orange mt-0.5 flex-shrink-0" />
                        <p className="text-victory-text text-sm">{feedback.what_to_tighten}</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-sky-400 mt-0.5 flex-shrink-0 text-sm">📋</span>
                        <p className="text-victory-text text-sm">{feedback.drill_focus}</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <CheckCircle className="w-4 h-4 text-victory-lime mt-0.5 flex-shrink-0" />
                        <p className="text-victory-text text-sm">{feedback.what_you_did_well}</p>
                      </div>
                      {feedback.accountability_check && (
                        <div className="mt-3 pt-3">
                          <p className="text-victory-muted text-xs">"{feedback.accountability_check}"</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-victory-muted text-sm text-center">{t("train.preparingFeedback")}</p>
                  )}
                </div>
              </div>
            )}

            {/* Controls */}
            <div className="flex items-center justify-center gap-5 mt-6">
              {/* Skip — secondary */}
              <FirstUseTip id="train_skip_btn" position="top" hold={!isPaused && !isResting}>
                <button
                  onClick={skipToNext}
                  className="w-14 h-14 rounded-full bg-victory-card flex items-center justify-center text-victory-muted hover:text-victory-text touch-target transition-all active:scale-[0.97]"
                  aria-label={tx("ui.trainPage.skip", "Skip")}
                >
                  <SkipForward className="w-6 h-6" />
                </button>
              </FirstUseTip>

              {/* Play/Pause — primary dominant CTA */}
              <button
                onClick={togglePause}
                className={`w-20 h-20 rounded-full flex items-center justify-center touch-target transition-all active:scale-[0.97] shadow-xl ${
                  isPaused
                    ? "bg-victory-lime text-victory-bg hover:bg-victory-lime/90"
                    : "bg-victory-card border-2 border-victory-lime text-victory-lime hover:bg-victory-card-highlight"
                }`}
                aria-label={isPaused ? tx("ui.trainPage.resume", "Resume") : tx("ui.trainPage.pause", "Pause")}
              >
                <IconSwap on={isPaused} onIcon={<Play className="w-9 h-9" />} offIcon={<Pause className="w-9 h-9" />} />
              </button>

              {/* End session — danger */}
              <FirstUseTip id="train_end_btn" position="top" hold={!isPaused && !isResting}>
                <button
                  onClick={endTimer}
                  className="w-14 h-14 rounded-full bg-victory-card border border-victory-danger/40 flex items-center justify-center text-victory-danger hover:bg-victory-danger/10 touch-target transition-all active:scale-[0.97]"
                  aria-label={tx("ui.trainPage.endSession", "End session")}
                >
                  <Square className="w-6 h-6" />
                </button>
              </FirstUseTip>
            </div>

            {/* Reset */}
            <button onClick={resetTimer} className="mt-6 touch-target flex items-center justify-center text-victory-muted text-xs hover:text-victory-text transition-colors">
              {tx("ui.trainPage.backToSetup", "← Back to setup")}
            </button>
          </div>
        </div>
      )}

      {isConfiguring && <BottomNav />}
    </div>
  );
}
