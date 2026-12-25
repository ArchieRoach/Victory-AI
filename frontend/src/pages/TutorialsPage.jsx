import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { ChevronLeft, Copy, Download, Film, Play, Trash2 } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";
import { BottomNav } from "@/components/BottomNav";
import { isStruggle, STRUGGLE_IDS, struggleLabel } from "@/lib/struggles";
import { uploadMedia } from "@/lib/upload";
import { fetchVideoFile, shareVideoFile } from "@/lib/shareVideo";
import { canExport, exportWithCreative } from "@/lib/creativeRender";
import CreativeOverlay from "@/components/creative/CreativeOverlay";
import { levelIndex, levelsOf } from "@/lib/creatives";
import CreativeEditor, { creativeReady, emptyCreative } from "@/components/creative/CreativeEditor";

// Goal: moves that are easier to see than read get shown, and each clip doubles as a social post.
// Psychology: show, don't tell; one clear demo with three cues fits working memory. Honest
//   bootstrapping: these are made by the Victory team and say so, never passed off as other fighters.
// Design: a short list (technique or exercises), tap to play inline with three cues and one next
//   step ("Try it in a round" for a struggle). Admins add videos here and copy a ready caption.
const KIND_LABEL = {
  technique: () => tx("ui.tutorials.technique", "Technique"),
  exercise: () => tx("ui.tutorials.exercises", "Exercises"),
};

// Burns the creative into the clip and hands it to the share sheet (or saves it) for socials.
async function exportClip(source, creative, setPct) {
  try {
    setPct(0);
    const src = typeof source === "string" ? await fetchVideoFile(source) : source;
    const out = await exportWithCreative(src, creative, { onProgress: setPct });
    await shareVideoFile(out, { title: "Victory AI" });
  } catch {
    toast.error(tx("ui.creative.exportFailed", "Couldn’t make that video here. Try Safari or Chrome."));
  } finally {
    setPct(null);
  }
}

function AddTutorial({ onAdded, initialKind = "technique" }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [title, setTitle] = useState("");
  const [kind, setKindRaw] = useState(initialKind);
  const [creative, setCreative] = useState(emptyCreative(initialKind));
  const [exporting, setExporting] = useState(null);
  const videoRef = useRef(null);
  const setKind = (k) => { setKindRaw(k); setCreative(emptyCreative(k)); };
  useEffect(() => {
    if (!file) { setPreview(null); return undefined; }
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const ready = creativeReady(creative);
  const [topics, setTopics] = useState([]);
  const [cues, setCues] = useState(["", "", ""]);
  const [busy, setBusy] = useState(null);
  const toggle = (id) => setTopics((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id].slice(0, 5)));
  const save = async () => {
    if (!file || title.trim().length < 3) { toast.error(tx("ui.tutorials.needVideo", "Add a video and a title")); return; }
    try {
      setBusy(0);
      const seconds = await new Promise((res) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.onloadedmetadata = () => res(Math.round(v.duration || 0));
        v.onerror = () => res(0);
        v.src = URL.createObjectURL(file);
      });
      const { url } = await uploadMedia(axios, API, file, { kind: "video", folder: "victory_tutorials", onProgress: setBusy });
      const r = await axios.post(`${API}/admin/tutorials`, { title, kind, topics, video_url: url, seconds: Math.min(600, seconds), cues, creative: ready ? creative : null });
      onAdded(r.data);
      setFile(null); setTitle(""); setTopics([]); setCues(["", "", ""]); setCreative(emptyCreative(kind));
      toast.success(tx("ui.tutorials.added", "Video added"));
    } catch (e) {
      toast.error(e?.response?.data?.detail || tx("ui.tutorials.addFailed", "Couldn’t add that video. Try again."));
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="victory-card p-4 space-y-3" data-testid="tutorial-add">
      <p className="font-heading font-bold text-victory-text">{tx("ui.tutorials.addTitle", "Add a how-to video")}</p>
      <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-sm text-victory-muted" data-testid="tutorial-file" />
      {preview && (
        <div className="relative rounded-lg overflow-hidden bg-black">
          <video ref={videoRef} src={preview} controls playsInline className="w-full max-h-[55vh] object-contain" data-testid="tutorial-preview" />
          <CreativeOverlay videoRef={videoRef} creative={ready || (creative.type === "sc" && creative.name.trim()) ? creative : creative.type === "sc" ? null : { ...creative, moves: creative.moves.filter((m) => typeof m.t === "number") }} />
        </div>
      )}
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={tx("ui.tutorials.titlePh", "Title, e.g. The check hook")}
        className="victory-input w-full" data-testid="tutorial-title" />
      <div className="flex gap-2" role="radiogroup">
        {Object.keys(KIND_LABEL).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
            className={`flex-1 min-h-[40px] rounded-full text-sm font-semibold ${kind === k ? "bg-victory-card-highlight text-victory-accent" : "text-victory-muted border border-victory-border"}`}>
            {KIND_LABEL[k]()}
          </button>
        ))}
      </div>
      <p className="text-victory-muted text-xs">{tx("ui.tutorials.fixes", "What it helps with")}</p>
      <div className="flex flex-wrap gap-2">
        {STRUGGLE_IDS.map((id) => (
          <button key={id} type="button" onClick={() => toggle(id)} aria-pressed={topics.includes(id)}
            className={`rounded-full px-3 min-h-[34px] text-xs ${topics.includes(id) ? "bg-victory-card-highlight text-victory-accent" : "border border-victory-border text-victory-muted"}`}>
            {struggleLabel(id)}
          </button>
        ))}
      </div>
      <p className="font-heading font-bold text-victory-text text-sm pt-1">{tx("ui.creative.title", "On-screen creative")}</p>
      <CreativeEditor value={creative} onChange={setCreative} videoRef={videoRef} />
      {cues.map((c, i) => (
        <input key={i} value={c} maxLength={90} onChange={(e) => setCues((cs) => cs.map((x, j) => (j === i ? e.target.value : x)))}
          placeholder={tx("ui.tutorials.cuePh", "Cue {{n}}, e.g. Pivot on your lead foot", { n: i + 1 })} className="victory-input w-full" />
      ))}
      {file && ready && canExport() && (
        <button type="button" onClick={() => exportClip(file, creative, setExporting)} disabled={exporting !== null}
          className="w-full min-h-[44px] rounded-full border border-victory-border text-victory-text text-sm flex items-center justify-center gap-2" data-testid="creative-export">
          <Film className="w-4 h-4" aria-hidden="true" />
          {exporting !== null ? tx("ui.creative.exporting", "Making your video {{pct}}%", { pct: exporting }) : tx("ui.creative.export", "Save for socials, with the creative")}
        </button>
      )}
      <button type="button" onClick={save} disabled={busy !== null} className="victory-btn-secondary w-full" data-testid="tutorial-save">
        {busy !== null ? tx("ui.tutorials.uploading", "Uploading {{pct}}%", { pct: busy }) : tx("ui.tutorials.save", "Add video")}
      </button>
    </section>
  );
}

