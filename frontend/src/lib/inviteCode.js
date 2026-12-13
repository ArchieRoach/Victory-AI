// Postel's law: accept the code however it arrives. Lower case, spaces, dashes, or the whole
// invite link pasted from a message all become the plain 8-character code.
export function cleanInviteCode(raw = "") {
  let s = String(raw).trim();
  if (/[/?=]/.test(s)) {
    const parts = s.split(/[/?=&#]/).filter(Boolean);
    s = parts[parts.length - 1] || "";
  }
  return s.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 8);
}
