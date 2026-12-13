import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Youtube, Music2, Instagram, Check } from "lucide-react";
import { API } from "@/App";
import { ToggleRow } from "@/components/ToggleRow";
import { tx } from "@/i18n/tx";

// Where each platform keeps its stream key, said plainly (the Promoter's setup).
const HELP = {
  get youtube() { return tx("ui.streamDestinations.youtubeHelp", "YouTube Studio → Create → Go live → Stream. Copy the Stream URL and Stream key."); },
  get tiktok() { return tx("ui.streamDestinations.tiktokHelp", "TikTok LIVE Center → Go LIVE → copy the Server URL and Stream key. Needs TikTok LIVE access."); },
  get instagram() { return tx("ui.streamDestinations.instagramHelp", "On a computer: Instagram → Create → Live video. Copy the URL and key. Instagram gives a new key each time you go live."); },
};
const ICONS = { youtube: Youtube, tiktok: Music2, instagram: Instagram };

// Paste each platform's stream key once; going live sends the stream to all switched-on ones.
// Keys go to the server encrypted and are never shown again, only their last 4 characters.
export function StreamDestinations() {
  const [data, setData] = useState(null);
  const [edits, setEdits] = useState({});
  const [saving, setSaving] = useState(false);
  // Validate on blur: a half-typed URL isn't an error yet. It's checked when you leave the box,
  // then re-checked as you fix it, so the red goes away the moment it's right.
  const [touched, setTouched] = useState({});

  useEffect(() => {
    axios.get(`${API}/promoter/destinations`).then((r) => setData(r.data)).catch(() => setData(false));
  }, []);

  if (data === null) return <div className="skeleton-shimmer h-40 rounded-lg" />;
  if (data === false) return null;
  if (!data.allowed) {
    return (
      <div className="victory-card p-4" data-testid="destinations-minor">
        <p className="text-victory-muted text-sm">{tx("ui.streamDestinations.adultsOnly", "Streaming to YouTube, TikTok and Instagram at the same time is for 18+. You can still go live in Victory AI.")}</p>
      </div>
    );
  }

  const value = (d, field) => (edits[d.platform]?.[field] ?? (field === "stream_key" ? "" : d[field]));
  const set = (platform, field, v) => setEdits((e) => ({ ...e, [platform]: { ...e[platform], [field]: v } }));

  const urlError = (d) => {
    const url = (value(d, "url") || "").trim();
    return value(d, "enabled") && url && !/^rtmps?:\/\/\S+$/i.test(url)
      ? tx("ui.streamDestinations.badUrl", "That doesn't look like a server URL. It should start with rtmp:// or rtmps://")
      : "";
  };

  const save = async () => {
    const bad = data.destinations.filter((d) => urlError(d));
    if (bad.length) { setTouched((t) => ({ ...t, ...Object.fromEntries(bad.map((d) => [d.platform, true])) })); return; }
    setSaving(true);
    try {
      const destinations = data.destinations
        .filter((d) => value(d, "enabled") || d.key_hint || value(d, "stream_key"))
        .map((d) => ({ platform: d.platform, url: value(d, "url"), stream_key: value(d, "stream_key"), enabled: !!value(d, "enabled") }));
      const { data: out } = await axios.put(`${API}/promoter/destinations`, { destinations });
      const byPlatform = Object.fromEntries(out.destinations.map((d) => [d.platform, d]));
      setData({ ...data, destinations: data.destinations.map((d) => byPlatform[d.platform] || d) });
      setEdits({});
      toast.success(tx("ui.streamDestinations.saved", "Saved. Your next live goes out to every platform you switched on."));
    } catch (e) {
      toast.error(e?.response?.data?.detail || tx("ui.streamDestinations.couldntSave", "Couldn't save that"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="victory-card p-4 space-y-4" data-testid="stream-destinations">
      <div>
        <p className="text-victory-text font-heading font-bold">{tx("ui.streamDestinations.title", "Go live everywhere at once")}</p>
        <p className="text-victory-muted text-xs">{tx("ui.streamDestinations.line", "Paste each platform's stream key once. Your next live goes out on all of them. Squad-only lives stay in Victory AI.")}</p>
      </div>
      {data.destinations.map((d) => {
        const Icon = ICONS[d.platform];
        return (
          <div key={d.platform} className="space-y-2 pt-3" data-testid={`dest-${d.platform}`}>
            <ToggleRow on={!!value(d, "enabled")} onToggle={(v) => set(d.platform, "enabled", v)} iconOn={Icon} iconOff={Icon}
              title={d.name} description={d.key_hint ? tx("ui.streamDestinations.keySaved", "Key saved ({{hint}})", { hint: d.key_hint }) : HELP[d.platform]} />
            {value(d, "enabled") && (
              <>
                <label htmlFor={`dest-url-${d.platform}`} className="block text-victory-muted text-xs">{tx("ui.streamDestinations.urlLabel", "Server URL")}</label>
                <input id={`dest-url-${d.platform}`} value={value(d, "url")} onChange={(e) => set(d.platform, "url", e.target.value)} inputMode="url" autoCapitalize="none" autoCorrect="off"
                  onBlur={() => setTouched((t) => ({ ...t, [d.platform]: true }))}
                  aria-invalid={touched[d.platform] && urlError(d) ? "true" : undefined}
                  aria-describedby={touched[d.platform] && urlError(d) ? `dest-err-${d.platform}` : undefined}
                  placeholder={tx("ui.streamDestinations.serverUrl", "Server URL (rtmp://…)")}
                  className="w-full min-h-[44px] rounded-xl bg-victory-card-highlight px-3 text-sm text-victory-text" />
                {touched[d.platform] && urlError(d) && (
                  <p id={`dest-err-${d.platform}`} role="alert" className="field-error">{urlError(d)}</p>
                )}
                <label htmlFor={`dest-key-${d.platform}`} className="block text-victory-muted text-xs">{tx("ui.streamDestinations.keyLabel", "Stream key")}</label>
                <input id={`dest-key-${d.platform}`} value={value(d, "stream_key")} onChange={(e) => set(d.platform, "stream_key", e.target.value)} type="password" autoCapitalize="none" autoCorrect="off" autoComplete="off"
                  placeholder={d.key_hint ? tx("ui.streamDestinations.keepKey", "Leave empty to keep the saved key") : tx("ui.streamDestinations.pasteKey", "Paste your stream key")}
                  className="w-full min-h-[44px] rounded-xl bg-victory-card-highlight px-3 text-sm text-victory-text" />
                {d.key_hint && <p className="text-victory-muted text-[11px]">{HELP[d.platform]}</p>}
              </>
            )}
          </div>
        );
      })}
      <button type="button" onClick={save} disabled={saving} className="victory-btn-secondary w-full flex items-center justify-center gap-2 disabled:opacity-60" data-testid="dest-save">
        <Check className="w-4 h-4" /> {tx("ui.streamDestinations.save", "Save")}
      </button>
    </section>
  );
}
