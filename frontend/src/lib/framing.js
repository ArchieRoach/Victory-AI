// Pre-round framing check from the pose model's points (0-1 across and down the picture).
// In frame = both shoulders and at least one arm are seen, clear of the edges, and the body is big
// enough to count punches. Otherwise it says which way to move.
// - Gloves often hide the wrists, so a clearly seen elbow stands in for a hidden wrist.
// - A boxing stance is side-on: the shoulders overlap and the rear arm hides behind the body. So
//   size is read from shoulder width OR torso height (shoulders to hips), whichever is bigger, and
//   a hidden arm doesn't mean "step back". Only a body part actually at the edge does.
const SHOULDERS = [11, 12];
const WRISTS = [15, 16];
const ELBOWS = [13, 14];
const HIPS = [23, 24];
const EDGE = 0.03;
const MIN_SHOULDER_WIDTH = 0.12;
const MIN_TORSO_HEIGHT = 0.14;

const seen = (p) => p && (p.visibility == null || p.visibility > 0.5);
const inside = (p) => p.x > EDGE && p.x < 1 - EDGE && p.y > EDGE && p.y < 1 - EDGE;
const meanY = (ps) => ps.reduce((s, p) => s + p.y, 0) / ps.length;

export function framingFrom(landmarks) {
  if (!landmarks?.length) return "searching";
  const shoulders = SHOULDERS.map((i) => landmarks[i]);
  if (!shoulders.every(seen)) return "searching";
  const arms = WRISTS.map((w, side) => (seen(landmarks[w]) ? landmarks[w] : landmarks[ELBOWS[side]])).filter(seen);
  if (!arms.length) return "searching";
  if (![...shoulders, ...arms].every(inside)) return "back";
  const hips = HIPS.map((i) => landmarks[i]).filter(seen);
  const width = Math.abs(shoulders[0].x - shoulders[1].x);
  const torso = hips.length ? Math.abs(meanY(hips) - meanY(shoulders)) : 0;
  if (width < MIN_SHOULDER_WIDTH && torso < MIN_TORSO_HEIGHT) return "closer";
  return "ok";
}
