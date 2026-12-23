import { getPalette } from "@/theme/theme";
import { tx } from "@/i18n/tx";

// Goal: how-to videos read at a glance and look like a brand on socials (permission to show off a
//   clip that looks pro), so one upload does both jobs.
// Psychology: dual coding: a picture of the move plus its name sticks better than either alone;
//   labels appear as each move lands (progressive disclosure), so the eye follows the combo in time.
// Design: a strip of move pictograms across the top that light up in time with the video, or a body
//   map with the worked muscles plus big sets × reps for exercises. One canvas drawing is used both
//   live over the in-app player and burned into an exported video, so they always match.
// Always drawn over video, so always the dark palette.
const C = getPalette("dark");

export const MOVES = {
  guard: { label: () => tx("ui.creative.guard", "GUARD"), en: "GUARD" },
  jab: { label: () => tx("ui.creative.jab", "JAB"), en: "JAB" },
  cross: { label: () => tx("ui.creative.cross", "CROSS"), en: "CROSS" },
  hook: { label: () => tx("ui.creative.hook", "HOOK"), en: "HOOK" },
  rhook: { label: () => tx("ui.creative.rhook", "R.HOOK"), en: "R.HOOK" },
  upper: { label: () => tx("ui.creative.upper", "UPPER"), en: "UPPER" },
  rupper: { label: () => tx("ui.creative.rupper", "R.UPPER"), en: "R.UPPER" },
  bjab: { label: () => tx("ui.creative.bjab", "B.JAB"), en: "B.JAB" },
  bcross: { label: () => tx("ui.creative.bcross", "B.CROSS"), en: "B.CROSS" },
  bhook: { label: () => tx("ui.creative.bhook", "B.HOOK"), en: "B.HOOK" },
  brhook: { label: () => tx("ui.creative.brhook", "B.R.HOOK"), en: "B.R.HOOK" },
  check: { label: () => tx("ui.creative.check", "CHECK"), en: "CHECK" },
  slip: { label: () => tx("ui.creative.slip", "SLIP"), en: "SLIP" },
  roll: { label: () => tx("ui.creative.roll", "ROLL"), en: "ROLL" },
  bob: { label: () => tx("ui.creative.bob", "BOB"), en: "BOB" },
  pull: { label: () => tx("ui.creative.pull", "PULL"), en: "PULL" },
  in: { label: () => tx("ui.creative.in", "STEP IN"), en: "STEP IN" },
  back: { label: () => tx("ui.creative.back", "STEP BACK"), en: "STEP BACK" },
  pivot: { label: () => tx("ui.creative.pivot", "PIVOT"), en: "PIVOT" },
  angle: { label: () => tx("ui.creative.angle", "STEP OUT"), en: "STEP OUT" },
};
export const MOVE_KEYS = Object.keys(MOVES);

// Same notation as the combo caller: 1 jab, 2 cross, 3 hook, 4 rear hook, 5/6 uppercuts, "b" = body.
const TOKEN = {
  1: "jab", 2: "cross", 3: "hook", 4: "rhook", 5: "upper", 6: "rupper",
  "1b": "bjab", "2b": "bcross", "3b": "bhook", "4b": "brhook", "5b": "upper", "6b": "rupper",
  ch: "check", slip: "slip", roll: "roll", bob: "bob", pull: "pull", in: "in", back: "back", pivot: "pivot", angle: "angle",
  guard: "guard", g: "guard",
};

export const MAX_MOVES = 16;

export function comboToMoves(notation) {
  return String(notation || "").toLowerCase().split(/[\s,\-–]+/).map((x) => TOKEN[x]).filter(Boolean).slice(0, MAX_MOVES);
}

// A clip can repeat the combo (rep = moves per rep, marked again on every rep). The strip shows one
// rep and starts over each time, the way a coach counts a drill.
export function comboView(creative, t) {
  const moves = creative?.moves || [];
  const rep = creative?.rep > 0 && creative.rep < moves.length ? creative.rep : moves.length;
  const act = activeIndex(moves, t);
  if (act < 0) return { moves: moves.slice(0, rep), act: -1 };
  const start = act - (act % rep);
  return { moves: moves.slice(start, start + rep), act: act % rep };
}

