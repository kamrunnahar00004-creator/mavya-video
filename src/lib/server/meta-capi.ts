import "server-only";
import type { Source } from "@/lib/first-touch";
import { PIXEL_OK_COOKIE, pixelId } from "@/lib/meta-pixel";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export { PIXEL_OK_COOKIE };

/**
 * Meta Conversions API (founder 2026-12-06): Mavya's server tells Meta about signups, trials and purchases, next to the
 * browser Pixel. Meta showed 2 of the 6 ad signups because the Pixel loses events (in-app browsers, the jump to Google,
 * blockers). Same event names and ids as the Pixel, so Meta counts each one once. Sent only when the visitor's browser
 * allowed the Pixel (the `mv_px=1` cookie: no Europe, no consent banner). Off until META_CAPI_TOKEN is set. Never throws
 * and never delays the page (callers run it in after()).
 */

const GRAPH = "https://graph.facebook.com/v21.0";

export type CapiEvent = {
  name: "CompleteRegistration" | "StartTrial" | "Subscribe";
  eventId: string;
  userId: string;
  email?: string | null;
  /** The ad click: Meta's own _fbc cookie, else built from the first tagged visit's fbclid. */
  fbc?: string | null;
  fbp?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  url: string;
  value?: number;
  currency?: string;
};

async function sha256(v: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Meta's click id format (fb.1.<ms>.<fbclid>). A capped (possibly cut) fbclid is not used. */
export function fbcFrom(cookieFbc: string | undefined | null, source: Source | null | undefined): string | null {
  if (cookieFbc && /^fb\.\d\.\d{10,16}\.[A-Za-z0-9_-]{10,}$/.test(cookieFbc)) return cookieFbc;
  const id = source?.fbclid;
  if (!id || id.length >= 200 || !/^[A-Za-z0-9_-]{10,}$/.test(id)) return null;
  const at = Date.parse(source!.at);
  return `fb.1.${Number.isFinite(at) ? at : Date.now()}.${id}`;
}

/** The first address in x-forwarded-for (Vercel puts the visitor first). */
export function clientIp(forwarded: string | null | undefined): string | null {
  const ip = forwarded?.split(",")[0]?.trim() ?? "";
  return /^[0-9a-fA-F.:]{3,45}$/.test(ip) ? ip : null;
}

/** The request body Meta expects; email and account id are hashed, never sent in the clear. */
export async function capiBody(e: CapiEvent, now = Date.now()) {
  const user_data: Record<string, unknown> = { external_id: [await sha256(e.userId)] };
  const email = e.email?.trim().toLowerCase();
  if (email) user_data.em = [await sha256(email)];
  if (e.fbc) user_data.fbc = e.fbc;
  if (e.fbp) user_data.fbp = e.fbp;
  if (e.ip) user_data.client_ip_address = e.ip;
  if (e.userAgent) user_data.client_user_agent = e.userAgent.slice(0, 512);
  const event: Record<string, unknown> = {
    event_name: e.name, event_time: Math.floor(now / 1000), event_id: e.eventId, action_source: "website", event_source_url: e.url, user_data,
  };
  if (e.name !== "CompleteRegistration") event.custom_data = { value: e.value ?? 0, currency: (e.currency ?? "USD").toUpperCase() };
  return { data: [event] };
}

/**
 * Claims an event id once (billing_events, id `capi:<eventId>`): a return page opened again never sends twice
 * (Codex 2026-12-06). A database error also skips the send.
 */
async function claimOnce(eventId: string): Promise<boolean> {
  try {
    const { error } = await createSupabaseAdminClient().from("billing_events").insert({ id: `capi:${eventId}`, type: "meta.capi" });
    return !error;
  } catch {
    return false;
  }
}

/** Sends one event. False when off, not allowed, already sent, or Meta refused; logs never hold personal data. */
export async function sendCapi(e: CapiEvent, allowed: boolean, fetcher: typeof fetch = fetch, claim: (id: string) => Promise<boolean> = claimOnce): Promise<boolean> {
  const token = process.env.META_CAPI_TOKEN?.trim();
  const pixel = pixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID);
  // Meta needs the browser's user agent for a website event.
  if (!token || !pixel || !allowed || !e.userAgent) return false;
  if (!(await claim(e.eventId))) return false;
  try {
    // The token goes in a header, never the URL: URLs end up in traces and logs (Codex 2026-12-06).
    const res = await fetcher(`${GRAPH}/${pixel}/events`, {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(await capiBody(e)), signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("meta capi", e.name, res.status);
    return res.ok;
  } catch {
    console.error("meta capi", e.name, "network");
    return false;
  }
}
