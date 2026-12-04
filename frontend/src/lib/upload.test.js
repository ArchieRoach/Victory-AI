import { uploadMedia, uploadType } from "./upload";

test("a file goes up with a link our server signs for its exact type and size", async () => {
  const calls = [];
  const axios = {
    get: async (url, opts) => { calls.push(["get", url, opts]); return { data: { upload_url: "https://acc.r2.cloudflarestorage.com/b/k?sig", public_url: "https://media.victoryai.co.uk/k", key: "k", content_type: "video/mp4" } }; },
    put: async (url, body, opts) => { calls.push(["put", url, opts]); opts.onUploadProgress({ loaded: 5, total: 10 }); return {}; },
  };
  const file = { type: "video/mp4", size: 10 };
  const seen = [];
  const out = await uploadMedia(axios, "https://api.example/api", file, { kind: "video", folder: "victory_rounds", onProgress: (p) => seen.push(p) });
  expect(out).toEqual({ url: "https://media.victoryai.co.uk/k", key: "k" });
  expect(calls[0][2].params).toEqual({ kind: "video", folder: "victory_rounds", content_type: "video/mp4", size: 10 });
  expect(calls[1][1]).toBe("https://acc.r2.cloudflarestorage.com/b/k?sig");
  expect(calls[1][2].headers).toEqual({ "Content-Type": "video/mp4" });
  expect(seen).toEqual([50]);
});

test("a phone recording's codec note is dropped and a missing type gets a safe default", () => {
  expect(uploadType({ type: "video/webm;codecs=vp8" }, "video")).toBe("video/webm");
  expect(uploadType({ type: "" }, "image")).toBe("image/jpeg");
  expect(uploadType({ type: "image/png" }, "video")).toBe("video/mp4");
});
