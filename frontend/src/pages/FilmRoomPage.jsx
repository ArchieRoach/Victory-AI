import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import QRCode from "qrcode";
import { toast } from "sonner";
import { ChevronLeft, Download, Film, Flag, Plus, Trash2, Users } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";
import { BottomNav } from "@/components/BottomNav";
import { uploadMedia } from "@/lib/upload";
import { fetchVideoFile, shareVideoFile } from "@/lib/shareVideo";
import { ReportModal } from "@/components/ReportModal";

// Goal: everyone at a sparring session gets every clip without a group chat, and each new face who
//   joins to get their clip is a new user (the invite rides on a real moment, not a prompt).
// Psychology: reciprocity (you filmed me, I'll share mine) and loss aversion (your round is in
//   there). One code, one tap: the fewer steps, the more people do it.
// Design: open a Film Room, everyone scans the code or types it, add clips from your phone, and
//   save any clip back to your camera roll. Joining closes after a day; the room goes after a week.
const errorOf = (e, fallback) => e?.response?.data?.detail || fallback;

function Header({ title, sub, onBack }) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={onBack} aria-label={tx("common.back", "Back")} className="touch-target -ml-2 text-victory-muted">
        <ChevronLeft className="w-5 h-5" />
      </button>
      <div className="min-w-0">
        <h1 className="text-2xl font-heading font-extrabold text-victory-text truncate">{title}</h1>
        {sub && <p className="text-victory-muted text-xs">{sub}</p>}
      </div>
    </div>
  );
}

