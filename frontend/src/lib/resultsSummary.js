import { tx } from "@/i18n/tx";

// Goal: after a round the fighter knows in five seconds what went well and what to fix next,
//   and leaves on a high (visible progress, the reason to come back).
// Psychology: Miller's law and chunking (three short bullets, not a report); Hick's law (one
//   next step, not twelve options); serial position and the peak-end rule (open with the win,
//   close with the biggest real moment); selective attention (fixes follow the fighter's own goal).
// Design: one win, up to three fixes in plain verbs ranked by the fighter's goal, and one closing
//   moment chosen from real results only. Everything else is folded under "See all your numbers".
export const MAX_FIXES = 3;

const TIPS = {
  get "Jab"() { return tx("ui.results.tip.jab", "Snap the jab straight back to your chin"); },
  get "Cross"() { return tx("ui.results.tip.cross", "Turn your back foot on the cross"); },
  get "Left Hook"() { return tx("ui.results.tip.leftHook", "Keep the lead hook short and tight"); },
  get "Right Hook"() { return tx("ui.results.tip.rightHook", "Pivot your hips into the rear hook"); },
  get "Uppercut"() { return tx("ui.results.tip.uppercut", "Dip your knees before the uppercut"); },
  get "Combination Flow"() { return tx("ui.results.tip.combos", "Link punches: 1-2, then 1-2-3"); },
  get "Punch Balance"() { return tx("ui.results.tip.balance", "Use both hands, not just your favourite"); },
  get "Punch Accuracy"() { return tx("ui.results.tip.accuracy", "Pick a target before every punch"); },
  get "Guard Position"() { return tx("ui.results.tip.guard", "Hands back to your chin after every punch"); },
  get "Head Movement"() { return tx("ui.results.tip.head", "Move your head after you throw"); },
  get "Slip"() { return tx("ui.results.tip.slip", "Slip small: just off the centre line"); },
  get "Roll"() { return tx("ui.results.tip.roll", "Bend your knees to roll, not your back"); },
  get "Parry"() { return tx("ui.results.tip.parry", "Parry with a small hand flick"); },
  get "Body Movement"() { return tx("ui.results.tip.body", "Stay light: bounce, don't plant"); },
  get "Footwork"() { return tx("ui.results.tip.footwork", "Step, don't cross your feet"); },
  get "Ring Generalship"() { return tx("ui.results.tip.ring", "Circle away from the corner"); },
};

const ATTACK = ["Jab", "Cross", "Left Hook", "Right Hook", "Uppercut", "Combination Flow", "Punch Accuracy"];
const DEFENCE = ["Guard Position", "Head Movement", "Slip", "Roll", "Parry", "Body Movement"];
// The skills each sign-up goal cares about most, so the fixes follow what the fighter came for.
export const GOAL_SKILLS = {
  "Improve my defence": DEFENCE,
  "Sharpen my attack": ATTACK,
  "Get ready to spar": ["Guard Position", "Head Movement", "Footwork", "Jab"],
  "Compete in fights": ["Guard Position", "Combination Flow", "Footwork", "Ring Generalship"],
  "Get fitter": ["Combination Flow", "Footwork", "Body Movement"],
};

export const tipFor = (dimension) => TIPS[dimension] || null;

const firstSentence = (text) => {
  const t = String(text || "").trim();
  if (!t) return "";
  const m = t.match(/^.+?[.!?](\s|$)/);
  return (m ? m[0] : t).trim();
};

// Two lines that say the same thing ("hand back to your chin") count once.
const STOP = new Set(["your", "after", "every", "with", "from", "that", "this", "then", "just", "into", "before"]);
const words = (t) => new Set(String(t).toLowerCase().match(/[\p{L}]{4,}/gu)?.filter((w) => !STOP.has(w)) || []);
export function sameAdvice(a, b) {
  if (a === b) return true;
  const wa = words(a);
  let shared = 0;
  words(b).forEach((w) => { if (wa.has(w) || wa.has(w.replace(/s$/, "")) || wa.has(`${w}s`)) shared += 1; });
  return shared >= 2;
}

// Fixes measured on the phone (Live Coach), so a fix shows the moment the round ends,
// before the video score arrives. Only from real counts.
function liveFixes(live) {
  if (!live) return [];
  const out = [];
  if (typeof live.guard_pct === "number" && live.guard_pct < 85) out.push({ skill: "Guard Position", text: TIPS["Guard Position"] });
  if (typeof live.head_moves === "number" && live.punches > 30 && live.head_moves < 8) out.push({ skill: "Head Movement", text: TIPS["Head Movement"] });
  if (typeof live.best_combo === "number" && live.punches > 20 && live.best_combo < 3) out.push({ skill: "Combination Flow", text: TIPS["Combination Flow"] });
  return out;
}

