import { useEffect, useRef } from "react";
import { ensureFonts, renderLogo, renderPoster, drawMockup } from "@/lib/brandKit";
import { tx } from "@/i18n/tx";

const dpr = () => Math.min(3, (typeof window !== "undefined" && window.devicePixelRatio) || 1);

// A fighter's logo, drawn sharp at any size from its spec (lib/brandKit.js).
export function LogoArt({ spec, size = 160, className = "", label, fill = false }) {
  const ref = useRef(null);
  const key = JSON.stringify(spec);
  useEffect(() => {
    let live = true;
    ensureFonts().then(() => { if (live && ref.current) renderLogo(ref.current, spec, { size: Math.round(size * dpr()) }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size]);
  return <canvas ref={ref} role="img" aria-label={label || spec?.name || ""} style={fill ? { width: "100%", height: "auto", aspectRatio: "1 / 1" } : { width: size, height: size }} className={className} />;
}

// A fight poster (4:5), drawn at full size and scaled to fit its box.
export function PosterArt({ spec, logo, ticketPage = null, className = "", label }) {
  const ref = useRef(null);
  const key = JSON.stringify([spec, logo, ticketPage]);
  useEffect(() => {
    if (ref.current) renderPoster(ref.current, spec, { logo, ticketPage, qrLabel: tx("ui.brandStudio.qrLabel", "TICKETS") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <canvas ref={ref} role="img" aria-label={label || spec?.headline || ""} className={`w-full h-auto aspect-[4/5] ${className}`} />;
}

export function MockupArt({ kind, logo, size = 150, className = "" }) {
  const ref = useRef(null);
  const key = JSON.stringify([kind, logo]);
  useEffect(() => {
    let live = true;
    ensureFonts().then(() => {
      if (!live || !ref.current) return;
      const px = Math.round(size * dpr());
      ref.current.width = px; ref.current.height = px;
      drawMockup(ref.current.getContext("2d"), kind, logo, px);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size]);
  return <canvas ref={ref} aria-hidden="true" style={{ width: size, height: size }} className={className} />;
}
