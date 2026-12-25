import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { ArrowLeft, Shuffle, Pin, Download, Share2, ImagePlus, X, Check, Store } from "lucide-react";
import { API, useAuth } from "@/App";
import { tx } from "@/i18n/tx";
import { analytics } from "@/lib/analytics";
import { uploadFile } from "@/lib/proShop";
import { ticketPage, fightDate } from "@/lib/fightTickets";
import { brandPalettes } from "@/theme/theme";
import { LogoArt, PosterArt, MockupArt } from "@/components/BrandArt";
import {
  SYMBOL_KEYS, FRAMES, LAYOUTS, FONTS, PALETTES, TEMPLATES, MOCKUPS,
  suggestLogos, renderLogo, renderPoster, canvasBlob, shareOrDownload, fileName, ensureFonts,
} from "@/lib/brandKit";

// Goal: permission to show off and identity expression. A fighter with their own logo and fight
//   poster looks the part, shares it, and grows a fan base (followers, merch sales).
// Psychology: the IKEA effect (people value and share what they helped make) and self-presentation;
//   starting from six ready ideas beats a blank page (choice over creation keeps it effortless).
// Design: the Promoter offers six logos that fit the fighter's style; one tap picks, chips tweak,
//   "Pin to profile" shows it to fans. Posters reuse the logo and colours. Everything downloads
//   as a sharp PNG for Instagram or a print shop.
const labels = () => ({
  symbol: {
    glove: tx("ui.brandStudio.symGlove", "Glove"), bolt: tx("ui.brandStudio.symBolt", "Lightning"),
    crown: tx("ui.brandStudio.symCrown", "Crown"), flame: tx("ui.brandStudio.symFlame", "Flame"),
    star: tx("ui.brandStudio.symStar", "Star"), horns: tx("ui.brandStudio.symHorns", "Horns"),
    gem: tx("ui.brandStudio.symGem", "Diamond"), trophy: tx("ui.brandStudio.symTrophy", "Trophy"),
    mountain: tx("ui.brandStudio.symMountain", "Mountain"), target: tx("ui.brandStudio.symTarget", "Target"),
  },
  frame: {
    circle: tx("ui.brandStudio.frameCircle", "Circle"), shield: tx("ui.brandStudio.frameShield", "Shield"),
    hex: tx("ui.brandStudio.frameHex", "Hexagon"), diamond: tx("ui.brandStudio.frameDiamond", "Diamond"),
    none: tx("ui.brandStudio.frameNone", "No frame"),
  },
  layout: {
    badge: tx("ui.brandStudio.layoutBadge", "Badge"), stacked: tx("ui.brandStudio.layoutStacked", "Stacked"),
    monogram: tx("ui.brandStudio.layoutMonogram", "Initials"),
  },
  font: {
    modern: tx("ui.brandStudio.fontModern", "Modern"), tech: tx("ui.brandStudio.fontTech", "Tech"),
    classic: tx("ui.brandStudio.fontClassic", "Classic"),
  },
  template: {
    main_event: tx("ui.brandStudio.tplMain", "Main event"), neon: tx("ui.brandStudio.tplNeon", "Neon"),
    classic: tx("ui.brandStudio.tplClassic", "Old school"),
  },
  mockup: { tee: tx("ui.brandStudio.tee", "T-shirt"), hoodie: tx("ui.brandStudio.hoodie", "Hoodie") },
});

function Chips({ options, value, onChange, names, testId }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 no-scrollbar" data-testid={testId}>
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onChange(o)} aria-pressed={value === o}
          className={`flex-shrink-0 px-3 min-h-[40px] rounded-full border text-sm font-semibold active:scale-[0.97] motion-safe:transition-transform ${
            value === o ? "border-victory-accent bg-victory-card-highlight text-victory-accent" : "border-victory-border text-victory-muted"}`}>
          {names[o] || o}
        </button>
      ))}
    </div>
  );
}