export function activeIndex(moves, t) {
  let i = -1;
  (moves || []).forEach((m, j) => { if (typeof m.t === "number" && m.t <= t) i = j; });
  return i;
}

// ---- Move pictograms -------------------------------------------------------------------------
// A side-on fighter facing right in a 100×120 box. Joints are points; a move moves some of them.
const BASE = {
  hip: [50, 72], sh: [53, 43], head: [57, 30],
  lead: { el: [63, 56], gl: [68, 37] }, rear: { el: [55, 58], gl: [60, 36] },
  lk: [60, 92], rk: [42, 93], lf: [66, 112], rf: [34, 112],
  punch: null, arrow: null,
};
const POSES = {
  guard: {},
  jab: { lead: { el: [72, 41], gl: [88, 39] }, punch: "lead", arrow: "M70 26 L94 26" },
  cross: { sh: [57, 43], head: [61, 30], lead: { el: [62, 52], gl: [66, 34] }, rear: { el: [70, 42], gl: [88, 39] }, rf: [37, 111], punch: "rear", arrow: "M70 26 L94 26" },
  hook: { sh: [54, 44], lead: { el: [70, 37], gl: [78, 42] }, punch: "lead", arrow: "M62 20 Q88 16 86 38" },
  rhook: { sh: [57, 43], head: [61, 30], lead: { el: [62, 52], gl: [66, 34] }, rear: { el: [72, 36], gl: [82, 42] }, rf: [37, 111], punch: "rear", arrow: "M62 20 Q90 16 88 38" },
  upper: { hip: [50, 76], lk: [60, 95], rk: [41, 96], lead: { el: [62, 64], gl: [72, 44] }, punch: "lead", arrow: "M80 70 Q84 56 80 36" },
  rupper: { hip: [50, 76], lk: [60, 95], rk: [41, 96], sh: [56, 45], head: [60, 32], rear: { el: [62, 64], gl: [74, 46] }, rf: [37, 111], punch: "rear", arrow: "M82 72 Q86 58 82 38" },
  check: { lead: { el: [70, 37], gl: [78, 42] }, punch: "lead", rf: [44, 108], arrow: "M62 20 Q88 16 86 38", ground: "M28 118 Q46 104 58 116" },
  slip: { sh: [60, 46], head: [66, 35], lead: { el: [68, 58], gl: [74, 41] }, rear: { el: [62, 60], gl: [67, 40] }, arrow: "M58 20 L72 34" },
  roll: { hip: [49, 82], lk: [61, 98], rk: [39, 99], sh: [56, 56], head: [62, 45], lead: { el: [66, 68], gl: [70, 50] }, rear: { el: [58, 70], gl: [64, 49] }, arrow: "M80 28 Q64 72 44 30" },
  bob: { hip: [49, 82], lk: [61, 98], rk: [39, 99], sh: [56, 56], head: [62, 45], lead: { el: [66, 68], gl: [70, 50] }, rear: { el: [58, 70], gl: [64, 49] }, arrow: "M80 28 Q64 72 44 30" },
  pull: { sh: [46, 44], head: [42, 32], lead: { el: [56, 56], gl: [60, 38] }, rear: { el: [48, 58], gl: [52, 37] }, arrow: "M62 22 L36 22" },
  in: { hip: [56, 72], sh: [59, 43], head: [63, 30], lead: { el: [69, 56], gl: [74, 37] }, rear: { el: [61, 58], gl: [66, 36] }, lk: [68, 92], rk: [48, 93], lf: [76, 112], rf: [40, 112], ground: "M24 119 L84 119" },
  back: { hip: [44, 72], sh: [47, 43], head: [51, 30], lead: { el: [57, 56], gl: [62, 37] }, rear: { el: [49, 58], gl: [54, 36] }, lk: [54, 92], rk: [36, 93], lf: [60, 112], rf: [28, 112], ground: "M84 119 L22 119" },
  pivot: { rf: [44, 106], rk: [46, 90], ground: "M28 118 Q46 102 60 116" },
  angle: { hip: [54, 70], lk: [64, 91], rk: [46, 92], lf: [72, 110], rf: [40, 113], ground: "M30 119 L78 108" },
};
const BODY_OF = { bjab: "jab", bcross: "cross", bhook: "hook", brhook: "rhook" };

