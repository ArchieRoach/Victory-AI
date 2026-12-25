import { Swords, Dumbbell, Megaphone } from "lucide-react";
import { tx } from "@/i18n/tx";
import { LIVE_STREAMING } from "@/lib/features";

// The fighter's team of three AI coaches.
// Goal: one clear picture of everything the app does, so new fighters get it in seconds and
//   use more of it (identity expression: "my team").
// Psychology: people understand roles faster than feature lists (a fight camp has a trainer, an
//   S&C coach and a promoter), and a named team feels like support rather than software.
// Design: Fight Coach (your own training partner) runs shadowboxing, bag work and sparring; the
//   S&C Coach runs live circuits, HIIT and Tabata; the Promoter handles streaming everywhere and
//   selling merch. Each has a home screen and a tab.
export const COACHES = [
  {
    id: "fight", path: "/fight", icon: Swords, tone: "lime",
    get title() { return tx("ui.coaches.fightTitle", "Fight Coach"); },
    get line() { return tx("ui.coaches.fightLine", "Shadowboxing, bag work and sparring. Calls your combos and scores your rounds."); },
  },
  {
    id: "sc", path: "/sc", icon: Dumbbell, tone: "teal",
    get title() { return tx("ui.coaches.scTitle", "S&C Coach"); },
    get line() { return tx("ui.coaches.scLine", "Live circuits, HIIT and Tabata. Calls every move and every rest."); },
  },
  {
    id: "promoter", path: "/promoter", icon: Megaphone, tone: "orange",
    get title() { return tx("ui.coaches.promoterTitle", "Promoter"); },
    get line() { return LIVE_STREAMING ? tx("ui.coaches.promoterLine", "Go live on YouTube, TikTok and Instagram at once, and sell your merch.") : tx("ui.coaches.promoterLineNoLive", "Sell tickets to your fights, build your brand and sell your merch."); },
  },
];

export const coach = (id) => COACHES.find((c) => c.id === id);

// Which coach a workout belongs to (backend/workouts.py COACH_FOR_TYPE).
export const COACH_FOR_TYPE = { bag: "fight", shadowboxing: "fight", pads: "fight", sparring: "fight",
  circuit: "sc", hiit: "sc", skipping: "sc", strength: "sc" };

export const TONE_TEXT = { lime: "text-victory-muted", teal: "text-victory-teal", orange: "text-victory-orange" };
export const TONE_BG = { lime: "bg-victory-card-highlight border-victory-border", teal: "bg-victory-card-highlight border-victory-border", orange: "bg-victory-card-highlight border-victory-border" };
