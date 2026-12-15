import { useEffect, useState } from "react";
import axios from "axios";
import { Share2, Link2 } from "lucide-react";
import { toast } from "sonner";
import { API, useAuth } from "@/App";
import { dark as CARD } from "@/theme/theme";
import { tx } from "@/i18n/tx";
import { analytics } from "@/lib/analytics";
import { BusyButton } from "@/components/BusyButton";

const LINK_BASE = "https://app.victoryai.co.uk/w/";

async function shareOrCopy({ title, text, url, file }) {
  const data = { title, text, url, ...(file ? { files: [file] } : {}) };
  if (navigator.share && (!file || navigator.canShare?.(data))) {
    try { await navigator.share(data); return "shared"; } catch { return "cancelled"; }
  }
  try { await navigator.clipboard.writeText(url); toast.success(tx("ui.copyShare.linkCopied", "Link copied")); return "copied"; } catch { return "failed"; }
}

// The "I copied" card: 9:16 for Stories and TikTok. Only what really happened: who, and that it's done.
export function drawCopiedCard(name, rounds, combos) {
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 1920;
  const x = c.getContext("2d");
  x.fillStyle = CARD.bg; x.fillRect(0, 0, 1080, 1920);
  x.textAlign = "center";
  x.fillStyle = CARD.muted; x.font = "600 44px Switzer, sans-serif";
  x.fillText("I copied", 540, 700);
  x.fillStyle = CARD.lime; x.font = "800 104px Switzer, sans-serif";
  const words = `${name}’s`.split(" ");
  const lines = [];
  words.forEach((w) => {
    const last = lines[lines.length - 1];
    if (last && x.measureText(`${last} ${w}`).width < 960) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w);
  });
  lines.forEach((l, i) => x.fillText(l, 540, 830 + i * 116));
  const y = 830 + lines.length * 116;
  x.fillStyle = CARD.text; x.font = "800 104px Switzer, sans-serif";
  x.fillText("workout", 540, y);
  x.fillStyle = CARD.muted; x.font = "500 44px 'IBM Plex Mono', monospace";
  x.fillText(`${rounds} rounds · ${combos} combos`, 540, y + 110);
  x.fillStyle = CARD.text; x.font = "700 40px Switzer, sans-serif";
  x.fillText("Victory AI", 540, 1780);
  return new Promise((res) => c.toBlob((b) => res(b), "image/png"));
}

// Goal: a pro's round becomes a link fans can do; a fan's copy becomes a post (reach).
// Psychology: show-off by association, and the less work between "done" and "posted", the more
//   people post.
// Design: a verified pro sees "Share as my workout" (a link); someone who just copied a pro sees
//   "Share: I copied …" (a 9:16 card plus the same link, so their friends can try it too).
export function CopyWorkoutShare({ session, style, copied }) {
  const { user } = useAuth();
  // Phones only open the share sheet straight from a tap, so the card and the link are made
  // first and the tap only shares.
  const [file, setFile] = useState(null);
  const [link, setLink] = useState(null);
  const isPro = user?.pro?.status === "verified";
  const hasScript = Array.isArray(session?.script) && session.script.length > 0;
  const copiedName = copied?.name;
  const rounds = session?.training_config?.total_rounds;
  const combos = session?.calls?.calls ?? 0;

  useEffect(() => {
    if (!copiedName) return;
    drawCopiedCard(copiedName, rounds, combos)
      .then((blob) => blob && setFile(new File([blob], "victory-copied-workout.png", { type: "image/png" })))
      .catch(() => {});
  }, [copiedName, rounds, combos]);

  if (copied?.workout_id) {
    const share = async () => {
      const how = await shareOrCopy({ title: "Victory AI", text: tx("ui.copyShare.copiedText", "I copied {{name}}’s workout. Can you keep up?", { name: copiedName }), url: LINK_BASE + copied.workout_id, file });
      analytics.capture("workout_copy_shared", { how });
    };
    return (
      <button type="button" onClick={share} className="victory-btn-secondary w-full flex items-center justify-center gap-2 mt-3" data-testid="share-copied">
        <Share2 className="w-5 h-5" /> {tx("ui.copyShare.copied", "Share: I copied {{name}}", { name: copiedName })}
      </button>
    );
  }

  if (!isPro || !hasScript) return null;
  const make = async () => {
    try {
      const { data } = await axios.post(`${API}/workouts`, { session_id: session.session_id, style: style === "shadow" ? "shadow" : "bag" });
      setLink(LINK_BASE + data.workout_id);
      analytics.capture("workout_link_made");
    } catch (e) {
      toast.error(e?.response?.data?.detail || tx("ui.copyShare.failed", "Couldn’t make the link. Try again."));
    }
  };
  const share = async () => {
    const how = await shareOrCopy({ title: "Victory AI", text: tx("ui.copyShare.proText", "Copy my workout: the same combos I just threw."), url: link });
    analytics.capture("workout_shared", { how });
  };
  return link ? (
    <button type="button" onClick={share} className="victory-btn-secondary w-full flex items-center justify-center gap-2 mt-3" data-testid="share-workout-link">
      <Share2 className="w-5 h-5" /> {tx("ui.copyShare.shareLink", "Share the link")}
    </button>
  ) : (
    <BusyButton onClick={make} className="victory-btn-secondary w-full flex items-center justify-center gap-2 mt-3" data-testid="share-workout">
      <Link2 className="w-5 h-5" /> {tx("ui.copyShare.pro", "Share as my workout")}
    </BusyButton>
  );
}