export function pose(key) {
  const body = BODY_OF[key];
  const p = { ...BASE, ...(POSES[body || key] || {}) };
  p.lead = { ...BASE.lead, ...(POSES[body || key]?.lead || {}) };
  p.rear = { ...BASE.rear, ...(POSES[body || key]?.rear || {}) };
  if (body) {
    const dy = ([x, y], d = 10) => [x, y + d];
    p.hip = dy(p.hip, 6); p.lk = dy(p.lk, 3); p.rk = dy(p.rk, 3);
    p.sh = dy(p.sh); p.head = dy(p.head);
    p.lead = { el: dy(p.lead.el), gl: dy(p.lead.gl, p.punch === "lead" ? 24 : 10) };
    p.rear = { el: dy(p.rear.el), gl: dy(p.rear.gl, p.punch === "rear" ? 24 : 10) };
    p.arrow = p.arrow && p.arrow.replace(/(\d+) (\d+)/g, (_, x, y) => `${x} ${Number(y) + 26}`);
  }
  return p;
}

const pt = ([x, y]) => `${x} ${y}`;
const limb = (a, b, c, color, w) =>
  `<path d="M${pt(a)} L${pt(b)} L${pt(c)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

// state: "past" (done), "active" (happening now) or "next" (still to come).
export function poseSvg(key, state = "past") {
  const p = pose(key);
  const ink = state === "next" ? C.muted : C.text;
  const back = state === "next" ? C.border : C.muted;
  const hot = state === "active" ? C.lime : ink;
  const neck = [(p.sh[0] + p.head[0]) / 2, (p.sh[1] + p.head[1]) / 2 + 2];
  const glove = (g, on) => `<circle cx="${g[0]}" cy="${g[1]}" r="6.5" fill="${on ? hot : ink}"/>`;
  const arrow = (d) => `<path d="${d}" fill="none" stroke="${state === "next" ? C.border : C.lime}" stroke-width="3.5" stroke-linecap="round" marker-end="url(#h)"/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 124" width="100" height="124">`,
    `<defs><marker id="h" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${state === "next" ? C.border : C.lime}"/></marker></defs>`,
    limb(p.hip, p.rk, p.rf, back, 7),
    limb(p.sh, p.rear.el, p.rear.gl, back, 6.5),
    `<circle cx="${p.rear.gl[0]}" cy="${p.rear.gl[1]}" r="6.5" fill="${p.punch === "rear" ? hot : back}"/>`,
    limb(p.hip, p.lk, p.lf, ink, 7.5),
    `<path d="M${pt(p.hip)} L${pt(p.sh)}" stroke="${ink}" stroke-width="11" stroke-linecap="round"/>`,
    `<path d="M${pt(p.sh)} L${pt(neck)}" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`,
    `<circle cx="${p.head[0]}" cy="${p.head[1]}" r="7.5" fill="${ink}"/>`,
    limb(p.sh, p.lead.el, p.lead.gl, p.punch === "lead" ? hot : ink, 6.5),
    glove(p.lead.gl, p.punch === "lead"),
    p.arrow ? arrow(p.arrow) : "",
    p.ground ? arrow(p.ground) : "",
    `</svg>`,
  ].join("");
}

// ---- Body map ---------------------------------------------------------------------------------
export const MUSCLES = {
  neck: () => tx("ui.creative.mNeck", "Neck"),
  shoulders: () => tx("ui.creative.mShoulders", "Shoulders"),
  chest: () => tx("ui.creative.mChest", "Chest"),
  biceps: () => tx("ui.creative.mBiceps", "Biceps"),
  triceps: () => tx("ui.creative.mTriceps", "Triceps"),
  forearms: () => tx("ui.creative.mForearms", "Forearms"),
  wrists: () => tx("ui.creative.mWrists", "Wrists & hands"),
  abs: () => tx("ui.creative.mAbs", "Abs"),
  obliques: () => tx("ui.creative.mObliques", "Obliques"),
  upper_back: () => tx("ui.creative.mUpperBack", "Upper back"),
  lower_back: () => tx("ui.creative.mLowerBack", "Lower back"),
  glutes: () => tx("ui.creative.mGlutes", "Glutes"),
  quads: () => tx("ui.creative.mQuads", "Quads"),
  hamstrings: () => tx("ui.creative.mHamstrings", "Hamstrings"),
  calves: () => tx("ui.creative.mCalves", "Calves"),
};
export const MUSCLE_KEYS = Object.keys(MUSCLES);
export const MAX_MUSCLES = 6;
export const MAX_LEVELS = 6;

