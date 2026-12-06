import { tx } from "@/i18n/tx";

// Your team (backend/team.py): the Fight Coach is your training partner; the S&C Coach and the
// Promoter are named and pictured in onboarding. Anyone who skipped it gets plain role names.
export const COACH_ROLES = ["fight", "sc", "promoter"];

export function roleLabel(role) {
  if (role === "sc") return tx("ui.team.scRole", "S&C Coach");
  if (role === "promoter") return tx("ui.team.promoterRole", "Promoter");
  return tx("ui.team.fightRole", "Fight Coach");
}

export function coachFor(user, role = "fight") {
  if (role === "fight") {
    const p = user?.training_partner || {};
    return { name: p.name || tx("ui.partnerBuddy.yourPartner", "your partner"), avatar: p.avatar_url || null };
  }
  const saved = user?.team?.[role] || {};
  return { name: saved.name || roleLabel(role), avatar: saved.avatar_url || null };
}
