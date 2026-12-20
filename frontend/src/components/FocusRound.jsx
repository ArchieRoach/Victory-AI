import { useEffect, useRef, useState } from "react";
import { Pause, Play, X } from "lucide-react";
import { tx } from "@/i18n/tx";
import { createComboCaller, comboSpeech, sayCombo } from "@/lib/comboCaller";
import { say, primeVoice, unlockSpeech } from "@/lib/speech";
import { playTimerSound, unlockTimerSounds } from "@/lib/timerSounds";
import { struggleCombos, struggleGap, struggleLabel } from "@/lib/struggles";
import { ComboDisplay } from "@/components/ComboDisplay";
import { haptic } from "@/lib/haptics";

// The lines the coach says around the calls, so they can be fetched before the bell.
export const ROUND_LINES = {
  start: () => tx("ui.focusRound.sayStart", "Round one. Hands up. Here we go."),
  half: () => tx("ui.focusRound.sayHalf", "Halfway. Stay sharp."),
  end: () => tx("ui.focusRound.sayEnd", "Time. Good work."),
};

export function primeRound(struggle, stance) {
  const combos = struggleCombos(struggle) || [];
  return primeVoice([...Object.values(ROUND_LINES).map((f) => f()), ...combos.map((c) => comboSpeech(c, stance))]);
}

// One timed round called by the coach, aimed at one struggle. Nothing is filmed or scored, so it
// reports only what it knows: how many combos were called.
export function FocusRound({ struggle, stance, seconds = 90, onDone, onQuit }) {
  const [count, setCount] = useState(3);
  const [left, setLeft] = useState(seconds);
  const [paused, setPaused] = useState(false);
  const [call, setCall] = useState(null);
  const caller = useRef(null);
  const calls = useRef(0);
  const finished = useRef(false);

  useEffect(() => {
    unlockSpeech();
    unlockTimerSounds();
    caller.current = createComboCaller({ combos: struggleCombos(struggle), gapScale: 1.15 * struggleGap(struggle) });
  }, [struggle]);

  useEffect(() => {
    if (count <= 0) return undefined;
    const id = setTimeout(() => {
      if (count === 1) { playTimerSound("start"); say(ROUND_LINES.start(), { interrupt: true }); haptic("snap"); }
      else playTimerSound("tick");
      setCount((c) => c - 1);
    }, 1000);
    return () => clearTimeout(id);
  }, [count]);

  useEffect(() => {
    if (count > 0 || paused || finished.current) return undefined;
    const startedAt = performance.now() - (seconds - left) * 1000;
    const id = setInterval(() => {
      const now = performance.now();
      const remaining = Math.max(0, seconds - Math.floor((now - startedAt) / 1000));
      setLeft(remaining);
      if (remaining === 0) {
        clearInterval(id);
        finished.current = true;
        playTimerSound("end");
        say(ROUND_LINES.end(), { interrupt: true });
        haptic("success");
        onDone({ calls: calls.current });
        return;
      }
      const next = caller.current.tick(now);
      if (next) {
        calls.current += 1;
        setCall({ combo: next.combo, at: now });
        sayCombo(next.combo, stance);
      } else if (remaining === Math.floor(seconds / 2)) {
        say(ROUND_LINES.half());
      }
    }, 200);
    return () => clearInterval(id);
  }, [count, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePause = () => {
    setPaused((p) => { if (!p) caller.current.pause(); return !p; });
  };

  return (
    <div className="flex flex-col items-center text-center gap-6 py-4" data-testid="focus-round">
      <p className="text-victory-muted text-sm">{struggleLabel(struggle)}</p>
      {count > 0 ? (
        <p className="font-mono font-extrabold text-8xl text-victory-text" data-testid="round-countdown" aria-live="assertive">{count}</p>
      ) : (
        <>
          <p className="font-mono font-bold text-5xl text-victory-text tabular-nums" data-testid="round-clock">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </p>
          <div className="min-h-[220px] w-full flex items-center justify-center">
            {call ? <ComboDisplay key={`${call.combo}-${call.at}`} combo={call.combo} stance={stance} startedAt={call.at} />
              : <p className="text-victory-muted">{tx("ui.focusRound.firstCall", "First call coming…")}</p>}
          </div>
        </>
      )}
      <div className="flex gap-3">
        <button type="button" onClick={togglePause} disabled={count > 0} data-testid="round-pause"
          aria-label={paused ? tx("ui.focusRound.resume", "Resume") : tx("ui.focusRound.pause", "Pause")}
          className="w-14 h-14 rounded-full border border-victory-border bg-victory-card text-victory-text flex items-center justify-center active:scale-95 disabled:opacity-40">
          {paused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
        </button>
        <button type="button" onClick={onQuit} data-testid="round-quit" aria-label={tx("ui.focusRound.stop", "Stop the round")}
          className="w-14 h-14 rounded-full bg-victory-card-highlight text-victory-muted flex items-center justify-center active:scale-95">
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
