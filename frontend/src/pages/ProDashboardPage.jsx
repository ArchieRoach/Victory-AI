import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Banknote, Film, Rocket, Zap, Store, Swords, Trash2, Truck } from "lucide-react";
import { API } from "@/App";
import { isNativeShell } from "@/lib/nativeShell";
import { CLIP_MOMENTS, ORDER_STATUS, gbp, uploadFile } from "@/lib/proShop";
import { tx } from "@/i18n/tx";
import { WalletCard } from "@/components/WalletCard";
import { BusyButton } from "@/components/BusyButton";

const STYLES = [["tough_love", "Tough love"], ["supportive_mentor", "Supportive mentor"], ["analytical_technician", "Technician"],
  ["hype_man", "Hype man"], ["old_school_trainer", "Old-school trainer"]];

// A pro's home: get paid, list merch, ship orders, and let fans train with your alias.
// Bumps and Spotlight are digital promotions, so they're bought on the website (App Store 3.1.1).
export default function ProDashboardPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const native = isNativeShell();
  const [me, setMe] = useState(null);
  const [items, setItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [draft, setDraft] = useState({ title: "", description: "", price_gbp: "", shipping_gbp: "3.99", sizes: "S, M, L, XL", stock: "10", image_url: "", kind: "other" });
  // Photo first: the app reads the photo and fills in a draft (backend/pro.py, listing help).
  const [help, setHelp] = useState(null);
  const [reading, setReading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tracking, setTracking] = useState({});
  const [partner, setPartner] = useState({ consent: false, style: "tough_love", look: "", catchphrases: "" });

  const load = useCallback(async () => {
    const r = await axios.get(`${API}/pro/me`).catch(() => null);
    setMe(r?.data || { status: null });
    if (r?.data?.status === "verified") {
      const ap = r.data.alias_partner || {};
      setPartner((p) => ({ ...p, style: ap.style || p.style, look: ap.look || "", catchphrases: (ap.catchphrases || []).join("\n") }));
      axios.get(`${API}/merch`, { params: { seller_id: r.data.card.user_id } }).then((x) => setItems(x.data.items)).catch(() => {});
      axios.get(`${API}/pro/orders`).then((x) => setOrders(x.data.orders)).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (params.get("payouts") === "done") axios.post(`${API}/pro/payouts/refresh`).finally(load);
    else load();
  }, [load, params]);

  const err = (e, fallback) => toast.error(e?.response?.data?.detail || fallback);
  const go = async (path, body = {}) => {
    try { const { data } = await axios.post(`${API}${path}`, { origin_url: window.location.origin, ...body }); window.location.href = data.url || data.checkout_url; }
    catch (e) { err(e, "Couldn't open that. Try again."); }
  };

  const uploadPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    let url = null;
    try { setDraft((d) => ({ ...d, image_url: "" })); url = await uploadFile(axios, API, file, "image"); setDraft((d) => ({ ...d, image_url: url })); }
    catch (x) { toast.error(tx("ui.proDashboardPage.photoUploadFailed", "Photo upload failed: {{message}}", { message: x.message })); }
    setUploading(false);
    if (!url) return;
    setReading(true);
    try {
      const { data } = await axios.post(`${API}/pro/merch/suggest`, { image_url: url });
      setHelp(data);
      const preset = data.delivery_presets?.[data.delivery];
      setDraft((d) => ({ ...d, kind: data.kind, title: d.title || data.title, description: d.description || data.description,
        sizes: data.sizes.join(", "), shipping_gbp: preset ? String(preset.gbp) : d.shipping_gbp }));
    } catch {}
    setReading(false);
  };

  const list = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/pro/merch`, { ...draft, price_gbp: Number(draft.price_gbp), shipping_gbp: Number(draft.shipping_gbp || 0),
        stock: Number(draft.stock || 0), sizes: draft.sizes.split(",").map((s) => s.trim()).filter(Boolean) });
      toast.success(tx("ui.proDashboardPage.listedInTheFighter", "Listed in the Fighter Market"));
      setDraft((d) => ({ ...d, title: "", description: "", price_gbp: "", image_url: "", kind: "other" }));
      setHelp(null);
      load();
    } catch (x) { err(x, "Couldn't list that. Try again."); }
  };

  const remove = async (id) => { await axios.delete(`${API}/pro/merch/${id}`).catch(() => {}); load(); };
  const ship = async (id) => {
    try { await axios.post(`${API}/pro/orders/${id}/shipped`, { tracking: tracking[id] || "" }); toast.success(tx("ui.proDashboardPage.markedShippedTheBuyer", "Marked shipped. The buyer's been told.")); load(); }
    catch (x) { err(x, "Couldn't update that order."); }
  };
  const savePartner = async (enabled) => {
    try {
      await axios.put(`${API}/pro/alias-partner`, { enabled, consent: partner.consent, style: partner.style, look: partner.look,
        catchphrases: partner.catchphrases.split("\n").map((s) => s.trim()).filter(Boolean) });
      toast.success(enabled ? tx("ui.proDashboardPage.fansCanNowTrain", "Fans can now train with your alias") : tx("ui.proDashboardPage.aliasPartnerSwitchedOff", "Alias partner switched off"));
      load();
    } catch (x) { err(x, "Couldn't save that."); }
  };
  const uploadClip = async (moment, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { const url = await uploadFile(axios, API, file, "video"); await axios.put(`${API}/pro/clips`, { moment, url }); toast.success(tx("ui.proDashboardPage.uploadedFansSeeIt", "Uploaded. Fans see it once we've approved it.")); load(); }
    catch (x) { err(x, "Upload failed."); }
  };

  if (!me) return <div className="min-h-screen bg-victory-bg p-6"><div className="skeleton-shimmer h-40 rounded-lg" /></div>;

  const header = (
    <header className="p-4 flex items-center gap-3">
      <button onClick={() => navigate(-1)} aria-label={tx("ui.proDashboardPage.back", "Back")} className="w-11 h-11 flex items-center justify-center text-victory-muted"><ArrowLeft className="w-5 h-5" /></button>
      <h1 className="font-heading font-extrabold text-victory-text text-lg">{tx("ui.proDashboardPage.fighterDashboard", "Fighter dashboard")}</h1>
    </header>
  );
  if (me.status !== "verified") {
    return (
      <div className="min-h-screen bg-victory-bg">{header}
        <main className="px-4">
          <section className="victory-card p-4 space-y-2">
            {me.status === "pending" ? <p className="text-victory-text">{tx("ui.proDashboardPage.thanksWeReChecking", "Thanks! We're checking your details. You'll get a notification when your Fighter Card is live.")}</p>
              : me.status === "rejected" ? <p className="text-victory-text">{tx("ui.proDashboardPage.weCouldnTVerify", "We couldn't verify it yet")}{me.note ? `: ${me.note}` : "."}</p>
              : <p className="text-victory-text">{tx("ui.proDashboardPage.proBoxerGetA", "Pro boxer? Get a verified Fighter Card with your alias, record and belts, plus your own merch shop.")}</p>}
            {me.status !== "pending" && <button className="victory-btn-primary" onClick={() => navigate("/pro/apply")}>{tx("ui.proDashboardPage.getYourFighterCard", "Get your Fighter Card")}</button>}
          </section>
        </main>
      </div>
    );
  }

  const card = me.card;
  const ap = me.alias_partner || {};
  return (
    <div className="min-h-screen bg-victory-bg pb-12" data-testid="pro-dashboard">{header}
      <main className="px-4 space-y-5">
        <button className="victory-card p-4 w-full text-left" onClick={() => navigate(`/pro/${card.user_id}`)}>
          <p className="font-heading font-extrabold text-victory-lime text-2xl leading-none">{card.alias}</p>
          <p className="text-victory-muted text-sm">{card.ring_name} · {card.division} · <span className="font-mono">{card.record}</span></p>
          <p className="text-victory-lime text-xs mt-1">{tx("ui.proDashboardPage.seeYourFighterCard", "See your Fighter Card")}</p>
        </button>

        <WalletCard always />
        <button type="button" onClick={() => navigate("/creators")} className="text-victory-lime text-sm underline min-h-[44px]" data-testid="pro-guides">
          {tx("ui.proDashboardPage.guides", "Guides: list merch that sells, film better rounds")}
        </button>

        <section className="victory-card p-4 space-y-2">
          <p className="section-label flex items-center gap-1.5"><Banknote className="w-3 h-3" /> {tx("ui.proDashboardPage.payouts", "Payouts")}</p>
          {me.payouts_ready ? <p className="text-victory-text text-sm">{tx("ui.proDashboardPage.readyYouKeep100", "Ready. You keep 100% of each item price and your delivery charge. Buyers pay a small Buyer Protection fee, and you're paid once they confirm it arrived (or 14 days after you ship).")}</p> : (
            <>
              <p className="text-victory-text text-sm">{tx("ui.proDashboardPage.setUpPayoutsWith", "Set up payouts with Stripe so fans can buy your merch. It takes about 5 minutes and needs your ID and bank details.")}</p>
              <button className="victory-btn-primary" onClick={() => go("/pro/payouts/onboard")}>{tx("ui.proDashboardPage.setUpPayouts", "Set up payouts")}</button>
            </>
          )}
        </section>

        <section className="space-y-2">
          <p className="section-label flex items-center gap-1.5"><Store className="w-3 h-3" /> {tx("ui.proDashboardPage.yourMerch", "Your merch")}</p>
          {items.map((i) => (
            <div key={i.item_id} className="victory-card p-3 flex items-center gap-3">
              <img src={i.image_url} alt="" className="w-14 h-14 rounded-lg object-cover flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-victory-text text-sm font-semibold truncate">{i.title}</p>
                <p className="text-victory-muted text-xs">{gbp(i.price_gbp)} · {i.stock} {tx("ui.proDashboardPage.left", "left")}{i.bumped ? tx("ui.proDashboardPage.bumped", " · Bumped") : ""}</p>
              </div>
              {!native && !i.bumped && <button className="text-victory-lime text-xs font-semibold min-h-[44px] px-2 flex items-center gap-1" onClick={() => go(`/pro/merch/${i.item_id}/bump`)}><Rocket className="w-3.5 h-3.5" /> {tx("ui.proDashboardPage.bump149", "Bump £1.49")}</button>}
              <button aria-label={tx("ui.proDashboardPage.remove", "Remove")} className="w-11 h-11 flex items-center justify-center text-victory-muted" onClick={() => remove(i.item_id)}><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <form onSubmit={list} className="victory-card p-4 space-y-3">
            <p className="text-victory-text font-semibold text-sm">{tx("ui.proDashboardPage.listSomething", "List something")}</p>
            <label className="victory-btn-ghost min-h-[44px] text-sm flex items-center justify-center cursor-pointer">
              {uploading ? tx("ui.proDashboardPage.uploading", "Uploading…") : draft.image_url ? tx("ui.proDashboardPage.photoAdded", "Photo added ✓") : tx("ui.proDashboardPage.startWithPhoto", "Start with a photo")}
              <input type="file" accept="image/*" className="hidden" onChange={uploadPhoto} />
            </label>
            {reading && <p className="text-victory-muted text-xs" data-testid="listing-reading">{tx("ui.proDashboardPage.reading", "Reading your photo…")}</p>}
            {help && !reading && <p className="text-victory-muted text-xs" data-testid="listing-filled">{tx("ui.proDashboardPage.filled", "We filled this in from your photo. Check it and change anything.")}</p>}
            {(draft.image_url || help) && (<>
            <input aria-label={tx("ui.proDashboardPage.title", "Title")} className="victory-input" placeholder={tx("ui.proDashboardPage.reaperHoodie", "Reaper hoodie")} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={60} />
            {help?.kinds && (
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tx("ui.proDashboardPage.kind", "What is it?")}>
                {Object.entries(help.kinds).map(([k, label]) => (
                  <button key={k} type="button" role="radio" aria-checked={draft.kind === k} onClick={() => setDraft({ ...draft, kind: k })}
                    className={`filter-pill text-[11px] ${draft.kind === k ? "filter-pill-active" : "filter-pill-inactive"}`}>{tx(`ui.proDashboardPage.kinds.${k}`, label)}</button>
                ))}
              </div>
            )}
            <textarea aria-label={tx("ui.proDashboardPage.description", "Description")} className="victory-input min-h-[72px]" placeholder={tx("ui.proDashboardPage.heavyweightCottonLimitedRun", "Heavyweight cotton, limited run")} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={600} />
            <div className="grid grid-cols-2 gap-2">
              <input aria-label={tx("ui.proDashboardPage.price", "Price £")} className="victory-input" inputMode="decimal" placeholder={tx("ui.proDashboardPage.price", "Price £")} value={draft.price_gbp} onChange={(e) => setDraft({ ...draft, price_gbp: e.target.value })} />
              <input aria-label={tx("ui.proDashboardPage.stock", "Stock")} className="victory-input" inputMode="numeric" placeholder={tx("ui.proDashboardPage.stock", "Stock")} value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} />
            </div>
            {help?.price_hint && (
              <p className="text-victory-muted text-xs" data-testid="price-hint">
                {tx("ui.proDashboardPage.priceHint", "Similar items here are listed at {{low}} to {{high}} (from {{n}} real listings).", { low: gbp(help.price_hint.low), high: gbp(help.price_hint.high), n: help.price_hint.from })}
              </p>
            )}
            <p className="text-victory-muted text-xs">{tx("ui.proDashboardPage.deliveryLabel", "Delivery")}</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(help?.delivery_presets || {}).map(([k, p]) => (
                <button key={k} type="button" aria-pressed={Number(draft.shipping_gbp) === p.gbp} onClick={() => setDraft({ ...draft, shipping_gbp: String(p.gbp) })}
                  className={`filter-pill text-[11px] ${Number(draft.shipping_gbp) === p.gbp ? "filter-pill-active" : "filter-pill-inactive"}`}>
                  {tx(`ui.proDashboardPage.deliveryPresets.${k}`, p.label)}{p.gbp ? ` · ${gbp(p.gbp)}` : ""}
                </button>
              ))}
              <input aria-label={tx("ui.proDashboardPage.delivery", "Delivery £")} className="victory-input w-28" inputMode="decimal" placeholder={tx("ui.proDashboardPage.delivery", "Delivery £")} value={draft.shipping_gbp} onChange={(e) => setDraft({ ...draft, shipping_gbp: e.target.value })} />
            </div>
            <input aria-label={tx("ui.proDashboardPage.sizes", "Sizes")} className="victory-input" placeholder={tx("ui.proDashboardPage.sizesEGS", "Sizes, e.g. S, M, L (leave empty for none)")} value={draft.sizes} onChange={(e) => setDraft({ ...draft, sizes: e.target.value })} />
            </>)}
            <button className="victory-btn-primary" disabled={!draft.image_url || !draft.title || !draft.price_gbp}>{tx("ui.proDashboardPage.listIt", "List it")}</button>
          </form>
          {!native && (
            <button className="victory-card p-3 w-full flex items-center gap-3 text-left" onClick={() => go("/pro/spotlight")}>
              <Zap className="w-5 h-5 text-victory-orange flex-shrink-0" />
              <span className="flex-1 text-sm text-victory-text">{tx("ui.proDashboardPage.spotlightPutYourShop", "Spotlight: put your shop first in the Fighter Market for 7 days")}</span>
              <span className="font-mono text-sm text-victory-lime">£5.99</span>
            </button>
          )}
        </section>

        <section className="space-y-2">
          <p className="section-label flex items-center gap-1.5"><Truck className="w-3 h-3" /> {tx("ui.proDashboardPage.orders", "Orders")}</p>
          {orders.length === 0 ? <p className="text-victory-muted text-sm">{tx("ui.proDashboardPage.noOrdersYet", "No orders yet.")}</p> : orders.map((o) => (
            <div key={o.order_id} className="victory-card p-3 space-y-1.5">
              <p className="text-victory-text text-sm font-semibold">{o.title}{o.size ? ` (${o.size})` : ""} × {o.quantity}</p>
              <p className="text-victory-muted text-xs">{ORDER_STATUS[o.status] || o.status} {tx("ui.proDashboardPage.youGet", "· you get")} {gbp(o.seller_gets_gbp)}</p>
              {o.shipping && <p className="text-victory-text text-xs whitespace-pre-line">{[o.shipping.name, o.shipping.line1, o.shipping.line2, o.shipping.city, o.shipping.postal_code, o.shipping.country].filter(Boolean).join("\n")}</p>}
              {o.status === "paid" && (
                <div className="flex gap-2">
                  <input aria-label={tx("ui.proDashboardPage.trackingNumber", "Tracking number")} className="victory-input flex-1" placeholder={tx("ui.proDashboardPage.trackingNumberOptional", "Tracking number (optional)")} value={tracking[o.order_id] || ""} onChange={(e) => setTracking({ ...tracking, [o.order_id]: e.target.value })} />
                  <button className="victory-btn-primary w-auto px-4 text-sm" onClick={() => ship(o.order_id)}>{tx("ui.proDashboardPage.shipped", "Shipped")}</button>
                </div>
              )}
            </div>
          ))}
        </section>

        <section className="victory-card p-4 space-y-3" data-testid="alias-partner-settings">
          <p className="section-label flex items-center gap-1.5"><Swords className="w-3 h-3" /> {tx("ui.proDashboardPage.fansTrainWith", "Fans train with")} {card.alias}</p>
          <p className="text-victory-text text-sm">{tx("ui.proDashboardPage.proMembersCanPick", "Pro members can pick")} {card.alias} {tx("ui.proDashboardPage.asTheirAiTraining", "as their AI training partner, in your style and with your catchphrases.")}{ap.fans ? tx("ui.proDashboardPage.fansHavePickedYou", " {{fans}} fans have picked you so far.", { fans: ap.fans }) : ""}</p>
          {ap.avatar_url && <img src={ap.avatar_url} alt="" className="w-24 h-24 rounded-xl object-cover" />}
          <select aria-label={tx("ui.proDashboardPage.coachingStyle", "Coaching style")} className="victory-input" value={partner.style} onChange={(e) => setPartner({ ...partner, style: e.target.value })}>
            {STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input aria-label={tx("ui.proDashboardPage.characterLook", "Character look")} className="victory-input" placeholder={tx("ui.proDashboardPage.howYourCharacterLooks", "How your character looks, e.g. hooded reaper in lime gloves")} value={partner.look} onChange={(e) => setPartner({ ...partner, look: e.target.value })} maxLength={200} />
          <textarea aria-label={tx("ui.proDashboardPage.catchphrases", "Catchphrases")} className="victory-input min-h-[72px]" placeholder={"Catchphrases, one per line\nReap what you sow"} value={partner.catchphrases} onChange={(e) => setPartner({ ...partner, catchphrases: e.target.value })} />
          {!ap.enabled && (
            <label className="flex items-start gap-2 text-xs text-victory-text min-h-[44px]">
              <input type="checkbox" className="mt-1 accent-victory-lime" checked={partner.consent} onChange={(e) => setPartner({ ...partner, consent: e.target.checked })} />
              {tx("ui.proDashboardPage.iAgreeThatVictory", "I agree that Victory AI can use my alias and an AI character based on it as a training partner for Pro members. I can switch it off at any time.")}
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            {ap.enabled && <BusyButton className="victory-btn-ghost min-h-[44px] text-sm" onClick={() => savePartner(false)}>{tx("ui.proDashboardPage.switchOff", "Switch off")}</BusyButton>}
            <button className="victory-btn-primary min-h-[44px] text-sm col-span-1" disabled={!ap.enabled && !partner.consent} onClick={() => savePartner(true)}>{ap.enabled ? tx("ui.proDashboardPage.saveChanges", "Save changes") : tx("ui.proDashboardPage.switchOn", "Switch on")}</button>
          </div>
        </section>

        <section className="victory-card p-4 space-y-3">
          <p className="section-label flex items-center gap-1.5"><Film className="w-3 h-3" /> {tx("ui.proDashboardPage.talkingClips", "Talking clips")}</p>
          <p className="text-victory-text text-sm">{tx("ui.proDashboardPage.makeShortClipsOf", "Make short clips of your character talking (in Higgsfield or any video app) and upload them. They play for fans training with")} {card.alias} {tx("ui.proDashboardPage.atTheseMomentsWe", "at these moments. We check each one before fans see it.")}</p>
          {CLIP_MOMENTS.map(([k, label]) => {
            const c = (me.clips || {})[k];
            return (
              <label key={k} className="flex items-center justify-between gap-2 min-h-[44px] cursor-pointer">
                <span className="text-sm text-victory-text">{label}</span>
                <span className="text-xs text-victory-lime font-semibold">{c ? (c.approved ? tx("ui.proDashboardPage.live", "Live ✓") : tx("ui.proDashboardPage.waitingForApproval", "Waiting for approval")) : tx("ui.proDashboardPage.upload", "Upload")}</span>
                <input type="file" accept="video/*" className="hidden" onChange={(e) => uploadClip(k, e)} />
              </label>
            );
          })}
        </section>
      </main>
    </div>
  );
}
