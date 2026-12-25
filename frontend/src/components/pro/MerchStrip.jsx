import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { API } from "@/App";
import { gbp } from "@/lib/proShop";
import { tx } from "@/i18n/tx";

// More buyers see a fighter's merch where they already are: under their rounds and next to their
// fight tickets. Hidden when the fighter has nothing listed. Tapping opens the item on their card.
export function MerchStrip({ sellerId, items: given = null, title }) {
  const navigate = useNavigate();
  const [items, setItems] = useState(given);
  useEffect(() => {
    if (given || !sellerId) return;
    axios.get(`${API}/merch`, { params: { seller_id: sellerId } }).then((r) => setItems(r.data.items || [])).catch(() => setItems([]));
  }, [sellerId, given]);
  if (!items?.length) return null;
  return (
    <section className="space-y-2" data-testid="merch-strip">
      <p className="section-label">{title || tx("ui.merchStrip.title", "Their merch")}</p>
      <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1 snap-x" style={{ scrollbarWidth: "none" }}>
        {items.slice(0, 4).map((i) => (
          <button key={i.item_id} type="button" onClick={() => navigate(`/pro/${sellerId}?item=${i.item_id}`)}
            className="victory-card overflow-hidden text-left w-32 flex-shrink-0 snap-start">
            <img src={i.image_url} alt={i.title} className="w-full aspect-square object-cover" loading="lazy" />
            <div className="p-2">
              <p className="text-victory-text text-xs font-semibold truncate">{i.title}</p>
              <p className="font-mono text-victory-accent text-xs font-bold">{gbp(i.price_gbp)}</p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
