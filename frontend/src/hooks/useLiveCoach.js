import { useCallback, useEffect, useRef, useState } from "react";
import { createTracker, createCueGate, BAG } from "@/lib/liveCoach";
import { sayAside } from "@/lib/speech";
import { framingFrom } from "@/lib/framing";

// Pinned so a library update can never change what counts as a punch mid-season.
const MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1";
const POSE_MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export const CUES = { guard_drop: "Hands up", combo: "That's it" };

let landmarkerPromise = null;
let cpuPromise = null;

async function makeLandmarker(delegate) {
  const { FilesetResolver, PoseLandmarker } = await import(/* webpackIgnore: true */ `${MEDIAPIPE}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${MEDIAPIPE}/wasm`);
  const lm = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: POSE_MODEL, delegate },
    runningMode: "VIDEO",
    numPoses: 1,
  });
  lm.delegate = delegate;
  return lm;
}

function loadLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = makeLandmarker("GPU").catch(() => makeLandmarker("CPU"))
      .catch((err) => { landmarkerPromise = null; throw err; });
  }
  return landmarkerPromise;
}

// Some iPhones load the GPU version but then fail every frame or never find a body. The CPU
// version is slower but steady, and four checks a second is plenty for the framing screen.
function loadCpuLandmarker() {
  if (!cpuPromise) {
    cpuPromise = makeLandmarker("CPU").then((lm) => { landmarkerPromise = Promise.resolve(lm); return lm; })
      .catch((err) => { cpuPromise = null; throw err; });
  }
  return cpuPromise;
}
const GPU_GIVE_UP_MS = 6000;

// Loading the pose model is heavy on a phone and can freeze the screen for a few seconds, so
// TrainPage starts it on the setup screen and waits for it before the round clock starts.
// Gives up after `waitMs` so a slow connection never blocks the round (counting starts late).
export function preloadLiveCoach(waitMs = 8000) {
  const loaded = loadLandmarker().then(() => true, () => false);
  return Promise.race([loaded, new Promise((r) => setTimeout(() => r(false), waitMs))]);
}

const nativeMotion =(action) => window.webkit?.messageHandlers?.victoryMotion?.postMessage({ action });

// Cues are asides: they never hold up a combo call (lib/speech.js sayAside).
const speak = (text) => sayAside(text);

// Watches the camera preview on the phone itself — no frame is uploaded — and counts
// punches, combos, guard drops and head movement while `running`.
// `cues` swaps the spoken lines (freestyle rounds only praise); `onEvent` lets the combo
// caller hear each punch as it lands.
// `checkFraming` (before the round starts) reports whether shoulders and hands are in the picture.
export function useLiveCoach({ enabled, videoRef, running, voice, cues = CUES, onEvent, checkFraming = false, bag = false }) {
  const trackerOpts = bag ? BAG : undefined;
  const optsRef = useRef(trackerOpts);
  optsRef.current = trackerOpts;
  const [status, setStatus] = useState("off");
  const [framing, setFraming] = useState("searching");
  const checkFramingRef = useRef(checkFraming);
  checkFramingRef.current = checkFraming;
  const [stats, setStats] = useState(null);
  const [airpods, setAirpods] = useState(false);
  const trackerRef = useRef(createTracker(trackerOpts));
  const runningRef = useRef(running);
  const voiceRef = useRef(voice);
  const cuesRef = useRef(cues);
  const onEventRef = useRef(onEvent);
  runningRef.current = running;
  voiceRef.current = voice;
  cuesRef.current = cues;
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled) { setStatus("off"); return; }
    let cancelled = false;
    let frame = null;
    let landmarker = null;
    let activeMs = 0;
    let lastNow = null;
    let lastVideoTime = -1;
    let lastPublish = 0;
    let blindSince = 0;
    let switching = false;
    const gate = createCueGate();

    setStatus("loading");
    loadLandmarker().then((lm) => {
      if (cancelled) return;
      landmarker = lm;
      setStatus("ready");
      const tick = () => {
        if (cancelled) return;
        const now = performance.now();
        if (runningRef.current && lastNow != null) activeMs += Math.min(now - lastNow, 100);
        lastNow = now;
        const video = videoRef.current;
        if (!runningRef.current && checkFramingRef.current && video && video.readyState >= 2 && now - lastPublish > 250) {
          lastPublish = now;
          let found = false;
          try {
            const pose = landmarker.detectForVideo(video, now).landmarks?.[0];
            found = !!pose?.length;
            setFraming(framingFrom(pose));
          } catch {}
          if (found) blindSince = 0;
          else if (!blindSince) blindSince = now;
          else if (now - blindSince > GPU_GIVE_UP_MS && !switching && landmarker.delegate === "GPU") {
            switching = true;
            loadCpuLandmarker().then((lm) => { if (!cancelled) { landmarker = lm; blindSince = 0; } })
              .catch(() => { if (!cancelled) setStatus("error"); })
              .finally(() => { switching = false; });
          }
        }
        if (runningRef.current && video && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          try {
            const res = landmarker.detectForVideo(video, now);
            const events = trackerRef.current.update(res.landmarks?.[0], res.worldLandmarks?.[0], activeMs);
            for (const e of events) {
              onEventRef.current?.(e);
              const line = cuesRef.current?.[e];
              if (voiceRef.current && line && gate(e, activeMs)) speak(line);
            }
          } catch {}
          if (now - lastPublish > 250) {
            lastPublish = now;
            setStats(trackerRef.current.snapshot());
          }
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }).catch(() => { if (!cancelled) setStatus("error"); });

    // In the App Store app, AirPods measure head movement directly.
    window.__victoryHeadMove = () => {
      if (!runningRef.current) return;
      trackerRef.current.addHeadMove();
      setAirpods(true);
    };
    setAirpods(false);
    Promise.resolve(nativeMotion("start")).catch(() => {});

    return () => {
      cancelled = true;
      if (frame) cancelAnimationFrame(frame);
      delete window.__victoryHeadMove;
      Promise.resolve(nativeMotion("stop")).catch(() => {});
    };
  }, [enabled, videoRef]);

  // Switching between Bag work and shadowboxing before the round swaps the counting rules.
  useEffect(() => {
    if (!runningRef.current) trackerRef.current = createTracker(optsRef.current);
  }, [bag]);

  // Ends the current round's count and starts a fresh one for the next round.
  const takeRound = useCallback(() => {
    const snap = trackerRef.current.snapshot();
    trackerRef.current = createTracker(optsRef.current);
    setStats(null);
    return snap;
  }, []);

  return { status, stats, airpods, takeRound, framing };
}
