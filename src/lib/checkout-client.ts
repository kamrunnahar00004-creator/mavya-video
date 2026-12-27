import type { BillingCycle } from "@/lib/plans";

/** Opens Stripe Checkout for a plan (the free trial when the account can still start it). Returns an error message, or
 * null once the browser is on its way to Checkout. `extra` goes with the request: /start sends `from: "start"` (its
 * picks travel with the checkout) and `trial` (the offer it shows; a different answer comes back as `stale`). */
let opening = false;
// Back from Stripe can restore the page as it was (back/forward cache): free the guard at once (Codex 2026-12-12).
if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("pageshow", (e) => { if (e.persisted) opening = false; });
// The buyer's time zone: the trial's last day above the Stripe button is their own date.
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };
type Extra = { from?: "start"; trial?: boolean; picks?: string };
export async function openCheckout(plan: string, cycle: BillingCycle, extra: Extra = {}): Promise<string | null> {
  return (await startCheckout(plan, cycle, extra)).error;
}

export async function startCheckout(plan: string, cycle: BillingCycle, extra: Extra = {}): Promise<{ error: string | null; trial?: boolean; busy?: boolean; picksChanged?: boolean }> {
  // One checkout at a time across every button on the page (Codex 2026-12-07): a second tap while the first is still
  // opening just waits for that navigation.
  if (opening) return { error: null, busy: true };
  opening = true;
  try {
    const r = await fetch("/api/billing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "checkout", plan, cycle, ...extra, tz: zone() }) });
    const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string; trial?: boolean; stale?: boolean; picksChanged?: boolean; start?: boolean };
    // The free trial is open: it starts on /start (pick a hook first), never from another page (founder 2026-12-12).
    if (j.start) {
      window.location.assign("/start");
      return { error: null };
    }
    if (r.ok && j.url) {
      window.location.assign(j.url);
      // Back from Stripe without a page restore: free the guard after a while so the buttons work again.
      setTimeout(() => (opening = false), 5000);
      return { error: null };
    }
    opening = false;
    return { error: j.error ?? "Something went wrong. Try again.", ...(j.stale && typeof j.trial === "boolean" ? { trial: j.trial } : {}), ...(j.picksChanged ? { picksChanged: true } : {}) };
  } catch {
    opening = false;
    return { error: "Something went wrong. Try again." };
  }
}
