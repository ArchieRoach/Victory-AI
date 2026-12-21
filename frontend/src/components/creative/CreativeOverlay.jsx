import { useEffect, useRef } from "react";
import { containRect, drawCreative, preload } from "@/lib/creatives";

// Draws the creative over a playing <video>, in time with it. Same drawing as the exported clip.
export default function CreativeOverlay({ videoRef, creative }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!creative) return undefined;
    let raf = 0;
    let alive = true;
    preload(creative).then(() => {
      const tick = () => {
        if (!alive) return;
        const c = ref.current;
        const v = videoRef.current;
        if (c && v) {
          const dpr = window.devicePixelRatio || 1;
          const w = c.clientWidth;
          const h = c.clientHeight;
          if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
            c.width = Math.round(w * dpr);
            c.height = Math.round(h * dpr);
          }
          const ctx = c.getContext("2d");
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);
          drawCreative(ctx, creative, v.currentTime, containRect(w, h, v.videoWidth, v.videoHeight));
        }
        raf = requestAnimationFrame(tick);
      };
      tick();
    });
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [creative, videoRef]);
  if (!creative) return null;
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" data-testid="creative-overlay" />;
}
