import { useState } from "react";
import axios from "axios";
import { MessageCircleHeart } from "lucide-react";
import { API } from "@/App";
import { tx } from "@/i18n/tx";

export const isAdult = (birthDate, today = new Date()) => {
  const b = new Date(birthDate || "");
  if (Number.isNaN(b.getTime())) return false;
  const age = today.getFullYear() - b.getFullYear() - (today < new Date(today.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  return age >= 18;
};

// Real feedback before your squad is big enough to give it: adults can ask the founder, a real
// person, to watch one of their first rounds (backend: /highlights/{id}/ask-founder). Only when asked.
export function AskFounder({ highlightId, user, asked = false }) {
  const [state, setState] = useState(asked ? "asked" : "idle");
  const [note, setNote] = useState("");
  if (!isAdult(user?.birth_date) || state === "hidden") return null;
  const ask = async () => {
    setState("busy");
    try {
      await axios.post(`${API}/highlights/${highlightId}/ask-founder`);
      setState("asked");
    } catch (e) {
      if (e?.response?.status === 400) { setNote(e.response.data?.detail || ""); setState("hidden"); }
      else setState("idle");
    }
  };
  return (
    <section className="victory-card p-4 space-y-2" data-testid="ask-founder">
      {state === "asked" ? (
        <p className="text-victory-text text-sm">{tx("ui.askFounder.asked", "Sent. Archie, who built Victory, will watch it and send you his verdict.")}</p>
      ) : (
        <>
          <p className="text-victory-text text-sm">{tx("ui.askFounder.line", "Want a real person's verdict? Archie, who built Victory, watches early rounds himself.")}</p>
          <button type="button" onClick={ask} disabled={state === "busy"} className="victory-btn-secondary w-full flex items-center justify-center gap-2" data-testid="ask-founder-btn">
            <MessageCircleHeart className="w-4 h-4" /> {tx("ui.askFounder.button", "Ask Archie to watch it")}
          </button>
        </>
      )}
      {note && <p className="text-victory-muted text-xs">{note}</p>}
    </section>
  );
}
