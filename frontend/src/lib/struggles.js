import { tx } from "@/i18n/tx";

// Goal: every round works on what the fighter says they're struggling with (visible progress).
// Psychology: recognition beats recall: three likely answers are easier than a blank box, and a fix
//   they asked for is one they believe in.
// Design: the same ids as backend/struggles.py. Each struggle has its own combos, written the way the
//   level lists in lib/comboCaller.js are (jab first, hands alternate, a move to finish). "ch" is a
//   check hook (pivot off the line while throwing the lead hook).
export const STRUGGLES = {
  angles: { label: "Pivoting and switching angles after a combo",
    combos: ["1-2-3-ch-2", "1-2-pivot-2-3-3b", "1-2-3-pivot", "1-1-2-angle", "1-2-3b-3-pivot", "in-1-2-ch-2-back"] },
  guard: { label: "Dropping my hands after I punch",
    combos: ["1-2-slip", "1-2-roll", "1-2-pull-2", "1-1-2-back", "1-2-3-roll", "1-2-3-bob-3"] },
  hit_back: { label: "Getting hit back after my combos",
    combos: ["1-2-slip-2", "1-2-3-roll-3", "1-2-back", "1-2-angle", "1-2-pull-2-3", "1-2-3-pivot"] },
  head_movement: { label: "Not moving my head",
    combos: ["1-2-slip-2", "1-2-3-bob-3", "1-2-roll-2", "1-2-pull-2", "1-slip-2-roll", "1-2-slip-3-2"] },
  footwork: { label: "Getting stuck in front of my opponent",
    combos: ["in-1-2-back", "in-1-1-2-angle", "1-2-angle", "in-1-2-3-pivot", "1-2-3-ch-2-back", "in-1b-2-angle"] },
  power: { label: "Punches without much power",
    combos: ["1-2-back", "1-2-3-pivot", "1-2-3-2-back", "1b-2-3-roll", "1-2-3b-3-back", "in-1-2-5-2-angle"] },
  body: { label: "Forgetting to go to the body",
    combos: ["1b-2-3-roll", "1-2-3b-3-back", "1-2b-3-pivot", "in-1b-2-3b-3-angle", "1-1b-2-slip"] },
  flow: { label: "Combos feel slow or clumsy",
    combos: ["1-2-3-2-back", "1-1-2-3-pivot", "1-2-3-roll-2", "1-2-5-2-slip", "1-2-3b-3-2-back"] },
  jab: { label: "Not using my jab enough",
    combos: ["1-1-2-back", "1-1b-2-angle", "1-1-1-2-slip", "in-1-1-2-roll", "1-1b-1-2-back"] },
  counter: { label: "Freezing instead of countering",
    combos: ["1-2-slip-2-3", "1-2-roll-2-3", "1-2-pull-2-3-back", "1-slip-2-3-2", "1-2-bob-3-2"] },
  gas: { label: "Gassing out before the round ends",
    combos: ["1-2-back", "1-1-2-angle", "1-2-3-pivot", "1-2-slip-2", "in-1-2-back"], gapScale: 0.85 },
};

export const STRUGGLE_IDS = Object.keys(STRUGGLES);
export const isStruggle = (id) => Object.prototype.hasOwnProperty.call(STRUGGLES, id);
export const struggleLabel = (id) => (isStruggle(id) ? tx(`lib.struggles.${id}`, STRUGGLES[id].label) : "");
export const struggleCombos = (id) => (isStruggle(id) ? STRUGGLES[id].combos : null);
export const struggleGap = (id) => (isStruggle(id) && STRUGGLES[id].gapScale) || 1;

// Before the server answers (or offline): the same order the backend uses for a new fighter.
const FROM_FRUSTRATION = {
  defense_weak: ["guard", "hit_back", "head_movement"],
  no_power: ["power", "body", "flow"],
  footwork: ["angles", "footwork", "hit_back"],
  bad_habits: ["guard", "flow", "jab"],
  no_feedback: ["flow", "guard", "angles"],
  gas_out: ["gas", "flow", "footwork"],
  no_time: ["flow", "gas", "guard"],
  no_partner: ["counter", "hit_back", "head_movement"],
  unseen: ["flow", "power", "angles"],
  no_promoter: ["flow", "power", "angles"],
};
const COMMON = ["guard", "angles", "flow", "head_movement", "power"];

export function localOptions(answers = {}) {
  const out = [];
  for (const id of [...(FROM_FRUSTRATION[answers.biggest_frustration] || []), ...COMMON]) {
    if (isStruggle(id) && !out.includes(id)) out.push(id);
  }
  return out.slice(0, 3);
}

// Honest progress, from backend struggles.progress(): only real counts, never a made-up trend.
export function progressLine(p) {
  if (!p || !p.sessions) return null;
  if (p.first_rate != null && p.last_rate != null && p.sessions >= 2) {
    return p.last_rate > p.first_rate
      ? tx("lib.struggles.progressUp", "Calls landed on this: {{first}}% in your first session, {{last}}% in your latest.", { first: p.first_rate, last: p.last_rate })
      : tx("lib.struggles.progressSame", "Calls landed on this: {{first}}% in your first session, {{last}}% in your latest. Keep at it.", { first: p.first_rate, last: p.last_rate });
  }
  return p.sessions === 1
    ? tx("lib.struggles.progressFirst", "First session working on this. Film your next one and your coach can show you it improving.")
    : tx("lib.struggles.progressCount", "{{sessions}} sessions and {{rounds}} rounds on this so far.", { sessions: p.sessions, rounds: p.rounds });
}
