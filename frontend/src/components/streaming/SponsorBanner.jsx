import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API } from "@/App";
import { X, Clock } from "lucide-react";
import { isNativeShell } from "@/lib/nativeShell";
import { tx } from "@/i18n/tx";

function useMidRollSimulator(enabled = false) {
  const [countdown, setCountdown] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    const warmup = setTimeout(() => {
      setCountdown(60);
      timerRef.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) { clearInterval(timerRef.current); return null; }
          return prev - 1;
        });
      }, 1000);
    }, 90_000);
    return () => { clearTimeout(warmup); clearInterval(timerRef.current); };
  }, [enabled]);

  return countdown;
}

export function SponsorBanner({ className = "", simulateAd = false }) {
  const navigate              = useNavigate();
  const [dismissed, setDismissed] = useState(false);
  const [campaign,  setCampaign]  = useState(undefined); // undefined = loading, null = none
  const midRollCountdown = useMidRollSimulator(simulateAd);

  useEffect(() => {
    axios.get(`${API}/ads/active`)
      .then((r) => setCampaign(r.data || null))
      .catch(() => setCampaign(null));
  }, []);

  if (dismissed || campaign === undefined) return null;

  const isLive     = !!campaign;
  const brandName  = campaign?.brand_name  || "Your Brand Here";
  const tagline    = campaign?.tagline     || "Premium boxing gloves for serious fighters";
  const websiteUrl = campaign?.website_url || null;
  const initial    = brandName[0].toUpperCase();

  const handleLearnMore = (e) => {
    e.preventDefault();
    if (isLive && websiteUrl) {
      window.open(websiteUrl, "_blank", "noopener,noreferrer");
    } else {
      navigate("/advertise");
    }
  };

  return (
    <>
      {/* Mid-roll countdown */}
      {midRollCountdown !== null && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-victory-card-highlight border border-victory-border text-victory-orange px-5 py-3 rounded-2xl shadow-2xl text-sm font-semibold backdrop-blur-sm">
          <Clock className="w-4 h-4 text-victory-orange" />
          <span>{tx("ui.sponsorBanner.adBreakIn", "Ad break in")} <strong className="text-victory-orange font-mono">{midRollCountdown}s</strong></span>
        </div>
      )}

      <div className={`relative bg-[#0d0d14] border-y border-victory-border px-4 py-2.5 flex items-center justify-between gap-3 ${className}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
            <span className="text-victory-lime text-xs font-extrabold">{initial}</span>
          </div>
          <div className="min-w-0">
            <p className="text-white text-xs font-semibold truncate">
              {tx("ui.sponsorBanner.sponsoredBy", "Sponsored by")} <span className="text-victory-lime">{brandName}</span>
            </p>
            <p className="text-victory-muted text-[10px] truncate">{tagline}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {(isLive || !isNativeShell()) && (
            <button
              onClick={handleLearnMore}
              className="text-[10px] font-semibold text-victory-lime border border-victory-border rounded-lg px-2.5 touch-target flex items-center justify-center hover:bg-victory-card-highlight transition-colors whitespace-nowrap"
            >
              {isLive ? tx("ui.sponsorBanner.learnMore", "Learn More") : tx("ui.sponsorBanner.advertiseHere", "Advertise Here")}
            </button>
          )}
          <button onClick={() => setDismissed(true)} aria-label={tx("ui.sponsorBanner.dismissAd", "Dismiss ad")} className="w-11 h-11 -my-3.5 flex items-center justify-center touch-target text-victory-muted hover:text-victory-text">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="absolute top-1 right-8 text-[9px] text-victory-muted">{tx("ui.sponsorBanner.ad", "AD")}</span>
      </div>
    </>
  );
}
