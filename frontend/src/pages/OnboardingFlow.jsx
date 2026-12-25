import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { whyWeAsk } from "@/lib/onboardingWhy";
import { previousStep } from "@/lib/onboardingBack";
import { GOALS } from "@/lib/goals";
import { labelLines, planLines, destinationOf, destinationShort, teamLines, PAYOFF_IDS, ledToChoices } from "@/lib/onboardingPitch";
import { sayCombo, comboSpeech } from "@/lib/comboCaller";
import { unlockSpeech, primeVoice } from "@/lib/speech";
import { appEvent, whoSentMe } from "@/lib/growthEvents";
import { withCue } from "@/lib/verbalCues";

const GOAL_ICONS = { "Compete in fights": Trophy, "Get better overall": TrendingUp, "Improve my defence": Shield, "Sharpen my attack": Zap,
  "Get ready to spar": Swords, "Get fitter": Activity, "Build my name": Megaphone, "Just for fun": Smile };
import axios from "axios";
import { API, useAuth } from "@/App";
import { toast } from "sonner";
import { ChevronLeft, Brain, CalendarDays, Dumbbell, Flame, Footprints, Heart, HelpCircle, Medal, Repeat, Shield, ShieldCheck, Sprout, Swords, Trophy, Zap, Activity, TrendingUp, Smile, Megaphone, Wind, Crown } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useTranslation } from "react-i18next";
import { withMinDuration } from "@/utils/async";
import { tx } from "@/i18n/tx";
import { haptic } from "@/lib/haptics";
import { useReveal } from "@/lib/useReveal";
import { SPRING } from "@/lib/motion";
import { CoachPicker } from "@/components/CoachPicker";
import { suggestedFightCoach } from "@/lib/coachMatch";
import { DrawCheck } from "@/components/DrawCheck";
import { TryRound } from "@/components/TryRound";
import { takeReturn } from "@/lib/paywallMode";


// One icon set across the app (no emoji as icons): a lime line icon on the lighter surface.
const OptionIcon = ({ icon: Icon }) => (
  <span className="w-10 h-10 rounded-xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
    <Icon className="w-5 h-5 text-victory-accent" aria-hidden="true" />
  </span>
);

// PHASE 0: BIRTH DATE (age gate — GDPR Art. 8 minimum digital-consent age)
const BirthDatePhase = ({ onNext }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [birthDate, setBirthDate] = useState("");

  const handleContinue = () => {
    if (!birthDate) return toast.error(t("onboarding.birth_date.required"));
    const age = Math.floor((Date.now() - new Date(birthDate).getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    if (age < 13) return toast.error(t("onboarding.birth_date.under13"));
    onNext(birthDate);
  };

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-heading font-extrabold text-victory-text">{t("onboarding.birth_date.question")}</h1>
        <p className="text-victory-muted text-sm">{t("onboarding.birth_date.subtitle")}</p>
      </div>
      <div className="space-y-3">
        {/* iOS draws an empty date field as a blank box and lets it run off the screen; a
            visible hint and a field that can shrink keep it inside the margins and obvious to tap. */}
        <label className="relative block w-full">
          <input
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            max={new Date().toISOString().split("T")[0]}
            aria-label={t("onboarding.birth_date.question")}
            className={`victory-input block w-full min-w-0 max-w-full appearance-none text-left min-h-[56px] text-base ${birthDate ? "" : "text-transparent"}`}
            data-testid="birth-date-input"
          />
          {!birthDate && (
            <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-victory-muted text-base">
              {tx("ui.onboardingFlow.birthHint", "Tap to pick your date of birth")}
            </span>
          )}
        </label>
        <button onClick={handleContinue} className="victory-btn-primary flex items-center justify-center gap-2" data-testid="birth-date-continue">
          {t("onboarding.birth_date.cta")}
        </button>
      </div>
      <p className="text-victory-muted text-xs text-center leading-relaxed px-4">
        {t("onboarding.birth_date.legalPrefix")}{" "}
        <button onClick={() => navigate("/terms")} className="text-victory-accent underline py-2 -my-2">
          {t("profile.termsOfService")}
        </button>{" "}
        {t("common.and")}{" "}
        <button onClick={() => navigate("/privacy")} className="text-victory-accent underline py-2 -my-2">
          {t("profile.privacyPolicy")}
        </button>.
      </p>
    </div>
  );
};

// Goal: more people finish onboarding and do their first round.
// Psychology: mirror neurons / observational learning: watching someone do the exact thing
//   rehearses it in your head, so round 1 feels familiar before you've started.
// Design: a real, unedited clip of a round in the app (filmed by the founder) right after
//   sign-up. Muted and looping; with reduced motion it waits for a tap instead of playing.
const RoundClip = () => {
  const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return (
    <figure className="space-y-2" data-testid="round-clip">
      <video src="/media/onboarding-round.mp4" poster="/media/onboarding-round.jpg"
        muted loop playsInline autoPlay={!still} controls={still} preload="metadata"
        aria-label={tx("ui.onboardingFlow.roundClipAria", "A fighter on the bag while the app calls out combos")}
        className="mx-auto w-full max-w-[240px] aspect-[9/16] rounded-2xl object-cover bg-victory-card grayscale" />
      <figcaption className="text-victory-muted text-xs text-center">{tx("ui.onboardingFlow.roundClipCaption", "Filmed by our founder on a normal training day")}</figcaption>
    </figure>
  );
};

// PHASE 1: AFFIRMATION
// Goal: the first 90 seconds sell who they're becoming, and they feel it before any question.
// Psychology: sell the destination, not the flight; and the magic moment: the second someone
//   hears a real call ("Jab, cross, slip") is when the app clicks. Half of paid starts happen on day one.
// Design: the promise first (the same words the paywall repeats), the round clip, then one tap to
//   hear their coach call a real combo, before any question is asked.
export const AffirmationPhase = ({ stats, onNext }) => {
  const { t } = useTranslation();
  const [heard, setHeard] = useState(false);
  // The coach's natural voice, fetched now so the tap plays it straight away (no robot voice).
  useEffect(() => { primeVoice([comboSpeech("1-2-slip")]); }, []);
  const hear = () => {
    unlockSpeech();
    sayCombo("1-2-slip");
    setHeard(true);
  };
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-heading font-extrabold text-victory-text mb-2 text-balance">
          {tx("ui.onboardingFlow.promise", "Become the fighter you want to be.")}
        </h1>
        <p className="text-victory-muted">{tx("ui.onboardingFlow.promiseLine", "Your coach calls the combo. You throw it. Every round, you get sharper.")}</p>
      </div>
      <RoundClip />
      <button type="button" onClick={hear} className="victory-btn-secondary w-full" data-testid="hear-coach">
        {heard ? tx("ui.onboardingFlow.hearAgain", "Hear it again") : tx("ui.onboardingFlow.hearCoach", "Hear your coach")}
      </button>

      {/* Social proof only when it's real: live counts from the server, shown once they're
          big enough to mean something. No invented numbers or testimonials. */}
      {stats?.rounds_recorded && stats?.fighters && (
        <div className="grid grid-cols-2 gap-3" data-testid="real-social-proof">
          <div className="victory-card p-4 text-center">
            <p className="font-mono text-2xl font-bold text-victory-accent">{stats.rounds_recorded}</p>
            <p className="text-victory-muted text-xs">{t("onboarding.affirmation.roundsRecorded")}</p>
          </div>
          <div className="victory-card p-4 text-center">
            <p className="font-mono text-2xl font-bold text-victory-accent">{stats.fighters}</p>
            <p className="text-victory-muted text-xs">{tx("ui.onboardingFlow.fightersTraining", "fighters training")}</p>
          </div>
        </div>
      )}

      {/* Intent statement (Tom Hopkins): say how this will go and that it may not be for everyone.
          People relax when they know the road, and an honest "it may not be for you" earns trust. */}
      <div className="victory-card p-4 space-y-1" data-testid="intent-statement">
        <p className="text-victory-text text-sm font-heading font-bold">{tx("ui.onboardingFlow.intentTitle", "Here’s how this works")}</p>
        <p className="text-victory-muted text-sm">{tx("ui.onboardingFlow.intentLine", "Four quick questions, then we build your plan. If it’s right for you, you start with 14 days free. If it isn’t, no hard feelings.")}</p>
      </div>
      <button onClick={onNext} className="victory-btn-primary flex items-center justify-center gap-2" data-testid="affirmation-next">
        {tx("ui.onboardingFlow.promiseCta", "Let’s get you there")}
      </button>
    </div>
  );
};

