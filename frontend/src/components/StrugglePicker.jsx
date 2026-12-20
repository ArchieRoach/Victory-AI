import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { tx } from "@/i18n/tx";
import { STRUGGLE_IDS, struggleLabel } from "@/lib/struggles";
import { haptic } from "@/lib/haptics";

// Three likely answers from what the coach remembers (recognition beats recall), and the full
// list one tap away for anything else. Tapping an answer is the answer: no extra Continue.
export function StrugglePicker({ options, onPick, disabled = false }) {
  const [open, setOpen] = useState(false);
  const rest = STRUGGLE_IDS.filter((id) => !options.includes(id));
  const pick = (id) => { haptic("selection"); onPick(id); };
  const row = (id, small = false) => (
    <button key={id} type="button" disabled={disabled} onClick={() => pick(id)} data-testid={`struggle-${id}`}
      className={`w-full ${small ? "p-3" : "p-4"} rounded-lg border border-dashed bg-victory-card border-victory-border text-left touch-target transition-all hover:border-victory-lime active:scale-[0.98] disabled:opacity-50`}>
      <span className={`text-victory-text ${small ? "text-sm" : "font-medium"}`}>{struggleLabel(id)}</span>
    </button>
  );
  return (
    <div className="space-y-3" data-testid="struggle-picker">
      <div className="space-y-3 stagger-rows">{options.map((id) => row(id))}</div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="struggle-more"
        className="w-full min-h-[44px] flex items-center justify-between text-victory-muted text-sm px-1">
        {tx("ui.strugglePicker.somethingElse", "Something else")}
        <ChevronDown className={`w-4 h-4 motion-safe:transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <div className="space-y-2 animate-fade-in">{rest.map((id) => row(id, true))}</div>}
    </div>
  );
}
