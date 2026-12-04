import { unlockSpeech, say, _resetSpeech } from "./speech";

beforeEach(() => {
  _resetSpeech();
  global.SpeechSynthesisUtterance = function (text) { this.text = text; };
  window.speechSynthesis = { speak: jest.fn(), cancel: jest.fn(), resume: jest.fn(), paused: false };
});

test("the Start tap unlocks speech once and asks for the playback audio session", () => {
  navigator.audioSession = { type: "auto" };
  unlockSpeech();
  unlockSpeech();
  expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(1);
  expect(navigator.audioSession.type).toBe("playback");
});

test("a new combo call cuts off the one still being spoken, then waits a beat (iPhone drops it otherwise)", () => {
  jest.useFakeTimers();
  window.speechSynthesis.speaking = true;
  say("1, 2", { interrupt: true });
  expect(window.speechSynthesis.cancel).toHaveBeenCalled();
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled();
  jest.advanceTimersByTime(150);
  expect(window.speechSynthesis.speak.mock.calls[0][0].text).toBe("1, 2");
  jest.useRealTimers();
});

test("with nothing being spoken, a call speaks straight away", () => {
  say("Jab", { interrupt: true });
  expect(window.speechSynthesis.cancel).not.toHaveBeenCalled();
  expect(window.speechSynthesis.speak.mock.calls[0][0].text).toBe("Jab");
});

describe("natural voice clips", () => {
  const { setVoiceSource, primeVoice, hasClip, pickFallbackVoice } = require("./speech");
  let played;

  beforeEach(() => {
    played = [];
    global.Audio = function () {
      this.paused = true;
      this.ended = false;
      this.addEventListener = () => {};
      this.play = () => { played.push(this.src); return Promise.resolve(); };
      this.pause = () => {};
    };
    global.fetch = jest.fn(() => Promise.resolve({ blob: () => Promise.resolve("blob") }));
    global.URL.createObjectURL = jest.fn((b) => `blob:${b}`);
    navigator.audioSession = { type: "auto" };
  });

  test("a line with a clip plays the clip, not the robot voice", async () => {
    setVoiceSource(async (texts) => ({ clips: Object.fromEntries(texts.map((t) => [t, `https://cdn/${t}.mp3`])) }));
    await primeVoice(["Jab, Cross"]);
    expect(hasClip("Jab, Cross")).toBe(true);
    unlockSpeech();
    say("Jab, Cross", { interrupt: true });
    expect(played[played.length - 1]).toBe("blob:blob");
    expect(window.speechSynthesis.speak.mock.calls.filter((c) => c[0].text === "Jab, Cross")).toHaveLength(0);
  });

  test("a line without a clip is spoken now and fetched for next time", async () => {
    const source = jest.fn(async () => ({ clips: {} }));
    setVoiceSource(source);
    unlockSpeech();
    say("Hands up");
    expect(window.speechSynthesis.speak.mock.calls.some((c) => c[0].text === "Hands up")).toBe(true);
    expect(source).toHaveBeenCalledWith(["Hands up"]);
  });

  test("a mid-round aside ('That's it') never waits for, talks over, or uses the phone voice instead of a call", async () => {
    const { sayAside } = require("./speech");
    setVoiceSource(async (texts) => ({ clips: Object.fromEntries(texts.map((t) => [t, `https://cdn/${t}.mp3`])) }));
    await primeVoice(["That's it", "1, 2"]);
    unlockSpeech();
    const spokenBefore = window.speechSynthesis.speak.mock.calls.length;

    expect(sayAside("That's it")).toBe(true);
    expect(played.length).toBeGreaterThan(0);

    expect(sayAside("Never ready")).toBe(false);
    expect(window.speechSynthesis.speak.mock.calls.length).toBe(spokenBefore);
  });

  test("an aside is skipped while the coach is calling a combo", async () => {
    const { sayAside } = require("./speech");
    global.Audio = function () {
      this.paused = true;
      this.ended = false;
      this.addEventListener = () => {};
      this.play = () => { this.paused = false; played.push(this.src); return Promise.resolve(); };
      this.pause = () => { this.paused = true; };
    };
    setVoiceSource(async (texts) => ({ clips: Object.fromEntries(texts.map((t) => [t, `https://cdn/${t}.mp3`])) }));
    await primeVoice(["That's it", "1, 2, 3"]);
    unlockSpeech();
    say("1, 2, 3", { interrupt: true });
    const before = played.length;
    expect(sayAside("That's it")).toBe(false);
    expect(played.length).toBe(before);
  });

  test("a clip that comes back missing is never kept, so the phone voice says it straight away", async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 404, headers: { get: () => "application/json" }, blob: () => Promise.resolve("err") }));
    setVoiceSource(async (texts) => ({ clips: Object.fromEntries(texts.map((t) => [t, `https://api/${t}.mp3`])) }));
    await primeVoice(["Slip, Roll"]);
    expect(hasClip("Slip, Roll")).toBe(false);
  });

  test("a clip the phone refuses is dropped after one try, not retried on every call", async () => {
    global.Audio = function () {
      this.paused = true; this.ended = false; this.addEventListener = () => {};
      this.play = () => Promise.reject(Object.assign(new Error("no"), { name: "NotSupportedError" }));
      this.pause = () => {};
    };
    setVoiceSource(async (texts) => ({ clips: Object.fromEntries(texts.map((t) => [t, `https://cdn/${t}.mp3`])) }));
    await primeVoice(["Jab, Jab"]);
    unlockSpeech();
    say("Jab, Jab", { interrupt: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(hasClip("Jab, Jab")).toBe(false);
    expect(window.speechSynthesis.speak.mock.calls.some((c) => c[0].text === "Jab, Jab")).toBe(true);
  });

  test("a call cut off by the next call is not then read out in the phone voice", async () => {
    global.Audio = function () {
      this.paused = true; this.ended = false; this.addEventListener = () => {};
      this.play = () => Promise.reject(Object.assign(new Error("interrupted"), { name: "AbortError" }));
      this.pause = () => {};
    };
    setVoiceSource(async (texts) => ({ clips: Object.fromEntries(texts.map((t) => [t, `https://cdn/${t}.mp3`])) }));
    await primeVoice(["1, 2, 3"]);
    unlockSpeech();
    say("1, 2, 3", { interrupt: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(hasClip("1, 2, 3")).toBe(true);
    expect(window.speechSynthesis.speak.mock.calls.some((c) => c[0].text === "1, 2, 3")).toBe(false);
  });

  test("the fallback prefers enhanced, deeper English voices", () => {
    const v = pickFallbackVoice([
      { name: "Samantha", lang: "en-US" },
      { name: "Daniel", lang: "en-GB" },
      { name: "Thomas", lang: "fr-FR" },
      { name: "Daniel (Enhanced)", lang: "en-GB" },
    ]);
    expect(v.name).toBe("Daniel (Enhanced)");
    expect(pickFallbackVoice([])).toBeNull();
  });
});

test("long coach notes are split into short sentences, each made in the natural voice", () => {
  const { splitForVoice } = require("./speech");
  const parts = splitForVoice("Okay. Keep your right hand glued to your chin when you throw the jab, because you dropped it a lot in that round. Good work!");
  expect(parts[0]).toBe("Okay.");
  expect(parts.every((p) => p.length <= 150)).toBe(true);
  expect(parts[parts.length - 1]).toBe("Good work!");
  expect(splitForVoice("")).toEqual([]);
});
