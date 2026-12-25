import { useNavigate } from "react-router-dom";
import { ArrowLeft, Camera, Store, TrendingUp, ShieldCheck } from "lucide-react";
import { tx } from "@/i18n/tx";
import { BottomNav } from "@/components/BottomNav";

// Goal: help fighters who post and sell act like pros, so the hard side grows and stays (supply quality).
// Psychology: clear, short how-tos lower the effort of doing it well (ability, in Fogg's model), and
//   shared standards make the whole network look better to newcomers.
// Design: four short guides, four steps each, written in plain words. Linked from the Promoter and
//   the Fighter dashboard.
const GUIDES = [
  { id: "film", icon: Camera, title: () => tx("ui.creators.filmTitle", "Film a round people want to watch"), steps: () => [
    tx("ui.creators.film1", "Prop your phone at chest height, about 2 metres away, so your whole body is in the frame."),
    tx("ui.creators.film2", "Face the light. A window or lamp in front of you, never behind."),
    tx("ui.creators.film3", "Pick one combo and do it clean. One sharp combo beats a minute of tired punches."),
    tx("ui.creators.film4", "Post it straight after a PB, while the win is fresh, with one line about what you worked on."),
  ] },
  { id: "sell", icon: Store, title: () => tx("ui.creators.sellTitle", "List merch that sells"), steps: () => [
    tx("ui.creators.sell1", "Start with one clear photo on a plain background. The app fills in the rest from it."),
    tx("ui.creators.sell2", "Say what it is in the title: “Reaper hoodie, black”. Buyers search for things, not slogans."),
    tx("ui.creators.sell3", "Price it near similar items. The app shows you real prices when there are enough to compare."),
    tx("ui.creators.sell4", "Ship within 3 days and tap “Marked shipped”. Fast sellers get repeat buyers."),
  ] },
  { id: "grow", icon: TrendingUp, title: () => tx("ui.creators.growTitle", "Grow with your Promoter"), steps: () => [
    tx("ui.creators.grow1", "Connect Instagram so your Promoter can see which posts actually grow your followers."),
    tx("ui.creators.grow2", "Fight week: add your ticket link. Your merch shows next to it on your fight page."),
    tx("ui.creators.grow3", "Reply to comments in the first hour. Real replies bring people back to your next post."),
    tx("ui.creators.grow4", "Stamp your squad's rounds. The fighters who give feedback get the most back."),
  ] },
  { id: "real", icon: ShieldCheck, title: () => tx("ui.creators.realTitle", "Keep it real"), steps: () => [
    tx("ui.creators.real1", "No fake accounts, bought likes or bots. Every stamp you get on Victory is from a real person, so it means something."),
    tx("ui.creators.real2", "Only post people who agreed to be in your video."),
    tx("ui.creators.real3", "Describe merch honestly. Buyer Protection refunds anything that isn't as described."),
    tx("ui.creators.real4", "Be the gym you'd want to train in: honest, encouraging, no piling on."),
  ] },
];

export default function CreatorGuidesPage() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="creator-guides">
      <header className="p-4 flex items-center gap-2 max-w-md mx-auto">
        <button type="button" onClick={() => navigate(-1)} aria-label={tx("common.back", "Back")} className="w-11 h-11 -ml-2 flex items-center justify-center text-victory-muted"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="text-xl font-heading font-extrabold text-victory-text">{tx("ui.creators.title", "Guides for fighters who post and sell")}</h1>
      </header>
      <main className="px-4 space-y-3 max-w-md mx-auto">
        {GUIDES.map(({ id, icon: Icon, title, steps }) => (
          <details key={id} className="victory-card p-4" data-testid={`guide-${id}`}>
            <summary className="flex items-center gap-3 cursor-pointer min-h-[44px]">
              <span className="w-10 h-10 rounded-2xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
                <Icon className="w-5 h-5 text-victory-accent" aria-hidden="true" />
              </span>
              <span className="text-victory-text font-heading font-bold">{title()}</span>
            </summary>
            <ol className="mt-3 space-y-2">
              {steps().map((s, i) => (
                <li key={i} className="flex gap-3 text-sm text-victory-text">
                  <span className="font-mono text-victory-accent">{i + 1}</span><span>{s}</span>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </main>
      <BottomNav />
    </div>
  );
}
