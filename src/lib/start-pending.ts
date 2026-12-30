/**
 * /start picks made before sign-in (founder 2026-12-13: sign-in moved to the Generate hook tap). They ride in the
 * sign-in's return link (/start?picks=...), not in device storage: so they survive the jump from Instagram to Safari
 * for Google, can never land on another account that signs in later on the same phone, and a reload before the save
 * finishes still has them (Codex 2026-12-13). Good for one hour. Never a photo: uploading one needs an account, so Use
 * your own photo asks to sign in first. The site is only its safe host or name (safeSite), never a pasted link.
 */
export const PENDING = "picks";
export const PENDING_MS = 60 * 60_000;
/** n: a one-time mark this browser also keeps in a cookie (MARK_COOKIE). Only a matching mark lets Generate run by
    itself after sign-in; a link from anywhere else (crafted, replayed, or opened in another browser) only shows the
    picks and waits for a tap (Codex 2026-12-13). */
export type Pending = { step: "face" | "generate"; site: string; hook: string; face: string | null; at: number; n: string };
export const MARK_COOKIE = "mv_picks";

/** Where sign-in returns to: /start with the picks in its link. */
export function pendingNext(p: Omit<Pending, "at">, now = Date.now()): string {
  return `/start?${PENDING}=${encodeURIComponent(JSON.stringify({ ...p, at: now }))}`;
}

/** Which /start step sent them to sign in, read from the popup's return link (only for its wording, never trusted for
    anything else). null: the popup opened from anywhere else (landing Sign up, header, a protected page). */
export function pendingStep(next: string): Pending["step"] | null {
  try {
    const u = new URL(next, "https://x.invalid");
    if (u.pathname !== "/start") return null;
    const step = (JSON.parse(u.searchParams.get(PENDING) ?? "null") as Partial<Pending> | null)?.step;
    return step === "generate" || step === "face" ? step : null;
  } catch { return null; }
}

/** The waiting picks from their stored text; anything old, from the future, broken or with an unknown face is dropped. */
export function takePending(raw: string | null, faces: readonly string[], now = Date.now()): Pending | null {
  try {
    const p = raw ? (JSON.parse(raw) as Partial<Pending> | null) : null;
    if (!p || typeof p !== "object" || typeof p.at !== "number" || now - p.at < -60_000 || now - p.at > PENDING_MS) return null;
    if ((p.step !== "face" && p.step !== "generate") || typeof p.hook !== "string" || !p.hook || typeof p.site !== "string") return null;
    const face = typeof p.face === "string" && faces.includes(p.face) ? p.face : null;
    // Generate needs a face; without one they pick it again.
    const step = p.step === "generate" && !face ? "face" : p.step;
    const n = typeof p.n === "string" && /^[a-z0-9]{8,40}$/i.test(p.n) ? p.n : "";
    return { step, site: p.site.slice(0, 500), hook: p.hook.slice(0, 64), face, at: p.at, n };
  } catch { return null; }
}
