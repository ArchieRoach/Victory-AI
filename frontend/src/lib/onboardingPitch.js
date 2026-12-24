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
  "Compete in fights": "build your fight record",
  "Build my name": "build your name",
  "Just for fun": "enjoy your boxing more",
};

// Sell the destination, not the flight: each goal as the fighter they're becoming. These are
// aspirations they chose, never results we promise (CLAUDE.md onboarding rule). The same words
// run through the question, their plan and the paywall, so the promise never changes (funnel congruency).
const DESTINATION = {
  "Get fitter": "fitter and stronger, with the engine to go every round",
  "Get better overall": "a sharper, smarter boxer",
  "Improve my defence": "the fighter who’s hard to hit",
  "Sharpen my attack": "a fighter with fast, clean combinations",
  "Get ready to spar": "a fighter who walks into sparring ready",
  "Compete in fights": "a fighter building a winning record, amateur or pro",
  "Build my name": "a fighter with a following, from your gym to your fans",
  "Just for fun": "someone who boxes with their gym for fun, in their spare time",
};

// Law of Prägnanz: the choice itself is a few words; the full destination comes back later, in their
// plan and on the paywall, once they've picked it.
const SHORT = {
  "Compete in fights": "Win fights",
  "Get better overall": "Box smarter",
  "Improve my defence": "Be hard to hit",
  "Sharpen my attack": "Throw faster combos",
  "Get ready to spar": "Spar with confidence",
  "Get fitter": "Get fitter and stronger",
  "Build my name": "Build a following",
  "Just for fun": "Box for fun",
};
const SHORT_KEY = {
  "Compete in fights": "win", "Get better overall": "smarter", "Improve my defence": "hardToHit", "Sharpen my attack": "combos",
  "Get ready to spar": "spar", "Get fitter": "fitter", "Build my name": "following", "Just for fun": "fun",
};
export function destinationShort(goal) {
  const g = normaliseGoal(goal);
  return SHORT[g] ? tx(`lib.pitch.short.${SHORT_KEY[g]}`, SHORT[g]) : destinationLabel(goal);
}

// Who on the team leads each goal, so the question already points at the three people they meet at
// the end (the team is what gets them there).
export const GOAL_LEAD = {
  "Compete in fights": "fight_promoter",
  "Get better overall": "fight",
  "Improve my defence": "fight",
  "Sharpen my attack": "fight",
  "Get ready to spar": "fight_sc",
  "Get fitter": "sc",
  "Build my name": "promoter",
  "Just for fun": "all",
};
export function leadLine(goal) {
  switch (GOAL_LEAD[normaliseGoal(goal)]) {
    case "fight_promoter": return tx("lib.pitch.lead.fight_promoter", "Your Fight Coach and Promoter lead this");
    case "fight_sc": return tx("lib.pitch.lead.fight_sc", "Your Fight Coach and S&C Coach lead this");
    case "sc": return tx("lib.pitch.lead.sc", "Your S&C Coach leads this");
    case "promoter": return tx("lib.pitch.lead.promoter", "Your Promoter leads this");
    case "all": return tx("lib.pitch.lead.all", "All three of your team");
    default: return tx("lib.pitch.lead.fight", "Your Fight Coach leads this");
  }
}

const HELD_BACK = {
  no_feedback: "nobody telling you what you're doing wrong",
  bad_habits: "the same bad habits coming back",
  defense_weak: "a defence that lets too much through",
  no_power: "punches without the power you want",
  footwork: "footwork that gets sloppy",
  gas_out: "gassing out before the last round",
  no_time: "fitting training around everything else",
  no_partner: "having no one to train or spar with",
  unseen: "nobody seeing the work you put in",
  no_promoter: "not getting noticed by real promoters",
};

const FOCUS = {
  no_feedback: "technique",
  bad_habits: "habits",
  defense_weak: "defence",
  no_power: "power",
  footwork: "footwork",
  gas_out: "fitness",
  no_time: "short sessions",
  no_partner: "sparring work",
  unseen: "best rounds",
  no_promoter: "getting noticed",
};

// SPIN implication: what the challenge has led to, in their words.
const LED_TO = {
  stuck: "stuck at the same level",
  stopped: "out of motivation",
  caught: "getting caught too much in sparring",
  no_progress: "training hard without seeing progress",
  no_pro: "unable to turn professional",
  nervous: "dreading sparring",
  fade: "losing the later rounds",
  walk_through: "watching people walk through your shots",
  trapped: "getting trapped on the ropes",
  off_balance: "off balance when you punch",
  same_mistakes: "making the same mistakes over and over",
  no_fights: "struggling to get fights",
};

