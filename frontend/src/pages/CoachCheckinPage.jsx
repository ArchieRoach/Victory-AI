import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "@/App";
import { tx } from "@/i18n/tx";
import { coachFor } from "@/lib/team";
import { localOptions, progressLine, struggleLabel } from "@/lib/struggles";
import { StrugglePicker } from "@/components/StrugglePicker";
import { BottomNav } from "@/components/BottomNav";
import { useTutorialCount } from "@/lib/tutorials";

// Goal: rounds keep going after what the fighter finds hardest right now (visible progress).
// Psychology: a question from your coach is a conversation, not a form; three answers built from
//   what you said before (recognition beats recall) make answering one tap, and their own answer
//   is the reason to train today.
// Design: opened from the Fight Coach's push ("What do you feel like you're struggling with?").
//   Their coach asks, three answers plus "Something else", then the coach says it back with the
//   honest progress so far and one button: a round built for it.
export default function CoachCheckinPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const coach = coachFor(user, "fight");
  const [options, setOptions] = useState(() => localOptions(user?.onboarding_answers || {}));
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const videos = useTutorialCount({ topic: picked?.id || null });

  useEffect(() => {
    axios.get(`${API}/struggles`).then((r) => { if (r.data?.options?.length) setOptions(r.data.options); }).catch(() => {});
  }, []);

  const pick = async (id) => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}/struggles`, { id, source: "checkin" });
      setPicked({ id, progress: r.data?.progress || null });
    } catch {
      setPicked({ id, progress: null });
    } finally {
      setBusy(false);
    }
  };

  const bubble = (text, testid) => (
    <div className="flex items-end gap-2" data-testid={testid}>
      {coach.avatar
        ? <img src={coach.avatar} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
        : <span className="w-9 h-9 rounded-full bg-victory-card-highlight flex-shrink-0" aria-hidden="true" />}
      <p className="victory-card px-4 py-3 text-victory-text text-left max-w-[85%]">{text}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="coach-checkin-page">
      <main className="max-w-md mx-auto p-6 pt-12 space-y-6">
        <p className="text-victory-muted text-sm text-center">{coach.name}</p>
        {bubble(tx("ui.coachCheckin.ask", "What do you feel like you’re struggling with?"), "checkin-ask")}
        {!picked ? (
          <StrugglePicker options={options} onPick={pick} disabled={busy} />
        ) : (
          <>
            <p className="victory-card px-4 py-3 text-victory-text ml-auto max-w-[85%] w-fit" data-testid="checkin-answer">{struggleLabel(picked.id)}</p>
            {bubble(progressLine(picked.progress)
              ? tx("ui.coachCheckin.replyProgress", "Got it. Your rounds go after that from now on. {{progress}}", { progress: progressLine(picked.progress) })
              : tx("ui.coachCheckin.reply", "Got it. Your rounds go after that from now on. Want to do one now?"), "checkin-reply")}
            <button type="button" onClick={() => navigate(`/train?work=${picked.id}`)} className="victory-btn-primary w-full" data-testid="checkin-train">
              {tx("ui.coachCheckin.train", "Start a round on it")}
            </button>
            {videos.count > 0 && <button type="button" onClick={() => navigate(`/tutorials?topic=${picked.id}`)} className="w-full min-h-[44px] text-victory-text text-sm underline" data-testid="checkin-watch">
              {tx("ui.coachCheckin.watch", "Watch how it’s done first")}
            </button>}
            <button type="button" onClick={() => navigate("/home")} className="w-full min-h-[44px] text-victory-muted text-sm">
              {tx("ui.coachCheckin.later", "Later")}
            </button>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
