import { preferPlayback } from "@/lib/audioSession";
// Spoken coaching (combo calls, Live Coach cues, round feedback).
// Lines play ONLY as natural voice clips made once on the server (/voice/clips, reasoning next to
// it in backend/server.py). There is no robot voice: the phone's built-in speech is never used.
// A line whose clip isn't ready is fetched and played the moment it arrives, if that's within
// LATE_MS; otherwise it's skipped (a combo call is still on screen) and is ready next time.
// iPhone Safari stays silent unless audio is started inside a tap. unlockSpeech() runs on the
// Start tap: it asks for the "playback" audio session (so calls play like music, through the
// silent switch) and starts the one audio player every clip uses.

const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
const BATCH = 60;
const LATE_MS = 2500;

let player = null;
let source = null;
let queue = [];
const clips = new Map();
const pending = new Set();
const jobs = new Map(); // line -> the fetch that will bring its clip

// Anyone can listen for when the coach starts and stops talking (the session orb glows with it).
const listeners = new Set();
function speaking(on) {
  listeners.forEach((fn) => { try { fn(on); } catch {} });
}
export function onSpeaking(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// The training screen listens for voice problems mid-round (a clip the phone refused to play,
// a broken clip), so a silent coach can be traced instead of guessed at.
const problemListeners = new Set();
function voiceProblem(what) {
  problemListeners.forEach((fn) => { try { fn(what); } catch {} });
}
export function onVoiceProblem(fn) {
  problemListeners.add(fn);
  return () => problemListeners.delete(fn);
}

// TrainPage hands in the call to the server, so this file stays free of app imports.
export function setVoiceSource(fn) {
  source = fn;
}

const inflight = new Set();

// Waits (up to `ms`) for clips already being made, so the round can start once the coach's
// lines are ready instead of the first calls coming out in the phone's voice.
export async function waitForVoice(ms = 10000) {
  if (!inflight.size) return;
  await Promise.race([Promise.allSettled([...inflight]), new Promise((r) => setTimeout(r, ms))]);
}

export function primeVoice(texts) {
  const asked = [...new Set((texts || []).filter((t) => t && !clips.has(t)))];
  const already = asked.filter((t) => pending.has(t)).map((t) => jobs.get(t)).filter(Boolean);
  const want = asked.filter((t) => !pending.has(t));
  if ((!want.length || !source) && !already.length) return Promise.resolve();
  if (!want.length || !source) return Promise.allSettled(already);
  const job = fetchClips(want);
  want.forEach((t) => jobs.set(t, job));
  inflight.add(job);
  job.finally(() => { inflight.delete(job); want.forEach((t) => { if (jobs.get(t) === job) jobs.delete(t); }); });
  return already.length ? Promise.allSettled([job, ...already]) : job;
}

async function fetchClips(want) {
  want.forEach((t) => pending.add(t));
  try {
    for (let i = 0; i < want.length; i += BATCH) {
      const data = await source(want.slice(i, i + BATCH));
      await Promise.all(Object.entries(data?.clips || {}).map(async ([text, url]) => {
        let res;
        try {
          res = await fetch(url);
        } catch {
          clips.set(text, url);
          return;
        }
        // A missing or broken clip is never kept: trying it on every call stalls the round on
        // iPhone. That line is skipped and asked for again next time.
        const type = res.headers?.get?.("content-type") || "";
        if (res.ok === false || (type && !/audio|octet-stream/i.test(type))) return;
        try {
          clips.set(text, URL.createObjectURL(await res.blob()));
        } catch {}
      }));
    }
  } catch {
  } finally {
    want.forEach((t) => pending.delete(t));
  }
}

export function hasClip(text) {
  return clips.has(text);
}

// The saved natural-voice clip for a line (a local blob URL), for laying calls over a share clip.
export const clipFor = (text) => clips.get(text) || null;

// A phone propped across the room is hard to hear at normal media volume, so the voice goes
// through a boost (about twice as loud) with a limiter in front of the speaker so it never crackles.
// The clips are local blob URLs, so the browser lets us route them this way.
let boost = null;
function boostVoice(el) {
  try {
    const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return;
    const ctx = new AC();
    const gain = ctx.createGain();
    gain.gain.value = VOICE_BOOST;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 4;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    // Only reroute once the audio engine is really running: a stalled one would leave the voice
    // silent, which is worse than quiet. Until then the clip plays straight to the speaker.
    const wire = () => {
      if (boost || ctx.state !== "running") return;
      ctx.createMediaElementSource(el).connect(gain).connect(limiter).connect(ctx.destination);
      boost = ctx;
    };
    Promise.resolve(ctx.resume?.()).then(wire, () => {});
    wire();
  } catch {}
}
const keepBoostAwake = () => {
  try { if (boost && boost.state !== "running") boost.resume(); } catch {}
};
export const VOICE_BOOST = 2.2;

export function unlockSpeech() {
  preferPlayback();
  keepBoostAwake();
  try {
    if (!player && typeof Audio !== "undefined") {
      player = new Audio();
      boostVoice(player);
      player.addEventListener("ended", playNext);
      player.addEventListener("playing", () => { if (player.src !== SILENT) speaking(true); });
      player.addEventListener("ended", () => { if (!queue.length) speaking(false); });
      player.addEventListener("pause", () => speaking(false));
      player.addEventListener("error", () => voiceProblem(`clip failed to load (${player.error?.code || "?"})`));
      player.src = SILENT;
      player.play().catch(() => {});
    }
  } catch {}
}

function playNext() {
  const next = queue.shift();
  if (next) playClip(next.text, next.rate);
}

// A clip that won't play is dropped for the rest of the session, so it costs one stumble, not one
// on every call.
function dropClip(text) {
  clips.delete(text);
}

function playClip(text, rate) {
  lastSource = "natural";
  keepBoostAwake();
  try {
    player.src = clips.get(text);
    player.playbackRate = rate > 1 ? 1.08 : 1;
    player.play().catch((e) => {
      if (e?.name === "AbortError") return;
      voiceProblem(`phone refused to play a clip (${e?.name || "error"})`);
      dropClip(text);
      speaking(false);
    });
  } catch {
    dropClip(text);
    speaking(false);
  }
}

// Which voice said the last line: "natural" (a server clip) or "none" (skipped: no clip in time).
let lastSource = null;
export const lastVoiceSource = () => lastSource;

// The latest line still waiting for its clip; a newer call replaces it.
let wanted = null;

export function say(text, { rate = 1.05, interrupt = false } = {}) {
  if (!text) return;
  if (interrupt) {
    queue = [];
    wanted = null;
  }
  if (player && clips.has(text)) {
    if (!interrupt && !player.paused && !player.ended && player.src !== SILENT) {
      queue.push({ text, rate });
      return;
    }
    playClip(text, rate);
    return;
  }
  if (interrupt && player) {
    try { player.pause(); } catch {}
  }
  // No clip yet: fetch it and play it the moment it lands, unless a newer line took its place or
  // it would come too late to mean anything. Never the robot voice.
  lastSource = "none";
  const ask = { text, rate, at: Date.now() };
  wanted = ask;
  primeVoice([text]).then(() => {
    if (wanted !== ask) return;
    wanted = null;
    if (!player || !clips.has(text) || Date.now() - ask.at > LATE_MS) return;
    if (!player.paused && !player.ended && player.src !== SILENT) { queue.push({ text, rate }); return; }
    playClip(text, rate);
  });
}

// Short mid-round asides ("That's it", "Hands up"): extras, never worth a pause in the combos.
// Played only as a ready natural clip while the coach is quiet; otherwise dropped. Never queued
// behind a call.
export function sayAside(text) {
  if (!text || !player || !clips.has(text)) return false;
  if (!player.paused && !player.ended && player.src !== SILENT) return false;
  playClip(text, 1);
  return true;
}

// For lines that aren't timed to the round (feedback between rounds): wait for the natural clips
// first, so the whole note plays.
// Natural clips are made one short line at a time (the server takes up to 160 letters), so a long
// line is split into sentences, each made naturally and played one after another.
export function splitForVoice(text, max = 150) {
  const out = [];
  for (const sentence of String(text || "").match(/[^.!?]+[.!?]*/g) || []) {
    let s = sentence.trim();
    while (s.length > max) {
      const cut = s.lastIndexOf(" ", max) > 40 ? s.lastIndexOf(" ", max) : max;
      out.push(s.slice(0, cut).trim());
      s = s.slice(cut).trim();
    }
    if (s) out.push(s);
  }
  return out;
}

export async function sayNatural(text, waitMs = 6000) {
  const parts = splitForVoice(text);
  if (!parts.length) return;
  if (parts.some((p) => !clips.has(p))) {
    await Promise.race([primeVoice(parts), new Promise((r) => setTimeout(r, waitMs))]);
  }
  parts.forEach((p) => say(p));
}

export const _resetSpeech = () => {
  player = null;
  wanted = null;
  jobs.clear();
  lastSource = null;
  queue = [];
  clips.clear();
  pending.clear();
  inflight.clear();
};
