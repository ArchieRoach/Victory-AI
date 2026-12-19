import axios from "axios";
import { API } from "@/App";

// Launch funnel events for the growth report (backend/growth.py). The server works out test
// traffic itself; purchases, renewals and cancellations come only from the stores' webhooks.
export const appEvent = (event) => axios.post(`${API}/growth/app-event`, { event }).catch(() => {});

// app_open once a day per device is plenty; the server also keeps one per person per day.
export function appOpened(now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  try {
    if (localStorage.getItem("victory_app_open_day") === day) return false;
    localStorage.setItem("victory_app_open_day", day);
  } catch {}
  appEvent("app_open");
  return true;
}

// The optional "who sent you?" code: a backstop for attribution, never required.
export const whoSentMe = (code) => axios.post(`${API}/growth/who-sent-me`, { code });
