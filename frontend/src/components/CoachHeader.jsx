import { coach, TONE_BG, TONE_TEXT } from "@/lib/coaches";

// The top of each coach's screen: who they are and what they do.
export function CoachHeader({ id, name, avatarUrl }) {
  const c = coach(id);
  const Icon = c.icon;
  return (
    <header className="px-4 pt-6 pb-4 flex items-center gap-3" data-testid={`coach-header-${id}`}>
      {avatarUrl ? (
        <img src={avatarUrl} alt="" className="w-14 h-14 rounded-2xl object-cover border border-victory-border" />
      ) : (
        <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${TONE_BG[c.tone]}`}>
          <Icon className={`w-7 h-7 ${TONE_TEXT[c.tone]}`} />
        </div>
      )}
      <div className="min-w-0">
        <h1 className="text-2xl font-heading font-extrabold text-victory-text leading-tight">
          {c.title}{name && <span className="text-victory-muted font-bold text-lg"> · {name}</span>}
        </h1>
        <p className="text-victory-muted text-sm leading-snug">{c.line}</p>
      </div>
    </header>
  );
}

// A big tappable choice on a coach screen.
export function CoachOption({ icon: Icon, title, line, onClick, tone = "lime", testId }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId}
      className="victory-card w-full p-4 flex items-center gap-3 text-left active:scale-[0.99] motion-safe:transition-transform">
      <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center flex-shrink-0 ${TONE_BG[tone]}`}>
        <Icon className={`w-5 h-5 ${TONE_TEXT[tone]}`} />
      </div>
      <div className="min-w-0">
        <p className="text-victory-text font-heading font-bold">{title}</p>
        {line && <p className="text-victory-muted text-xs leading-snug">{line}</p>}
      </div>
    </button>
  );
}
