// Checkbox check: the tick draws itself in one quick stroke when it appears, so the eye sees
// "done" happen rather than an icon blinking in. Same size and stroke as the lucide Check it
// replaces; reduced motion shows it already drawn.
export function DrawCheck({ className = "w-4 h-4", strokeWidth = 2.5 }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 6 9 17l-5-5" pathLength="1" className="check-draw" />
    </svg>
  );
}
