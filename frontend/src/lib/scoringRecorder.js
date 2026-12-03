// Goal: the score arrives fast, even on one bar of 4G (a live demo can't wait minutes).
// Psychology: Doherty threshold. Waiting kills attention; the upload was most of the wait.
// Design: the scorer only looks at a small picture a few times a second, so alongside the
// full-quality clip (kept on the phone for posting) we record a tiny copy just for scoring:
// silent, short side 288px, 8 frames a second, ~200 kbps. About 1.5 MB a minute instead of ~14 MB.
export const SCORING_LONG_SIDE = 512;
export const SCORING_FPS = 8;
export const SCORING_BITRATE = 200_000;
// Matches SCORE_COPY_MAX_BYTES in backend/server.py: bigger copies go through Cloudinary instead.
export const SCORE_COPY_MAX_BYTES = 15 * 1024 * 1024;

export function scoringSize(width, height, longSide = SCORING_LONG_SIDE) {
  if (!width || !height) return { width: 288, height: 512 };
  const scale = Math.min(1, longSide / Math.max(width, height));
  const even = (n) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

const MIME_TYPES = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp8", "video/webm"];

// Returns { stop(): Promise<Blob|null> } or null when this browser can't do it (then the full
// recording is uploaded as before).
export function startScoringRecorder(getVideo) {
  try {
    if (typeof document === "undefined" || !window.MediaRecorder) return null;
    const canvas = document.createElement("canvas");
    if (!canvas.captureStream) return null;
    const ctx = canvas.getContext("2d");
    const draw = () => {
      const video = getVideo();
      if (!video || video.readyState < 2) return;
      const size = scoringSize(video.videoWidth, video.videoHeight);
      if (canvas.width !== size.width || canvas.height !== size.height) {
        canvas.width = size.width;
        canvas.height = size.height;
      }
      try { ctx.drawImage(video, 0, 0, canvas.width, canvas.height); } catch {}
    };
    draw();
    const timer = setInterval(draw, Math.round(1000 / SCORING_FPS));
    const stream = canvas.captureStream(SCORING_FPS);
    const mimeType = MIME_TYPES.find((t) => window.MediaRecorder.isTypeSupported?.(t));
    const recorder = new MediaRecorder(stream, { videoBitsPerSecond: SCORING_BITRATE, ...(mimeType ? { mimeType } : {}) });
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    recorder.start(1000);
    return {
      stop: () => new Promise((resolve) => {
        clearInterval(timer);
        const finish = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "video/webm" });
          resolve(blob.size > 20_000 ? blob : null);
        };
        if (recorder.state === "inactive") { finish(); return; }
        recorder.onstop = finish;
        try { recorder.stop(); } catch { finish(); }
      }),
    };
  } catch {
    return null;
  }
}
