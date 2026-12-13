// Guards the "not the generated look" rules (DESIGN.md §14). Fails if one of the tells comes back.
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "..");
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  const p = path.join(dir, d.name);
  if (d.isDirectory()) return ["i18n", "node_modules"].includes(d.name) ? [] : files(p);
  return /\.(jsx?|css)$/.test(d.name) && !/\.test\./.test(d.name) ? [p] : [];
});
const code = files(SRC).map((f) => [path.relative(SRC, f), fs.readFileSync(f, "utf8")]);
const offenders = (re) => code.filter(([, s]) => re.test(s)).map(([f]) => f);

test("no ALL CAPS labels, wide or squeezed letter spacing", () => {
  expect(offenders(/(?<![\w-])uppercase(?![\w-])/)).toEqual([]);
  expect(offenders(/(?<![\w-])tracking-(wide|wider|widest|tight|tighter|\[)/)).toEqual([]);
  expect(offenders(/letter-spacing:\s*-/)).toEqual([]);
});

test("no italics, gradient text or decorative gradients (photo/video overlays are fine)", () => {
  expect(offenders(/(?<![\w-])italic(?![\w-])/)).toEqual([]);
  expect(offenders(/text-gradient/)).toEqual([]);
  const decorative = code.flatMap(([f, s]) => (s.match(/bg-gradient-to-\w+ [^"`]*/g) || [])
    .filter((g) => !/from-(black|victory-bg)/.test(g)).map((g) => `${f}: ${g}`));
  expect(decorative).toEqual([]);
});

test("no see-through tint washes and no typewriter font", () => {
  expect(offenders(/bg-victory-(lime|teal|orange)\/(5|10|15|20)(?![\d])/)).toEqual([]);
  expect(fs.readFileSync(path.join(SRC, "..", "tailwind.config.js"), "utf8")).not.toMatch(/JetBrains/);
});

test("cards are set apart by fill, not an outline on every box", () => {
  const css = fs.readFileSync(path.join(SRC, "index.css"), "utf8");
  expect(css).toMatch(/\.victory-card \{\s*@apply bg-victory-card rounded-lg;/);
  expect(css).toMatch(/\.section-label \{\s*@apply text-victory-muted text-sm font-semibold;/);
});

test("onboarding shows no pretend progress steps", () => {
  const flow = fs.readFileSync(path.join(SRC, "pages", "OnboardingFlow.jsx"), "utf8");
  expect(flow).not.toMatch(/GeneratingScreen|PlanBuildingScreen/);
});

test("one icon set (no emoji as icons) on the first screens people see", () => {
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const page of ["OnboardingFlow.jsx", "WelcomePage.jsx"]) {
    const src = fs.readFileSync(path.join(SRC, "pages", page), "utf8");
    expect([page, emoji.test(src.replace(/\/\/.*$/gm, ""))]).toEqual([page, false]);
  }
});

test("no glow embellishments and no faded, hard-to-read text", () => {
  expect(offenders(/shadow-victory-(lime|danger|teal|orange)\/|shadow-\[[^\]]*rgba\(232,\s*255,\s*71/)).toEqual([]);
  expect(offenders(/text-victory-muted\/[1-6]0\b|text-victory-text\/[1-8]0\b/)).toEqual([]);
});

test("no slop tells from the 20-indicator list", () => {
  // Sparkle icons, coloured left-border accents, coloured eyebrows and pulsing status dots.
  expect(offenders(/\bSparkles\b/)).toEqual([]);
  expect(offenders(/border-l-[248]\b/)).toEqual([]);
  expect(offenders(/section-label text-victory-(lime|teal|orange)/)).toEqual([]);
  expect(offenders(/(w-1\.5 h-1\.5|w-2 h-2)[^"]*rounded-full[^"]*animate-pulse|animate-pulse[^"]*(w-1\.5 h-1\.5|w-2 h-2)[^"]*rounded-full/)).toEqual([]);
});