function TutorialVideo({ t }) {
  const ref = useRef(null);
  const [now, setNow] = useState(0);
  const levels = t.creative?.type === "sc" ? levelsOf(t.creative) : [];
  const at = levelIndex(levels, now);
  const jump = (l) => { const v = ref.current; if (v) { v.currentTime = l.t || 0; v.play?.().catch(() => {}); } };
  return (
    <>
      <div className="relative bg-black">
        <video ref={ref} src={t.video_url} poster={t.poster_url || undefined} controls autoPlay playsInline
          onTimeUpdate={levels.length > 1 ? (e) => setNow(e.currentTarget.currentTime) : undefined}
          className="w-full max-h-[60vh] object-contain" />
        <CreativeOverlay videoRef={ref} creative={t.creative} />
      </div>
      {levels.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 pt-3" role="tablist" aria-label={tx("ui.creative.levels", "Levels")} data-testid="tutorial-levels">
          {levels.map((l, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === at} onClick={() => jump(l)}
              className={`flex-shrink-0 rounded-full px-3 min-h-[36px] text-xs font-semibold ${i === at ? "bg-victory-card-highlight text-victory-accent" : "border border-victory-border text-victory-muted"}`}>
              {tx("ui.creative.level", "Level {{n}}", { n: i + 1 })}{l.name ? ` · ${l.name}` : ""}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export default function TutorialsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const topic = params.get("topic");
  const [kind, setKind] = useState(params.get("kind") || "technique");
  const [list, setList] = useState(null);
  const [canEdit, setCanEdit] = useState(false);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(null);

  useEffect(() => {
    axios.get(`${API}/tutorials`).then((r) => { setList(r.data.tutorials || []); setCanEdit(!!r.data.can_edit); })
      .catch(() => setList([]));
  }, []);

  const shown = (list || []).filter((t) => t.kind === kind && (!topic || t.topics?.includes(topic)));
  const play = (t) => {
    setOpen(open === t.tutorial_id ? null : t.tutorial_id);
    if (open !== t.tutorial_id) axios.post(`${API}/tutorials/${t.tutorial_id}/view`).catch(() => {});
  };
  const copy = async (t) => {
    try { await navigator.clipboard.writeText(t.caption); toast.success(tx("ui.tutorials.copied", "Caption copied")); } catch {}
  };
  const remove = async (t) => {
    await axios.delete(`${API}/admin/tutorials/${t.tutorial_id}`).catch(() => {});
    setList((l) => l.filter((x) => x.tutorial_id !== t.tutorial_id));
  };

  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="tutorials-page">
      <main className="max-w-md mx-auto p-4 pt-6 space-y-4">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate(-1)} aria-label={tx("common.back", "Back")} className="touch-target -ml-2 text-victory-muted">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-heading font-extrabold text-victory-text">{tx("ui.tutorials.title", "How-to videos")}</h1>
            <p className="text-victory-muted text-xs">{tx("ui.tutorials.by", "From the Victory team")}</p>
          </div>
        </div>
        {topic && isStruggle(topic) && <p className="text-victory-text text-sm">{tx("ui.tutorials.for", "For: {{struggle}}", { struggle: struggleLabel(topic) })}</p>}
        <div className="flex gap-2" role="tablist">
          {Object.keys(KIND_LABEL).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
              className={`flex-1 min-h-[40px] rounded-full text-sm font-semibold ${kind === k ? "bg-victory-card-highlight text-victory-text" : "text-victory-muted"}`}>
              {KIND_LABEL[k]()}
            </button>
          ))}
        </div>
        {canEdit && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="w-full min-h-[44px] rounded-full border border-dashed border-victory-border text-victory-text text-sm" data-testid="tutorial-add-open">
            {tx("ui.tutorials.addTitle", "Add a how-to video")}
          </button>
        )}
        {canEdit && adding && <AddTutorial initialKind={kind} onAdded={(t) => { setList((l) => [t, ...(l || [])]); setAdding(false); }} />}
        {list === null && <div className="skeleton-shimmer h-32 rounded-lg" />}
        {list !== null && !shown.length && (
          <p className="text-victory-muted text-sm text-center py-8" data-testid="tutorials-empty">{tx("ui.tutorials.empty", "New videos are on the way.")}</p>
        )}
        <ul className="space-y-3">
          {shown.map((t) => {
            const fix = (t.topics || []).find(isStruggle);
            return (
              <li key={t.tutorial_id} className="victory-card overflow-hidden" data-testid="tutorial">
                {open === t.tutorial_id ? <TutorialVideo t={t} /> : null}
                <button type="button" onClick={() => play(t)} className="w-full p-4 flex items-center gap-3 text-left">
                  <span className="w-11 h-11 rounded-2xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
                    <Play className="w-5 h-5 text-victory-accent" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-victory-text font-heading font-bold">{t.title}</span>
                    <span className="block text-victory-muted text-xs">
                      {t.seconds ? tx("ui.tutorials.seconds", "{{n}} sec", { n: t.seconds }) : ""}{fix ? ` · ${struggleLabel(fix)}` : ""}{!t.published ? ` · ${tx("ui.tutorials.draft", "Hidden")}` : ""}
                    </span>
                  </span>
                </button>
                {open === t.tutorial_id && (
                  <div className="px-4 pb-4 space-y-3">
                    {t.cues?.length > 0 && (
                      <ol className="space-y-1">
                        {t.cues.map((c, i) => <li key={i} className="text-victory-text text-sm"><span className="text-victory-accent font-mono mr-2">{i + 1}</span>{c}</li>)}
                      </ol>
                    )}
                    {fix && (
                      <button type="button" onClick={() => navigate(`/train?work=${fix}`)} className="victory-btn-primary w-full" data-testid="tutorial-try">
                        {tx("ui.tutorials.try", "Try it in a round")}
                      </button>
                    )}
                    {canEdit && (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => copy(t)} className="flex-1 min-h-[40px] rounded-full border border-victory-border text-victory-text text-xs flex items-center justify-center gap-1">
                          <Copy className="w-4 h-4" /> {tx("ui.tutorials.copyCaption", "Copy caption")}
                        </button>
                        {t.creative && canExport() && (
                          <button type="button" onClick={() => exportClip(t.video_url, t.creative, setExporting)} disabled={exporting !== null}
                            aria-label={tx("ui.creative.export", "Save for socials, with the creative")}
                            className="w-10 min-h-[40px] rounded-full border border-victory-border text-victory-text text-xs flex items-center justify-center">
                            {exporting !== null ? `${exporting}%` : <Film className="w-4 h-4" />}
                          </button>
                        )}
                        <a href={t.video_url} download className="flex-1 min-h-[40px] rounded-full border border-victory-border text-victory-text text-xs flex items-center justify-center gap-1">
                          <Download className="w-4 h-4" /> {tx("ui.tutorials.saveVideo", "Save video")}
                        </a>
                        <button type="button" onClick={() => remove(t)} aria-label={tx("ui.tutorials.delete", "Delete")} className="w-10 min-h-[40px] rounded-full border border-victory-border text-victory-danger flex items-center justify-center">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </main>
      <BottomNav />
    </div>
  );
}
