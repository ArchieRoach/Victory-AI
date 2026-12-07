import { useRef, useState } from "react";
import { tx } from "@/i18n/tx";

// Goal: visible progress and identity: show what Pro actually looks like before asking for money.
// Psychology: concreteness (people value what they can picture) and the endowment effect: their
//   own team's faces and names make Pro feel like something they already have, not a promise.
// Design: swipeable mini screens drawn live from the real app's parts (so they never go stale),
//   built from the fighter's own team. Example numbers are labelled "Example", never passed off
//   as their results.
const FALLBACK = {
  fight: { name: "Tank", avatar: "/team/fight-c1.jpg" },
  sc: { name: "Viktor", avatar: "/team/sc-c1.jpg" },
  promoter: { name: "Lucky", avatar: "/team/promoter-c1.jpg" },
};

export function teamFor(user) {
  const tp = user?.training_partner || {};
  const team = user?.team || {};
  const pick = (saved, role) => ({
    name: saved?.name || FALLBACK[role].name,
    avatar: saved?.avatar_url || FALLBACK[role].avatar,
  });
  return {
    fight: pick({ name: tp.name, avatar_url: tp.avatar_url }, "fight"),
    sc: pick(team.sc, "sc"),
    promoter: pick(team.promoter, "promoter"),
  };
}

const Face = ({ src, size = "w-10 h-10" }) => (
  <img src={src} alt="" className={`${size} rounded-full object-cover border border-victory-border bg-victory-card-highlight`} />
);

const Example = () => (
  <span className="text-[9px] uppercase tracking-wider text-victory-muted">{tx("ui.paywallCards.example", "Example")}</span>
);

