import { useEffect, useState } from "react";
import axios from "axios";
import { API } from "@/App";

// How many published how-to videos match (backend/tutorials.py). Links to them only show when
// there's something to watch, so nobody taps into an empty page (admins always see the way in, to add some).
export function useTutorialCount({ topic = null, kind = null } = {}) {
  const [n, setN] = useState({ count: 0, canEdit: false });
  useEffect(() => {
    let live = true;
    axios.get(`${API}/tutorials`, { params: { ...(topic ? { topic } : {}), ...(kind ? { kind } : {}) } })
      .then((r) => { if (live) setN({ count: (r.data?.tutorials || []).filter((t) => t.published).length, canEdit: !!r.data?.can_edit }); })
      .catch(() => {});
    return () => { live = false; };
  }, [topic, kind]);
  return n;
}
