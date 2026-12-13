// Ladder-style plan offer, from real training only. Someone who's training regularly (or is
// brand new, still in their first days) sees yearly first; someone who's had the app a week or
// more but trained less than 3 times sees monthly first, a smaller step that fits how they train.
export const SETTLED_DAYS = 7;
export const REGULAR_SESSIONS = 3;

export function defaultPlan({ sessions, createdAt, now = Date.now() } = {}) {
  const days = createdAt ? (now - new Date(createdAt).getTime()) / 86400000 : 0;
  if (!(days >= SETTLED_DAYS)) return "annual";
  return (sessions || 0) >= REGULAR_SESSIONS ? "annual" : "monthly";
}
