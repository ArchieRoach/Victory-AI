// Where the last round's score is right now, so the results page can say so instead of
// leaving the fighter staring at a spinner (feedback within 400 ms, even while waiting).
// stage: "sending" (with percent) → "watching" → "done" | "failed".
let state = { sessionId: null, stage: null, percent: 0 };
const listeners = new Set();

export function setScoringProgress(next) {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn(state));
}

export function getScoringProgress() {
  return state;
}

export function subscribeScoringProgress(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
