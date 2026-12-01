// Safari's audio session (iOS 17+): "playback" lets bells and the coach's voice play with the
// silent switch on, but it blocks the microphone. So playback is only chosen when no microphone is
// live, and anything that records sound asks for "auto" first (Safari then allows play and record).
const live = new Set();

function setType(type) {
  try {
    if (typeof navigator !== "undefined" && navigator.audioSession) navigator.audioSession.type = type;
  } catch {}
}

const micInUse = () => [...live].some((s) => {
  const on = s.getAudioTracks().some((t) => t.readyState === "live");
  if (!on) live.delete(s);
  return on;
});

export function preferPlayback() {
  if (!micInUse()) setType("playback");
}

// getUserMedia that works after sounds have played. Use it for anything that records audio.
export async function getMedia(constraints) {
  if (constraints?.audio) setType("auto");
  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  if (stream.getAudioTracks().length) live.add(stream);
  return stream;
}

export const _test = { live, micInUse };
