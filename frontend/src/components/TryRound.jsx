import { useEffect, useState } from "react";
import axios from "axios";
import { Check, DoorClosed, Footprints, Hand, Package, Volume2 } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";
import { localOptions, struggleCombos, struggleLabel } from "@/lib/struggles";
import { haptic } from "@/lib/haptics";
import { StrugglePicker } from "@/components/StrugglePicker";
import { FocusRound, primeRound } from "@/components/FocusRound";
import { comboWords } from "@/lib/comboCaller";

// Goal: more trial starts, because people have felt the product before the paywall asks.
// Psychology: seeing is believing (experience beats description); the IKEA effect and investment:
//   a round they did, aimed at what they said, is theirs; peak-end: the paywall follows the peak.
//   No space right now is fine: we never push someone to train where they can't.
// Design: two quick taps (space, kit) pick bag or shadowboxing, then "What do you feel like you're
//   struggling with?" with three answers from their onboarding. One 90-second round calls combos
//   built for that answer, in the coach's natural voice. Nothing is filmed, so nothing is scored.
const ROUND_SECONDS = 90;
// A/B test "try_round_length" (backend/insights.py): 90 or 60 seconds, measured on trial starts.
const LENGTHS = { 90: 90, 60: 60 };

const Option = ({ icon: Icon, label, selected, onClick, testid }) => (
  <button type="button" onClick={onClick} data-testid={testid} aria-pressed={selected}
    className={`w-full p-4 rounded-lg border bg-victory-card text-left flex items-center gap-4 touch-target transition-all active:scale-[0.98] ${selected ? "border-victory-lime" : "border-victory-border hover:border-victory-lime"}`}>
    <span className="w-10 h-10 rounded-xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
      <Icon className="w-5 h-5 text-victory-lime" aria-hidden="true" />
    </span>
    <span className="text-victory-text font-medium flex-1">{label}</span>
    {selected && <Check className="w-5 h-5 text-victory-lime" aria-hidden="true" />}
  </button>
);

