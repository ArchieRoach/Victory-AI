import { scoringSize, SCORING_BITRATE } from "./scoringRecorder";
import { setScoringProgress, getScoringProgress, subscribeScoringProgress } from "./scoringProgress";

test("the scoring copy is small: long side 512px, even sizes, never upscaled", () => {
  expect(scoringSize(1080, 1920)).toEqual({ width: 288, height: 512 });
  expect(scoringSize(1920, 1080)).toEqual({ width: 512, height: 288 });
  expect(scoringSize(270, 480)).toEqual({ width: 270, height: 480 });
  expect(scoringSize(0, 0)).toEqual({ width: 288, height: 512 });
});

test("a one-minute scoring copy is well under 2 MB", () => {
  expect((SCORING_BITRATE * 60) / 8 / 1e6).toBeLessThan(2);
});

test("the results page hears every step of the score's journey", () => {
  const seen = [];
  const off = subscribeScoringProgress((s) => seen.push(`${s.stage}:${s.percent}`));
  setScoringProgress({ sessionId: "s1", stage: "sending", percent: 40 });
  setScoringProgress({ stage: "watching", percent: 100 });
  off();
  setScoringProgress({ stage: "done" });
  expect(seen).toEqual(["sending:40", "watching:100"]);
  expect(getScoringProgress().stage).toBe("done");
});
