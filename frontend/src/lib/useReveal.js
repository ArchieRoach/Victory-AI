import { useEffect, useRef, useState } from "react";
import { createSpring, prefersReducedMotion, SPRING } from "@/lib/motion";

// Springs settle within 0.5 units, so they run on a 0..1000 scale and report 0..1. A bouncy
// config can pass 1 on the way (overshoot), which is the point for a stamp.
const SCALE = 1000;

const still = () => typeof window === "undefined" || typeof window.matchMedia !== "function" || prefersReducedMotion();

// 0 → 1 once `start` is true (after `delay` ms). Reduced motion and test runs get 1 at once.
export function useReveal({ start = true, delay = 0, config = SPRING.reveal } = {}) {
  const [p, setP] = useState(() => (still() ? 1 : 0));
  const ran = useRef(false);
  useEffect(() => {
    if (!start || ran.current) return undefined;
    if (still()) { setP(1); return undefined; }
    ran.current = true;
    const spring = createSpring({ from: 0, config, onUpdate: (x) => setP(x / SCALE) });
    const id = setTimeout(() => spring.to(SCALE), delay);
    return () => { clearTimeout(id); spring.stop(); };
  }, [start]); // eslint-disable-line react-hooks/exhaustive-deps
  return p;
}

// True once the element has been on screen, so a moment at the bottom of a page plays when
// it's seen, not while it's out of view.
export function useSeen(ref) {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, seen]);
  return seen;
}

// Impact shake: a quick sideways tremor that dies away (about 0.3s), from 0..1 time.
export function shakeAt(t) {
  if (t <= 0 || t >= 1) return 0;
  return Math.sin(t * Math.PI * 6) * 6 * (1 - t);
}

// Where the level bar stood before this session's points, so the fill shows what was earned.
// pct = progress into the level, to_next = points still needed; a level-up starts from empty.
export function levelStart({ pct = 0, earned = 0, to_next: toNext = 0 } = {}) {
  if (!earned || pct >= 100) return pct;
  const span = toNext / Math.max(0.01, 1 - pct / 100);
  const into = (span * pct) / 100;
  if (!span || earned > into) return 0;
  return Math.max(0, pct - (earned / span) * 100);
}
