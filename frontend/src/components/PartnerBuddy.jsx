import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { API, useAuth } from "@/App";
import { canDigDeeper, checkIn, firstName, toMessages } from "@/lib/partnerBuddy";
import { coach as coachInfo, TONE_BG, TONE_TEXT } from "@/lib/coaches";
import { coachFor, roleLabel } from "@/lib/team";
import { tx } from "@/i18n/tx";

// Chat with one of your coaches, at the bottom of their page: a plain chat, no animation.
// Goal: people come back to talk to their coaches, and each talk moves them towards their goal.
// Psychology: How to Win Friends and Influence People (backend/partner_chat.py): the coach opens by
//   remembering you and asking about you, uses your name, and praises only real progress.
// Design: the coach's face and name on top, its opening message (built from what it remembers, or a
//   plain hello), three starter questions, the chat, and "Forget our chats" to clear its memory.
const STARTERS = {
  hello: [
    ["ui.partnerBuddy.starterWork", "What should I work on?"],
    ["ui.partnerBuddy.starterDrill", "Give me a 10-minute drill"],
    ["ui.partnerBuddy.starterHands", "How do I stop dropping my hands?"],
  ],
  trainedToday: [
    ["ui.partnerBuddy.starterFeltGood", "It felt good"],
    ["ui.partnerBuddy.starterTired", "My arms are dead"],
    ["ui.partnerBuddy.starterNext", "What should I work on next time?"],
  ],
  missed: [
    ["ui.partnerBuddy.starterBusy", "I've been busy"],
    ["ui.partnerBuddy.starterShort", "Give me a quick 10-minute session"],
    ["ui.partnerBuddy.starterMotivation", "I'm struggling to get going"],
  ],
};
// The S&C Coach and the Promoter each open with questions about their own job.
const ROLE_STARTERS = {
  sc: [
    ["ui.partnerBuddy.scCircuit", "Give me a 15-minute circuit"],
    ["ui.partnerBuddy.scPower", "How do I hit harder?"],
    ["ui.partnerBuddy.scRest", "What should I do on rest days?"],
  ],
  promoter: [
    ["ui.partnerBuddy.promoPost", "What should I post this week?"],
    ["ui.partnerBuddy.promoFans", "How do I get more followers?"],
    ["ui.partnerBuddy.promoFight", "Help me promote my next fight"],
  ],
};

function Face({ coach, avatar, size = "w-11 h-11" }) {
  if (avatar) return <img src={avatar} alt="" className={`${size} rounded-full object-cover flex-shrink-0`} />;
  const c = coachInfo(coach);
  const Icon = c.icon;
  return (
    <span className={`${size} rounded-full border flex items-center justify-center flex-shrink-0 ${TONE_BG[c.tone]}`}>
      <Icon className={`w-5 h-5 ${TONE_TEXT[c.tone]}`} />
    </span>
  );
}

// Like any messaging app, the face sits only beside the last bubble of a group.
function CoachSays({ coach, avatar, text, last = true }) {
  return (
    <div className="flex items-end gap-2">
      {last ? <Face coach={coach} avatar={avatar} size="w-7 h-7" /> : <span className="w-7 flex-shrink-0" aria-hidden="true" />}
      <p className="rounded-2xl rounded-bl-md px-3 py-2 text-sm text-victory-text bg-victory-card-highlight max-w-[85%]">{text}</p>
    </div>
  );
}

function AskBar({ name, onAsk, disabled }) {
  const [draft, setDraft] = useState("");
  const send = (e) => {
    e.preventDefault();
    const q = draft.trim();
    if (!q || disabled) return;
    setDraft("");
    onAsk(q);
  };
  return (
    <form onSubmit={send} className="flex items-center gap-2 rounded-full pl-4 pr-1 py-1 bg-victory-card-highlight" data-testid="buddy-ask">
      <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={400}
        placeholder={tx("ui.partnerBuddy.askPlaceholder", "Ask {{name}} anything", { name })}
        className="flex-1 min-w-0 bg-transparent text-sm text-victory-text placeholder:text-victory-muted outline-none min-h-[44px]" />
      <button type="submit" disabled={!draft.trim() || disabled} aria-label={tx("ui.partnerBuddy.send", "Send")}
        className="w-11 h-11 rounded-full flex items-center justify-center bg-victory-bg text-victory-accent disabled:opacity-40">
        <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
      </button>
    </form>
  );
}

