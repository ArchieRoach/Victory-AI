import { Ticket, CalendarDays, MapPin, BadgeCheck, ExternalLink } from "lucide-react";
import { tx } from "@/i18n/tx";
import { daysUntil, fightDate, openTickets } from "@/lib/fightTickets";

// What fans see: the fighter's next fight and one big button to buy a ticket from the seller.
export function NextFightCard({ userId, fight, fighterName }) {
  if (!fight) return null;
  const days = daysUntil(fight.date);
  const when = days === 0 ? tx("ui.nextFight.today", "Tonight")
    : days === 1 ? tx("ui.nextFight.tomorrow", "Tomorrow")
      : tx("ui.nextFight.inDays", "In {{n}} days", { n: days });
  const title = fight.opponent
    ? tx("ui.nextFight.vs", "{{name}} vs {{opponent}}", { name: fighterName || "", opponent: fight.opponent }).trim()
    : fight.event;
  return (
    <section className="victory-card p-4 border-victory-orange/30" data-testid="next-fight">
      <p className="section-label text-victory-orange flex items-center gap-1.5"><Ticket className="w-4 h-4" /> {tx("ui.nextFight.label", "Next fight")}</p>
      <h2 className="font-heading font-extrabold text-victory-text text-xl leading-tight mt-1">{title}</h2>
      {fight.opponent && fight.event && <p className="text-victory-muted text-sm">{fight.event}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm text-victory-text">
        <span className="flex items-center gap-1.5"><CalendarDays className="w-4 h-4 text-victory-muted" /> {fightDate(fight.date)} · <b className="text-victory-lime">{when}</b></span>
        {fight.venue && <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4 text-victory-muted" /> {fight.venue}</span>}
      </div>
      <button type="button" onClick={() => openTickets(userId, fight.ticket_url)} data-testid="get-tickets"
        className="victory-btn-primary w-full mt-4 flex items-center justify-center gap-2">
        <Ticket className="w-5 h-5" /> {tx("ui.nextFight.getTickets", "Get tickets")} <ExternalLink className="w-4 h-4 opacity-70" />
      </button>
      <p className="text-victory-muted text-xs mt-2 flex items-center justify-center gap-1">
        {fight.ticket_site && <BadgeCheck className="w-3.5 h-3.5 text-victory-teal" />}
        {tx("ui.nextFight.soldOn", "Sold on {{host}}, not by Victory AI", { host: fight.ticket_host })}
      </p>
    </section>
  );
}
