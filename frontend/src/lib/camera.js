// Camera setup for training rounds.
// Portrait 9:16 by default, so a round is ready for Reels and TikTok. The widest lens the phone
// has is used (the 0.5x ultra-wide on the back, the widest zoom on the front), so the whole body
// fits at 1.5-2 m instead of 3-4 m: a closer phone is louder and frames better.

// The chosen side is a must (exact): as a mere preference Safari weighs it against the resolution
// asked for and picks the sharper back camera, so "front" silently opened the back one.
export function cameraConstraints(facingMode, shape = "portrait", deviceId = null, strict = true) {
  const portrait = shape !== "landscape";
  return {
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: strict ? { exact: facingMode } : facingMode }),
    width: { ideal: portrait ? 1080 : 1920 },
    height: { ideal: portrait ? 1920 : 1080 },
    aspectRatio: { ideal: portrait ? 9 / 16 : 16 / 9 },
    frameRate: { ideal: 30, max: 30 },
  };
}

// iPhones list each back lens separately once the camera is allowed ("Back Ultra Wide Camera").
export function ultraWideId(devices) {
  const cam = (devices || []).find((d) => d.kind === "videoinput" && /ultra[\s-]?wide|0[.,]5x/i.test(d.label || ""));
  return cam ? cam.deviceId : null;
}

export function facesBack(stream) {
  const track = stream?.getVideoTracks?.()[0];
  const facing = track?.getSettings?.().facingMode;
  if (facing) return facing === "environment";
  return /back|rear|environment/i.test(track?.label || "");
}

export function frontCameraId(devices) {
  const cam = (devices || []).find((d) => d.kind === "videoinput" && /front|user|facetime|selfie/i.test(d.label || ""));
  return cam ? cam.deviceId : null;
}

// Zooms out as far as the lens allows, where the browser supports zoom (Android Chrome, newer iOS).
export async function widestZoom(stream) {
  const track = stream?.getVideoTracks?.()[0];
  const caps = track?.getCapabilities?.();
  if (!caps?.zoom || caps.zoom.min == null) return false;
  try {
    await track.applyConstraints({ advanced: [{ zoom: caps.zoom.min }] });
    return true;
  } catch {
    return false;
  }
}

export async function openTrainingCamera(facingMode, shape = "portrait") {
  const gum = (c) => navigator.mediaDevices.getUserMedia({ video: c, audio: false });
  let stream;
  try {
    stream = await gum(cameraConstraints(facingMode, shape));
  } catch (e) {
    // Laptops and some Androids don't say which way a camera faces: fall back to a preference.
    if (e?.name !== "OverconstrainedError" && e?.name !== "NotFoundError") throw e;
    stream = await gum(cameraConstraints(facingMode, shape, null, false));
  }
  // Some phones still hand over the back camera when the front was asked for (seen in a gym test):
  // check which way the camera really faces, and switch to a front lens if it's wrong.
  if (facingMode === "user" && facesBack(stream)) {
    try {
      const id = frontCameraId(await navigator.mediaDevices.enumerateDevices());
      if (id) {
        const front = await gum(cameraConstraints(facingMode, shape, id));
        stream.getTracks().forEach((t) => t.stop());
        stream = front;
      }
    } catch {}
  }
  if (facingMode === "environment") {
    try {
      const id = ultraWideId(await navigator.mediaDevices.enumerateDevices());
      if (id && stream.getVideoTracks()[0]?.getSettings?.().deviceId !== id) {
        const wide = await gum(cameraConstraints(facingMode, shape, id));
        stream.getTracks().forEach((t) => t.stop());
        stream = wide;
      }
    } catch {}
  }
  await widestZoom(stream);
  return stream;
}
