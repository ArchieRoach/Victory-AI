import { useEffect, useState } from "react";
import { tx } from "@/i18n/tx";

// The wait screen: the ring card girl from between rounds holds up the Victory belt while the
// app gets ready. Goal: a wait that feels like fight night, not a broken app. Psychology: an
// occupied wait feels shorter than an empty one, and a spinner that flickers on and off reads as
// a fault. Design: nothing shows for the first 350ms (quick loads stay invisible), then the
// silhouette sways in, with one plain line about what's happening.
export function CornerLoader({ delay = 350 }) {
  const [show, setShow] = useState(delay === 0);
  useEffect(() => {
    if (delay === 0) return undefined;
    const t = setTimeout(() => setShow(true), delay);
    return () => clearTimeout(t);
  }, [delay]);

  return (
    <div className="min-h-screen bg-victory-bg flex flex-col items-center justify-center px-6" role="status"
      aria-label={tx("ui.cornerLoader.label", "Loading")} data-testid="corner-loader">
      {show && (
        <div className="w-full max-w-sm animate-fade-in">
          <div className="relative w-full aspect-[1408/768] rounded-3xl overflow-hidden">
            <div className="absolute inset-0 animate-sway" style={{ transformOrigin: "50% 92%" }}>
              <img src="/images/ring-card-girl.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" />
              <img src="/victory-logo.png" alt="" className="absolute object-contain"
                style={{ left: "46.2%", top: "5%", width: "8.8%", height: "13%" }} />
            </div>
          </div>
          <p className="text-victory-muted text-sm text-center mt-4">{tx("ui.cornerLoader.line", "Getting your corner ready…")}</p>
        </div>
      )}
    </div>
  );
}
