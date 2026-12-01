import { ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

// Law of uniform connectedness: links that belong together share one card with thin dividers,
// so a settings page reads as a few groups instead of a long wall of buttons.
export function MenuGroup({ title, items }) {
  const navigate = useNavigate();
  const rows = (items || []).filter(Boolean);
  if (!rows.length) return null;
  return (
    <section data-testid="menu-group">
      {title && <p className="section-label mb-2 px-1">{title}</p>}
      <div className="victory-card divide-y divide-victory-border overflow-hidden">
        {rows.map(({ icon: Icon, label, to, state, onClick, testId }) => (
          <button key={label} type="button" data-testid={testId}
            onClick={onClick || (() => navigate(to, state ? { state } : undefined))}
            className="w-full min-h-[52px] px-4 flex items-center gap-3 text-left active:bg-victory-card-highlight transition-colors">
            {Icon && <Icon className="w-5 h-5 text-victory-muted flex-shrink-0" />}
            <span className="flex-1 text-victory-text text-sm">{label}</span>
            <ChevronRight className="w-4 h-4 text-victory-muted flex-shrink-0" />
          </button>
        ))}
      </div>
    </section>
  );
}
