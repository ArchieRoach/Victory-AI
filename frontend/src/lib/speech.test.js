import { unlockSpeech, say, _resetSpeech } from "./speech";

// The robot voice is gone (Archie's call): the phone's built-in speech must never be used.
let robot;
beforeEach(() => {
  _resetSpeech();
  robot = { speak: jest.fn(), cancel: jest.fn(), resume: jest.fn(), paused: false };
  window.speechSynthesis = robot;
  global.SpeechSynthesisUtterance = function (text) { this.text = text; };
});
afterEach(() => expect(robot.speak).not.toHaveBeenCalled());

test("the Start tap asks for the playback audio session, with no robot voice warm-up", () => {
  navigator.audioSession = { type: "auto" };
  unlockSpeech();
  expect(navigator.audioSession.type).toBe("playback");
});

test("with no clip and no voice source, a line is skipped, never read by the robot voice", () => {
  say("Jab", { interrupt: true });
});

describe("natural voice clips", () => {
  const { setVoiceSource, primeVoice, hasClip, sayAside, lastVoiceSource } = require("./speech");
  let played;
  const allClips = async (texts) => ({ clips: Object.fromEntries(texts.map((t) => [t, `https://cdn/${t}.mp3`])) });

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

  test("a line with a clip plays the clip", async () => {
    setVoiceSource(allClips);
    await primeVoice(["Jab, Cross"]);
    expect(hasClip("Jab, Cross")).toBe(true);
    unlockSpeech();
    say("Jab, Cross", { interrupt: true });
    expect(played[played.length - 1]).toBe("blob:blob");
    expect(lastVoiceSource()).toBe("natural");
  });

  test("a line without a clip is fetched and played the moment its natural clip arrives", async () => {
    setVoiceSource(allClips);
    unlockSpeech();
    say("Hands up");
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(hasClip("Hands up")).toBe(true);
    expect(played[played.length - 1]).toBe("blob:blob");
  });

  test("a clip that arrives too late, or after a newer call, is not played", async () => {
    let release;
    setVoiceSource((texts) => new Promise((r) => { release = () => r(allClips(texts)); }));
    unlockSpeech();
    const before = played.length;
    say("1, 2", { interrupt: true });
    say("3, 2", { interrupt: true });
    release();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(played.slice(before).length).toBeLessThanOrEqual(1);
  });

  test("a mid-round aside only plays a ready clip while the coach is quiet", async () => {
    setVoiceSource(allClips);
    await primeVoice(["That's it"]);
    unlockSpeech();
    expect(sayAside("That's it")).toBe(true);
    expect(sayAside("Never ready")).toBe(false);
  });

  test("an aside is skipped while the coach is calling a combo", async () => {
    global.Audio = function () {
      this.paused = true; this.ended = false; this.addEventListener = () => {};
      this.play = () => { this.paused = false; played.push(this.src); return Promise.resolve(); };
      this.pause = () => { this.paused = true; };
    };
    setVoiceSource(allClips);
    await primeVoice(["That's it", "1, 2, 3"]);
    unlockSpeech();
    say("1, 2, 3", { interrupt: true });
    const before = played.length;
    expect(sayAside("That's it")).toBe(false);
    expect(played.length).toBe(before);
  });

  test("a clip that comes back missing is never kept", async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 404, headers: { get: () => "application/json" }, blob: () => Promise.resolve("err") }));
    setVoiceSource(allClips);
    await primeVoice(["Slip, Roll"]);
    expect(hasClip("Slip, Roll")).toBe(false);
  });

  test("a clip the phone refuses is dropped after one try, and the robot voice never steps in", async () => {
    global.Audio = function () {
      this.paused = true; this.ended = false; this.addEventListener = () => {};
      this.play = () => Promise.reject(Object.assign(new Error("no"), { name: "NotSupportedError" }));
      this.pause = () => {};
    };
    setVoiceSource(allClips);
    await primeVoice(["Jab, Jab"]);
    unlockSpeech();
    say("Jab, Jab", { interrupt: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(hasClip("Jab, Jab")).toBe(false);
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
