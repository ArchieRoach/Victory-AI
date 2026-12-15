// A /join link opened while signed out has to survive the trip through sign-up.
const KEY = "victory_pending_invite";

export function savePendingInvite(inviteId) {
  try { localStorage.setItem(KEY, inviteId); } catch {}
}

export function takePendingInvite() {
  try {
    const id = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    return id && /^[a-f0-9]{1,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

// A /w "Copy my workout" link opened while signed out: the round opens once sign-up and
// onboarding are done, so the first thing a new fighter does is the workout they came for.
const COPY_KEY = "victory_pending_copy";

export function savePendingCopy(workoutId) {
  try { localStorage.setItem(COPY_KEY, workoutId); } catch {}
}

export function takePendingCopy() {
  try {
    const id = localStorage.getItem(COPY_KEY);
    localStorage.removeItem(COPY_KEY);
    return id && /^wk_[a-f0-9]{1,16}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
