import QRCode from "qrcode";
import { brandPalettes, dark as uiDark, light as uiLight } from "@/theme/theme";

// The Promoter's designer kit: draws a fighter's logo and fight posters on a canvas from a small
// spec (backend/brand.py validates the same keys). The same drawing makes the preview, the pinned
// art on the profile and the downloaded PNG, so what a fighter picks is exactly what fans see and
// what a print shop gets. Symbols are drawn on a 100×100 grid.

const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

export const SYMBOLS = {
  glove: {
    d: "M34 12C34 6 40 2 50 2H58C74 2 84 14 84 30V58C84 68 78 74 70 76V82H32V74C24 70 18 62 18 52V40C18 32 24 28 32 30Z M30 86H72V98H30Z",
    cuts: "M32 30C40 30 45 36 45 44C45 50 41 55 34 55",
  },
  bolt: { d: "M60 2L20 56H46L36 98L80 40H54Z" },
  crown: { d: "M12 72L6 26L30 44L50 10L70 44L94 26L88 72Z M12 80H88V94H12Z" },
  flame: {
    d: "M50 2C58 22 80 34 80 60C80 82 66 98 50 98C34 98 20 82 20 60C20 46 28 36 36 28C36 40 42 48 48 50C44 34 46 16 50 2Z M50 60C57 68 62 75 60 83C58 90 42 90 40 83C38 75 44 68 50 60Z",
  },
  star: { d: "M50 3L61.8 37.6L97.6 38.2L69 59.8L79.4 95L50 74.2L20.6 95L31 59.8L2.4 38.2L38.2 37.6Z" },
  horns: {
    d: "M6 6C8 28 20 40 34 42L38 60C40 76 45 90 50 96C55 90 60 76 62 60L66 42C80 40 92 28 94 6C86 22 74 28 62 28H38C26 28 14 22 6 6Z",
    cuts: "M41 50L47 54M59 50L53 54",
  },
  gem: { d: "M24 8H76L96 36L50 96L4 36Z", cuts: "M4 36H96M38 8L30 36L50 96M62 8L70 36L50 96" },
  trophy: {
    d: "M26 6H74V30C74 46 64 58 50 58C36 58 26 46 26 30Z M44 58H56V74H44Z M30 78H70V94H30Z",
    strokes: "M27 14H14C14 30 20 37 29 39M73 14H86C86 30 80 37 71 39",
  },
  mountain: { d: "M2 94L38 28L52 52L66 16L98 94Z", cuts: "M57 36L66 16L76 38" },
  target: { d: `${circle(50, 50, 47)} ${circle(50, 50, 35)} ${circle(50, 50, 23)} ${circle(50, 50, 11)}` },
};

const FRAME_PATHS = {
  circle: circle(50, 50, 49),
  shield: "M50 1L95 13V46C95 74 75 91 50 99C25 91 5 74 5 46V13Z",
  hex: "M50 1L93 25.5V74.5L50 99L7 74.5V25.5Z",
  diamond: "M50 1L99 50L50 99L1 50Z",
};
const TEXT_WIDTH = { circle: 0.66, shield: 0.62, hex: 0.64, diamond: 0.44 };

export const SYMBOL_KEYS = Object.keys(SYMBOLS);
export const FRAMES = ["circle", "shield", "hex", "diamond", "none"];
export const LAYOUTS = ["badge", "stacked", "monogram"];
export const FONTS = ["modern", "tech", "classic"];
export const PALETTES = Object.keys(brandPalettes);
export const TEMPLATES = ["main_event", "neon", "classic"];

const FAMILY = { modern: "'Space Grotesk', Inter, sans-serif", tech: "'JetBrains Mono', monospace", classic: "Georgia, 'Times New Roman', serif" };
const WEIGHT = { modern: 800, tech: 600, classic: 700 };
const font = (key, px, weight) => `${weight || WEIGHT[key] || 700} ${Math.round(px)}px ${FAMILY[key] || FAMILY.modern}`;

