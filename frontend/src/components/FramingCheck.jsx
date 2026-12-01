import { useEffect, useRef, useState } from "react";
import { Check, FlipHorizontal2, SwitchCamera } from "lucide-react";
import { tx } from "@/i18n/tx";

// Goal: set up in under 10 seconds, in frame, and never told mid-round to move.
// Psychology: fix it before it matters (an error prevented beats an error reported), and a
//   tripod user shouldn't have to walk back to the phone (least effort).
// Design: the camera with a body outline. Once shoulders and hands are in the picture for a
//   moment, a 3-2-1 starts the round by itself. "Step back" / "Step closer" otherwise.
const HOLD_MS = 1200;
const STEADY_MS = 500;

// The pose model updates many times a second, so the message could flick between two lines.
// Only show a new state once it has held for half a second ("ok" counts straight away).
function useSteady(value) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (value === shown) return undefined;
    if (value === "ok") { setShown(value); return undefined; }
    const id = setTimeout(() => setShown(value), STEADY_MS);
    return () => clearTimeout(id);
  }, [value, shown]);
  return shown;
}

const MESSAGES = {
  get ok() { return tx("ui.framingCheck.ok", "You're in frame"); },
  get back() { return tx("ui.framingCheck.back", "Step back"); },
  get closer() { return tx("ui.framingCheck.closer", "Step closer"); },
  get searching() { return tx("ui.framingCheck.searching", "Stand where your shoulders and hands are in the outline"); },
};

export function FramingCheck({ videoRef, stream, framing: rawFraming, mirror, portrait = true, onStart, onCancel, coachStatus = "ready", facing, onFlip, mirrorOn, onMirror }) {
  const [count, setCount] = useState(null);
  const okSince = useRef(0);
  const framing = useSteady(rawFraming);
  const ownVideo = useRef(null);

  // This screen has its own <video>. iPhones can leave a camera stream black when it moves to a
  // new element, so attach it here (muted + inline, as iOS needs for autoplay) and keep nudging
  // play until frames show. The shared ref still points here, so the pose model reads this video.
  useEffect(() => {
    const v = ownVideo.current;
    if (!v || !stream) return undefined;
    v.muted = true;
    v.setAttribute("playsinline", "");
    v.setAttribute("muted", "");
    if (v.srcObject !== stream) v.srcObject = stream;
    const kick = () => { if (v.paused || v.readyState < 2) v.play?.().catch(() => {}); };
    kick();
    const id = setInterval(kick, 500);
    return () => clearInterval(id);
  }, [stream]);
  const setVideo = (el) => {
    ownVideo.current = el;
    if (typeof videoRef === "function") videoRef(el); else if (videoRef) videoRef.current = el;
  };

  useEffect(() => {
    if (framing !== "ok") { okSince.current = 0; if (count !== null && count > 0) setCount(null); return undefined; }
    if (!okSince.current) okSince.current = performance.now();
    const id = setInterval(() => {
      if (count === null && performance.now() - okSince.current >= HOLD_MS) setCount(3);
    }, 150);
    return () => clearInterval(id);
  }, [framing, count]);

  // The page re-renders several times a second while the camera checks the framing, so the
  // start handler is kept in a ref and the countdown only depends on the count itself.
  const startRef = useRef(onStart);
  startRef.current = onStart;
  const started = useRef(false);
  useEffect(() => {
    if (count === null) return undefined;
    if (count === 0) {
      if (!started.current) { started.current = true; startRef.current(); }
      return undefined;
    }
    const id = setTimeout(() => setCount((c) => (c == null ? c : c - 1)), 800);
    return () => clearTimeout(id);
  }, [count]);

  const ok = framing === "ok";
  // Say plainly when the body-spotter is still loading or can't run, so "stand in the outline"
  // never shows while nothing is actually looking.
  const statusLine = coachStatus === "loading" || coachStatus === "off"
    ? tx("ui.framingCheck.loading", "Getting hands-free start ready…")
    : coachStatus === "error"
      ? tx("ui.framingCheck.noAuto", "Hands-free start isn't working on this phone. Tap Start now.")
      : MESSAGES[framing] || MESSAGES.searching;
  return (
    <div className="fixed inset-0 z-[70] bg-victory-bg flex flex-col items-center justify-center p-4 gap-4" data-testid="framing-check">
      <div className="relative h-[70vh] max-w-full rounded-3xl overflow-hidden bg-black" style={{ aspectRatio: portrait ? "9 / 16" : "16 / 9" }}>
        <video ref={setVideo} autoPlay muted playsInline className="w-full h-full object-cover" data-testid="framing-video"
          style={mirror ? { transform: "scaleX(-1)" } : undefined} />
        <svg viewBox="0 0 90 160" className={`absolute inset-0 w-full h-full pointer-events-none ${ok ? "text-victory-lime" : "text-white/70"}`} aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray={ok ? "0" : "3 2"}>
            <circle cx="45" cy="34" r="9" />
            <path d="M28 52 Q45 46 62 52 L66 92 M28 52 L24 92 M34 56 L36 104 L33 150 M56 56 L54 104 L57 150 M36 104 L54 104" />
            <path d="M28 52 L22 40 L30 30 M62 52 L68 40 L60 30" />
          </g>
        </svg>
        {count !== null && count > 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <span className="font-heading font-extrabold text-victory-lime text-9xl" data-testid="framing-countdown">{count}</span>
          </div>
        )}
        <div className={`absolute top-4 inset-x-4 mx-auto w-fit max-w-[90%] px-4 py-2 rounded-full text-center font-heading font-bold flex items-center gap-2 ${
          ok ? "bg-victory-lime text-victory-bg" : "bg-black/70 text-white"}`} aria-live="polite" data-testid="framing-status">
          {ok && <Check className="w-5 h-5" />}
          <span className={framing === "searching" ? "text-sm" : "text-lg"}>{statusLine}</span>
        </div>
        {/* Pick the camera before the round: front to watch yourself, back for the wider picture.
            Mirror only changes what you see; recordings are never flipped. */}
        {(onFlip || (onMirror && facing === "user")) && (
          <div className="absolute bottom-4 right-4 flex flex-col gap-2">
            {onMirror && facing === "user" && (
              <button type="button" onClick={onMirror} data-testid="framing-mirror" aria-pressed={!!mirrorOn}
                aria-label={tx("ui.framingCheck.mirror", "Mirror view")}
                className={`w-12 h-12 rounded-full backdrop-blur-sm flex items-center justify-center active:scale-90 transition-transform ${
                  mirrorOn ? "bg-victory-lime text-victory-bg" : "bg-black/60 text-white"}`}>
                <FlipHorizontal2 className="w-6 h-6" />
              </button>
            )}
            {onFlip && (
              <button type="button" onClick={onFlip} data-testid="framing-flip"
                aria-label={facing === "user" ? tx("ui.trainPage.useBackCamera", "Use back camera") : tx("ui.trainPage.useFrontCamera", "Use front camera")}
                className="w-12 h-12 rounded-full bg-black/60 backdrop-blur-sm text-white flex items-center justify-center active:scale-90 transition-transform">
                <SwitchCamera className="w-6 h-6" />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="flex gap-3 w-full max-w-sm">
        <button type="button" onClick={onCancel} className="victory-btn-ghost flex-1">{tx("ui.framingCheck.back2", "Back")}</button>
        <button type="button" onClick={() => { if (!started.current) { started.current = true; onStart(); } }} className="victory-btn-primary flex-1" data-testid="framing-start">{tx("ui.framingCheck.startNow", "Start now")}</button>
      </div>
    </div>
  );
}
