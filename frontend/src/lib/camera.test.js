import { cameraConstraints, ultraWideId, openTrainingCamera } from "./camera";
import { creatorMode, setCreatorMode, videoShape, setVideoShape } from "./trainingPrefs";

test("rounds record in portrait 9:16 unless landscape is chosen", () => {
  const p = cameraConstraints("user");
  expect(p.width.ideal).toBe(1080);
  expect(p.height.ideal).toBe(1920);
  expect(p.aspectRatio.ideal).toBeCloseTo(9 / 16);
  expect(cameraConstraints("user", "landscape").aspectRatio.ideal).toBeCloseTo(16 / 9);
  expect(cameraConstraints("environment", "portrait", "abc").deviceId).toEqual({ exact: "abc" });
});

test("the ultra-wide back lens is found by name", () => {
  const devices = [
    { kind: "videoinput", label: "Front Camera", deviceId: "f" },
    { kind: "videoinput", label: "Back Camera", deviceId: "b" },
    { kind: "videoinput", label: "Back Ultra Wide Camera", deviceId: "uw" },
  ];
  expect(ultraWideId(devices)).toBe("uw");
  expect(ultraWideId(devices.slice(0, 2))).toBeNull();
});

test("Creator Mode and portrait are the defaults and only change when chosen", () => {
  localStorage.clear();
  expect(creatorMode()).toBe(true);
  expect(videoShape()).toBe("portrait");
  setCreatorMode(false);
  setVideoShape("landscape");
  expect(creatorMode()).toBe(false);
  expect(videoShape()).toBe("landscape");
  localStorage.clear();
});

test("the chosen side is a must, so the front camera never silently opens the back one", async () => {
  expect(cameraConstraints("user").facingMode).toEqual({ exact: "user" });
  expect(cameraConstraints("user", "portrait", null, false).facingMode).toBe("user");
  const track = { stop: jest.fn(), getSettings: () => ({}), getCapabilities: () => ({}) };
  const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
  const asked = [];
  navigator.mediaDevices = { getUserMedia: jest.fn(async ({ video }) => { asked.push(video.facingMode); return stream; }) };
  await openTrainingCamera("user");
  expect(asked).toEqual([{ exact: "user" }]);
});

test("a camera that can't say which way it faces falls back to a preference", async () => {
  const track = { stop: jest.fn(), getSettings: () => ({}), getCapabilities: () => ({}) };
  const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
  const asked = [];
  navigator.mediaDevices = { getUserMedia: jest.fn(async ({ video }) => {
    asked.push(video.facingMode);
    if (typeof video.facingMode === "object") { const e = new Error("no"); e.name = "OverconstrainedError"; throw e; }
    return stream;
  }) };
  await openTrainingCamera("user");
  expect(asked).toEqual([{ exact: "user" }, "user"]);
  navigator.mediaDevices.getUserMedia = jest.fn(async () => { const e = new Error("denied"); e.name = "NotAllowedError"; throw e; });
  await expect(openTrainingCamera("user")).rejects.toThrow("denied");
});

test("if the phone hands over the back camera when the front was asked for, it switches to the front lens", async () => {
  const { openTrainingCamera } = require("./camera");
  const stop = jest.fn();
  const fake = (facingMode, label) => ({ getTracks: () => [{ stop }], getVideoTracks: () => [{ label, getSettings: () => ({ facingMode }), getCapabilities: () => ({}) }] });
  const asked = [];
  navigator.mediaDevices.getUserMedia = jest.fn(async ({ video }) => {
    asked.push(video.deviceId || video.facingMode);
    return video.deviceId ? fake("user", "Front Camera") : fake("environment", "Back Camera");
  });
  navigator.mediaDevices.enumerateDevices = jest.fn(async () => [
    { kind: "videoinput", deviceId: "back1", label: "Back Camera" },
    { kind: "videoinput", deviceId: "front1", label: "Front Camera" },
  ]);
  const stream = await openTrainingCamera("user");
  expect(asked[1]).toEqual({ exact: "front1" });
  expect(stream.getVideoTracks()[0].getSettings().facingMode).toBe("user");
  expect(stop).toHaveBeenCalled();
});
