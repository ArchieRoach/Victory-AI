// Every photo and video goes up the same way (backend/media.py): our server signs a one-time
// upload link for this exact file, and the phone sends the file straight to our media storage.
// The sign-in token never goes with it (lib/authTarget.js): only our own server sees that.
const FALLBACK_TYPE = { image: "image/jpeg", video: "video/mp4" };

export function uploadType(file, kind) {
  const t = (file?.type || "").split(";")[0].trim().toLowerCase();
  return t.startsWith(`${kind}/`) ? t : FALLBACK_TYPE[kind];
}

export async function uploadMedia(axios, API, file, { kind = "image", folder = "victory_uploads", onProgress, timeout = 300_000 } = {}) {
  const contentType = uploadType(file, kind);
  const sig = (await axios.get(`${API}/uploads/sign`, { params: { kind, folder, content_type: contentType, size: file.size } })).data;
  await axios.put(sig.upload_url, file, {
    headers: { "Content-Type": sig.content_type },
    timeout,
    onUploadProgress: (e) => { if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100)); },
  });
  return { url: sig.public_url, key: sig.key };
}