const LED_TO_OPTIONS = {
  stuck: { value: "stuck", get label() { return tx("ui.onboardingFlow.led5Stuck", "I’m stuck at the same level"); }, icon: Repeat },
  no_progress: { value: "no_progress", get label() { return tx("ui.onboardingFlow.led5Progress", "I can’t see my progress"); }, icon: TrendingUp },
  stopped: { value: "stopped", get label() { return tx("ui.onboardingFlow.led5Stopped", "I lost motivation"); }, icon: CalendarDays },
  caught: { value: "caught", get label() { return tx("ui.onboardingFlow.led5Caught", "I get caught in sparring"); }, icon: Shield },
  no_pro: { value: "no_pro", get label() { return tx("ui.onboardingFlow.ledToNoPro", "I can’t turn professional"); }, icon: Medal },
  nervous: { value: "nervous", get label() { return tx("ui.onboardingFlow.ledNervous", "I dread sparring"); }, icon: Heart },
  fade: { value: "fade", get label() { return tx("ui.onboardingFlow.ledFade", "I fade in the later rounds"); }, icon: Wind },
  walk_through: { value: "walk_through", get label() { return tx("ui.onboardingFlow.ledWalkThrough", "People walk through my shots"); }, icon: Dumbbell },
  trapped: { value: "trapped", get label() { return tx("ui.onboardingFlow.ledTrapped", "I get trapped on the ropes"); }, icon: Footprints },
  off_balance: { value: "off_balance", get label() { return tx("ui.onboardingFlow.ledOffBalance", "I’m off balance when I punch"); }, icon: Activity },
  same_mistakes: { value: "same_mistakes", get label() { return tx("ui.onboardingFlow.ledSameMistakes", "I keep making the same mistakes"); }, icon: Repeat },
  no_fights: { value: "no_fights", get label() { return tx("ui.onboardingFlow.ledNoFights", "I can’t get fights"); }, icon: Trophy },
};

