// The founders' waitlist download (pages/AdminWaitlistPage.jsx), as a spreadsheet-ready CSV.
const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function waitlistCsv(entries) {
  const head = ["Name", "Email", "Phone", "Joined", "Founder spot", "Unsubscribed"];
  const rows = entries.map((e) => [e.name, e.email, e.phone, e.joined.slice(0, 10), e.founder ? "yes" : "no", e.unsubscribed ? "yes" : "no"]);
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