// SPIN implication, tied to the challenge they just named: two answers that follow from it, then
// the three everyone can feel. Every answer has its own line in the plan (FIX), so no one picks
// something we then ignore.
const LED_TO_FOR = {
  defense_weak: ["caught", "nervous"],
  gas_out: ["fade", "caught"],
  no_power: ["walk_through", "caught"],
  footwork: ["trapped", "off_balance"],
  no_feedback: ["same_mistakes", "caught"],
  no_promoter: ["no_pro", "no_fights"],
};
const LED_TO_ALWAYS = ["stuck", "no_progress", "stopped"];
export function ledToChoices(frustration) {
  return [...(LED_TO_FOR[frustration] || ["caught", "no_pro"]), ...LED_TO_ALWAYS];
}

// What the plan does about what it led to. Honest: what the app actually does, never a result.
const FIX = {
  stuck: "Your rounds step up as you improve, so your level keeps moving.",
  no_progress: "You get a score after every round, so you can see your progress.",
  stopped: "Short rounds and a weekly target you pick make it easy to keep showing up.",
  caught: "Your coach watches your guard and head movement and shows you what let shots in.",
  nervous: "Defence rounds at your own pace, so you walk into sparring ready.",
  fade: "Your S&C Coach builds your gas tank for the later rounds.",
  walk_through: "Power drills, and your coach checks the stance and turn behind every shot.",
  trapped: "Footwork and angle drills that teach you to get off the ropes.",
  off_balance: "Your coach checks your stance after each round, so you punch from a solid base.",
  same_mistakes: "After every round you’re told the one thing to fix next.",
  no_pro: "Your Promoter builds your Fighter Card, with your record and best rounds to show promoters.",
  no_fights: "Your Promoter builds your Fighter Card, with your record and best rounds to show matchmakers.",
};
export const fixOf = (id) => say("fix", FIX, id);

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
    ? tx("lib.pitch.reflect5Full", "You want to become {{destination}}. But {{held}} has left you {{ledTo}}. Right?", { destination, held, ledTo })
    : held
      ? tx("lib.pitch.reflect5Held", "You want to become {{destination}}, but {{held}} keeps getting in the way. Right?", { destination, held })
      : tx("lib.pitch.reflect5Become", "You want to become {{destination}}. Right?", { destination });
  const notYourFault = answers.biggest_frustration === "no_feedback" || !held
    ? tx("lib.pitch.notYourFault5a", "That’s not on you. Nobody’s been watching your technique.")
    : tx("lib.pitch.notYourFault5b", "That’s not on you. Nobody’s been pointing it out.");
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
      { when: tx("lib.pitch.everyRound", "Every round"), what: fixOf(answers.what_it_led_to) || tx("lib.pitch.step2Become", "You see what got better and the one thing to work on next.") },
      { when: tx("lib.pitch.weekByWeek", "Week by week"), what: tx("lib.pitch.step3Become", "Combos get harder as you land them, and your drills follow your {{focus}}. Each week is a step towards {{destination}}.", { focus, destination }) },
    ],
  };
}

// The three coaches, each tied to what they said: the role that answers their goal or challenge
// comes first in their words, so meeting the team feels like meeting the people who fix it.
export function teamLines(answers = {}, focusAreas = []) {
  const goal = normaliseGoal(answers.primary_goal);
  const pain = answers.biggest_frustration;
  const sc = pain === "gas_out" ? tx("lib.pitch.team.scGas", "Builds your gas tank, so you can go more rounds.")
    : pain === "no_time" ? tx("lib.pitch.team.scTime", "Fits short, hard sessions around your week.")
    : goal === "Get fitter" ? tx("lib.pitch.team.scFitter", "Makes you fitter and stronger, built for boxing.")
    : (focusAreas || []).includes("Strength & Conditioning") ? tx("lib.pitch.team.scFocus", "Your strength and conditioning, planned around your boxing.")
    : tx("ui.onboardingFlow.scLine", "Gets you fitter, faster and stronger.");
  const promoter = pain === "no_promoter" ? tx("lib.pitch.team.promoterPro", "Builds your Fighter Card, so you’ve got something real to show promoters.")
    : goal === "Compete in fights" ? tx("lib.pitch.team.promoterRecord", "Tracks your record and gets your fights seen.")
    : goal === "Build my name" || pain === "unseen" ? tx("lib.pitch.team.promoterName", "Gets the work you put in seen, by your gym and your fans.")
    : goal === "Just for fun" || pain === "no_partner" ? tx("lib.pitch.team.promoterSquad", "Shares your best rounds with your squad and gym.")
    : tx("ui.onboardingFlow.promoterLine", "Helps you build your name.");
  return { sc, promoter };
}