export const palette = (key) => brandPalettes[key] || brandPalettes.victory;

let fontsReady;
export function ensureFonts() {
  if (!fontsReady) {
    fontsReady = typeof document !== "undefined" && document.fonts
      ? Promise.all([font("modern", 40), font("tech", 40), "600 40px Inter"].map((f) => document.fonts.load(f).catch(() => null))).catch(() => null)
      : Promise.resolve();
  }
  return fontsReady;
}

export function initials(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function spaced(ctx, px) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${px}px`;
}

// The biggest size (up to maxPx) at which the text fits in maxWidth.
function fit(ctx, text, maxWidth, maxPx, fontKey, weight, track = 0) {
  let px = Math.max(4, maxPx);
  for (;;) {
    ctx.font = font(fontKey, px, weight);
    spaced(ctx, px * track);
    if (px <= 4 || ctx.measureText(text).width <= maxWidth) break;
    px = Math.max(4, px - Math.max(1, px * 0.05));
  }
  return px;
}

function writeFit(ctx, text, x, y, maxWidth, maxPx, fontKey, color, { weight, track = 0, align = "center" } = {}) {
  if (!text) return 0;
  const px = fit(ctx, text, maxWidth, maxPx, fontKey, weight, track);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
  spaced(ctx, 0);
  return px;
}

function pathIn(d, x, y, size) {
  const p = new Path2D();
  p.addPath(new Path2D(d), new DOMMatrix([size / 100, 0, 0, size / 100, x, y]));
  return p;
}

// Symbols are drawn on their own layer so the thin cut lines stay see-through in a transparent PNG.
function drawSymbol(ctx, key, cx, cy, size, color) {
  const sym = SYMBOLS[key] || SYMBOLS.glove;
  const s = Math.ceil(size);
  const layer = document.createElement("canvas");
  layer.width = s; layer.height = s;
  const l = layer.getContext("2d");
  l.fillStyle = color;
  l.fill(pathIn(sym.d, 0, 0, s), "evenodd");
  if (sym.strokes) {
    l.strokeStyle = color; l.lineWidth = s * 0.06; l.lineCap = "round"; l.lineJoin = "round";
    l.stroke(pathIn(sym.strokes, 0, 0, s));
  }
  if (sym.cuts) {
    l.globalCompositeOperation = "destination-out";
    l.lineWidth = s * 0.045; l.lineCap = "round"; l.lineJoin = "round";
    l.stroke(pathIn(sym.cuts, 0, 0, s));
  }
  ctx.drawImage(layer, cx - s / 2, cy - s / 2);
}

function frameBadge(ctx, frame, cx, cy, size, pal) {
  const d = FRAME_PATHS[frame];
  if (!d) return;
  ctx.fillStyle = pal.accent;
  ctx.fill(pathIn(d, cx - size / 2, cy - size / 2, size));
  const inner = size * 0.9;
  ctx.fillStyle = pal.bg;
  ctx.fill(pathIn(d, cx - inner / 2, cy - inner / 2, inner));
  const ring = size * 0.84;
  ctx.strokeStyle = pal.accent; ctx.globalAlpha = 0.35; ctx.lineWidth = Math.max(1, size * 0.006);
  ctx.stroke(pathIn(d, cx - ring / 2, cy - ring / 2, ring));
  ctx.globalAlpha = 1;
}

export function drawLogo(ctx, spec, size, { transparent = false } = {}) {
  const pal = palette(spec.palette);
  const fontKey = spec.font || "modern";
  const name = String(spec.name || "").toUpperCase();
  const tagline = String(spec.tagline || "").toUpperCase();
  const S = size;
  ctx.clearRect(0, 0, S, S);
  if (!transparent) { ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, S, S); }
  const frame = FRAMES.includes(spec.frame) ? spec.frame : "circle";
  const layout = spec.layout === "badge" && frame === "none" ? "stacked" : spec.layout || "badge";

  if (layout === "badge") {
    const F = S * 0.9, cx = S / 2, cy = S / 2;
    frameBadge(ctx, frame, cx, cy, F, pal);
    const w = F * TEXT_WIDTH[frame];
    drawSymbol(ctx, spec.symbol, cx, cy - F * 0.13, F * 0.36, pal.accent);
    writeFit(ctx, name, cx, cy + F * 0.17, w, F * 0.13, fontKey, pal.ink, { track: 0.04 });
    writeFit(ctx, tagline, cx, cy + F * 0.29, w * 0.8, F * 0.05, fontKey, pal.accent, { weight: 600, track: 0.25 });
  } else if (layout === "monogram") {
    const F = S * 0.68, cx = S / 2, cy = S * 0.42;
    if (frame !== "none") frameBadge(ctx, frame, cx, cy, F, pal);
    const mono = initials(spec.name);
    writeFit(ctx, mono, cx, cy + F * 0.03, F * (frame === "none" ? 0.9 : TEXT_WIDTH[frame] * 0.95), F * 0.46, fontKey, frame === "none" ? pal.accent : pal.ink, { track: -0.02 });
    writeFit(ctx, name, cx, S * 0.86, S * 0.82, S * 0.085, fontKey, pal.ink, { track: 0.12 });
    if (tagline) writeFit(ctx, tagline, cx, S * 0.94, S * 0.6, S * 0.035, fontKey, pal.accent, { weight: 600, track: 0.3 });
  } else {
    const cx = S / 2, cy = S * 0.36;
    if (frame !== "none") {
      const F = S * 0.5;
      ctx.strokeStyle = pal.accent; ctx.lineWidth = S * 0.012;
      ctx.stroke(pathIn(FRAME_PATHS[frame], cx - F / 2, cy - F / 2, F));
      drawSymbol(ctx, spec.symbol, cx, cy, F * 0.5, pal.accent);
    } else {
      drawSymbol(ctx, spec.symbol, cx, cy, S * 0.4, pal.accent);
    }
    writeFit(ctx, name, cx, S * 0.73, S * 0.86, S * 0.15, fontKey, pal.ink, { track: 0.03 });
    if (tagline) {
      ctx.font = font(fontKey, S * 0.04, 600); spaced(ctx, S * 0.04 * 0.3);
      const px = writeFit(ctx, tagline, cx, S * 0.84, S * 0.6, S * 0.04, fontKey, pal.accent, { weight: 600, track: 0.3 });
      ctx.font = font(fontKey, px, 600); spaced(ctx, px * 0.3);
      const half = ctx.measureText(tagline).width / 2 + S * 0.03;
      spaced(ctx, 0);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - half - S * 0.08, S * 0.84 - 1, S * 0.08, Math.max(2, S * 0.004));
      ctx.fillRect(cx + half, S * 0.84 - 1, S * 0.08, Math.max(2, S * 0.004));
    }
  }
}

export function renderLogo(canvas, spec, { size = 512, transparent = false } = {}) {
  canvas.width = size; canvas.height = size;
  drawLogo(canvas.getContext("2d"), spec, size, { transparent });
  return canvas;
}

const images = new Map();
export function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (!images.has(url)) {
    images.set(url, new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => { images.delete(url); resolve(null); };
      img.src = url;
    }));
  }
  return images.get(url);
}

function cover(ctx, img, x, y, w, h, focusY = 0.3) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale, sh = h / scale;
  ctx.drawImage(img, (img.width - sw) / 2, Math.max(0, (img.height - sh) * focusY), sw, sh, x, y, w, h);
}

function fade(ctx, y0, y1, color, from, to) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, withAlpha(color, from));
  g.addColorStop(1, withAlpha(color, to));
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, ctx.canvas.width, y1 - y0);
}

function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function logoStamp(ctx, logo, x, y, size) {
  if (!logo) return;
  const c = document.createElement("canvas");
  renderLogo(c, logo, { size: Math.round(size), transparent: true });
  ctx.drawImage(c, x, y);
}

function bottomLine(spec) {
  return [spec.date_text, spec.venue].filter(Boolean).join("  •  ").toUpperCase();
}

const CREDIT = "MADE WITH VICTORY AI";

function posterMainEvent(ctx, W, H, spec, pal, photo, logo) {
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, W);
  glow.addColorStop(0, withAlpha(pal.accent, 0.22)); glow.addColorStop(1, withAlpha(pal.accent, 0));
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  if (photo) {
    ctx.save();
    if ("filter" in ctx) ctx.filter = "grayscale(1) contrast(1.15)";
    cover(ctx, photo, 0, 140, W, 900);
    ctx.restore();
    fade(ctx, 140, 360, pal.bg, 1, 0);
    fade(ctx, 640, 1040, pal.bg, 0, 1);
  }
  const showLogo = logo && spec.show_logo !== false;
  if (!photo) {
    if (showLogo) logoStamp(ctx, logo, W / 2 - 280, 190, 560);
    else { ctx.save(); ctx.globalAlpha = 0.16; drawSymbol(ctx, "glove", W / 2, 480, 520, pal.accent); ctx.restore(); }
  }
  ctx.fillStyle = pal.accent;
  ctx.beginPath(); ctx.moveTo(0, 905); ctx.lineTo(W, 790); ctx.lineTo(W, 812); ctx.lineTo(0, 927); ctx.closePath(); ctx.fill();
  if (spec.event) writeFit(ctx, spec.event.toUpperCase(), W / 2, 100, spec.qr ? W - 520 : W - 360, 46, "modern", pal.accent, { track: 0.3 });
  if (photo && showLogo) logoStamp(ctx, logo, W - 190, 30, 160);
  const head = spec.headline.toUpperCase();
  if (spec.opponent) {
    writeFit(ctx, head, W / 2, 1000, W - 120, 170, "modern", pal.ink, { track: 0.01 });
    writeFit(ctx, "VS", W / 2, 1088, 200, 64, "modern", pal.accent, { track: 0.1 });
    writeFit(ctx, spec.opponent.toUpperCase(), W / 2, 1165, W - 160, 120, "modern", pal.ink, { track: 0.01 });
  } else {
    writeFit(ctx, head, W / 2, 1040, W - 120, 210, "modern", pal.ink, { track: 0.01 });
    if (spec.tagline) writeFit(ctx, spec.tagline, W / 2, 1150, W - 200, 46, "modern", pal.accent, { weight: 600 });
  }
  const line = bottomLine(spec) || (spec.opponent ? spec.tagline.toUpperCase() : "");
  if (line) {
    ctx.fillStyle = pal.accent; ctx.fillRect(0, H - 110, W, 110);
    writeFit(ctx, line, W / 2, H - 55, W - 120, 44, "modern", pal.bg, { track: 0.12 });
  }
  writeFit(ctx, CREDIT, W - 40, line ? H - 132 : H - 50, 400, 18, "modern", withAlpha(pal.ink, 0.45), { weight: 600, track: 0.3, align: "right" });
}

function posterNeon(ctx, W, H, spec, pal, photo, logo) {
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
  if (photo) {
    ctx.save(); ctx.globalAlpha = 0.45;
    if ("filter" in ctx) ctx.filter = "grayscale(1) contrast(1.2)";
    cover(ctx, photo, 0, 0, W, H);
    ctx.restore();
    fade(ctx, H * 0.45, H, pal.bg, 0, 0.95);
  }
  const glow = ctx.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, W * 0.75);
  glow.addColorStop(0, withAlpha(pal.accent, 0.3)); glow.addColorStop(1, withAlpha(pal.accent, 0));
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = withAlpha(pal.accent, 0.12);
  for (let y = 12; y < H; y += 22) {
    for (let x = 12; x < W; x += 22) {
      const r = 2.6 * (1 - Math.min(1, Math.hypot(x - W / 2, y - H * 0.46) / (W * 0.9)));
      if (r > 0.3) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  ctx.save();
  ctx.shadowColor = pal.accent; ctx.shadowBlur = 28;
  ctx.strokeStyle = pal.accent; ctx.lineWidth = 5;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(40, 40, W - 80, H - 80, 36); else ctx.rect(40, 40, W - 80, H - 80);
  ctx.stroke();
  ctx.restore();
  const neonText = (text, y, maxPx) => {
    ctx.save();
    const px = fit(ctx, text, W - 200, maxPx, "modern", 800, 0.02);
    ctx.font = font("modern", px, 800); spaced(ctx, px * 0.02);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.shadowColor = pal.accent; ctx.shadowBlur = 34; ctx.lineWidth = Math.max(3, px * 0.035); ctx.strokeStyle = pal.accent;
    ctx.strokeText(text, W / 2, y);
    ctx.shadowBlur = 0; ctx.lineWidth = Math.max(1.5, px * 0.012); ctx.strokeStyle = pal.ink;
    ctx.globalAlpha = 0.7; ctx.strokeText(text, W / 2, y);
    ctx.restore();
    spaced(ctx, 0);
  };
  if (spec.opponent) {
    neonText(spec.headline.toUpperCase(), 560, 190);
    writeFit(ctx, "VS", W / 2, 690, 220, 80, "modern", pal.ink, { track: 0.1 });
    neonText(spec.opponent.toUpperCase(), 820, 170);
  } else {
    neonText(spec.headline.toUpperCase(), 660, 230);
  }
  if (spec.event) writeFit(ctx, spec.event.toUpperCase(), W / 2, 170, spec.qr ? W - 520 : W - 240, 52, "modern", pal.ink, { track: 0.35 });
  if (logo && spec.show_logo !== false) logoStamp(ctx, logo, W / 2 - 70, 230, 140);
  if (spec.tagline) writeFit(ctx, spec.tagline, W / 2, 1020, W - 240, 44, "modern", pal.accent, { weight: 600 });
  const line = bottomLine(spec);
  if (line) writeFit(ctx, line, W / 2, 1150, W - 220, 40, "modern", pal.ink, { track: 0.15 });
  writeFit(ctx, CREDIT, W / 2, H - 80, 400, 18, "modern", withAlpha(pal.ink, 0.45), { weight: 600, track: 0.3 });
}

function posterClassic(ctx, W, H, spec, pal, photo, logo) {
  const light = pal.bg === brandPalettes.vintage.bg;
  const paper = light ? pal.bg : pal.ink;
  const ink = light ? pal.ink : pal.bg;
  const red = pal.accent;
  ctx.fillStyle = paper; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = ink; ctx.lineWidth = 6; ctx.strokeRect(30, 30, W - 60, H - 60);
  ctx.lineWidth = 2; ctx.strokeRect(48, 48, W - 96, H - 96);
  const stars = (y) => {
    ctx.fillStyle = red;
    for (let i = -3; i <= 3; i++) {
      const cx = W / 2 + i * 70, size = i === 0 ? 40 : 28;
      ctx.fill(pathIn(SYMBOLS.star.d, cx - size / 2, y - size / 2, size));
    }
  };
  stars(120);
  const showLogo = logo && spec.show_logo !== false;
  // Stack the blocks, then centre the stack between the stars and the bottom rule.
  const blocks = [];
  const text = (value, h, maxPx, color, opts) => blocks.push({ h, draw: (y) => writeFit(ctx, value, W / 2, y + h / 2, W - 200, maxPx, "classic", color, opts) });
  if (spec.event) text(spec.event.toUpperCase(), 80, 58, ink, { track: 0.12 });
  if (photo) {
    blocks.push({ h: 470, draw: (y) => {
      const pw = 560, ph = 420, px = (W - pw) / 2;
      ctx.save();
      if ("filter" in ctx) ctx.filter = "grayscale(1) sepia(0.35) contrast(1.1)";
      cover(ctx, photo, px, y + 20, pw, ph);
      ctx.restore();
      ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.strokeRect(px, y + 20, pw, ph);
    } });
  } else if (showLogo) {
    blocks.push({ h: 360, draw: (y) => logoStamp(ctx, logo, W / 2 - 160, y + 20, 320) });
  }
  text(spec.headline.toUpperCase(), 160, 150, ink, { track: 0.02 });
  if (spec.opponent) {
    blocks.push({ h: 80, draw: (y) => {
      ctx.fillStyle = red; ctx.fillRect(W / 2 - 220, y + 38, 140, 4); ctx.fillRect(W / 2 + 80, y + 38, 140, 4);
      writeFit(ctx, "VS", W / 2, y + 40, 120, 64, "classic", red, { track: 0.05 });
    } });
    text(spec.opponent.toUpperCase(), 140, 130, ink, { track: 0.02 });
  }
  if (spec.tagline) text(spec.tagline, 70, 42, red, { weight: 400 });
  const total = blocks.reduce((n, b) => n + b.h, 0);
  const top = spec.qr ? 290 : 170;
  let y = Math.max(top, top + (H - 220 - top - total) / 2);
  for (const b of blocks) { b.draw(y); y += b.h; }
  const line = bottomLine(spec);
  ctx.fillStyle = ink; ctx.fillRect(120, H - 190, W - 240, 3);
  if (line) writeFit(ctx, line, W / 2, H - 140, W - 220, 40, "classic", ink, { track: 0.1 });
  if (photo && showLogo) logoStamp(ctx, logo, W - 200, H - 320, 120);
  writeFit(ctx, CREDIT, W / 2, H - 82, 400, 16, "modern", withAlpha(ink, 0.5), { weight: 600, track: 0.3 });
}

export const POSTER_W = 1080;
export const POSTER_H = 1350;

// A white tile with a QR code that opens the fighter's ticket page, top-left on every poster.
function qrTile(ctx, img, x, y, label) {
  const size = 170, pad = 12;
  ctx.save();
  ctx.fillStyle = uiLight.card;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, size + pad * 2, size + pad * 2 + 34, 18); else ctx.rect(x, y, size + pad * 2, size + pad * 2 + 34);
  ctx.fill();
  ctx.drawImage(img, x + pad, y + pad, size, size);
  writeFit(ctx, label, x + pad + size / 2, y + pad * 2 + size + 10, size, 24, "modern", uiLight.text, { track: 0.2 });
  ctx.restore();
}

export function drawPoster(ctx, spec, { photo = null, logo = null, qr = null, qrLabel = "TICKETS" } = {}) {
  const pal = palette(spec.palette);
  const s = { tagline: "", opponent: "", event: "", date_text: "", venue: "", ...spec, headline: spec.headline || "", qr: !!qr };
  const draw = s.template === "neon" ? posterNeon : s.template === "classic" ? posterClassic : posterMainEvent;
  draw(ctx, POSTER_W, POSTER_H, s, pal, photo, logo);
  if (qr) qrTile(ctx, qr, s.template === "main_event" ? 36 : 72, s.template === "main_event" ? 30 : 72, qrLabel);
}

export async function qrImage(url) {
  if (!url) return null;
  try { return await loadImage(await QRCode.toDataURL(url, { margin: 0, width: 340, errorCorrectionLevel: "M" })); } catch { return null; }
}

export async function renderPoster(canvas, spec, { logo = null, ticketPage = null, qrLabel } = {}) {
  await ensureFonts();
  const [photo, qr] = await Promise.all([loadImage(spec.photo_url), spec.ticket_qr ? qrImage(ticketPage) : null]);
  canvas.width = POSTER_W; canvas.height = POSTER_H;
  drawPoster(canvas.getContext("2d"), spec, { photo, logo, qr, qrLabel });
  return canvas;
}

// Merch mockups: the logo on a tee and a hoodie, so a fighter sees how it would look printed.
const TEE = "M30 8L42 4C44 10 56 10 58 4L70 8L92 22L84 38L74 33V96H26V33L16 38L8 22Z";
const HOODIE = "M32 10C36 2 64 2 68 10L74 12L94 30L86 46L76 40V96H24V40L14 46L6 30L26 12Z";
export const MOCKUPS = ["tee", "hoodie"];

export function drawMockup(ctx, kind, logoSpec, size) {
  const pal = palette(logoSpec.palette);
  const light = pal.bg === brandPalettes.vintage.bg;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = light ? uiDark.card : uiLight.border;
  ctx.fillRect(0, 0, size, size);
  const garment = pathIn(kind === "hoodie" ? HOODIE : TEE, size * 0.05, size * 0.04, size * 0.9);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = size * 0.04; ctx.shadowOffsetY = size * 0.015;
  ctx.fillStyle = pal.bg;
  ctx.fill(garment);
  ctx.restore();
  if (kind === "hoodie") {
    ctx.strokeStyle = withAlpha(pal.ink, 0.15); ctx.lineWidth = size * 0.006;
    ctx.stroke(pathIn("M36 10C40 22 60 22 64 10M44 22V40M56 22V40M34 74H66V94H34Z", size * 0.05, size * 0.04, size * 0.9));
  }
  const c = document.createElement("canvas");
  renderLogo(c, logoSpec, { size: Math.round(size * 0.3), transparent: true });
  ctx.drawImage(c, size * 0.35, size * (kind === "hoodie" ? 0.3 : 0.26));
}

// The Promoter's first ideas: six logos that fit the fighter's style, different every shuffle.
const STYLE_SYMBOLS = {
  pressure: ["horns", "flame", "bolt"], outboxer: ["star", "target", "mountain"], counter: ["target", "gem", "bolt"],
  power: ["glove", "horns", "bolt"], combo: ["flame", "star", "glove"], boxerpuncher: ["crown", "glove", "trophy"],
};

function seeded(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

export function suggestLogos(name, style, round = 0, count = 6) {
  const rand = seeded(`${name}|${style}|${round}`);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const favourites = STYLE_SYMBOLS[style] || ["glove", "crown", "bolt"];
  const combos = [["badge", "circle"], ["badge", "shield"], ["stacked", "none"], ["monogram", "hex"], ["badge", "hex"], ["monogram", "diamond"], ["stacked", "circle"], ["monogram", "none"]];
  const out = [];
  const usedPalettes = new Set();
  for (let i = 0; i < count; i++) {
    const [layout, frame] = combos[(i + round * 2) % combos.length];
    let pal = pick(PALETTES);
    for (let t = 0; t < 4 && usedPalettes.has(pal); t++) pal = pick(PALETTES);
    usedPalettes.add(pal);
    out.push({
      name, tagline: "", layout, frame, palette: pal,
      symbol: i < 3 ? favourites[i % favourites.length] : pick(SYMBOL_KEYS),
      font: pick(i % 3 === 2 ? FONTS : ["modern", "modern", "tech", "classic"]),
    });
  }
  return out;
}

export function canvasBlob(canvas, type = "image/png") {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, 0.95));
}

export async function shareOrDownload(blob, filename, title) {
  if (!blob) return "failed";
  const file = typeof File !== "undefined" ? new File([blob], filename, { type: blob.type }) : null;
  try {
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return "shared";
    }
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled";
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}

export const fileName = (text, kind) =>
  `${String(text || "victory").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "victory"}-${kind}.png`;