// PHASE 2: WHY HOOK
const WhyHookPhase = ({ onAnswer, currentQuestion, answers, submitting }) => {
  const { t } = useTranslation();

  // C: clarify why they're here first; O: then what's held them back.
  const questions = [
    {
      id: "primary_goal",
      get question() { return tx("ui.onboardingFlow.whoBecomeQ", "Who do you want to become?"); },
      // Law of Prägnanz: a few words per answer, one tap, on to the next win.
      options: GOALS.map((g) => ({ value: g, label: destinationShort(g), icon: GOAL_ICONS[g] || TrendingUp })),
    },
    {
      id: "biggest_frustration",
      get question() { return tx("ui.onboardingFlow.inTheWay", "What’s been getting in the way?"); },
      options: [
        // Law of Prägnanz: the five things boxers say most, each in a few words (Hick's law: fewer
        // choices, faster taps). The other answers stay valid for anyone who gave them before.
        { value: "defense_weak", get label() { return tx("ui.onboardingFlow.pain5Hit", "I get hit too much"); }, icon: Shield },
        { value: "gas_out", get label() { return tx("ui.onboardingFlow.pain5Gas", "I gas out"); }, icon: Wind },
        { value: "no_power", get label() { return tx("ui.onboardingFlow.pain5Power", "My punches lack power"); }, icon: Dumbbell },
        { value: "footwork", get label() { return tx("ui.onboardingFlow.pain5Feet", "My footwork is sloppy"); }, icon: Footprints },
        { value: "no_feedback", get label() { return tx("ui.onboardingFlow.pain5Feedback", "No one corrects me"); }, icon: HelpCircle },
        // For fighters chasing a pro career: the Promoter's job.
        { value: "no_promoter", get label() { return tx("ui.onboardingFlow.painPromoter", "I can’t get noticed by real promoters"); }, icon: Megaphone },
      ],
    },
    // SPIN implication: grow the challenge into a reason to act, in their own words.
    {
      id: "what_it_led_to",
      get question() { return tx("ui.onboardingFlow.ledToQ", "And what has that led to so far?"); },
      // Follows from the challenge they just picked (see ledToChoices), so every answer fits.
      options: ledToChoices(answers?.biggest_frustration).map((id) => LED_TO_OPTIONS[id]),
    },
    {
      id: "experience_level",
      question: t("onboarding.experience_level.question"),
      options: [
        { value: "complete_beginner", get label() { return tx("ui.onboardingFlow.exp5New", "Brand new"); }, icon: Sprout },
        { value: "under_6_months", get label() { return tx("ui.onboardingFlow.exp5Under1", "Under 1 year"); }, icon: CalendarDays },
        { value: "1_3_years", label: t("onboarding.experience_level.1_3_years"), icon: Swords },
        // 3_5_years starts them at level 4 with a floor of 3, right for anyone from 3 to 10 years in.
        { value: "3_5_years", get label() { return tx("ui.onboardingFlow.exp5Mid", "3–10 years"); }, icon: Trophy },
        { value: "10_plus_years", get label() { return tx("ui.onboardingFlow.exp10plus", "10+ years"); }, icon: Crown },
      ],
    },
  ];

  const q = questions[currentQuestion];
  if (!q) return null;

  const questionsLeft = questions.length - currentQuestion;

  const pick = (option) => onAnswer(q.id, option.value);

  return (
    <div>
      <div className="mb-6">
        <p className="text-victory-accent text-xs font-bold mb-2">
          {questionsLeft === 1
            ? t("onboarding.lastQuestion")
            : t("onboarding.questionOf", { current: currentQuestion + 1, total: questions.length })}
        </p>
        <h1 className="text-xl font-heading font-extrabold text-victory-text mb-1">{q.question}</h1>
      </div>

      <div className="space-y-3 stagger-rows">
        {q.options.map((option) => (
          <button
            key={option.value}
            onClick={() => pick(option)}
            disabled={submitting}
            className="w-full p-4 rounded-lg border bg-victory-card border-victory-border text-left flex items-center gap-4 touch-target transition hover:border-victory-accent active:scale-[0.98] disabled:opacity-50"
            data-testid={`option-${option.value}`}
          >
            {option.icon && <OptionIcon icon={option.icon} />}
            <span className="min-w-0">
              <span className="block text-victory-text font-medium">{option.label}</span>
              {option.hint && <span className="block text-victory-muted text-xs mt-1">{option.hint}</span>}
            </span>
          </button>
        ))}
      </div>

      {submitting && (
        <div className="flex items-center justify-center gap-2 mt-4 text-victory-muted text-sm animate-fade-in">
          <span className="w-4 h-4 border-2 border-victory-accent border-t-transparent rounded-full animate-spin" />
          {t("onboarding.settingUp")}
        </div>
      )}
    </div>
  );
};

function WhyLine({ text }) {
  if (!text) return null;
  return <p className="text-victory-muted text-xs mt-2 flex items-start gap-2" data-testid="why-we-ask"><span aria-hidden="true" className="text-victory-accent">•</span>{text}</p>;
}