export function PartnerBuddy({ coach = "fight" }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { name, avatar } = coachFor(user, coach);
  const [thread, setThread] = useState([]);
  const [thinking, setThinking] = useState(false);
  const [asked, setAsked] = useState(null);
  const [mood, setMood] = useState("hello");
  const [opener, setOpener] = useState(null);
  const end = useRef(null);

  useEffect(() => {
    if (coach === "fight") axios.get(`${API}/users/stats`).then((r) => setMood(checkIn(r.data))).catch(() => {});
    axios.get(`${API}/partner/opener`, { params: { coach } }).then((r) => setOpener(r.data?.bubbles || null)).catch(() => {});
  }, [coach]);
  useEffect(() => { if (thread.length) end.current?.scrollIntoView?.({ block: "nearest" }); }, [thread, thinking]);

  const first = firstName(user);
  const hello = coach === "sc" ? tx("ui.partnerBuddy.scGreeting", "I'm {{name}}, your S&C Coach. Want a workout?", { name })
    : coach === "promoter" ? tx("ui.partnerBuddy.promoGreeting", "I'm {{name}}, your Promoter. Let's build your name.", { name })
    : mood === "trainedToday" ? tx("ui.partnerBuddy.checkInToday", "Good work today. How did that feel?")
    : mood === "missed" ? tx("ui.partnerBuddy.checkInMissed", "Not seen you for a few days. Everything alright?")
    : first ? tx("ui.partnerBuddy.greetingNamed", "Hey {{first}}. What are we working on?", { first })
    : tx("ui.partnerBuddy.greeting", "Hey. What are we working on?");
  const opening = opener?.length ? opener : [hello];
  const starters = ROLE_STARTERS[coach] || STARTERS[mood];
  const lastReply = [...thread].reverse().find((m) => m.role === "assistant");

  const ask = async (text, { dig = false } = {}) => {
    const sofar = dig ? thread : [...thread, { role: "user", text }];
    setThread(sofar);
    setThinking(true);
    setAsked(null);
    let reply;
    try {
      const { data } = await axios.post(`${API}/partner/ask`, { messages: toMessages(sofar).slice(-8), deeper: dig, coach });
      reply = { role: "assistant", bubbles: data.bubbles?.length ? data.bubbles : [tx("ui.partnerBuddy.offline", "I can't answer that right now. Ask me again in a minute.")], deeper: dig,
        offer: data.record_offer || null };
    } catch {
      reply = { role: "assistant", bubbles: [tx("ui.partnerBuddy.offline", "I can't answer that right now. Ask me again in a minute.")], deeper: dig };
    }
    setThread((t) => [...t, reply]);
    setThinking(false);
  };

  // The coach heard a real fight result: one tap puts it on their record (nothing is added on a guess).
  const settleOffer = async (i, add) => {
    const offer = thread[i]?.offer;
    setThread((t) => t.map((m, k) => (k === i ? { ...m, offer: null } : m)));
    if (!add || !offer) return;
    try {
      const { data } = await axios.post(`${API}/amateur/record/add`, { outcome: offer.outcome, method: offer.method || undefined });
      setThread((t) => [...t, { role: "assistant", bubbles: [data.reply?.text || tx("ui.partnerBuddy.recordAdded", "Added to your record.")], note: true }]);
    } catch (e) {
      toast.error(e?.response?.data?.detail || tx("ui.partnerBuddy.recordFailed", "Couldn't add that. Try again."));
    }
  };
  const offerText = (o) => (o.outcome === "draw" ? tx("ui.partnerBuddy.offerDraw", "Add a draw to your fight record?")
    : o.outcome === "win" ? tx("ui.partnerBuddy.offerWin", "Add a win ({{method}}) to your fight record?", { method: o.method })
    : tx("ui.partnerBuddy.offerLoss", "Add a loss ({{method}}) to your fight record?", { method: o.method }));

  const helped = (yes) => {
    axios.post(`${API}/partner/feedback`, { helpful: yes, deeper: !!lastReply?.deeper }).catch(() => {});
    if (yes) { setAsked("yes"); return; }
    if (canDigDeeper(thread)) { ask(null, { dig: true }); return; }
    setAsked("stillNo");
  };

  const forget = async () => {
    try {
      await axios.delete(`${API}/partner/memory`, { params: { coach } });
      setThread([]);
      setOpener(null);
      toast.success(tx("ui.partnerBuddy.forgotten", "{{name}} has forgotten your chats.", { name }));
    } catch {
      toast.error(tx("ui.partnerBuddy.forgetFailed", "Couldn't clear that. Try again."));
    }
  };

  return (
    <section className="victory-card p-4 space-y-3" data-testid="partner-buddy" data-coach={coach}>
      <div className="flex items-center gap-3">
        <Face coach={coach} avatar={avatar} />
        <div className="min-w-0">
          <p className="font-heading font-bold text-victory-text leading-tight">{name}</p>
          <p className="text-victory-muted text-xs">{roleLabel(coach)}</p>
        </div>
      </div>

      <div className="space-y-2" aria-live="polite" data-testid="buddy-thread">
        {opening.map((b, i) => <CoachSays key={`o${i}`} coach={coach} avatar={avatar} text={b} last={i === opening.length - 1} />)}
        {thread.map((m, i) => m.role === "user" ? (
          <p key={i} className="ml-auto rounded-2xl rounded-br-md px-3 py-2 text-sm bg-victory-accent text-victory-bg max-w-[85%] w-fit">{m.text}</p>
        ) : (
          <div key={i} className="space-y-2" data-testid="buddy-answer">
            {m.bubbles.map((b, j) => <CoachSays key={j} coach={coach} avatar={avatar} text={b} last={j === m.bubbles.length - 1} />)}
            {m.offer && (
              <div className="ml-8 rounded-2xl border border-victory-border p-3 space-y-2" data-testid="record-offer">
                <p className="text-sm text-victory-text">{offerText(m.offer)}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => settleOffer(i, true)} data-testid="record-offer-add"
                    className="rounded-full px-4 min-h-[44px] text-xs font-semibold bg-victory-card-highlight text-victory-accent">
                    {tx("ui.partnerBuddy.offerAdd", "Add it")}
                  </button>
                  <button type="button" onClick={() => settleOffer(i, false)} data-testid="record-offer-no"
                    className="rounded-full px-4 min-h-[44px] text-xs font-semibold border border-victory-border text-victory-muted">
                    {tx("ui.partnerBuddy.offerNo", "Not now")}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {thinking && (
          <p className="text-xs text-victory-muted pl-8" data-testid="buddy-thinking">
            {tx("ui.partnerBuddy.typing", "{{name}} is typing…", { name })}
          </p>
        )}
        <span ref={end} />
      </div>

      {!thread.length && !thinking && (
        <div className="flex flex-wrap gap-2">
          {starters.map(([key, english]) => (
            <button key={key} type="button" onClick={() => ask(tx(key, english))}
              className="rounded-full px-3 min-h-[44px] text-xs text-victory-text bg-victory-card-highlight">
              {tx(key, english)}
            </button>
          ))}
        </div>
      )}

      {lastReply && !thinking && !asked && (
        <div className="flex items-center gap-2">
          <p className="text-xs text-victory-muted mr-auto">{tx("ui.partnerBuddy.didThatHelp", "Did that help?")}</p>
          <button type="button" onClick={() => helped(false)} data-testid="buddy-no"
            className="rounded-full px-3 min-h-[44px] text-xs font-semibold border border-victory-border text-victory-text">
            {canDigDeeper(thread) ? tx("ui.partnerBuddy.noDeeper", "No, go deeper") : tx("ui.partnerBuddy.no", "No")}
          </button>
          <button type="button" onClick={() => helped(true)} data-testid="buddy-yes"
            className="rounded-full px-3 min-h-[44px] text-xs font-semibold bg-victory-card-highlight text-victory-accent">
            {tx("ui.partnerBuddy.yes", "Yes")}
          </button>
        </div>
      )}
      {asked === "yes" && coach === "fight" && (
        <button type="button" onClick={() => navigate("/train")} className="victory-btn-primary w-full" data-testid="buddy-train">
          {tx("ui.partnerBuddy.trainNow", "Train now")}
        </button>
      )}
      {asked === "stillNo" && <p className="text-xs text-victory-muted">{tx("ui.partnerBuddy.askAnotherWay", "Fair enough. Try asking me another way.")}</p>}

      <AskBar name={name} onAsk={ask} disabled={thinking} />
      <button type="button" onClick={forget} className="text-xs text-victory-muted underline underline-offset-2 min-h-[44px] px-2 -mx-2 inline-flex items-center" data-testid="buddy-forget">
        {tx("ui.partnerBuddy.forget", "Forget our chats")}
      </button>
    </section>
  );
}
