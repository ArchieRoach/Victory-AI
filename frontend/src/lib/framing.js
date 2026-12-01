// Pre-round framing check from the pose model's points (0-1 across and down the picture).
// In frame = both shoulders and both arms are seen, clear of the edges, and the body is big
// enough to count punches. Otherwise it says which way to move. Boxing gloves often hide the
// wrists from the pose model, so a clearly seen elbow stands in for a hidden wrist; otherwise a
// gloved fighter would be told "step back" for ever and the round would never start by itself.
const SHOULDERS = [11, 12];
const WRISTS = [15, 16];
const ELBOWS = [13, 14];
const EDGE = 0.03;
const MIN_SHOULDER_WIDTH = 0.12;

const seen = (p) => p && (p.visibility == null || p.visibility > 0.5);
const inside = (p) => p.x > EDGE && p.x < 1 - EDGE && p.y > EDGE && p.y < 1 - EDGE;

export function framingFrom(landmarks) {
  if (!landmarks?.length) return "searching";
  const shoulders = SHOULDERS.map((i) => landmarks[i]);
  if (!shoulders.every(seen)) return "searching";
  const arms = WRISTS.map((w, side) => (seen(landmarks[w]) ? landmarks[w] : landmarks[ELBOWS[side]]));
  const needed = [...shoulders, ...arms];
  if (!needed.every((p) => seen(p) && inside(p))) return "back";
  if (Math.abs(shoulders[0].x - shoulders[1].x) < MIN_SHOULDER_WIDTH) return "closer";
  return "ok";
}