function RoomList() {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    axios.get(`${API}/film-rooms`).then((r) => setRooms(r.data.rooms || [])).catch(() => setRooms([]));
  }, []);
  const open = async () => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}/film-rooms`, { title: tx("ui.filmRoom.defaultTitle", "Sparring") });
      navigate(`/film-room/${r.data.room_id}`);
    } catch (e) {
      toast.error(errorOf(e, tx("ui.filmRoom.openFailed", "Couldn’t open a Film Room. Try again.")));
    } finally {
      setBusy(false);
    }
  };
  const join = async (e) => {
    e.preventDefault();
    if (code.trim().length < 6) return;
    setBusy(true);
    try {
      const r = await axios.post(`${API}/film-rooms/join`, { code });
      navigate(`/film-room/${r.data.room_id}`);
    } catch (err) {
      toast.error(errorOf(err, tx("ui.filmRoom.joinFailed", "Couldn’t join. Check the code.")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="max-w-md mx-auto p-4 pt-6 space-y-6">
      <Header title={tx("ui.filmRoom.title", "Film Room")} sub={tx("ui.filmRoom.sub", "Everyone’s sparring clips, in one place.")} onBack={() => navigate(-1)} />
      <button type="button" onClick={open} disabled={busy} className="victory-btn-primary flex items-center justify-center gap-2" data-testid="filmroom-open">
        <Plus className="w-5 h-5" aria-hidden="true" /> {tx("ui.filmRoom.open", "Open a Film Room")}
      </button>
      <form onSubmit={join} className="victory-card p-4 space-y-3">
        <p className="font-heading font-bold text-victory-text">{tx("ui.filmRoom.haveCode", "Got a code?")}</p>
        <div className="flex gap-2">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} autoCapitalize="characters"
            placeholder="ABC123" className="victory-input flex-1 min-w-0 font-mono text-center text-lg" data-testid="filmroom-code" />
          <button type="submit" disabled={busy || code.trim().length < 6} className="victory-btn-secondary !w-auto px-6 disabled:opacity-40" data-testid="filmroom-join">
            {tx("ui.filmRoom.join", "Join")}
          </button>
        </div>
      </form>
      {rooms === null && <div className="skeleton-shimmer h-20 rounded-lg" />}
      {rooms?.length > 0 && (
        <ul className="space-y-2">
          {rooms.map((r) => (
            <li key={r.room_id}>
              <button type="button" onClick={() => navigate(`/film-room/${r.room_id}`)} className="victory-card w-full p-4 flex items-center gap-3 text-left">
                <span className="w-11 h-11 rounded-2xl bg-victory-card-highlight flex items-center justify-center flex-shrink-0">
                  <Film className="w-5 h-5 text-victory-accent" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-victory-text font-heading font-bold truncate">{r.title}</span>
                  <span className="block text-victory-muted text-xs">
                    {tx("ui.filmRoom.counts", "{{clips}} clips · {{people}} people", { clips: r.clip_count, people: r.member_count })}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function Clip({ c, roomId, onChange, onReload }) {
  const [saving, setSaving] = useState(false);
  const [reporting, setReporting] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const file = await fetchVideoFile(c.video_url, `sparring-${c.clip_id}.mp4`);
      await shareVideoFile(file, { title: c.label || tx("ui.filmRoom.defaultTitle", "Sparring") });
    } catch {
      toast.error(tx("ui.filmRoom.saveFailed", "Couldn’t save that clip. Try again."));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(c.can_remove ? tx("ui.filmRoom.removeAsk", "Remove this clip for everyone?") : tx("ui.filmRoom.takeOutAsk", "Are you in this clip? It’ll be removed for everyone."))) return;
    try { onChange((await axios.delete(`${API}/film-rooms/${roomId}/clips/${c.clip_id}`)).data); } catch {}
  };
  return (
    <li className="victory-card overflow-hidden" data-testid="filmroom-clip">
      <video src={c.video_url} controls playsInline preload="metadata" className="w-full bg-black max-h-[60vh]" />
      <div className="p-3 flex items-center gap-2">
        <span className="min-w-0 flex-1 text-xs text-victory-muted truncate">
          {tx("ui.filmRoom.filmedBy", "Filmed by {{name}}", { name: c.mine ? tx("ui.filmRoom.you", "you") : c.by_name })}
        </span>
        <button type="button" onClick={save} disabled={saving} className="min-h-[44px] px-3 rounded-full border border-victory-border text-victory-text text-xs flex items-center gap-1" data-testid="filmroom-save">
          <Download className="w-4 h-4" aria-hidden="true" /> {saving ? "…" : tx("ui.filmRoom.save", "Save")}
        </button>
        <button type="button" onClick={remove} aria-label={c.can_remove ? tx("ui.filmRoom.remove", "Remove") : tx("ui.filmRoom.takeOut", "I’m in this, remove it")}
          className="w-11 min-h-[44px] rounded-full border border-victory-border text-victory-muted flex items-center justify-center">
          <Trash2 className="w-4 h-4" />
        </button>
        {!c.mine && (
          <button type="button" onClick={() => setReporting(true)} aria-label={tx("ui.filmRoom.report", "Report")} data-testid="filmroom-report"
            className="w-11 min-h-[44px] rounded-full border border-victory-border text-victory-muted flex items-center justify-center">
            <Flag className="w-4 h-4" />
          </button>
        )}
      </div>
      {reporting && <ReportModal contentType="film_clip" contentId={c.clip_id} onClose={() => { setReporting(false); onReload(); }} />}
    </li>
  );
}

function Room({ roomId }) {
  const navigate = useNavigate();
  const [room, setRoom] = useState(null);
  const [qr, setQr] = useState(null);
  const [upload, setUpload] = useState(null);
  const input = useRef(null);
  const reload = () => axios.get(`${API}/film-rooms/${roomId}`).then((r) => setRoom(r.data)).catch(() => setRoom(false));
  useEffect(() => { reload(); }, [roomId]); // eslint-disable-line react-hooks/exhaustive-deps
  const link = room ? `${window.location.origin}/film-room/join/${room.code}` : "";
  useEffect(() => {
    if (!link) return;
    QRCode.toDataURL(link, { width: 480, margin: 1, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(null));
  }, [link]);

  const addClips = async (files) => {
    const list = Array.from(files || []);
    for (let i = 0; i < list.length; i += 1) {
      try {
        setUpload({ n: i + 1, of: list.length, pct: 0 });
        const seconds = await new Promise((res) => {
          const v = document.createElement("video");
          v.preload = "metadata";
          v.onloadedmetadata = () => res(Math.round(v.duration || 0));
          v.onerror = () => res(0);
          v.src = URL.createObjectURL(list[i]);
        });
        const { url } = await uploadMedia(axios, API, list[i], { kind: "video", folder: "victory_filmroom",
          onProgress: (pct) => setUpload({ n: i + 1, of: list.length, pct }) });
        const r = await axios.post(`${API}/film-rooms/${roomId}/clips`, { video_url: url, seconds: Math.min(1800, seconds) });
        setRoom(r.data);
      } catch (e) {
        toast.error(errorOf(e, tx("ui.filmRoom.uploadFailed", "A clip didn’t upload. Try it again.")));
      }
    }
    setUpload(null);
    if (input.current) input.current.value = "";
  };
  const leave = async () => {
    if (!window.confirm(room.is_owner ? tx("ui.filmRoom.closeAsk", "Close this Film Room for everyone?") : tx("ui.filmRoom.leaveAsk", "Leave this Film Room?"))) return;
    await axios.post(`${API}/film-rooms/${roomId}/leave`).catch(() => {});
    navigate("/film-room", { replace: true });
  };

  if (room === null) return <main className="max-w-md mx-auto p-4 pt-6"><div className="skeleton-shimmer h-40 rounded-lg" /></main>;
  if (room === false) {
    return (
      <main className="max-w-md mx-auto p-4 pt-6 space-y-4">
        <Header title={tx("ui.filmRoom.title", "Film Room")} onBack={() => navigate("/film-room")} />
        <p className="text-victory-muted text-sm">{tx("ui.filmRoom.gone", "This Film Room has closed or you’re not in it.")}</p>
      </main>
    );
  }
  return (
    <main className="max-w-md mx-auto p-4 pt-6 space-y-6" data-testid="filmroom-room">
      <Header title={room.title} onBack={() => navigate("/film-room")}
        sub={room.member_count === 1
          ? tx("ui.filmRoom.onePerson", "Just you so far: {{names}}", { names: room.members.join(", ") })
          : tx("ui.filmRoom.people", "{{n}} people: {{names}}", { n: room.member_count, names: room.members.join(", ") })} />
      {room.joining_open && (
        <section className="victory-card p-4 flex items-center gap-4" data-testid="filmroom-code-card">
          {qr && <img src={qr} alt="" className="w-28 h-28 rounded-lg bg-white p-1 flex-shrink-0" />}
          <div className="min-w-0">
            <p className="text-victory-muted text-xs">{tx("ui.filmRoom.scanOrType", "Scan, or type this code")}</p>
            <p className="font-mono text-3xl font-bold text-victory-accent" data-testid="filmroom-code-value">{room.code}</p>
          </div>
        </section>
      )}
      <input ref={input} type="file" accept="video/*" multiple className="hidden" onChange={(e) => addClips(e.target.files)} data-testid="filmroom-file" />
      <button type="button" onClick={() => input.current?.click()} disabled={!!upload} className="victory-btn-primary flex items-center justify-center gap-2" data-testid="filmroom-add">
        <Plus className="w-5 h-5" aria-hidden="true" />
        {upload ? tx("ui.filmRoom.uploading", "Adding clip {{n}} of {{of}} · {{pct}}%", upload) : tx("ui.filmRoom.add", "Add your clips")}
      </button>
      {room.clips.length === 0 ? (
        <p className="text-victory-muted text-sm text-center py-6">{tx("ui.filmRoom.empty", "No clips yet. Add yours and they show up for everyone here.")}</p>
      ) : (
        <ul className="space-y-3">
          {room.clips.map((c) => <Clip key={c.clip_id} c={c} roomId={roomId} onChange={setRoom} onReload={reload} />)}
        </ul>
      )}
      <button type="button" onClick={leave} className="w-full min-h-[44px] text-victory-muted text-sm flex items-center justify-center gap-1">
        <Users className="w-4 h-4" aria-hidden="true" />
        {room.is_owner ? tx("ui.filmRoom.close", "Close this Film Room") : tx("ui.filmRoom.leave", "Leave this Film Room")}
      </button>
    </main>
  );
}

function JoinByLink({ code }) {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  useEffect(() => {
    axios.post(`${API}/film-rooms/join`, { code })
      .then((r) => navigate(`/film-room/${r.data.room_id}`, { replace: true }))
      .catch((e) => setError(errorOf(e, tx("ui.filmRoom.joinFailed", "Couldn’t join. Check the code."))));
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="max-w-md mx-auto p-4 pt-6 space-y-4">
      <Header title={tx("ui.filmRoom.title", "Film Room")} onBack={() => navigate("/film-room")} />
      {error ? <p className="text-victory-text text-sm">{error}</p> : <div className="skeleton-shimmer h-20 rounded-lg" />}
    </main>
  );
}

export default function FilmRoomPage() {
  const { roomId, code } = useParams();
  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="filmroom-page">
      {code ? <JoinByLink code={code} /> : roomId ? <Room roomId={roomId} /> : <RoomList />}
      <BottomNav />
    </div>
  );
}
