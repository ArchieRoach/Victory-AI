import { useEffect, useRef, useState } from "react";

// Disable on submit: a button whose action talks to the server locks itself until the
// answer comes back, so a double tap can't save, send or buy twice. aria-busy tells screen
// readers it's working; the button keeps its size so nothing jumps.
export function BusyButton({ onClick, disabled, children, type = "button", ...rest }) {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const handle = async (e) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try { await onClick?.(e); } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <button type={type} {...rest} onClick={handle} disabled={disabled || busy} aria-busy={busy || undefined}>
      {children}
    </button>
  );
}