// PHASE 3: SAY IT BACK, THEN THE NEED-PAYOFF QUESTION
// Goal: they hear their own situation back and name, in their own words, why fixing it matters.
// Psychology: need acknowledgement ("Let me see if I understand…", Tom Hopkins) shows we listened;
//   SPIN need-payoff questions get the buyer to state the benefit, so they sell themselves and
//   nothing is pushed on them. Taking the blame off them lowers resistance. No promised results.
// Design: their reflection as a question, "that's not on you", one honest line about their level,
//   then "If that changed, what would it mean for you?" Tapping an answer is their yes.
const PayoffIcon = { confident: Shield, progress: TrendingUp, ready: Swords, enjoy: Smile };
const PersonalizedAffirmation = ({ answers, onPayoff, onEdit }) => {
  const label = labelLines(answers);
  const options = {
    confident: tx("ui.onboardingFlow.payoff5Confident", "I’d feel confident"),
    progress: tx("ui.onboardingFlow.payoff5Progress", "I’d see real progress"),
    ready: tx("ui.onboardingFlow.payoff5Ready", "I’d be ready to fight"),
    enjoy: tx("ui.onboardingFlow.payoff5Enjoy", "I’d enjoy training again"),
  };
  return (
    <div className="space-y-6">
      <div className="victory-card p-4 space-y-2 border-victory-border" data-testid="label-reflect">
        <p className="text-victory-text text-lg font-heading font-bold leading-snug">
          {withCue(label.reflect, `label:${answers.primary_goal}`)}
        </p>
        <p className="text-victory-muted text-sm">{label.notYourFault}</p>
        <button type="button" onClick={onEdit} className="text-victory-muted text-xs underline min-h-[44px]" data-testid="label-not-quite">
          {tx("ui.onboardingFlow.notQuiteChange", "Not quite? Change my answers")}
        </button>
      </div>
      <div>
        <h2 className="text-xl font-heading font-extrabold text-victory-text mb-3">
          {tx("ui.onboardingFlow.payoffQ", "If that changed, what would it mean for you?")}
        </h2>
        <div className="space-y-3 stagger-rows">
          {PAYOFF_IDS.map((id) => (
            <button key={id} type="button" onClick={() => onPayoff(id)} data-testid={`payoff-${id}`}
              className="w-full p-4 rounded-lg border bg-victory-card border-victory-border text-left flex items-center gap-4 touch-target transition hover:border-victory-accent active:scale-[0.98]">
              <OptionIcon icon={PayoffIcon[id]} />
              <span className="text-victory-text font-medium">{options[id]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// PHASE 4: PARTNER CREATION
const PartnerCreationPhase = ({ styles, onAnswer, currentStep, partnerData, answers = {} }) => {
  const { t } = useTranslation();

  const steps = [
    {
      id: "training_partner_style",
      question: t("onboarding.partner_style.question"),
      subtitle: t("onboarding.partner_style.subtitle"),
      options: Object.entries(styles || {}).map(([key, style]) => ({
        value: key,
        label: style.name,
        description: style.personality,
        icon: key === "tough_love" ? Dumbbell : key === "hype_man" ? Flame : key === "analytical_technician" ? Brain : key === "old_school_trainer" ? Medal : Heart,
      })),
    },
    {
      id: "focus_areas",
      question: t("onboarding.focus_areas.question"),
      multiSelect: true,
      maxSelect: 2,
      options: [
        // Five, not seven: head movement sits inside defence, and accuracy inside combinations.
        { value: "Defense overall", get label() { return tx("ui.onboardingFlow.focus5Defence", "Defence"); }, icon: ShieldCheck },
        { value: "Combination Flow", get label() { return tx("ui.onboardingFlow.focus5Combos", "Combinations"); }, icon: Zap },
        { value: "Footwork", label: t("onboarding.focus_areas.Footwork"), icon: Footprints },
        { value: "Counter Punching", get label() { return tx("ui.onboardingFlow.focusCounter", "Counter punching"); }, icon: Swords },
        // The S&C Coach's job: picking it here puts strength and conditioning in their plan.
        { value: "Strength & Conditioning", get label() { return tx("ui.onboardingFlow.focusSc", "Strength & conditioning"); }, icon: Dumbbell },
      ],
    },
  ];

  const step = steps[currentStep];
  if (!step) return null;

  const selectedValues = step.multiSelect ? (partnerData[step.id] || []) : partnerData[step.id];

  const handleSelect = (value) => {
    if (step.multiSelect) {
      const current = partnerData[step.id] || [];
      if (current.includes(value)) {
        onAnswer(step.id, current.filter((v) => v !== value), false);
      } else if (current.length < (step.maxSelect || 2)) {
        onAnswer(step.id, [...current, value], current.length + 1 >= (step.maxSelect || 2));
      }
    } else {
      onAnswer(step.id, value, true);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-heading font-extrabold text-victory-text mb-1">{step.question}</h1>
        {step.subtitle && <p className="text-victory-muted text-sm">{step.subtitle}</p>}
        {step.multiSelect && <WhyLine text={whyWeAsk(step.id, answers)} />}
      </div>

      <div className="space-y-3 stagger-rows">
        {step.options.map((option) => {
          const isSelected = step.multiSelect
            ? (selectedValues || []).includes(option.value)
            : selectedValues === option.value;

          return (
            <button
              key={option.value}
              onClick={() => handleSelect(option.value)}
              className={`w-full p-4 rounded-lg border text-left transition ${
                isSelected
                  ? "bg-victory-card-highlight border-victory-accent"
                  : "bg-victory-card border-victory-border hover:border-victory-muted"
              }`}
              data-testid={`partner-option-${option.value}`}
            >
              <div className="flex items-start gap-3">
                {option.icon && <OptionIcon icon={option.icon} />}
                <div className="flex-1">
                  <p className="text-victory-text font-medium">{option.label}</p>
                  {option.description && (
                    <p className="text-victory-muted text-sm mt-1">{option.description}</p>
                  )}
                </div>
                {isSelected && <DrawCheck className="w-5 h-5 text-victory-accent" />}
              </div>
            </button>
          );
        })}
      </div>

      {step.multiSelect && (
        <button
          onClick={() => onAnswer(step.id, partnerData[step.id], true)}
          disabled={!(partnerData[step.id]?.length > 0)}
          className="victory-btn-primary mt-6 flex items-center justify-center gap-2"
          data-testid="multi-continue"
        >
          {t("common.continue")}
        </button>
      )}
    </div>
  );
};


// PHASE 6: PARTNER NAMING (CoachPicker lives in components/, shared with the coach pages)

// Goal: identity expression and investment; a team you named and chose feels like yours.
// Psychology: the IKEA effect and personification: a name and a face turn three tools into three
//   people. Defaults for the S&C Coach and Promoter keep it to one quick decision (never swamped).
// Design: "Meet your team" replaces the old naming step, so onboarding is no longer. The Fight
//   Coach needs a name and a face; the other two come ready-picked and can be changed. backend/team.py.
export const TeamSetupPhase = ({ partnerData, styles, onComplete, goal, answers = {} }) => {
  const { t } = useTranslation();
  const [faces, setFaces] = useState(null);
  const [team, setTeam] = useState({
    fight: { name: "", portrait: null },
    sc: { name: SC_NAMES[0], portrait: null },
    promoter: { name: PROMOTER_NAMES[0], portrait: null },
  });
  const [loading, setLoading] = useState(false);
  const [doneSteps, setDoneSteps] = useState(0);
  const [matchedId, setMatchedId] = useState(null);
  useEffect(() => {
    axios.get(`${API}/team/portraits`).then((r) => {
      setFaces(r.data);
      const firstFace = (role, tm) => {
        if (tm[role].portrait) return tm[role];
        const face = r.data[role]?.[0];
        return face ? { name: face.name || tm[role].name, portrait: face.id } : tm[role];
      };
      // Ladder-style match: the coaching style they picked suggests a face (lib/coachMatch.js).
      const match = suggestedFightCoach(partnerData.training_partner_style, r.data.fight);
      setTeam((tm) => ({
        ...tm,
        fight: tm.fight.portrait || !match ? tm.fight : { name: tm.fight.name.trim() || match.name, portrait: match.id },
        sc: firstFace("sc", tm), promoter: firstFace("promoter", tm),
      }));
      if (match) setMatchedId(match.id);
    }).catch(() => setFaces({}));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (role) => (value) => setTeam((tm) => ({ ...tm, [role]: value }));
  const facesReady = faces && faces.fight?.length;
  const namesFor = (role, fallback) => (facesReady ? faces[role]?.map((f) => f.name).filter(Boolean).slice(0, 6) : null) || fallback;
  const ready = team.fight.name.trim() && team.sc.name.trim() && team.promoter.name.trim()
    && (team.fight.portrait || (faces && !facesReady));

  const styleName = styles?.[partnerData.training_partner_style]?.name || "Training Partner";
  const introLine = styles?.[partnerData.training_partner_style]?.intro_line
    || styles?.[partnerData.training_partner_style]?.personality || "";

  // Each coach's line says what they'll do about the fighter's own goal and challenge.
  const roles = teamLines(answers, partnerData.focus_areas);
  const finish = async () => {
    if (!team.fight.name.trim()) { toast.error(t("onboarding.naming.errorName")); return; }
    setLoading(true);
    setDoneSteps(0);
    try { await onComplete(team, setDoneSteps); } finally { setLoading(false); }
  };

  return (
    <div className="space-y-4" data-testid="team-setup">
      <div className="text-center">
        {/* The team is the vehicle, not the destination: they're here to get you to who you said you want to be. */}
        <h1 className="text-xl font-heading font-extrabold text-victory-text mb-1">{tx("ui.onboardingFlow.teamThere", "The team getting you there")}</h1>
        <p className="text-victory-muted text-sm">{tx("ui.onboardingFlow.teamThereLine5", "Three coaches, one job: making you {{destination}}.", { destination: destinationOf(goal) })}</p>
      </div>
      <CoachPicker role="fight" value={team.fight} faces={facesReady ? faces.fight : (faces ? null : undefined)}
        names={namesFor("fight", FIGHT_NAMES)}
        onChange={set("fight")} nameTestId="partner-name-input"
        line={team.fight.portrait && team.fight.portrait === matchedId
          ? tx("ui.onboardingFlow.matchedCoach5", "Picked to suit your {{style}} style.", { style: styleName })
          : introLine ? `${styleName}: "${introLine}"` : tx("ui.onboardingFlow.fightLine", "Trains your boxing, round by round.")} />
      <CoachPicker role="sc" value={team.sc} faces={facesReady ? faces.sc : (faces ? null : undefined)} names={namesFor("sc", SC_NAMES)} onChange={set("sc")}
        line={roles.sc} />
      <CoachPicker role="promoter" value={team.promoter} faces={facesReady ? faces.promoter : (faces ? null : undefined)} names={namesFor("promoter", PROMOTER_NAMES)} onChange={set("promoter")}
        line={roles.promoter} />
      {loading && <SavingSteps done={doneSteps} name={team.fight.name.trim()} />}
      <button onClick={finish} disabled={!ready || loading} className="victory-btn-primary flex items-center justify-center gap-2" data-testid="complete-partner">
        {loading ? <span className="w-5 h-5 border-2 border-victory-bg border-t-transparent rounded-full animate-spin" />
          : <>{tx("ui.onboardingFlow.meetThem", "Let's go")}</>}
      </button>
    </div>
  );
};

// Labor illusion, kept honest: people value work they can see being done. These are the three
// real saves that run when you tap "Let's go", ticked off as each one actually finishes. No
// fake "analysing" steps and no added waiting.
const SAVE_STEPS = [
  { key: "partner", label: (name) => tx("ui.onboardingFlow.saveFight", "Setting up {{name}} with your style and focus", { name }) },
  { key: "team", label: () => tx("ui.onboardingFlow.saveTeam", "Saving your team's faces and names") },
  { key: "plan", label: () => tx("ui.onboardingFlow.savePlan", "Loading your plan") },
];

const SavingSteps = ({ done, name }) => (
  <ol className="victory-card p-4 space-y-2 text-sm" data-testid="saving-steps" aria-live="polite">
    {SAVE_STEPS.map((step, i) => (
      <li key={step.key} className={`flex items-center gap-2 ${i < done ? "text-victory-text" : "text-victory-muted"}`}>
        {i < done ? <DrawCheck className="w-4 h-4 text-victory-accent shrink-0" />
          : <span className={`w-4 h-4 shrink-0 rounded-full border-2 ${i === done ? "border-victory-accent border-t-transparent animate-spin" : "border-victory-border"}`} />}
        <span className={i === done ? "text-shimmer" : ""}>{step.label(name)}</span>
      </li>
    ))}
  </ol>
);

const FIGHT_NAMES = ["Coach", "Champ", "Ace", "Iron", "Duke", "Pops"];
const SC_NAMES = ["Dre", "Kai", "Jas", "Mo"];
const PROMOTER_NAMES = ["Don", "Lou", "Vee", "Sal"];


// S: sell the destination, not the plane ride. Their plan, in their words, made only of things
// the app really does. The paywall then reads as "how to unlock this", not a toll booth.
// Goal: start the trial from a decision the fighter has already made, not a cold price.
// Psychology: commitment and consistency: a small, public-to-yourself "yes" (how many days, held
//   down to confirm) makes the next step feel like keeping your word. A side-by-side of what
//   you'd get makes the value concrete in seconds.
// Design: an honest with-vs-without (features and facts only, never promised results), then pick
//   2 to 7 days and press and hold to commit. The choice becomes this week's real plan
//   (PUT /week-plan), so it means something after onboarding too.
const COMPARE_ROWS = [
  { key: "checked", get label() { return tx("ui.onboardingFlow.cmpChecked", "Techniques checked each round"); },
    get alone() { return "0"; }, get team() { return "16"; } },
  { key: "combos", get label() { return tx("ui.onboardingFlow.cmpCombos", "Combos"); },
    get alone() { return tx("ui.onboardingFlow.cmpCombosAlone", "You think them up"); },
    get team() { return tx("ui.onboardingFlow.cmpCombosTeam", "Called out live"); } },
  { key: "weak", get label() { return tx("ui.onboardingFlow.cmpWeak", "Weak spots"); },
    get alone() { return tx("ui.onboardingFlow.cmpWeakAlone", "Guesswork"); },
    get team() { return tx("ui.onboardingFlow.cmpWeakTeam", "Shown after every round"); } },
  { key: "next", get label() { return tx("ui.onboardingFlow.cmpNext", "Next session"); },
    get alone() { return tx("ui.onboardingFlow.cmpNextAlone", "Make it up"); },
    get team() { return tx("ui.onboardingFlow.cmpNextTeam", "Built around your goal"); } },
];

const WithWithout = ({ partnerName }) => (
  <section className="victory-card p-4 space-y-3" data-testid="with-without">
    <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-2 items-center text-sm">
      <span />
      <span className="text-victory-muted text-xs text-right">{tx("ui.onboardingFlow.cmpAlone", "On your own")}</span>
      <span className="text-victory-accent text-xs font-semibold text-right">{tx("ui.onboardingFlow.cmpTeam", "With {{name}}", { name: partnerName })}</span>
      {COMPARE_ROWS.map((r) => (
        <div key={r.key} className="contents">
          <span className="text-victory-muted">{r.label}</span>
          <span className="text-victory-muted text-right">{r.alone}</span>
          <span className="text-victory-text font-semibold text-right">{r.team}</span>
        </div>
      ))}
    </div>
    {/* The "chart": a fact, not a forecast: how much of each round gets looked at. */}
    <div className="space-y-2" aria-hidden="true">
      <div className="h-2 rounded-full bg-victory-card-highlight" />
      <div className="h-2 rounded-full bg-victory-accent" />
    </div>
  </section>
);

const HOLD_MS = 900;

const CommitHold = ({ days, partnerName, onDone }) => {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const frame = useRef(null);
  const start = useRef(0);
  // Shape morph: the filled bar becomes a tick that lands with one overshoot.
  const tickScale = useReveal({ start: done, config: SPRING.stamp });
  const stop = () => {
    cancelAnimationFrame(frame.current);
    if (!done) setProgress(0);
  };
  const tick = (now) => {
    const p = Math.min(1, (now - start.current) / HOLD_MS);
    setProgress(p);
    if (p >= 1) {
      setDone(true);
      haptic("success");
      onDone();
      return;
    }
    frame.current = requestAnimationFrame(tick);
  };
  const begin = (e) => {
    if (done) return;
    e.preventDefault();
    start.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return (
    <button type="button" data-testid="commit-hold"
      onPointerDown={begin} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !done) { e.preventDefault(); setDone(true); setProgress(1); haptic("success"); onDone(); } }}
      aria-label={tx("ui.onboardingFlow.commitAria", "Commit to training {{days}} days this week", { days })}
      className="relative w-full overflow-hidden rounded-xl min-h-[56px] bg-victory-card-highlight select-none touch-none">
      <span className="bar-fill absolute inset-y-0 left-0 bg-victory-accent" style={{ "--pct": progress * 100 }} />
      <span className={`relative font-heading font-bold ${progress > 0.5 ? "text-victory-bg" : "text-victory-text"}`}>
        {done ? <span key="done" className="text-swap inline-flex items-center gap-2">
            <span style={{ transform: `scale(${0.5 + 0.5 * tickScale})`, opacity: Math.min(1, tickScale * 2) }} className="inline-flex"><DrawCheck className="w-5 h-5" /></span>
            {tx("ui.onboardingFlow.commitDone", "Committed")}</span>
          : progress > 0 ? <span key="holding" className="text-swap">{tx("ui.onboardingFlow.commitHolding", "Keep holding…")}</span>
          : <span key="hold" className="text-swap">{tx("ui.onboardingFlow.commitHold", "Hold to commit")}</span>}
      </span>
      <span className="sr-only">{tx("ui.onboardingFlow.commitLine", "I'll train {{days}} days this week with {{name}}", { days, name: partnerName })}</span>
    </button>
  );
};

// Who sent you? An optional code (a creator's or gym's), so the right person gets the credit when an
// App Store link can't say. Closed by default, never required, never blocks the next step.
function WhoSentYou() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [saved, setSaved] = useState(false);
  if (saved) return <p className="text-victory-muted text-xs" data-testid="who-sent-saved">{tx("ui.onboardingFlow.whoSentSaved", "Thanks. They’ll get the credit.")}</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-victory-muted text-xs underline min-h-[44px]" data-testid="who-sent-open">
        {tx("ui.onboardingFlow.whoSentOpen", "Did someone send you? Add their code")}
      </button>
    );
  }
  const save = (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    whoSentMe(code.trim()).then(() => setSaved(true)).catch(() => toast.error(tx("ui.onboardingFlow.whoSentFailed", "That code didn’t save. You can carry on without it.")));
  };
  return (
    <form onSubmit={save} className="flex gap-2" data-testid="who-sent-form">
      <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} autoCapitalize="none" autoCorrect="off"
        placeholder={tx("ui.onboardingFlow.whoSentPlaceholder", "Their code, e.g. kaistorm")}
        aria-label={tx("ui.onboardingFlow.whoSentPlaceholder", "Their code, e.g. kaistorm")}
        className="flex-1 min-w-0 px-3 min-h-[44px] rounded-xl border bg-victory-card border-victory-border text-victory-text placeholder:text-victory-muted focus:outline-none focus:border-victory-accent" />
      <button type="submit" className="victory-btn-secondary w-auto px-4 min-h-[44px]">{tx("ui.onboardingFlow.whoSentSave", "Add")}</button>
    </form>
  );
}

export const COMMIT_DAYS = [2, 3, 4, 5, 6, 7];

export const YourPlanScreen = ({ partnerName, answers, answerCount = 0, onNext }) => {
  const name = partnerName || tx("lib.tips.yourFightCoach", "your Fight Coach");
  const plan = planLines(answers, partnerName || undefined);
  const [days, setDays] = useState(3);
  const commit = () => {
    try { sessionStorage.setItem("victory_committed_days", String(days)); } catch {}
    axios.put(`${API}/week-plan`, { target: days }).catch(() => {});
    setTimeout(onNext, 450);
  };
  return (
    <div className="space-y-6" data-testid="your-plan">
      <div>
        {/* Investment (the honest side of sunk cost): name the real work they've put in, so the
            plan reads as theirs. A true count of their answers, never padded. */}
        <h1 className="text-2xl font-heading font-extrabold text-victory-text leading-tight">{plan.headline}</h1>
        {plan.promise && <p className="text-victory-text text-sm mt-2" data-testid="plan-promise">{plan.promise}</p>}
        {answerCount > 0 && (
          <p className="text-victory-muted text-sm mt-1" data-testid="answer-count">
            {tx("ui.onboardingFlow.builtFromAnswers", "Built from your {{n}} answers", { n: answerCount })}
          </p>
        )}
      </div>
      <ol className="space-y-3 stagger-rows">
        {plan.steps.map((step) => (
          <li key={step.when} className="victory-card p-4">
            <p className="text-victory-accent text-xs font-heading font-bold">{step.when}</p>
            <p className="text-victory-text text-sm mt-1">{step.what}</p>
          </li>
        ))}
      </ol>
      <WithWithout partnerName={name} />
      <section className="space-y-3" data-testid="commitment">
        <p className="text-victory-text font-heading font-bold">{tx("ui.onboardingFlow.commitQuestion", "How many days will you train this week?")}</p>
        {/* Some fighters train twice a week, some every day: the range is theirs to choose. */}
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {COMMIT_DAYS.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={days === n} onClick={() => setDays(n)}
              className={`min-h-[48px] rounded-xl font-heading font-bold ${days === n ? "bg-victory-accent text-victory-bg" : "bg-victory-card text-victory-text"}`}>
              {n === 7 ? tx("ui.onboardingFlow.commitEveryDay", "Every day") : tx("ui.onboardingFlow.commitDays", "{{n}} days", { n })}
            </button>
          ))}
        </div>
        <p className="text-victory-muted text-sm">{tx("ui.onboardingFlow.commitLine", "I'll train {{days}} days this week with {{name}}", { days, name })}</p>
        {/* Zeigarnik effect: an open, visible "0 of 3" stays on your mind until it's done; the same
            count shows on the Team tab. Curiosity gap: one true thing round 1 will tell you. */}
        <div className="flex items-center gap-3" data-testid="open-loop">
          <div className="flex gap-2 flex-shrink-0" aria-hidden="true">
            {Array.from({ length: days }, (_, i) => <span key={i} className="w-3 h-3 rounded-full border-2 border-victory-border" />)}
          </div>
          <p className="text-victory-muted text-sm">{tx("ui.onboardingFlow.openLoop", "0 of {{days}} done. After round 1 on video, {{name}} shows you your strongest area.", { days, name })}</p>
        </div>
        <CommitHold days={days} partnerName={name} onDone={commit} />
        <p className="text-victory-muted text-xs">{tx("ui.onboardingFlow.commitChange", "You can change it any time on the Team tab.")}</p>
        <WhoSentYou />
      </section>
    </div>
  );
};

// A phone lock, backgrounding, or accidental refresh mid-onboarding used to restart
// this whole multi-minute, multi-question flow from the birth-date screen with
// everything lost (Tesler's Law: real people get interrupted, an idealized "never
// backgrounds the tab" user doesn't exist). Mirrors the draft-persistence pattern
// already used in ScorePage.jsx/TrainPage.jsx.
const ONBOARDING_DRAFT_KEY = "victory_onboarding_draft";
// Never resume directly into a transitional/async phase — land on the last stable
// step instead so nothing (partner creation, avatar generation) double-fires.
const RESUMABLE_PHASES = new Set(["why_hook", "personalized", "partner"]);

// MAIN COMPONENT
export default function OnboardingFlow() {
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const { t } = useTranslation();
  useEffect(() => { appEvent("onboarding_started"); }, []);

  const [phase, setPhase] = useState("birth_date");
  // Directional slides: forward steps come in from the right, Back brings the last one in from
  // the left, so the flow moves the way your thumb thinks it does.
  const goingBack = useRef(false);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [currentPartnerStep, setCurrentPartnerStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [partnerData, setPartnerData] = useState({});
  const [createdPartnerName, setCreatedPartnerName] = useState("");
  const [submittingAnswers, setSubmittingAnswers] = useState(false);
  const [socialProof, setSocialProof] = useState({ stats: {}, testimonials: [] });
  const [partnerStyles, setPartnerStyles] = useState({});

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(ONBOARDING_DRAFT_KEY) || "null");
      if (saved && RESUMABLE_PHASES.has(saved.phase)) {
        setPhase(saved.phase);
        setCurrentQuestion(saved.currentQuestion || 0);
        setCurrentPartnerStep(saved.currentPartnerStep || 0);
        setAnswers(saved.answers || {});
        setPartnerData(saved.partnerData || {});
      }
    } catch {}
    fetchSocialProof();
    fetchPartnerStyles();
  }, []);

  // Debounced-by-nature (just a cheap sync write on every relevant change) — this
  // is small draft data, no need for ScorePage's setTimeout debounce.
  useEffect(() => {
    if (!RESUMABLE_PHASES.has(phase)) return;
    sessionStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify({ phase, currentQuestion, currentPartnerStep, answers, partnerData }));
  }, [phase, currentQuestion, currentPartnerStep, answers, partnerData]);

  const fetchSocialProof = async () => {
    try {
      const res = await axios.get(`${API}/onboarding/social-proof`, { withCredentials: true });
      setSocialProof(res.data);
    } catch (e) {
      console.error("Failed to fetch social proof:", e);
    }
  };

  const fetchPartnerStyles = async () => {
    try {
      const res = await axios.get(`${API}/onboarding/partner-styles`, { withCredentials: true });
      setPartnerStyles(res.data.styles);
    } catch (e) {
      console.error("Failed to fetch partner styles:", e);
      toast.error(tx("ui.onboardingFlow.couldnTLoadTraining", "Couldn't load training partner styles — try again"));
    }
  };

  const totalQuestions = 4;
  const totalPartnerSteps = 2;

  // Goal gradient: people speed up as the finish gets closer, and a bar that starts at zero
  // feels like a long road. Signing up really is the first step, so the bar starts with it
  // counted (endowed progress), never with made-up credit.
  const getProgress = () => {
    if (phase === "birth_date") return 10;
    if (phase === "affirmation") return 14;
    if (phase === "why_hook") return 18 + (currentQuestion / totalQuestions) * 36;
    if (phase === "personalized") return 58;
    if (phase === "partner") return 62 + (currentPartnerStep / totalPartnerSteps) * 24;
    if (phase === "naming") return 90;
    if (phase === "your_plan") return 96;
    if (phase === "try_round") return 100;
    return 100;
  };

  const handleWhyAnswer = (id, value) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    if (currentQuestion < totalQuestions - 1) {
      setTimeout(() => setCurrentQuestion(currentQuestion + 1), 200);
    } else {
      submitAnswers({ ...answers, [id]: value });
    }
  };


  const submitAnswers = async (allAnswers) => {
    if (submittingAnswers) return; // ignore double-taps on the last question
    setSubmittingAnswers(true);
    try {
      await withMinDuration(axios.post(`${API}/onboarding/submit`, allAnswers, { withCredentials: true }));
      setPhase("personalized");
    } catch (e) {
      const detail = e.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : t("onboarding.failedSave"));
    } finally {
      setSubmittingAnswers(false);
    }
  };

  const handlePartnerAnswer = (id, value, shouldAdvance) => {
    setPartnerData((prev) => ({ ...prev, [id]: value }));
    if (shouldAdvance) {
      if (currentPartnerStep < totalPartnerSteps - 1) {
        setTimeout(() => setCurrentPartnerStep(currentPartnerStep + 1), 200);
      } else {
        // Straight to naming the team: the old "Analysing your goals…" wait was theatre, nothing ran.
        setPhase("naming");
      }
    }
  };


  // The slide direction is decided once per step, when the step changes.
  const stepKey = `${phase}-${currentQuestion}-${currentPartnerStep}`;
  const step = useRef({ key: stepKey, cls: "step-in-forward" });
  if (step.current.key !== stepKey) {
    step.current = { key: stepKey, cls: goingBack.current ? "step-in-back" : "step-in-forward" };
    goingBack.current = false;
  }

  const back = submittingAnswers ? null
    : previousStep({ phase, currentQuestion, currentPartnerStep }, { totalQuestions, totalPartnerSteps });
  const goBack = () => {
    if (!back) return;
    goingBack.current = true;
    if (back.currentQuestion !== undefined) setCurrentQuestion(back.currentQuestion);
    if (back.currentPartnerStep !== undefined) setCurrentPartnerStep(back.currentPartnerStep);
    setPhase(back.phase);
  };

  const handlePartnerComplete = async (team, onStep = () => {}) => {
    const name = team.fight.name.trim();
    try {
      await axios.post(
        `${API}/onboarding/create-partner`,
        {
          name,
          style: partnerData.training_partner_style,
          focus_areas: partnerData.focus_areas || [],
          accountability_level: partnerData.accountability_level || "moderate",
        },
        { withCredentials: true }
      );
      onStep(1);
      // The faces and names picked on "Meet your team". If the faces never loaded, the Fight Coach
      // gets a drawn picture as before.
      await axios.put(`${API}/team`, {
        fight: { name, portrait: team.fight.portrait || null },
        sc: { name: team.sc.name.trim(), portrait: team.sc.portrait || null },
        promoter: { name: team.promoter.name.trim(), portrait: team.promoter.portrait || null },
      }).catch(() => {});
      onStep(2);
      if (!team.fight.portrait) {
        axios.post(`${API}/onboarding/generate-avatar`, { favorite_fighter: answers.favorite_fighter }, { withCredentials: true }).catch(() => {});
      }

      sessionStorage.removeItem(ONBOARDING_DRAFT_KEY);
      setCreatedPartnerName(name);
      await handlePlanBuildingComplete();
      onStep(3);
    } catch (e) {
      toast.error(t("onboarding.failedPartner"));
    }
  };

  const handlePlanBuildingComplete = async () => {
    try {
      const userRes = await axios.get(`${API}/auth/me`, { withCredentials: true });
      setUser(userRes.data);
    } catch (e) {}
    setPhase("your_plan");
  };

  return (
    <div className="min-h-screen bg-victory-bg flex flex-col" data-testid="onboarding-flow">
      {(
        <header className="p-4 border-b border-victory-border">
          <div className="flex items-center gap-2">
            {/* Equal slots either side, so the bar (and "Almost there!" under it) sit centred. */}
            <div className="w-10 flex-shrink-0 -ml-2">
              {back && (
                <button onClick={goBack} aria-label={t("common.back", "Back")} data-testid="onboarding-back"
                  className="touch-target flex items-center text-victory-muted hover:text-victory-text">
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
            </div>
            <Progress value={getProgress()} className="h-2 flex-1" />
            <div className="w-10 flex-shrink-0 -mr-2" aria-hidden="true" />
          </div>
          {/* Goal gradient effect: only nudge in the final stretch — motivation
              from proximity matters most right before the finish, not throughout. */}
          {getProgress() >= 85 && (
            <p className="text-victory-accent text-xs font-semibold mt-2 text-center">
              {t("onboarding.almostThere")}
            </p>
          )}
        </header>
      )}

      <main className="flex-1 p-6 overflow-y-auto overflow-x-hidden">
        <div key={stepKey} className={step.current.cls}>
        {phase === "birth_date" && (
          <BirthDatePhase
            onNext={(birthDate) => {
              setAnswers((prev) => ({ ...prev, birth_date: birthDate }));
              setPhase("affirmation");
            }}
          />
        )}

        {phase === "affirmation" && (
          <AffirmationPhase
            stats={socialProof.stats}
            onNext={() => setPhase("why_hook")}
          />
        )}

        {phase === "why_hook" && (
          <WhyHookPhase
            currentQuestion={currentQuestion}
            answers={answers}
            onAnswer={handleWhyAnswer}
            submitting={submittingAnswers}
          />
        )}

        {phase === "personalized" && (
          <PersonalizedAffirmation answers={answers}
            onPayoff={(id) => {
              const next = { ...answers, what_it_would_mean: id };
              setAnswers(next);
              // Saved with the other answers, so the plan and the paywall can say it back.
              axios.post(`${API}/onboarding/submit`, next, { withCredentials: true }).catch(() => {});
              setPhase("partner");
            }}
            onEdit={() => { setCurrentQuestion(0); setPhase("why_hook"); }} />
        )}

        {phase === "partner" && (
          <PartnerCreationPhase
            styles={partnerStyles}
            currentStep={currentPartnerStep}
            partnerData={partnerData}
            onAnswer={handlePartnerAnswer}
            answers={answers}
          />
        )}


        {phase === "naming" && (
          <TeamSetupPhase
            partnerData={partnerData}
            styles={partnerStyles}
            onComplete={handlePartnerComplete}
            goal={answers.primary_goal}
            answers={answers}
          />
        )}

        {phase === "your_plan" && (
          <YourPlanScreen partnerName={createdPartnerName} answers={answers}
            answerCount={Object.values(answers).filter(Boolean).length
              + Object.values(partnerData).filter((v) => (Array.isArray(v) ? v.length : v)).length}
            onNext={() => setPhase("try_round")} />
        )}

        {/* Seeing is believing: one round aimed at what they're struggling with, before the paywall. */}
        {phase === "try_round" && (
          <TryRound answers={answers} coachName={createdPartnerName} stance={user?.stance}
            onFinish={({ tried }) => {
              appEvent(tried ? "try_round_done" : "try_round_skipped");
              // Came in through a Film Room code: their clip comes first, the paywall after.
              navigate(takeReturn() || "/paywall", { replace: true });
            }} />
        )}

        </div>
      </main>
    </div>
  );
}