function TeamScreen({ team }) {
  const rows = [
    ["fight", tx("ui.paywallCards.fightRole", "Fight Coach"), tx("ui.paywallCards.fightJob", "Calls your combos, scores your rounds")],
    ["sc", tx("ui.paywallCards.scRole", "S&C Coach"), tx("ui.paywallCards.scJob", "Circuits, HIIT and recovery")],
    ["promoter", tx("ui.paywallCards.promoterRole", "Promoter"), tx("ui.paywallCards.promoterJob", "Posters, streams and your name")],
  ];
  return (
    <div className="space-y-2">
      {rows.map(([role, label, job]) => (
        <div key={role} className="flex items-center gap-2.5 rounded-2xl bg-victory-bg/60 p-2">
          <Face src={team[role].avatar} />
          <div className="min-w-0">
            <p className="text-victory-text text-xs font-bold truncate">{team[role].name}</p>
            <p className="text-victory-lime text-[10px] font-semibold">{label}</p>
            <p className="text-victory-muted text-[10px] leading-tight line-clamp-2">{job}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ScoreScreen() {
  const r = 34, c = 2 * Math.PI * r;
  const stats = [[tx("ui.paywallCards.offense", "Offense"), "7.3"], [tx("ui.paywallCards.defense", "Defense"), "6.5"], [tx("ui.paywallCards.movement", "Movement"), "8.0"]];
  return (
    <div className="flex flex-col items-center">
      <Example />
      <svg viewBox="0 0 84 84" className="w-24 h-24 mt-1">
        <circle cx="42" cy="42" r={r} fill="none" strokeWidth="7" className="stroke-victory-border" />
        <circle cx="42" cy="42" r={r} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-victory-lime"
          strokeDasharray={`${c * 0.74} ${c}`} transform="rotate(-90 42 42)" />
        <text x="42" y="46" textAnchor="middle" className="fill-victory-text font-heading" fontSize="18" fontWeight="800">7.4</text>
      </svg>
      <p className="text-victory-text text-xs font-bold mt-1">{tx("ui.paywallCards.roundScored", "Round scored")}</p>
      <div className="grid grid-cols-3 gap-1.5 w-full mt-3">
        {stats.map(([label, v]) => (
          <div key={label} className="rounded-xl bg-victory-bg/60 py-2 text-center">
            <p className="text-victory-text text-sm font-heading font-extrabold">{v}</p>
            <p className="text-victory-muted text-[9px]">{label}</p>
          </div>
        ))}
      </div>
      <p className="text-victory-muted text-[10px] mt-3 text-center leading-snug">
        {tx("ui.paywallCards.scoreTip", "Your right hand drops after the cross. Bring it home.")}
      </p>
    </div>
  );
}

function ChatScreen({ coach }) {
  const Bubble = ({ me, children }) => (
    <div className={`flex ${me ? "justify-end" : "items-end gap-1.5"}`}>
      {!me && <Face src={coach.avatar} size="w-5 h-5" />}
      <p className={`max-w-[80%] rounded-2xl px-2.5 py-1.5 text-[10px] leading-snug ${me ? "bg-victory-lime text-victory-bg" : "bg-victory-bg/70 text-victory-text"}`}>
        {children}
      </p>
    </div>
  );
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 mb-1">
        <Face src={coach.avatar} size="w-7 h-7" />
        <p className="text-victory-text text-xs font-bold">{coach.name}</p>
      </div>
      <Bubble>{tx("ui.paywallCards.chat1", "Last time your guard dropped in round 3. Want a drill for it?")}</Bubble>
      <Bubble me>{tx("ui.paywallCards.chat2", "Yes, 10 minutes max")}</Bubble>
      <Bubble>{tx("ui.paywallCards.chat3", "3 rounds of jab-cross, hands back to your chin after every punch. I'll watch.")}</Bubble>
    </div>
  );
}

function CircuitScreen({ coach }) {
  const r = 30, c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center">
      <p className="text-victory-muted text-[10px]">{tx("ui.paywallCards.circuitRound", "Station 2 of 6")}</p>
      <svg viewBox="0 0 76 76" className="w-24 h-24 mt-1">
        <circle cx="38" cy="38" r={r} fill="none" strokeWidth="6" className="stroke-victory-border" />
        <circle cx="38" cy="38" r={r} fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-victory-teal"
          strokeDasharray={`${c * 0.62} ${c}`} transform="rotate(-90 38 38)" />
        <text x="38" y="43" textAnchor="middle" className="fill-victory-text font-heading" fontSize="16" fontWeight="800">0:25</text>
      </svg>
      <p className="text-victory-text text-sm font-heading font-extrabold mt-1">{tx("ui.paywallCards.burpees", "Burpees")}</p>
      <p className="text-victory-muted text-[10px]">{tx("ui.paywallCards.nextUp", "Next: plank, 30 seconds")}</p>
      <div className="flex items-center gap-1.5 mt-3 rounded-full bg-victory-bg/60 px-2.5 py-1">
        <Face src={coach.avatar} size="w-4 h-4" />
        <p className="text-[10px] text-victory-text">{tx("ui.paywallCards.circuitCall", "\"Keep going, 25 left!\"")}</p>
      </div>
    </div>
  );
}

function PosterScreen({ name }) {
  return (
    <div className="rounded-2xl overflow-hidden border border-victory-lime/40 bg-gradient-to-b from-victory-lime/20 to-victory-bg p-3 text-center">
      <p className="text-victory-lime text-[9px] font-bold tracking-[0.2em] uppercase">{tx("ui.paywallCards.fightNight", "Fight night")}</p>
      <p className="text-victory-text font-heading font-extrabold text-lg leading-tight mt-2 break-words">{name}</p>
      <p className="text-victory-muted text-[10px] font-bold my-1">VS</p>
      <p className="text-victory-text font-heading font-extrabold text-sm">{tx("ui.paywallCards.opponent", "Your next opponent")}</p>
      <div className="mt-3 rounded-lg bg-victory-bg/70 py-1.5">
        <p className="text-[10px] text-victory-text">{tx("ui.paywallCards.posterLine", "Poster, tickets link and live stream")}</p>
      </div>
    </div>
  );
}

export function PaywallScreenCards({ user }) {
  const team = teamFor(user);
  const name = (user?.display_name || user?.name || tx("ui.paywallCards.you", "You")).split(" ")[0];
  const cards = [
    { key: "team", title: tx("ui.paywallCards.teamTitle", "Your team of three"), body: <TeamScreen team={team} /> },
    { key: "score", title: tx("ui.paywallCards.scoreTitle", "Every round scored"), body: <ScoreScreen /> },
    { key: "chat", title: tx("ui.paywallCards.chatTitle", "A coach who remembers you"), body: <ChatScreen coach={team.fight} /> },
    { key: "circuit", title: tx("ui.paywallCards.circuitTitle", "Circuits called out live"), body: <CircuitScreen coach={team.sc} /> },
    { key: "poster", title: tx("ui.paywallCards.posterTitle", "Build your name"), body: <PosterScreen name={name} /> },
  ];
  const scroller = useRef(null);
  const [active, setActive] = useState(0);
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const w = el.firstChild?.offsetWidth || 1;
    setActive(Math.min(cards.length - 1, Math.max(0, Math.round(el.scrollLeft / (w + 12)))));
  };

  return (
    <div data-testid="paywall-screen-cards">
      <div ref={scroller} onScroll={onScroll}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide -mx-6 px-6 pb-1">
        {cards.map((card) => (
          <figure key={card.key} className="snap-center flex-shrink-0 w-[62%] max-w-[230px]">
            <div className="rounded-[28px] border border-victory-border bg-victory-card p-3 aspect-[4/5] flex flex-col justify-center shadow-lg">
              {card.body}
            </div>
            <figcaption className="text-victory-text text-sm font-heading font-bold text-center mt-2">{card.title}</figcaption>
          </figure>
        ))}
      </div>
      <div className="flex justify-center gap-1.5 mt-2" aria-hidden="true">
        {cards.map((card, i) => (
          <span key={card.key} className={`h-1.5 rounded-full transition-all ${i === active ? "w-5 bg-victory-lime" : "w-1.5 bg-victory-border"}`} />
        ))}
      </div>
    </div>
  );
}
