import { useEffect, useState } from "react";
import axios from "axios";
import { CalendarCheck, Bell, CheckCircle2, Flame } from "lucide-react";
import { toast } from "sonner";
import { API } from "@/App";
import { StreakShareButton } from "@/components/StreakShareButton";
import { streakLine, canShareStreak } from "@/lib/streakCard";
import { tx } from "@/i18n/tx";
import { BusyButton } from "@/components/BusyButton";

// Pick your week (autonomy) and a reminder you choose (Fogg's prompt). The reasoning for both
// lives in backend/gamification.py next to the rules.
const SKILLS = ["Jab", "Cross", "Footwork", "Guard Position", "Head Movement", "Combination Flow"];

function StreakRow({ streak, squadName }) {
  const line = streakLine(streak);
  if (!line) return null;
  const colour = line.tone === "safe" ? "text-victory-lime" : line.tone === "risk" ? "text-victory-orange" : "text-victory-muted";
  return (
    <div className="flex items-center gap-2 pt-1" data-testid="week-streak">
      <Flame className={`w-4 h-4 flex-shrink-0 ${colour}`} />
      <p className="flex-1 text-[12px] text-victory-text">{line.text}</p>
      {canShareStreak(streak) && <StreakShareButton streak={streak} squadName={squadName} />}
    </div>
  );
}

export function WeekPlanCard() {
  const [w, setW] = useState(null);
  const [rem, setRem] = useState(null);
  const [editing, setEditing] = useState(false);
  // Pulse to confirm success: the saved week card gives one soft pulse when it comes back.
  const [justSaved, setJustSaved] = useState(false);
  const [target, setTarget] = useState(3);
  const [focus, setFocus] = useState(null);

  useEffect(() => {
    axios.get(`${API}/week-plan`).then((r) => { setW(r.data); setTarget(r.data.target); setFocus(r.data.focus); }).catch(() => setW(false));
    axios.get(`${API}/users/me/reminder`).then((r) => setRem(r.data)).catch(() => {});
  }, []);

  if (w === false) return null;
  if (!w) return <div className="skeleton-shimmer h-28 rounded-lg" />;

  const save = async () => {
    try {
      const { data } = await axios.put(`${API}/week-plan`, { target, focus });
      setW({ ...w, ...data });
      setEditing(false);
      setJustSaved(true);
      toast.success(`Your week: ${data.target} sessions${data.focus ? `, working on ${data.focus.toLowerCase()}` : ""}.`);
    } catch (e) {
      toast.error(e?.response?.data?.detail || tx("ui.weekPlanCard.couldnTSaveThat", "Couldn't save that"));
    }
  };

  const setReminder = async (anchor) => {
    try {
      const { data } = await axios.put(`${API}/users/me/reminder`, { anchor: anchor || null, tz_offset_minutes: new Date().getTimezoneOffset() });
      setRem(data);
      toast.success(anchor ? `We'll nudge you ${data.anchors[anchor].label.toLowerCase()}.` : tx("ui.weekPlanCard.reminderOff", "Reminder off."));
    } catch (e) {
      toast.error(e?.response?.data?.detail || tx("ui.weekPlanCard.couldnTSaveThat", "Couldn't save that"));
    }
  };

  if (!w.chosen || editing) {
    return (
      <section className="victory-card p-4 space-y-3" data-testid="week-plan-pick">
        <p className="section-label flex items-center gap-1.5"><CalendarCheck className="w-3 h-3" /> {tx("ui.weekPlanCard.pickYourWeek", "Pick your week")}</p>
        <p className="text-victory-text text-sm">{tx("ui.weekPlanCard.howManySessionsThis", "How many sessions this week? You choose. Your partner keeps pace with you.")}</p>
        <div className="grid grid-cols-3 gap-2">
          {w.targets.map((n) => (
            <button key={n} onClick={() => setTarget(n)} aria-pressed={target === n}
              className={`filter-pill min-h-[44px] ${target === n ? "filter-pill-active" : "filter-pill-inactive"}`}>{n} {tx("ui.weekPlanCard.sessions", "sessions")}</button>
          ))}
        </div>
        <p className="text-[12px] text-victory-muted">{tx("ui.weekPlanCard.oneSkillToWork", "One skill to work on (optional)")}</p>
        <div className="flex flex-wrap gap-1.5">
          {SKILLS.map((s) => (
            <button key={s} onClick={() => setFocus(focus === s ? null : s)} aria-pressed={focus === s}
              className={`filter-pill ${focus === s ? "filter-pill-active" : "filter-pill-inactive"}`}>{s}</button>
          ))}
        </div>
        <BusyButton className="victory-btn-primary" onClick={save}>{tx("ui.weekPlanCard.lockInMyWeek", "Lock in my week")}</BusyButton>
        <StreakRow streak={w.streak} squadName={w.squad_name} />
      </section>
    );
  }

  // Fresh start effect: the start of a week is a natural line to draw under last week, so early
  // in the week with nothing logged yet the card says it's a clean slate instead of "0/3".
  const freshStart = !w.complete && w.done === 0 && [1, 2].includes(new Date().getDay());
  return (
    <section className={`victory-card p-4 space-y-2 ${w.complete ? "border-victory-border bg-victory-card-highlight" : ""} ${justSaved ? "pulse-once" : ""}`}
      onAnimationEnd={() => setJustSaved(false)} data-testid="week-plan">
      <div className="flex items-center justify-between">
        <p className="section-label flex items-center gap-1.5"><CalendarCheck className="w-3 h-3" /> {freshStart ? tx("ui.weekPlanCard.newWeek", "New week, clean slate") : tx("ui.weekPlanCard.yourWeek", "Your week")}</p>
        <button className="text-[11px] text-victory-muted min-h-[44px] px-2 -mr-2" onClick={() => setEditing(true)}>{tx("ui.weekPlanCard.change", "Change")}</button>
      </div>
      <div className="flex gap-1.5" aria-label={`${w.done} of ${w.target} sessions`}>
        {Array.from({ length: w.target }, (_, i) => (
          <div key={i} className={`h-2 flex-1 rounded-full ${i < w.done ? "bg-victory-lime" : "bg-victory-card-highlight"}`} />
        ))}
      </div>
      <p className="text-victory-text text-sm">
        {w.complete
          ? <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-victory-lime" /> {tx("ui.weekPlanCard.weekDoneExtraSessions", "Week done. Extra sessions are a bonus, not a must.")}</span>
          : <><span className="font-mono">{w.done}/{w.target}</span> {tx("ui.weekPlanCard.sessions", "sessions")}{w.focus ? <> {tx("ui.weekPlanCard.workingOn", "· working on")} <span className="font-semibold">{w.focus}</span></> : null}</>}
      </p>
      <StreakRow streak={w.streak} squadName={w.squad_name} />
      {rem && (
        <label className="flex items-center gap-2 text-[12px] text-victory-muted pt-1">
          <Bell className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="flex-1">{tx("ui.weekPlanCard.nudgeMe", "Nudge me")}</span>
          <select className="victory-input w-auto py-1 text-[12px]" aria-label={tx("ui.weekPlanCard.whenToNudgeYou", "When to nudge you")}
            value={rem.on ? rem.anchor : ""} onChange={(e) => setReminder(e.target.value)}>
            <option value="">{tx("ui.weekPlanCard.never", "Never")}</option>
            {Object.entries(rem.anchors).filter(([, a]) => a.hour <= rem.last_hour).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}
