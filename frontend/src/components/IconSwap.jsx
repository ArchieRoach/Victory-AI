// Swapping one icon for another (play/pause, copy/tick, sound on/off): both sit in the same
// spot and cross-fade with a little blur and scale, so the change reads as one icon turning
// into the next instead of a flicker. Fast (150ms, ease-out); reduced motion is a plain swap
// (index.css). The icons are decorative: the button keeps its own label.
export function IconSwap({ on, onIcon, offIcon, className = "" }) {
  return (
    <span className={`icon-swap ${className}`} aria-hidden="true">
      <span className="icon-swap-item" data-shown={on ? "true" : "false"}>{onIcon}</span>
      <span className="icon-swap-item" data-shown={on ? "false" : "true"}>{offIcon}</span>
    </span>
  );
}
