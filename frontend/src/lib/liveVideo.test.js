import { hlsUrl } from "./liveVideo";

test("viewers watch from FrameWorks, and no id means no video", () => {
  expect(hlsUrl("pb1")).toBe("https://foghorn.frameworks.network/play/pb1/hls/index.m3u8");
  expect(hlsUrl("")).toBeNull();
});
