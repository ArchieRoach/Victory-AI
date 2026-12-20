import { normaliseGoal } from "@/lib/goals";
import { tx } from "@/i18n/tx";

// Sign-up is the sales conversation (Hormozi's CLOSER): Clarify why they're here, Label it
// back to them, Overview what held them back (and that it isn't their fault), Sell the
// destination (their plan) rather than the plane ride (features), Explain away concerns,
// Reinforce the decision. Every line is built from their own answers; nothing promises a
// result we can't prove (CLAUDE.md onboarding rule).

const GOAL_PHRASE = {
  "Get fitter": "get fitter",
  "Get better overall": "get better at boxing",
  "Improve my defence": "tighten up your defence",
  "Sharpen my attack": "sharpen your attack",
  "Get ready to spar": "get ready to spar",
  "Compete in fights": "get ready to compete",
  "Just for fun": "enjoy your boxing more",
};

// Sell the destination, not the flight: each goal as the fighter they're becoming. These are
// aspirations they chose, never results we promise (CLAUDE.md onboarding rule). The same words
// run through the question, their plan and the paywall, so the promise never changes (funnel congruency).
const DESTINATION = {
  "Get fitter": "a fighter with the engine to go every round",
  "Get better overall": "a sharper, smarter boxer",
  "Improve my defence": "the fighter who’s hard to hit",
  "Sharpen my attack": "a fighter with fast, clean combinations",
  "Get ready to spar": "a fighter who walks into sparring ready",
  "Compete in fights": "a fighter ready for fight night",
  "Just for fun": "someone who loves training like a fighter",
};

const HELD_BACK = {
  no_feedback: "nobody telling you what you're doing wrong",
  bad_habits: "the same bad habits coming back",
  defense_weak: "a defence that lets too much through",
  no_power: "punches without the power you want",
  footwork: "footwork that gets sloppy",
};

const FOCUS = {
  no_feedback: "technique",
  bad_habits: "habits",
  defense_weak: "defence",
  no_power: "power",
  footwork: "footwork",
};

// SPIN implication: what the challenge has led to, in their words.
const LED_TO = {
  stuck: "stuck at the same level",
  stopped: "out of motivation",
  caught: "getting caught too much in sparring",
  no_progress: "training hard without seeing progress",
};

// SPIN need-payoff: what changing it would mean to them. They say the benefit, we don't.
const PAYOFF = {
  confident: "feel confident every time you train",
  progress: "see real progress every week",
  ready: "be ready to spar or fight",
  enjoy: "actually enjoy training again",
};

const say = (group, table, id) => (table[id] ? tx(`lib.pitch.${group}.${id.replace(/\W+/g, "_")}`, table[id]) : undefined);
export const goalPhrase = (goal) => say("goal", GOAL_PHRASE, normaliseGoal(goal));
export const destinationOf = (goal) => say("destination", DESTINATION, normaliseGoal(goal)) || tx("lib.pitch.destination.default", "the fighter you want to be");
// The same line as an answer on the "Who do you want to become?" question.
export const destinationLabel = (goal) => { const d = destinationOf(goal); return d.charAt(0).toUpperCase() + d.slice(1); };
export const ledToOf = (id) => say("ledTo", LED_TO, id);
export const payoffOf = (id) => say("payoff", PAYOFF, id);
export const LED_TO_IDS = Object.keys(LED_TO);
export const PAYOFF_IDS = Object.keys(PAYOFF);
export const focusOf = (frustration) => say("focus", FOCUS, frustration) || tx("lib.pitch.focus.default", "technique");

// L + O: reflect their answers as a question, then take the blame off them.
export function labelLines(answers = {}) {
  const destination = destinationOf(answers.primary_goal);
  const held = say("held", HELD_BACK, answers.biggest_frustration);
  const ledTo = ledToOf(answers.what_it_led_to);
  const reflect = held && ledTo
    ? tx("lib.pitch.reflectFull", "Let me see if I understand. You want to become {{destination}}, {{held}} has been getting in the way, and it’s left you {{ledTo}}. Is that right?", { destination, held, ledTo })
    : held
      ? tx("lib.pitch.reflectBecomeHeld", "So you want to become {{destination}}, and {{held}} has been getting in the way. Does that sound about right?", { destination, held })
      : tx("lib.pitch.reflectBecome", "So you want to become {{destination}}. Does that sound about right?", { destination });
  const notYourFault = answers.biggest_frustration === "no_feedback" || !held
    ? tx("lib.pitch.notYourFault1", "That's not on you. Most people train with nobody watching their technique. That's the missing piece.")
    : tx("lib.pitch.notYourFault2", "That's not on you. It's hard to fix what nobody points out while you're doing it. That's the missing piece.");
  return { reflect, notYourFault };
}

// S: the destination first (who they're becoming), then the steps that get them there. The team
// is the vehicle, so it's named in the steps, never the headline. No "AI" in the pitch: it's how
// it works, not what they're buying.
export function planLines(answers = {}, partner = tx("lib.pitch.yourFightCoach", "Your Fight Coach")) {
  const focus = focusOf(answers.biggest_frustration);
  const destination = destinationOf(answers.primary_goal);
  const beginner = answers.experience_level === "complete_beginner";
  const payoff = payoffOf(answers.what_it_would_mean);
  return {
    // SPIN close: sum up the benefit they named themselves, just before the commitment.
    promise: payoff ? tx("lib.pitch.planPromise", "Everything here is aimed at one thing: helping you {{payoff}}.", { payoff }) : null,
    headline: tx("lib.pitch.headlineBecome", "Your path to becoming {{destination}}", { destination }),
    steps: [
      { when: tx("lib.pitch.thisWeek", "This week"), what: beginner
        ? tx("lib.pitch.step1BeginnerBecome", "Short, simple rounds with {{partner}}, who watches your {{focus}} so you never have to guess.", { partner, focus })
        : tx("lib.pitch.step1Become", "Rounds at your level with {{partner}}, who watches your {{focus}} so you never have to guess.", { partner, focus }) },
      { when: tx("lib.pitch.everyRound", "Every round"), what: tx("lib.pitch.step2Become", "You see what got better and the one thing to work on next.") },
      { when: tx("lib.pitch.weekByWeek", "Week by week"), what: tx("lib.pitch.step3Become", "Combos get harder as you land them, and your drills follow your {{focus}}. Each week is a step towards {{destination}}.", { focus, destination }) },
    ],
  };
}
