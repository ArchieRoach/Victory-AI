import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Ticket, Share2, Pencil, Trash2, BadgeCheck, Loader2 } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";
import { analytics } from "@/lib/analytics";
import { daysUntil, fightDate } from "@/lib/fightTickets";

// Goal: sell more tickets to a fighter's fight (bums on seats), the Promoter's oldest job.
// Psychology: a date plus a one-tap button turns "I'll come" into a purchase (implementation
//   intentions); a real count of fans who tapped shows the fighter that promoting works.
// Design: add the next fight once; the server checks the link opens before fans see it; share the
//   fight page anywhere. 18+ only, like venues on posters.
const empty = { opponent: "", event: "", venue: "", date: "", ticket_url: "" };

function Field({ label, children }) {
  return <label className="block"><span className="text-victory-muted text-xs">{label}</span>{children}</label>;
}

export function FightTicketsEditor() {
  const [state, setState] = useState(null);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get(`${API}/promoter/fight`).then(({ data }) => setState(data)).catch(() => setState({ allowed: false, error: true }));
  }, []);

  if (!state || state.error) return null;
  if (!state.allowed) {
    return (
      <div className="victory-card p-4 flex items-start gap-3">
        <Ticket className="w-5 h-5 text-victory-muted flex-shrink-0 mt-0.5" />
        <p className="text-victory-muted text-sm">{tx("ui.fightTickets.adultsOnly", "Ticket links for your fights open when you're 18.")}</p>
      </div>
    );
  }

  const fight = state.fight;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const today = new Date();
  const minDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await axios.put(`${API}/promoter/fight`, form);
      setState((s) => ({ ...s, fight: data.fight, page_url: data.page_url }));
      setEditing(false);
      analytics.capture("fight_tickets_saved", { known_site: data.fight.ticket_site });
      toast.success(tx("ui.fightTickets.saved", "Link checked. Fans can get tickets now"));
    } catch (err) {
      const d = err?.response?.data?.detail;
      toast.error(typeof d === "string" ? d : tx("ui.fightTickets.saveFailed", "Couldn't save. Try again."));
    } finally { setBusy(false); }
  };

  const remove = async () => {
    try {
      await axios.delete(`${API}/promoter/fight`);
      setState((s) => ({ ...s, fight: null }));
      setForm(empty);
    } catch { toast.error(tx("ui.fightTickets.saveFailed", "Couldn't save. Try again.")); }
  };

  const share = async () => {
    const text = tx("ui.fightTickets.shareText", "I'm fighting {{when}}. Get your tickets here:", { when: fightDate(fight.date) });
    try {
      if (navigator.share) { await navigator.share({ title: text, text, url: state.page_url }); }
      else { await navigator.clipboard.writeText(`${text} ${state.page_url}`); toast.success(tx("ui.fightTickets.copied", "Link copied")); }
      analytics.capture("fight_tickets_shared");
    } catch {}
  };

  if (fight && !editing) {
    const days = daysUntil(fight.date);
    return (
      <div className="victory-card p-4 space-y-3" data-testid="fight-tickets">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl border flex items-center justify-center flex-shrink-0 bg-victory-card-highlight border-victory-border">
            <Ticket className="w-5 h-5 text-victory-orange" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-victory-text font-heading font-bold leading-tight">
              {fight.opponent ? tx("ui.fightTickets.vsShort", "vs {{opponent}}", { opponent: fight.opponent }) : fight.event}
            </p>
            <p className="text-victory-muted text-xs">{fightDate(fight.date)} · {days === 0 ? tx("ui.nextFight.today", "Tonight")
              : days === 1 ? tx("ui.nextFight.tomorrow", "Tomorrow") : tx("ui.nextFight.inDays", "In {{n}} days", { n: days })}</p>
            <p className="text-victory-muted text-xs flex items-center gap-1 mt-0.5">
              {fight.ticket_site && <BadgeCheck className="w-3.5 h-3.5 text-victory-teal" />}
              {tx("ui.fightTickets.checked", "Tickets on {{host}}, link checked", { host: fight.ticket_host })}
            </p>
          </div>
        </div>
        <p className="text-victory-text text-sm" data-testid="fight-ticket-clicks">
          {fight.clicks > 0
            ? tx("ui.fightTickets.clicks", "{{n}} fans have tapped Get tickets", { n: fight.clicks })
            : tx("ui.fightTickets.noClicks", "No taps yet. Share your fight page to get fans in.")}
        </p>
        <div className="grid grid-cols-[1fr_auto_auto] gap-2">
          <button type="button" onClick={share} className="victory-btn-primary flex items-center justify-center gap-2" data-testid="fight-share">
            <Share2 className="w-4 h-4" /> {tx("ui.fightTickets.share", "Share fight page")}
          </button>
          <button type="button" onClick={() => { setForm({ ...empty, ...fight }); setEditing(true); }} aria-label={tx("ui.fightTickets.edit", "Edit fight")}
            className="w-12 rounded-full border border-victory-border flex items-center justify-center text-victory-text"><Pencil className="w-4 h-4" /></button>
          <button type="button" onClick={remove} aria-label={tx("ui.fightTickets.remove", "Remove fight")}
            className="w-12 rounded-full border border-victory-border flex items-center justify-center text-victory-muted"><Trash2 className="w-4 h-4" /></button>
        </div>
      </div>
    );
  }

  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} data-testid="fight-tickets-add"
        className="victory-card w-full p-4 flex items-center gap-3 text-left active:scale-[0.99] motion-safe:transition-transform">
        <div className="w-11 h-11 rounded-2xl border flex items-center justify-center flex-shrink-0 bg-victory-card-highlight border-victory-border">
          <Ticket className="w-5 h-5 text-victory-orange" />
        </div>
        <div className="min-w-0">
          <p className="text-victory-text font-heading font-bold">{tx("ui.fightTickets.addTitle", "Sell tickets to your fight")}</p>
          <p className="text-victory-muted text-xs leading-snug">{tx("ui.fightTickets.addLine", "Add your next fight and ticket link. Fans get a Get tickets button on your profile.")}</p>
        </div>
      </button>
    );
  }

  return (
    <form onSubmit={save} className="victory-card p-4 space-y-3" data-testid="fight-tickets-form">
      <p className="text-victory-text font-heading font-bold">{tx("ui.fightTickets.formTitle", "Your next fight")}</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label={tx("ui.fightTickets.opponent", "Opponent")}>
          <input className="victory-input w-full mt-1" maxLength={40} value={form.opponent} onChange={set("opponent")} data-testid="fight-opponent" />
        </Field>
        <Field label={tx("ui.fightTickets.date", "Fight date")}>
          <input className="victory-input w-full mt-1" type="date" min={minDate} required value={form.date} onChange={set("date")} data-testid="fight-date" />
        </Field>
        <Field label={tx("ui.fightTickets.event", "Event (optional)")}>
          <input className="victory-input w-full mt-1" maxLength={60} value={form.event} onChange={set("event")} />
        </Field>
        <Field label={tx("ui.fightTickets.venue", "Venue (optional)")}>
          <input className="victory-input w-full mt-1" maxLength={80} value={form.venue} onChange={set("venue")} />
        </Field>
      </div>
      <Field label={tx("ui.fightTickets.link", "Ticket link")}>
        <input className="victory-input w-full mt-1" type="url" inputMode="url" required placeholder="https://"
          value={form.ticket_url} onChange={set("ticket_url")} data-testid="fight-link" />
      </Field>
      <p className="text-victory-muted text-xs">{tx("ui.fightTickets.linkHelp", "Paste the full link from your ticket seller, like Eventbrite or your promoter's site. We open it to check it works. Anyone can see this fight.")}</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setEditing(false)} className="victory-btn-secondary">{tx("ui.fightTickets.cancel", "Cancel")}</button>
        <button type="submit" disabled={busy} className="victory-btn-primary flex items-center justify-center gap-2" data-testid="fight-save">
          {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> {tx("ui.fightTickets.checking", "Checking link…")}</> : tx("ui.fightTickets.save", "Check and save")}
        </button>
      </div>
    </form>
  );
}