export function TryRound({ answers = {}, coachName, stance, onFinish }) {
  const [step, setStep] = useState("space");
  const [kit, setKit] = useState({ bag: false, gloves: false });
  const [options, setOptions] = useState(() => localOptions(answers));
  const [struggle, setStruggle] = useState(null);
  const [result, setResult] = useState(null);
  const coach = coachName || tx("ui.tryRound.yourCoach", "Your coach");
  const style = kit.bag && kit.gloves ? "bag" : "shadow";

  const [seconds, setSeconds] = useState(ROUND_SECONDS);
  useEffect(() => {
    axios.get(`${API}/experiments`).then((r) => { const v = LENGTHS[r.data?.try_round_length]; if (v) setSeconds(v); }).catch(() => {});
  }, []);
  useEffect(() => {
    axios.get(`${API}/struggles`).then((r) => { if (r.data?.options?.length) setOptions(r.data.options); }).catch(() => {});
  }, []);


  const pickStruggle = (id) => {
    setStruggle(id);
    primeRound(id, stance);
    axios.post(`${API}/struggles`, { id, source: "onboarding" }).catch(() => {});
    setStep("ready");
  };

  if (step === "space") {
    return (
      <div className="space-y-5" data-testid="try-space">
        <div>
          <h1 className="text-xl font-heading font-extrabold text-victory-text mb-1">{tx("ui.tryRound.title", "Want to try a round right now?")}</h1>
          <p className="text-victory-muted text-sm">{tx("ui.tryRound.whySec", "Seeing is believing. {{coach}} calls the combos, you throw them. It takes {{seconds}} seconds.", { coach, seconds })}</p>
        </div>
        <h2 className="text-victory-text font-heading font-bold">{tx("ui.tryRound.spaceQ", "Are you somewhere private with room to move?")}</h2>
        <div className="space-y-3 stagger-rows">
          <Option icon={DoorClosed} label={tx("ui.tryRound.spaceYes", "Yes, I’ve got space")} onClick={() => setStep("kit")} testid="space-yes" />
          <Option icon={Footprints} label={tx("ui.tryRound.spaceNo", "Not right now")} onClick={() => onFinish({ tried: false })} testid="space-no" />
        </div>
        <p className="text-victory-muted text-xs">{tx("ui.tryRound.spaceNote", "No problem if not. Your first round will be waiting when you are.")}</p>
      </div>
    );
  }

  if (step === "kit") {
    const toggle = (k) => { haptic("selection"); setKit((s) => ({ ...s, [k]: !s[k] })); };
    const line = kit.bag && kit.gloves ? tx("ui.tryRound.kitBag", "Bag work it is. Stand an arm’s length from the bag.")
      : kit.bag ? tx("ui.tryRound.kitBagNoGloves", "No gloves? Shadowbox next to the bag today. It’s kinder on your hands.")
      : tx("ui.tryRound.kitShadow", "Shadowboxing it is. Nothing needed, just room to move.");
    return (
      <div className="space-y-5" data-testid="try-kit">
        <h1 className="text-xl font-heading font-extrabold text-victory-text">{tx("ui.tryRound.kitQ", "What have you got with you right now?")}</h1>
        <div className="space-y-3 stagger-rows">
          <Option icon={Package} label={tx("ui.tryRound.kitBagOpt", "A boxing bag")} selected={kit.bag} onClick={() => toggle("bag")} testid="kit-bag" />
          <Option icon={Hand} label={tx("ui.tryRound.kitGlovesOpt", "Boxing gloves")} selected={kit.gloves} onClick={() => toggle("gloves")} testid="kit-gloves" />
        </div>
        <p className="text-victory-muted text-sm" data-testid="kit-line">{line}</p>
        <button type="button" onClick={() => setStep("focus")} className="victory-btn-primary w-full" data-testid="kit-next">
          {kit.bag || kit.gloves ? tx("ui.tryRound.next", "Next") : tx("ui.tryRound.justMe", "Just me, let’s shadowbox")}
        </button>
      </div>
    );
  }

  if (step === "focus") {
    return (
      <div className="space-y-5" data-testid="try-focus">
        <div>
          <h1 className="text-xl font-heading font-extrabold text-victory-text mb-1">{tx("ui.tryRound.focusQ", "What do you feel like you’re struggling with?")}</h1>
          <p className="text-victory-muted text-sm">{tx("ui.tryRound.focusSub", "{{coach}} builds this round around your answer.", { coach })}</p>
        </div>
        <StrugglePicker options={options} onPick={pickStruggle} />
      </div>
    );
  }

  if (step === "ready") {
    const sample = (struggleCombos(struggle) || []).slice(0, 2);
    return (
      <div className="space-y-5" data-testid="try-ready">
        <h1 className="text-xl font-heading font-extrabold text-victory-text">{tx("ui.tryRound.readyTitle", "Your round is ready")}</h1>
        <div className="victory-card p-4 space-y-2">
          <p className="text-victory-text font-heading font-bold">{struggleLabel(struggle)}</p>
          <p className="text-victory-muted text-sm">
            {style === "bag" ? tx("ui.tryRound.readyBagSec", "1 round of bag work, {{seconds}} seconds.", { seconds }) : tx("ui.tryRound.readyShadowSec", "1 round of shadowboxing, {{seconds}} seconds.", { seconds })}
          </p>
          <p className="text-victory-muted text-sm">{tx("ui.tryRound.readyCombos", "Combos you’ll hear, like:")}</p>
          <ul className="space-y-1">
            {sample.map((c) => (
              <li key={c} className="text-victory-text text-sm">{comboWords(c, stance).join(", ")}</li>
            ))}
          </ul>
        </div>
        <p className="text-victory-muted text-sm flex items-start gap-2">
          <Volume2 className="w-4 h-4 mt-0.5 flex-shrink-0 text-victory-lime" aria-hidden="true" />
          {tx("ui.tryRound.readyTip", "Turn your sound up and stand the phone where you can see it.")}
        </p>
        <button type="button" onClick={() => setStep("round")} className="victory-btn-primary w-full" data-testid="try-start">
          {tx("ui.tryRound.start", "Start the round")}
        </button>
        <button type="button" onClick={() => onFinish({ tried: false, struggle })} className="w-full min-h-[44px] text-victory-muted text-sm" data-testid="try-later">
          {tx("ui.tryRound.later", "I’ll try it later")}
        </button>
      </div>
    );
  }

  if (step === "round") {
    return (
      <FocusRound struggle={struggle} stance={stance} seconds={seconds}
        onDone={(r) => { setResult(r); setStep("done"); }}
        onQuit={() => { setResult({ calls: 0, stopped: true }); setStep("done"); }} />
    );
  }

  return (
    <div className="space-y-5 text-center" data-testid="try-done">
      <h1 className="text-2xl font-heading font-extrabold text-victory-text">
        {result?.stopped ? tx("ui.tryRound.doneStopped", "That’s how it feels") : tx("ui.tryRound.doneTitle", "Round one, done")}
      </h1>
      {!result?.stopped && result?.calls > 0 && (
        <p className="text-victory-text">{tx("ui.tryRound.doneCalls", "{{n}} combos, every one aimed at {{struggle}}.", { n: result.calls, struggle: struggleLabel(struggle).toLowerCase() })}</p>
      )}
      <p className="text-victory-muted text-sm">
        {tx("ui.tryRound.doneHow", "That’s how every round works. You tell {{coach}} what’s hard, and every round goes after it. Film your rounds and {{coach}} scores them too, so you can see it getting better.", { coach })}
      </p>
      <button type="button" onClick={() => onFinish({ tried: !result?.stopped, struggle, calls: result?.calls || 0 })}
        className="victory-btn-primary w-full" data-testid="try-continue">
        {tx("ui.tryRound.keepGoing", "Keep going")}
      </button>
    </div>
  );
}