// Hard exercises come as a ladder (e.g. neck bridges: wall, knees, full). One clip shows every
// level in turn; each level starts at its own time. Older creatives had one sets × reps: one level.
export function levelsOf(c) {
  if (c?.levels?.length) return c.levels;
  return [{ name: "", sets: c?.sets ?? 3, reps: c?.reps ?? "10", t: 0 }];
}

export function levelIndex(levels, t) {
  let i = 0;
  levels.forEach((l, j) => { if (j > 0 && typeof l.t === "number" && l.t <= t) i = j; });
  return i;
}

const e = (cx, cy, rx, ry, r = 0) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${r ? ` transform="rotate(${r} ${cx} ${cy})"` : ""}/>`;
const pair = (f, cx, dx, ...rest) => f(cx - dx, ...rest) + f(cx + dx, ...rest);
const mirror = (cx, dx, cy, rx, ry, r = 0) => e(cx - dx, cy, rx, ry, r) + e(cx + dx, cy, rx, ry, -r);

// Front figure centred at x=50, back figure at x=150, in a 200×190 box.
const SHAPES = {
  neck: [`<rect x="45" y="27" width="10" height="9" rx="3"/>`, `<rect x="145" y="27" width="10" height="9" rx="3"/>`],
  shoulders: [mirror(50, 17, 42, 7.5, 6.5), mirror(150, 17, 42, 7.5, 6.5)],
  chest: [mirror(50, 7.5, 49, 8, 6.5)],
  biceps: [mirror(50, 21, 59, 4.6, 9, 8)],
  triceps: [mirror(150, 21, 59, 4.6, 9, 8)],
  forearms: [mirror(50, 25, 81, 4, 11, 10), mirror(150, 25, 81, 4, 11, 10)],
  wrists: [pair((x) => `<circle cx="${x}" cy="96" r="4.6"/>`, 50, 28), pair((x) => `<circle cx="${x}" cy="96" r="4.6"/>`, 150, 28)],
  abs: [`<rect x="43.5" y="57" width="13" height="27" rx="4"/>`],
  obliques: [mirror(50, 11, 70, 3.4, 10)],
  upper_back: [`<path d="M136 36 L164 36 L160 66 L140 66 Z"/>`],
  lower_back: [`<rect x="141" y="67" width="18" height="16" rx="4"/>`],
  glutes: [mirror(150, 7, 93, 7.5, 7.5)],
  quads: [mirror(50, 7, 117, 6.5, 18)],
  hamstrings: [mirror(150, 7, 118, 6.5, 16)],
  calves: [mirror(150, 7, 152, 5, 12)],
};
// The parts that are never "worked": the rest of the outline.
const FRAME = [
  `<circle cx="50" cy="16" r="9"/>`, `<circle cx="150" cy="16" r="9"/>`,
  `<path d="M38 86 L62 86 L60 98 L40 98 Z"/>`,
  mirror(50, 7, 151, 4.5, 14), mirror(50, 7, 172, 5, 3), mirror(150, 7, 172, 5, 3),
];

// light: drawn on the white card, so the unworked parts are dark grey instead of pale.
export function bodySvg(muscles = [], light = false) {
  const on = new Set(muscles);
  const dim = light ? `fill="${L.text}" fill-opacity="0.14"` : `fill="${C.text}" fill-opacity="0.16"`;
  const parts = Object.entries(SHAPES).map(([k, s]) => `<g ${on.has(k) ? `fill="${C.lime}"` : dim}>${s.join("")}</g>`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 182" width="200" height="182">`,
    `<g ${dim}>${FRAME.join("")}</g>`,
    ...parts,
    `</svg>`,
  ].join("");
}

