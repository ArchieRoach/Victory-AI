// The founders' waitlist download (pages/AdminWaitlistPage.jsx), as a spreadsheet-ready CSV.
const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function waitlistCsv(entries) {
  const head = ["Name", "Email", "Phone", "Joined", "Founder spot", "Unsubscribed",
    "Channel", "Ref", "UTM source", "UTM medium", "UTM campaign", "UTM content", "Referrer"];
  const rows = entries.map((e) => {
    const s = e.source || {};
    return [e.name, e.email, e.phone, e.joined.slice(0, 10), e.founder ? "yes" : "no", e.unsubscribed ? "yes" : "no",
      s.channel || "", s.ref || "", s.utm_source || "", s.utm_medium || "", s.utm_campaign || "", s.utm_content || "", s.referrer || ""];
  });
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
