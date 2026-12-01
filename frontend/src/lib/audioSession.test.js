import { preferPlayback, getMedia, _test } from "./audioSession";

const fakeStream = (state = "live") => {
  const track = { readyState: state };
  return { track, getAudioTracks: () => [track] };
};

beforeEach(() => {
  _test.live.clear();
  navigator.audioSession = { type: "auto" };
});

test("sounds pick playback when no microphone is on", () => {
  preferPlayback();
  expect(navigator.audioSession.type).toBe("playback");
});

test("recording switches Safari to auto first, and sounds then leave it alone until the mic stops", async () => {
  preferPlayback();
  const stream = fakeStream();
  let typeWhenAsked;
  navigator.mediaDevices = { getUserMedia: jest.fn(async () => { typeWhenAsked = navigator.audioSession.type; return stream; }) };
  await getMedia({ video: true, audio: true });
  expect(typeWhenAsked).toBe("auto");
  preferPlayback();
  expect(navigator.audioSession.type).toBe("auto");
  stream.track.readyState = "ended";
  preferPlayback();
  expect(navigator.audioSession.type).toBe("playback");
});

test("video-only requests don't touch the audio session", async () => {
  preferPlayback();
  navigator.mediaDevices = { getUserMedia: jest.fn(async () => ({ getAudioTracks: () => [] })) };
  await getMedia({ video: true, audio: false });
  expect(navigator.audioSession.type).toBe("playback");
});