export function fixNext({ dimensions = [], coachFix = "", goal = "", focusAreas = [], live = null } = {}) {
  const care = new Set([...(GOAL_SKILLS[goal] || []), ...(focusAreas || [])]);
  const scored = dimensions.filter((d) => typeof d?.score === "number" && d.score < 8);
  scored.sort((a, b) => (care.has(b.dimension_name) - care.has(a.dimension_name)) || a.score - b.score);
  const fixes = [];
  const seen = new Set();
  const add = (skill, text) => {
    if (!text || fixes.length >= MAX_FIXES || (skill && seen.has(skill)) || fixes.some((f) => sameAdvice(f.text, text))) return;
    if (skill) seen.add(skill);
    fixes.push({ skill, text });
  };
  const coach = firstSentence(coachFix);
  if (coach) add(null, coach);
  scored.forEach((d) => add(d.dimension_name, TIPS[d.dimension_name]));
  liveFixes(live).forEach((f) => add(f.skill, f.text));
  return fixes;
}

export function todaysWin({ coachWin = "", dimensions = [], live = null, scoreDiff = null } = {}) {
  const coach = firstSentence(coachWin);
  if (coach) return coach;
  const best = dimensions.filter((d) => typeof d?.score === "number").sort((a, b) => b.score - a.score)[0];
  if (best && best.score >= 6) return tx("ui.results.win.best", "Best skill today: {{skill}}, {{score}}/10", { skill: best.dimension_name, score: best.score });
  if (scoreDiff > 0) return tx("ui.results.win.up", "Up {{points}} on last time", { points: scoreDiff.toFixed(1) });
  if (live?.guard_pct >= 80) return tx("ui.results.win.guard", "Guard up {{pct}}% of the round", { pct: live.guard_pct });
  return tx("ui.results.win.done", "Round done. That's the hardest part.");
}

const WORKOUT_LABELS = {
  get bag() { return tx("ui.results.kind.bag", "bag work"); },
  get shadowboxing() { return tx("ui.results.kind.shadowboxing", "shadowboxing"); },
  get pads() { return tx("ui.results.kind.pads", "pad work"); },
  get sparring() { return tx("ui.results.kind.sparring", "sparring"); },
  get circuit() { return tx("ui.results.kind.circuit", "circuits"); },
  get hiit() { return tx("ui.results.kind.hiit", "HIIT"); },
  get skipping() { return tx("ui.results.kind.skipping", "skipping"); },
  get strength() { return tx("ui.results.kind.strength", "strength"); },
};

export function bestName({ key }) {
  const [what, kind] = String(key).split(/_(.+)/);
  const label = kind && WORKOUT_LABELS[kind];
  if (what === "rounds") return label ? tx("ui.results.best.roundsOf", "Most rounds of {{kind}}", { kind: label }) : tx("ui.results.best.rounds", "Most rounds in a session");
  return label ? tx("ui.results.best.minutesOf", "Longest {{kind}} session (min)", { kind: label }) : tx("ui.results.best.minutes", "Longest session (min)");
}

// The last thing on the page: the biggest real moment of the session, never invented.
export function peakMoment({ rewards = {}, newBelts = [], scoreDiff = null, streak = 0, live = null } = {}) {
  if (rewards?.boss?.beaten) return { kind: "boss", title: tx("ui.results.peak.boss", "Boss beaten!"), line: tx("ui.results.peak.bossLine", "You took the round off the boss.") };
  const unlocked = rewards?.unlocked_features?.[0];
  if (unlocked) return { kind: "unlock", title: tx("ui.results.peak.unlock", "Unlocked: {{name}}", { name: unlocked.name }), line: unlocked.line || "" };
  if (newBelts?.length) return { kind: "belt", title: tx("ui.results.peak.belt", "New belt earned!"), line: tx("ui.results.peak.beltLine", "It's on your profile now.") };
  // Identity-based habits: a new trait, earned from this session's evidence, is a real peak.
  if (rewards?.identity?.count === 1) return { kind: "identity", title: tx("ui.results.peak.identity", "You're {{name}}", { name: rewards.identity.name }), line: rewards.identity.statement || rewards.identity.evidence || "" };
  if (rewards?.status?.leveled_up) return { kind: "level", title: tx("ui.results.peak.level", "Level {{level}}!", { level: rewards.status.level }), line: tx("ui.results.peak.levelLine", "Your status went up, and it never goes down.") };
  // Records are for training effort only (most rounds, longest session), never technique scores.
  const best = (rewards?.training_bests || [])[0];
  if (best) return { kind: "pb", title: tx("ui.results.peak.pb", "New personal best!"), line: tx("ui.results.peak.pbLine", "{{name}}: {{value}} (was {{prev}})", { name: bestName(best), value: best.value, prev: best.prev }) };
  if (rewards?.callouts_beaten?.length) return { kind: "callout", title: tx("ui.results.peak.callout", "Callout beaten!"), line: tx("ui.results.peak.calloutLine", "Go tell them.") };
  if (scoreDiff > 0) return { kind: "up", title: tx("ui.results.peak.up", "+{{points}} since last time", { points: scoreDiff.toFixed(1) }), line: tx("ui.results.peak.upLine", "You're getting better. The numbers say so.") };
  if (streak >= 2) return { kind: "streak", title: tx("ui.results.peak.streak", "{{count}}-day streak", { count: streak }), line: tx("ui.results.peak.streakLine", "Keep it alive tomorrow.") };
  return { kind: "done", title: tx("ui.results.peak.done", "Session done"), line: tx("ui.results.peak.doneLine", "Showing up is the win. See you next round.") };
}
