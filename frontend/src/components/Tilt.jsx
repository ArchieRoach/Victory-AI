import { useRef } from "react";

// 3D tilt: a card leans towards the finger (up to 8°) while you touch or point at it, and
// springs back flat when you let go. Scrolling still works; reduced motion leaves it flat.
export function Tilt({ children, className = "", max = 8 }) {
  const ref = useRef(null);
  const move = (e) => {
    const el = ref.current;
    if (!el || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--tilt-x", `${(-y * max).toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${(x * max).toFixed(2)}deg`);
    el.dataset.tilting = "true";
  };
  const reset = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
    delete el.dataset.tilting;
  };
  return (
    <div ref={ref} className={`tilt ${className}`} onPointerMove={move} onPointerLeave={reset}
      onPointerUp={reset} onPointerCancel={reset}>
      {children}
    </div>
  );
}
