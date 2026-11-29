/**
 * Only one phone QR code open at a time (Codex 2026-11-29). Every QR panel reads the same phone inbox, so with two open
 * an upload could land wherever the other one sent it. Opening one tells the others to close.
 */
const EVENT = "mavya:phone-open";

/** This QR panel (`who`) is opening: every other one closes. */
export function claimPhone(who: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: who }));
}

/** Calls `close` whenever another QR panel opens. Returns the unsubscribe. */
export function onOtherPhone(who: string, close: () => void): () => void {
  const listen = (e: Event) => { if ((e as CustomEvent<string>).detail !== who) close(); };
  window.addEventListener(EVENT, listen);
  return () => window.removeEventListener(EVENT, listen);
}
