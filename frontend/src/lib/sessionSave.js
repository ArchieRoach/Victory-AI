import axios from "axios";

// Doherty threshold: saving a finished session can take ~10 s on gym signal. The results page
// opens at once and waits for the save here, instead of the fighter staring at a spinner.
const saves = new Map();

export function saveSession(api, sessionId, body) {
  const p = axios.post(`${api}/training/${sessionId}/complete`, body || {}, { withCredentials: true }).then((r) => r.data);
  saves.set(sessionId, p);
  p.catch(() => {});
  return p;
}

export const pendingSave = (sessionId) => saves.get(sessionId) || null;