function Swatches({ value, onChange }) {
  return (
    <div className="flex gap-2 flex-wrap" data-testid="brand-palettes">
      {PALETTES.map((p) => {
        const c = brandPalettes[p];
        return (
          <button key={p} type="button" onClick={() => onChange(p)} aria-pressed={value === p} aria-label={p}
            className={`w-10 h-10 rounded-full border-2 flex items-center justify-center active:scale-[0.97] motion-safe:transition-transform ${value === p ? "border-victory-accent" : "border-victory-border"}`}
            style={{ background: c.bg }}>
            <span className="w-4 h-4 rounded-full" style={{ background: c.accent }} />
          </button>
        );
      })}
    </div>
  );
}

function Field({ label, value, onChange, max, testId, placeholder }) {
  return (
    <label className="block">
      <span className="text-victory-muted text-xs">{label}</span>
      <input value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} data-testid={testId} placeholder={placeholder}
        className="victory-input w-full mt-1" />
    </label>
  );
}

export default function BrandStudioPage() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const L = labels();
  const [tab, setTab] = useState("logo");
  const [info, setInfo] = useState(null);
  const [logo, setLogo] = useState(null);
  const [poster, setPoster] = useState(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState("");
  const [hasFight, setHasFight] = useState(false);
  const fileRef = useRef(null);
  const isPro = user?.pro?.status === "verified";

  useEffect(() => {
    ensureFonts();
    const fightReq = axios.get(`${API}/promoter/fight`).then((r) => r.data.fight).catch(() => null);
    axios.get(`${API}/promoter/brand`).then(async ({ data }) => {
      const fight = await fightReq;
      setHasFight(!!fight);
      setInfo(data);
      const name = data.suggested_name || tx("ui.brandStudio.defaultName", "Fighter");
      const first = data.brand?.logo || suggestLogos(name, data.fighter_style, 0)[0];
      setLogo(first);
      setPoster(data.brand?.poster || { template: "main_event", headline: name, opponent: fight?.opponent || "", event: fight?.event || "",
        date_text: fight ? fightDate(fight.date) : "", venue: data.minor ? "" : fight?.venue || "",
        tagline: "", photo_url: "", palette: first.palette, show_logo: true, ticket_qr: !!fight });
    }).catch(() => toast.error(tx("ui.brandStudio.couldntLoad", "Couldn't load your brand. Try again.")));
  }, []);

  const ideas = useMemo(() => (logo ? suggestLogos(logo.name, info?.fighter_style, round)
    .map((s) => ({ ...s, tagline: logo.tagline })) : []), [logo?.name, logo?.tagline, info?.fighter_style, round]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!info || !logo || !poster) {
    return <div className="min-h-screen bg-victory-bg flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-victory-accent border-t-transparent animate-spin" /></div>;
  }

  const setL = (patch) => setLogo((s) => ({ ...s, ...patch }));
  const setP = (patch) => setPoster((s) => ({ ...s, ...patch }));
  const pinnedLogo = info.brand?.logo;
  const posterLogo = logo;
  const posterTickets = hasFight && user?.user_id ? ticketPage(user.user_id) : null;

  const pin = async (kind) => {
    const spec = kind === "logo" ? logo : poster;
    setBusy(`pin-${kind}`);
    try {
      const { data } = await axios.put(`${API}/promoter/brand/${kind}`, { spec });
      setInfo((i) => ({ ...i, brand: { ...i.brand, [kind]: data[kind] } }));
      refreshUser?.();
      analytics.capture("brand_pinned", { kind, template: spec.template, layout: spec.layout });
      toast.success(tx("ui.brandStudio.pinned", "Pinned to your profile"));
    } catch (e) {
      const d = e?.response?.data?.detail;
      toast.error(typeof d === "string" ? d : tx("ui.brandStudio.pinFailed", "Couldn't pin it. Try again."));
    } finally { setBusy(""); }
  };

  const exportArt = async (kind) => {
    setBusy(`share-${kind}`);
    try {
      const c = document.createElement("canvas");
      if (kind === "logo") { await ensureFonts(); renderLogo(c, logo, { size: 2048, transparent: true }); }
      else await renderPoster(c, poster, { logo: poster.show_logo ? posterLogo : null, ticketPage: posterTickets, qrLabel: tx("ui.brandStudio.qrLabel", "TICKETS") });
      const how = await shareOrDownload(await canvasBlob(c), fileName(kind === "logo" ? logo.name : poster.headline, kind),
        kind === "logo" ? logo.name : poster.headline);
      if (how === "downloaded") toast.success(tx("ui.brandStudio.saved", "Saved to your downloads"));
      if (how === "failed") throw new Error("export");
      analytics.capture("brand_exported", { kind, how });
    } catch {
      toast.error(tx("ui.brandStudio.exportFailed", "Couldn't make the image. Try again."));
    } finally { setBusy(""); }
  };

  const addPhoto = async (file) => {
    if (!file) return;
    setBusy("photo");
    try { setP({ photo_url: await uploadFile(axios, API, file, "image", "victory_brand") }); }
    catch { toast.error(tx("ui.brandStudio.photoFailed", "Couldn't add that photo. Try another.")); }
    finally { setBusy(""); }
  };

  const tabs = [["logo", tx("ui.brandStudio.tabLogo", "Logo")], ["poster", tx("ui.brandStudio.tabPoster", "Fight poster")],
    ["merch", tx("ui.brandStudio.tabMerch", "Merch")]];

  return (
    <div className="min-h-screen bg-victory-bg pb-28" data-testid="brand-studio">
      <header className="p-4 flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label={tx("ui.brandStudio.back", "Go back")}
          className="w-11 h-11 rounded-full flex items-center justify-center text-victory-text active:scale-[0.97] motion-safe:transition-transform">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-heading font-extrabold text-victory-text leading-tight">{tx("ui.brandStudio.title", "Brand studio")}</h1>
          <p className="text-victory-muted text-xs">{tx("ui.brandStudio.line", "Your Promoter designs your logo and fight posters. Pin them to your profile.")}</p>
        </div>
      </header>

      <div className="px-4 max-w-md mx-auto">
        <div className="flex p-1 rounded-full bg-victory-card mb-4" role="tablist">
          {tabs.map(([k, t]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-testid={`brand-tab-${k}`}
              className={`flex-1 min-h-[40px] rounded-full text-sm font-bold motion-safe:transition-colors ${tab === k ? "bg-victory-accent text-victory-bg" : "text-victory-muted"}`}>{t}</button>
          ))}
        </div>

        {tab === "logo" && (
          <div className="space-y-4">
            <div className="victory-card p-4 flex justify-center" data-testid="brand-logo-preview">
              <LogoArt spec={logo} size={240} className="rounded-2xl" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={tx("ui.brandStudio.brandName", "Brand name")} value={logo.name} max={24} testId="brand-name"
                onChange={(v) => setL({ name: v })} />
              <Field label={tx("ui.brandStudio.tagline", "Tagline (optional)")} value={logo.tagline} max={28} testId="brand-tagline"
                placeholder={tx("ui.brandStudio.taglineHint", "e.g. Team Storm")} onChange={(v) => setL({ tagline: v })} />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="section-label">{tx("ui.brandStudio.ideas", "Your Promoter's ideas")}</p>
                <button type="button" onClick={() => setRound((r) => r + 1)} data-testid="brand-shuffle"
                  className="flex items-center gap-1 text-victory-accent text-sm font-bold min-h-[40px] px-2 active:scale-[0.97] motion-safe:transition-transform">
                  <Shuffle className="w-4 h-4" /> {tx("ui.brandStudio.more", "More ideas")}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2" data-testid="brand-ideas">
                {ideas.map((s, i) => (
                  <button key={`${round}-${i}`} type="button" onClick={() => setLogo(s)} aria-label={tx("ui.brandStudio.pickIdea", "Use idea {{n}}", { n: i + 1 })}
                    className="rounded-2xl overflow-hidden border border-victory-border active:scale-[0.97] motion-safe:transition-transform">
                    <LogoArt spec={s} size={120} fill className="block" />
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <p className="section-label">{tx("ui.brandStudio.tweak", "Make it yours")}</p>
              <Chips options={SYMBOL_KEYS} value={logo.symbol} onChange={(v) => setL({ symbol: v })} names={L.symbol} testId="brand-symbols" />
              <Chips options={LAYOUTS} value={logo.layout} onChange={(v) => setL({ layout: v })} names={L.layout} />
              <Chips options={FRAMES} value={logo.frame} onChange={(v) => setL({ frame: v })} names={L.frame} />
              <Chips options={FONTS} value={logo.font} onChange={(v) => setL({ font: v })} names={L.font} />
              <Swatches value={logo.palette} onChange={(v) => setL({ palette: v })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="victory-btn-secondary flex items-center justify-center gap-2" disabled={!!busy}
                onClick={() => exportArt("logo")} data-testid="brand-logo-download">
                <Download className="w-4 h-4" /> {tx("ui.brandStudio.download", "Save PNG")}
              </button>
              <button type="button" className="victory-btn-primary flex items-center justify-center gap-2" disabled={!!busy || !logo.name.trim()}
                onClick={() => pin("logo")} data-testid="brand-logo-pin">
                <Pin className="w-4 h-4" /> {pinnedLogo && JSON.stringify({ ...pinnedLogo, pinned_at: undefined }) === JSON.stringify({ ...logo, pinned_at: undefined })
                  ? tx("ui.brandStudio.pinnedShort", "Pinned") : tx("ui.brandStudio.pin", "Pin to profile")}
              </button>
            </div>
          </div>
        )}

        {tab === "poster" && (
          <div className="space-y-4">
            <div className="rounded-2xl overflow-hidden border border-victory-border" data-testid="brand-poster-preview">
              <PosterArt spec={poster} logo={poster.show_logo ? posterLogo : null} ticketPage={posterTickets} />
            </div>
            <Chips options={TEMPLATES} value={poster.template} onChange={(v) => setP({ template: v })} names={L.template} testId="brand-templates" />
            <Swatches value={poster.palette} onChange={(v) => setP({ palette: v })} />
            <div className="grid grid-cols-2 gap-3">
              <Field label={tx("ui.brandStudio.headline", "Your fight name")} value={poster.headline} max={24} testId="poster-headline" onChange={(v) => setP({ headline: v })} />
              <Field label={tx("ui.brandStudio.opponent", "Opponent (optional)")} value={poster.opponent} max={24} testId="poster-opponent" onChange={(v) => setP({ opponent: v })} />
              <Field label={tx("ui.brandStudio.event", "Event (optional)")} value={poster.event} max={28} placeholder={tx("ui.brandStudio.eventHint", "e.g. Fight Night")} onChange={(v) => setP({ event: v })} />
              <Field label={tx("ui.brandStudio.date", "Date (optional)")} value={poster.date_text} max={28} placeholder={tx("ui.brandStudio.dateHint", "e.g. Sat 14 March")} onChange={(v) => setP({ date_text: v })} />
              {!info.minor && (
                <Field label={tx("ui.brandStudio.venue", "Venue (optional)")} value={poster.venue} max={40} onChange={(v) => setP({ venue: v })} />
              )}
              <Field label={tx("ui.brandStudio.posterTagline", "Tagline (optional)")} value={poster.tagline} max={48} onChange={(v) => setP({ tagline: v })} />
            </div>
            {info.minor && <p className="text-victory-muted text-xs">{tx("ui.brandStudio.minorVenue", "Venues stay off posters for under-18s, so nobody knows where you'll be.")}</p>}
            <div className="flex items-center gap-3">
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => addPhoto(e.target.files?.[0])} />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={busy === "photo"} data-testid="poster-photo"
                className="victory-btn-secondary flex-1 flex items-center justify-center gap-2">
                <ImagePlus className="w-4 h-4" /> {busy === "photo" ? tx("ui.brandStudio.uploading", "Adding…")
                  : poster.photo_url ? tx("ui.brandStudio.changePhoto", "Change photo") : tx("ui.brandStudio.addPhoto", "Add your photo")}
              </button>
              {poster.photo_url && (
                <button type="button" onClick={() => setP({ photo_url: "" })} aria-label={tx("ui.brandStudio.removePhoto", "Remove photo")}
                  className="w-11 h-11 rounded-full border border-victory-border flex items-center justify-center text-victory-muted"><X className="w-4 h-4" /></button>
              )}
            </div>
            <button type="button" onClick={() => setP({ show_logo: !poster.show_logo })} aria-pressed={poster.show_logo}
              className="flex items-center gap-2 text-sm text-victory-text min-h-[40px]">
              <span className={`w-6 h-6 rounded-md border flex items-center justify-center ${poster.show_logo ? "bg-victory-accent border-victory-accent text-victory-bg" : "border-victory-border"}`}>
                {poster.show_logo && <Check className="w-4 h-4" />}
              </span>
              {tx("ui.brandStudio.showLogo", "Put my logo on it")}
            </button>
            {hasFight ? (
              <button type="button" onClick={() => setP({ ticket_qr: !poster.ticket_qr })} aria-pressed={!!poster.ticket_qr} data-testid="poster-ticket-qr"
                className="flex items-center gap-2 text-sm text-victory-text min-h-[40px]">
                <span className={`w-6 h-6 rounded-md border flex items-center justify-center ${poster.ticket_qr ? "bg-victory-accent border-victory-accent text-victory-bg" : "border-victory-border"}`}>
                  {poster.ticket_qr && <Check className="w-4 h-4" />}
                </span>
                {tx("ui.brandStudio.ticketQr", "Add a QR code for tickets")}
              </button>
            ) : (
              <p className="text-victory-muted text-xs">{tx("ui.brandStudio.ticketQrHint", "Add your next fight on the Promoter screen to put a ticket QR code on your poster.")}</p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="victory-btn-secondary flex items-center justify-center gap-2" disabled={!!busy}
                onClick={() => exportArt("poster")} data-testid="brand-poster-share">
                <Share2 className="w-4 h-4" /> {tx("ui.brandStudio.share", "Share")}
              </button>
              <button type="button" className="victory-btn-primary flex items-center justify-center gap-2" disabled={!!busy || !poster.headline.trim()}
                onClick={() => pin("poster")} data-testid="brand-poster-pin">
                <Pin className="w-4 h-4" /> {tx("ui.brandStudio.pin", "Pin to profile")}
              </button>
            </div>
          </div>
        )}

        {tab === "merch" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {MOCKUPS.map((m) => (
                <figure key={m} className="victory-card p-2 text-center">
                  <MockupArt kind={m} logo={logo} size={150} className="w-full h-auto rounded-xl" />
                  <figcaption className="text-victory-muted text-xs mt-1">{L.mockup[m]}</figcaption>
                </figure>
              ))}
            </div>
            <p className="text-victory-muted text-sm">{tx("ui.brandStudio.merchLine", "This is a mockup. Save your logo as a sharp PNG with a see-through background and send it to any print shop.")}</p>
            <button type="button" className="victory-btn-primary w-full flex items-center justify-center gap-2" disabled={!!busy}
              onClick={() => exportArt("logo")} data-testid="brand-merch-download">
              <Download className="w-4 h-4" /> {tx("ui.brandStudio.downloadPrint", "Save logo for printing")}
            </button>
            {isPro ? (
              <button type="button" className="victory-btn-secondary w-full flex items-center justify-center gap-2" onClick={() => navigate("/pro/dashboard")}>
                <Store className="w-4 h-4" /> {tx("ui.brandStudio.listIt", "List it in your shop")}
              </button>
            ) : (
              <p className="text-victory-muted text-xs">{tx("ui.brandStudio.proOnly", "Verified pros can sell their merch in the app.")}</p>
            )}
            {isPro && <p className="text-victory-muted text-xs">{tx("ui.brandStudio.realPhoto", "Shop listings need a photo of the real item, so buyers know exactly what they'll get.")}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
