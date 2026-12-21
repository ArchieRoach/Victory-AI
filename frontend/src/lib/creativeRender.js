import { drawCreative, preload } from "@/lib/creatives";

const TYPES = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];

export function recorderType() {
  if (typeof MediaRecorder === "undefined") return null;
  return TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) || null;
}

export const canExport = () => !!recorderType() && typeof HTMLCanvasElement !== "undefined" && !!HTMLCanvasElement.prototype.captureStream;

// Plays the clip once, off screen, drawing each frame with the creative on top, and records it
// (sound included). A local file or blob URL keeps the canvas clean, so the recording is allowed.
export async function exportWithCreative(source, creative, { onProgress, name = "victory-how-to" } = {}) {
  const type = recorderType();
  if (!type) throw new Error("no-recorder");
  await preload(creative);
  const src = typeof source === "string" ? source : URL.createObjectURL(source);
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.src = src;
  await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = () => rej(new Error("bad-video")); });
  const scale = Math.min(1, 1080 / Math.min(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((video.videoWidth * scale) / 2) * 2;
  canvas.height = Math.round((video.videoHeight * scale) / 2) * 2;
  const ctx = canvas.getContext("2d");
  const stream = canvas.captureStream(30);
  let audio = null;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    const dest = audio.createMediaStreamDestination();
    audio.createMediaElementSource(video).connect(dest);
    dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  } catch {
    video.muted = true;
  }
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const done = new Promise((res) => { rec.onstop = res; });
  const rect = { x: 0, y: 0, w: canvas.width, h: canvas.height };
  let raf = 0;
  const draw = () => {
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    drawCreative(ctx, creative, video.currentTime, rect, { english: true });
    onProgress?.(Math.min(99, Math.round((video.currentTime / (video.duration || 1)) * 100)));
    raf = requestAnimationFrame(draw);
  };
  draw();
  rec.start(250);
  await audio?.resume?.();
  await video.play();
  await new Promise((res) => { video.onended = res; });
  cancelAnimationFrame(raf);
  rec.stop();
  await done;
  audio?.close?.();
  if (typeof source !== "string") URL.revokeObjectURL(src);
  onProgress?.(100);
  const ext = type.startsWith("video/mp4") ? "mp4" : "webm";
  return new File(chunks, `${name}.${ext}`, { type: type.split(";")[0] });
}