// ---- Position pictures for exercise levels -----------------------------------------------------
// Hard bodyweight work changes by where the load sits (knuckles vs fingertips, hands down vs no
// hands). A small picture of that one position says it faster than a sentence.
const L = getPalette("light");
export const POSITIONS = {
  palm: () => tx("ui.creative.pPalm", "Flat hands"),
  knuckle: () => tx("ui.creative.pKnuckle", "Knuckles"),
  fingertip: () => tx("ui.creative.pFingertip", "Fingertips"),
  back_wrist: () => tx("ui.creative.pBackWrist", "Back of wrists"),
  neck_curl: () => tx("ui.creative.pNeckCurl", "Lying neck curl"),
  front_bridge_hands: () => tx("ui.creative.pFrontHands", "Front bridge, hands down"),
  front_bridge: () => tx("ui.creative.pFront", "Front bridge, no hands"),
  back_bridge: () => tx("ui.creative.pBack", "Back bridge"),
};
export const POSITION_KEYS = Object.keys(POSITIONS);

const line = (d, w = 7, color = L.text) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const hot = (d, w = 9) => line(d, w, C.lime) + line(d, 2, L.text);
const floor = `<path d="M8 108 L192 108" stroke="${L.muted}" stroke-width="3" stroke-linecap="round"/>`;
const dot = (x, y, r = 9, fill = L.text) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const skin = `fill="${L["card-highlight"]}" stroke="${L.text}" stroke-width="4" stroke-linejoin="round"`;
const arm = `<rect x="80" y="-6" width="40" height="44" rx="6" ${skin}/>`;
const HAND = {
  // Front views of one hand on the floor; the part taking the weight is yellow.
  palm: [floor, arm, `<path d="M72 36 L128 36 L150 100 Q100 110 50 100 Z" ${skin}/>`,
    `<path d="M56 100 Q100 108 144 100 L138 84 Q100 90 62 84 Z" fill="${C.lime}" stroke="${L.text}" stroke-width="3"/>`],
  knuckle: [floor, arm, `<rect x="66" y="34" width="68" height="70" rx="14" ${skin}/>`,
    line("M70 56 L130 56", 3), line("M70 74 L130 74", 3), `<path d="M72 46 Q92 40 104 62" fill="none" stroke="${L.text}" stroke-width="4" stroke-linecap="round"/>`,
    `<rect x="68" y="90" width="64" height="16" rx="7" fill="${C.lime}" stroke="${L.text}" stroke-width="3"/>`],
  fingertip: [floor, arm, `<path d="M74 34 L126 34 L132 64 L68 64 Z" ${skin}/>`,
    ...[[74, 46], [88, 74], [100, 100], [112, 126], [126, 154]].map(([x0, x1]) => line(`M${x0} 60 L${x1} 102`, 11, L.text) + line(`M${x0} 60 L${x1} 102`, 5, L["card-highlight"])),
    ...[46, 74, 100, 126, 154].map((x1) => dot(x1, 103, 7, C.lime) + `<circle cx="${x1}" cy="103" r="7" fill="none" stroke="${L.text}" stroke-width="2.5"/>`)],
  back_wrist: [floor, arm, `<path d="M80 34 Q78 66 92 78 L120 78 Q122 62 120 34 Z" ${skin}/>`,
    `<path d="M58 80 L142 80 Q150 104 100 106 Q50 104 58 80 Z" ${skin}/>`, line("M64 92 L136 92", 3),
    `<ellipse cx="100" cy="80" rx="24" ry="9" fill="${C.lime}" stroke="${L.text}" stroke-width="3"/>`],
};
const NECK = {
  // Side-on figures; the neck is the yellow part.
  neck_curl: [floor, line("M150 104 L60 104", 14), line("M150 104 L170 80 L186 104", 9), hot("M60 104 L44 92", 7), dot(36, 86, 12)],
  front_bridge_hands: [floor, line("M150 104 L150 74", 9), line("M150 74 L84 70", 14), hot("M84 70 L66 92", 7), dot(62, 98, 11),
    line("M96 74 L92 104", 7)],
  front_bridge: [floor, line("M160 104 L140 60", 9), line("M140 60 L88 64", 14), hot("M88 64 L70 92", 7), dot(64, 98, 11),
    line("M118 62 L132 44 L104 40", 6)],
  back_bridge: [floor, line("M168 104 L150 66 L120 58", 9), line("M120 58 Q90 44 70 70", 14), hot("M70 70 L56 92", 7), dot(50, 98, 11),
    line("M86 52 L78 80 L92 104", 6)],
};

