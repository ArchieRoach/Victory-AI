import i18n from "@/i18n";

// A fighter's next fight and ticket link (backend/tickets.py). Fans tap straight through to the
// ticket seller; the tap is counted on the way so the fighter sees real numbers.
const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const PUBLIC_APP = "https://app.victoryai.co.uk";
export const ticketPage = (userId) => `${PUBLIC_APP}/tickets/${encodeURIComponent(userId)}`;

export function daysUntil(isoDate, now = new Date()) {
  const [y, m, d] = String(isoDate || "").split("-").map(Number);
  if (!y || !m || !d) return null;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86400000);
}

export function fightDate(isoDate, lang = i18n.language) {
  const [y, m, d] = String(isoDate || "").split("-").map(Number);
  if (!y) return "";
  try {
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(lang || undefined,
      { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
  } catch {
    return isoDate;
  }
}

// Opens the seller's page in the same tap (so no pop-up blocker stops it) and counts the tap in
// the background.
export function openTickets(userId, url) {
  try {
    fetch(`${API}/fights/${encodeURIComponent(userId)}/ticket-click`, { method: "POST", keepalive: true }).catch(() => {});
  } catch {}
  window.open(url, "_blank", "noopener,noreferrer");
}
