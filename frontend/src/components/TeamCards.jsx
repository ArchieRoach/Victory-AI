import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useAuth } from "@/App";
import { COACHES, TONE_BG, TONE_TEXT } from "@/lib/coaches";
import { tx } from "@/i18n/tx";

// "Your team" on the home screen: one card per AI coach, each one tap from its own screen.
export function TeamCards() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const partner = user?.training_partner;

  return (
    <section className="space-y-2" data-testid="team-cards">
      <p className="section-label">{tx("ui.teamCards.yourTeam", "Your team")}</p>
      {COACHES.map((c) => {
        const Icon = c.icon;
        // The names and faces picked in onboarding (lib/team.js); plain role cards until then.
        const mine = c.id === "fight" ? partner : user?.team?.[c.id];
        const name = mine?.name || null;
        return (
          <button key={c.id} type="button" onClick={() => navigate(c.path)} data-testid={`team-${c.id}`}
            className="victory-card w-full p-4 flex items-center gap-3 text-left active:scale-[0.99] motion-safe:transition-transform">
            {mine?.avatar_url ? (
              <img src={mine.avatar_url} alt="" className="w-12 h-12 rounded-2xl object-cover border border-victory-border flex-shrink-0" />
            ) : (
              <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center flex-shrink-0 ${TONE_BG[c.tone]}`}>
                <Icon className={`w-6 h-6 ${TONE_TEXT[c.tone]}`} />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-victory-text font-heading font-bold">
                {c.title}{name && <span className="text-victory-muted font-normal"> · {name}</span>}
              </p>
              <p className="text-victory-muted text-xs leading-snug">{c.line}</p>
            </div>
            <ChevronRight className="w-5 h-5 text-victory-muted flex-shrink-0" />
          </button>
        );
      })}
    </section>
  );
}