export function positionSvg(key) {
  const parts = HAND[key] || NECK[key];
  if (!parts) return "";
  return [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 116" width="200" height="116">`, ...parts, `</svg>`].join("");
}

export const svgUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

// ---- One drawing for both the live overlay and the exported video --------------------------------
const images = new Map();
function image(svg) {
  let img = images.get(svg);
  if (!img) {
    img = new Image();
    img.src = svgUrl(svg);
    images.set(svg, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

export function preload(creative) {
  const svgs = creative?.type === "sc" ? [bodySvg(creative.muscles, creative.style === "card"), ...levelsOf(creative).map((l) => positionSvg(l.icon)).filter(Boolean)]
    : (creative?.moves || []).flatMap((m) => ["past", "active", "next"].map((s) => poseSvg(m.m, s)));
  return Promise.all(svgs.filter((s) => !image(s)).map((s) => new Promise((res) => {
    const img = new Image();
    img.onload = img.onerror = () => { images.set(s, img); res(); };
    img.src = svgUrl(s);
  })));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const FONT = "Switzer, Inter, system-ui, sans-serif";
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

function fit(ctx, text, size, weight, maxW) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (s > 6 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px ${FONT}`; }
  return s;
}

// Which moves fit in the strip: all of them up to 6, else a window that follows the active move.
export function stripWindow(n, active, size = 6) {
  if (n <= size) return [0, n];
  const start = Math.max(0, Math.min(n - size, active - 2));
  return [start, start + size];
}

// rect = where the video picture is on the canvas. english = labels for an exported social clip.
export function drawCreative(ctx, creative, t, rect, { english = false } = {}) {
  if (!creative) return;
  const { x, y, w, h } = rect;
  const pad = w * 0.035;
  const mark = "VICTORY AI";
  if (creative.type === "combo") {
    const { moves, act } = comboView(creative, t);
    if (!moves.length) return;
    const [a, b] = stripWindow(moves.length, act);
    const n = b - a;
    const cardW = w - pad * 2;
    const cell = cardW / Math.max(n, 4);
    const figW = Math.min(cell * 0.84, h * 0.11);
    const figH = figW * 1.24;
    const cardH = figH + figW * 0.62 + pad * 0.9;
    const cx = x + pad;
    const cy = y + pad;
    roundRect(ctx, cx, cy, cardW, cardH, Math.min(cardH, cardW) * 0.16);
    ctx.fillStyle = rgba(C.bg, 0.86);
    ctx.fill();
    ctx.fillStyle = C.lime;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `800 ${Math.max(7, figW * 0.12)}px ${FONT}`;
    ctx.fillText(mark, cx + cardW / 2, cy + pad * 0.3);
    const left = cx + (cardW - cell * n) / 2;
    for (let i = a; i < b; i += 1) {
      const m = moves[i];
      const state = i === act ? "active" : i < act ? "past" : "next";
      const mx = left + (i - a) * cell + cell / 2;
      const img = image(poseSvg(m.m, state));
      const top = cy + pad * 0.3 + figW * 0.16;
      if (img && creative.flip) {
        ctx.save();
        ctx.translate(mx, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, -figW / 2, top, figW, figH);
        ctx.restore();
      } else if (img) ctx.drawImage(img, mx - figW / 2, top, figW, figH);
      if (i <= act) {
        const label = english ? MOVES[m.m]?.en : MOVES[m.m]?.label();
        const size = fit(ctx, label || "", figW * 0.22, 800, cell * 0.94);
        ctx.font = `800 ${size}px ${FONT}`;
        ctx.fillStyle = i === act ? C.lime : C.text;
        ctx.fillText(label || "", mx, top + figH + figW * 0.04);
      }
    }
    if (b < moves.length) {
      ctx.fillStyle = C.muted;
      ctx.font = `700 ${figW * 0.2}px ${FONT}`;
      ctx.textAlign = "right";
      ctx.fillText(`+${moves.length - b}`, cx + cardW - pad * 0.4, cy + cardH - figW * 0.3);
    }
    return;
  }
  if (creative.type === "sc" && creative.style === "card") {
    drawCard(ctx, creative, t, rect, english);
    return;
  }
  if (creative.type === "sc") {
    const levels = levelsOf(creative);
    const li = levelIndex(levels, t);
    const lv = levels[li];
    const cardW = w - pad * 2;
    const mapW = cardW * 0.46;
    const mapH = mapW * 0.91;
    const cardH = mapH + pad * 1.2;
    const cx = x + pad;
    const cy = y + pad;
    roundRect(ctx, cx, cy, cardW, cardH, cardW * 0.06);
    ctx.fillStyle = rgba(C.bg, 0.86);
    ctx.fill();
    const img = image(bodySvg(creative.muscles));
    if (img) ctx.drawImage(img, cx + pad * 0.5, cy + pad * 0.6, mapW, mapH);
    const tx0 = cx + mapW + pad;
    const textW = cardW - mapW - pad * 1.6;
    let ty = cy + pad * 0.7;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.lime;
    ctx.font = `800 ${Math.max(7, w * 0.022)}px ${FONT}`;
    ctx.fillText(mark, tx0, ty);
    ty += w * 0.04;
    const name = String(creative.name || "");
    const ns = fit(ctx, name, w * 0.052, 800, textW);
    ctx.fillStyle = C.text;
    ctx.font = `800 ${ns}px ${FONT}`;
    ctx.fillText(name, tx0, ty);
    ty += ns * 1.35;
    if (levels.length > 1) {
      const step = english ? `LEVEL ${li + 1} OF ${levels.length}` : tx("ui.creative.levelOf", "LEVEL {{n}} OF {{total}}", { n: li + 1, total: levels.length });
      ctx.fillStyle = C.lime;
      ctx.font = `800 ${fit(ctx, step, w * 0.03, 800, textW)}px ${FONT}`;
      ctx.fillText(step, tx0, ty);
      ty += w * 0.042;
      const dot = w * 0.011;
      levels.forEach((_, i) => {
        ctx.beginPath();
        ctx.arc(tx0 + dot + i * dot * 3.2, ty + dot, dot, 0, Math.PI * 2);
        ctx.fillStyle = i <= li ? C.lime : rgba(C.text, 0.22);
        ctx.fill();
      });
      ty += dot * 3.4;
      if (lv.name) {
        const ls = fit(ctx, lv.name, w * 0.038, 700, textW);
        ctx.fillStyle = C.text;
        ctx.font = `700 ${ls}px ${FONT}`;
        ctx.fillText(lv.name, tx0, ty);
        ty += ls * 1.4;
      }
    }
    ctx.font = `600 ${w * 0.03}px ${FONT}`;
    ctx.fillStyle = C.muted;
    const room = Math.max(1, Math.floor((cy + cardH - pad * 0.5 - ty) / (w * 0.04)));
    (creative.muscles || []).slice(0, Math.min(MAX_MUSCLES, room)).forEach((k, i) => {
      const label = english ? MUSCLE_EN[k] : MUSCLES[k]?.();
      ctx.fillText(label || "", tx0, ty + i * w * 0.04);
    });
    const big = `${lv.sets}×${lv.reps}`;
    const bs = fit(ctx, big, w * 0.2, 900, w * 0.8);
    ctx.font = `900 ${bs}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = bs * 0.08;
    ctx.strokeStyle = rgba(C.bg, 0.75);
    ctx.lineJoin = "round";
    ctx.strokeText(big, x + w / 2, y + h * 0.58);
    ctx.fillStyle = C.lime;
    ctx.fillText(big, x + w / 2, y + h * 0.58);
  }
}

// The light "card" look: a white card with the position picture for this level, and the sets × reps
// big in the middle of the clip. Built for ladders like neck bridges and hand-position push-ups.
function drawCard(ctx, creative, t, { x, y, w, h }, english) {
  const levels = levelsOf(creative);
  const li = levelIndex(levels, t);
  const lv = levels[li];
  const pad = w * 0.04;
  const cardW = w - pad * 2;
  const cardH = cardW * 0.4;
  const cx = x + pad;
  const cy = y + pad * 1.4;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = w * 0.02;
  roundRect(ctx, cx, cy, cardW, cardH, cardW * 0.05);
  ctx.fillStyle = L.card;
  ctx.fill();
  ctx.restore();
  const picW = cardW * 0.46;
  const picH = picW * 0.58;
  const img = lv.icon ? image(positionSvg(lv.icon)) : image(bodySvg(creative.muscles, true));
  if (img) ctx.drawImage(img, cx + pad * 0.6, cy + (cardH - picH) / 2, picW, picH);
  const tx0 = cx + picW + pad * 1.2;
  const textW = cardW - picW - pad * 1.8;
  let ty = cy + pad * 0.9;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = L.lime;
  ctx.font = `800 ${w * 0.024}px ${FONT}`;
  ctx.fillText("VICTORY AI", tx0, ty);
  ty += w * 0.045;
  const title = String(lv.name || creative.name || "");
  const ts = fit(ctx, title, w * 0.05, 800, textW);
  ctx.fillStyle = L.text;
  ctx.font = `800 ${ts}px ${FONT}`;
  ctx.fillText(title, tx0, ty);
  ty += ts * 1.3;
  if (levels.length > 1) {
    const step = english ? `LEVEL ${li + 1} OF ${levels.length}` : tx("ui.creative.levelOf", "LEVEL {{n}} OF {{total}}", { n: li + 1, total: levels.length });
    ctx.fillStyle = L.muted;
    ctx.font = `700 ${fit(ctx, step, w * 0.028, 700, textW)}px ${FONT}`;
    ctx.fillText(step, tx0, ty);
    ty += w * 0.042;
    const dot = w * 0.012;
    levels.forEach((_, i) => {
      ctx.beginPath();
      ctx.arc(tx0 + dot + i * dot * 3.2, ty + dot, dot, 0, Math.PI * 2);
      ctx.fillStyle = i <= li ? C.lime : L["card-highlight"];
      ctx.fill();
      if (i <= li) { ctx.lineWidth = 1; ctx.strokeStyle = L.text; ctx.stroke(); }
    });
    ty += dot * 3.6;
  }
  if (lv.name && creative.name) {
    ctx.fillStyle = L.muted;
    ctx.font = `600 ${fit(ctx, creative.name, w * 0.028, 600, textW)}px ${FONT}`;
    ctx.fillText(creative.name, tx0, Math.min(ty, cy + cardH - pad - w * 0.03));
  }
  const big = `${lv.sets} × ${lv.reps}`;
  const bs = fit(ctx, big, w * 0.15, 900, w * 0.8);
  ctx.font = `900 ${bs}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = bs * 0.12;
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.strokeText(big, x + w / 2, y + h * 0.46);
  ctx.fillStyle = L.card;
  ctx.fillText(big, x + w / 2, y + h * 0.46);
}

const MUSCLE_EN = {
  neck: "Neck", shoulders: "Shoulders", chest: "Chest", biceps: "Biceps", triceps: "Triceps", forearms: "Forearms",
  wrists: "Wrists & hands", abs: "Abs", obliques: "Obliques", upper_back: "Upper back", lower_back: "Lower back",
  glutes: "Glutes", quads: "Quads", hamstrings: "Hamstrings", calves: "Calves",
};

// Where the picture sits inside an element that shows it with object-fit: contain.
export function containRect(boxW, boxH, vidW, vidH) {
  if (!vidW || !vidH) return { x: 0, y: 0, w: boxW, h: boxH };
  const s = Math.min(boxW / vidW, boxH / vidH);
  const w = vidW * s;
  const h = vidH * s;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}
