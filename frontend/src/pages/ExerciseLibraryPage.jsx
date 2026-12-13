import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";
import { ExerciseSheet } from "@/components/ExerciseSheet";
import { categoryLabel, equipmentLabel, levelLabel, sourceLabel } from "@/lib/exerciseLabels";

// Every move the S&C Coach can use, filterable by type, kit and where it came from.
function Chips({ options, value, onChange, label, testId }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 no-scrollbar" data-testid={testId}>
      {options.map(([v, l]) => (
        <button key={v || "all"} type="button" onClick={() => onChange(v)} aria-pressed={value === v} aria-label={`${label}: ${l}`}
          className={`flex-shrink-0 px-3 min-h-[40px] rounded-full border text-sm font-semibold active:scale-[0.97] motion-safe:transition-transform ${
            value === v ? "border-victory-lime bg-victory-card-highlight text-victory-lime" : "border-victory-border text-victory-muted"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

export default function ExerciseLibraryPage() {
  const navigate = useNavigate();
  const [all, setAll] = useState(null);
  const [cat, setCat] = useState("");
  const [eq, setEq] = useState("");
  const [src, setSrc] = useState("");
  const [open, setOpen] = useState(null);

  useEffect(() => { axios.get(`${API}/sc/exercises`).then((r) => setAll(r.data)).catch(() => setAll(false)); }, []);

  const list = useMemo(() => (all?.exercises || []).filter((e) => (!cat || e.category === cat) && (!eq || e.equipment.includes(eq))
    && (!src || e.sources.some((s) => s.source === src))), [all, cat, eq, src]);

  const allWord = tx("ui.library.all", "All");
  return (
    <div className="min-h-screen bg-victory-bg pb-28" data-testid="exercise-library">
      <header className="p-4 flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label={tx("ui.library.back", "Go back")}
          className="w-11 h-11 rounded-full flex items-center justify-center text-victory-text active:scale-[0.97] motion-safe:transition-transform">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-heading font-extrabold text-victory-text leading-tight">{tx("ui.library.title", "Exercise library")}</h1>
          {all && <p className="text-victory-muted text-xs">{tx("ui.library.count", "{{total}} moves · {{gc}} adapted from @gym_cumados (CFS)", { total: all.total, gc: all.from_gym_cumados })}</p>}
        </div>
      </header>
      <main className="px-4 max-w-md mx-auto space-y-3">
        {all === null && <div className="skeleton-shimmer h-64 rounded-2xl" />}
        {all === false && <p className="text-victory-muted text-sm">{tx("ui.library.failed", "Couldn't load the library. Try again.")}</p>}
        {all && (
          <>
            <Chips label={tx("ui.library.type", "Type")} value={cat} onChange={setCat} testId="library-categories"
              options={[["", allWord], ...all.categories.map((c) => [c, categoryLabel(c)])]} />
            <Chips label={tx("ui.library.kit", "Kit")} value={eq} onChange={setEq} testId="library-equipment"
              options={[["", allWord], ...Object.keys(all.equipment).map((k) => [k, equipmentLabel(k)])]} />
            <Chips label={tx("ui.library.source", "Source")} value={src} onChange={setSrc} testId="library-sources"
              options={[["", allWord], ["gym_cumados", "@gym_cumados (CFS)"], ["victory_ai", "Victory AI"]]} />
            <p className="text-victory-muted text-xs">{tx("ui.library.showing", "{{n}} moves", { n: list.length })}</p>
            {list.map((e) => (
              <button key={e.id} type="button" onClick={() => setOpen(e)} data-testid={`library-${e.id}`}
                className="victory-card w-full p-3 flex items-center gap-3 text-left active:scale-[0.99] motion-safe:transition-transform">
                <div className="min-w-0 flex-1">
                  <p className="text-victory-text font-semibold leading-tight">{e.name}</p>
                  <p className="text-victory-muted text-xs">{categoryLabel(e.category)} · {levelLabel(e.level)} · {e.equipment.map(equipmentLabel).join(", ")}</p>
                  <p className="text-victory-muted text-[11px]">{sourceLabel(e.sources[e.sources.length - 1])}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-victory-muted flex-shrink-0" />
              </button>
            ))}
          </>
        )}
      </main>
      {open && <ExerciseSheet exercise={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
