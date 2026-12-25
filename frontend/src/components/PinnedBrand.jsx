import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Palette, ChevronRight } from "lucide-react";
import { tx } from "@/i18n/tx";
import { LogoArt, PosterArt } from "@/components/BrandArt";
import { BottomSheet } from "@/components/BottomSheet";

// A fighter's pinned logo and fight poster at the top of their profile (Brand studio, /brand).
export function PinnedBrand({ brand, isOwn, ticketPage = null }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const logo = brand?.logo;
  const poster = brand?.poster;
  if (!logo && !poster) {
    if (!isOwn) return null;
    return (
      <button type="button" onClick={() => navigate("/brand")} data-testid="brand-empty"
        className="victory-card w-full p-4 flex items-center gap-3 text-left active:scale-[0.99] motion-safe:transition-transform">
        <div className="w-11 h-11 rounded-2xl border flex items-center justify-center bg-victory-card-highlight border-victory-border">
          <Palette className="w-5 h-5 text-victory-orange" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-victory-text font-heading font-bold">{tx("ui.pinnedBrand.makeTitle", "Make your logo and fight poster")}</p>
          <p className="text-victory-muted text-xs">{tx("ui.pinnedBrand.makeLine", "Your Promoter designs them. Pin them here for fans to see.")}</p>
        </div>
        <ChevronRight className="w-4 h-4 text-victory-muted" />
      </button>
    );
  }
  return (
    <section className="victory-card p-4" data-testid="pinned-brand">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-heading font-bold text-victory-text flex items-center gap-2">
          <Palette className="w-5 h-5 text-victory-orange" /> {tx("ui.pinnedBrand.title", "Brand")}
        </h2>
        {isOwn && (
          <button type="button" onClick={() => navigate("/brand")} className="text-victory-accent text-sm font-bold min-h-[40px] px-2">
            {tx("ui.pinnedBrand.edit", "Edit")}
          </button>
        )}
      </div>
      <div className={`grid gap-3 ${logo && poster ? "grid-cols-2" : "grid-cols-1"}`}>
        {logo && (
          <div className="rounded-2xl overflow-hidden border border-victory-border aspect-square flex items-center justify-center">
            <LogoArt spec={logo} size={220} fill className="block" />
          </div>
        )}
        {poster && (
          <button type="button" onClick={() => setOpen(true)} aria-label={tx("ui.pinnedBrand.openPoster", "Open fight poster")}
            className="rounded-2xl overflow-hidden border border-victory-border active:scale-[0.98] motion-safe:transition-transform">
            <PosterArt spec={poster} logo={poster.show_logo ? logo : null} ticketPage={ticketPage} />
          </button>
        )}
      </div>
      {open && poster && (
        <BottomSheet onClose={() => setOpen(false)} label={tx("ui.pinnedBrand.posterLabel", "Fight poster")}>
          <div className="p-4 pb-8">
            <div className="rounded-2xl overflow-hidden border border-victory-border max-w-sm mx-auto">
              <PosterArt spec={poster} logo={poster.show_logo ? logo : null} ticketPage={ticketPage} />
            </div>
          </div>
        </BottomSheet>
      )}
    </section>
  );
}
