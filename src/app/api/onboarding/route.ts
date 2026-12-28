import { readPicks, savePicks } from "@/lib/server/onboarding";
import { billingRow, trialEligible } from "@/lib/server/billing-state";
import { currentUser, signInFirst } from "@/lib/server/who";
import { accountClosing } from "@/lib/server/account-state";
import { authEnabled, getSessionUser } from "@/lib/supabase/server";
import { cloud } from "@/lib/server/store";

/**
 * GET: what /start needs after it shows (the page itself is static, so it opens at once): the saved picks, whether the
 * free trial is still open, and whether a payment is overdue (that account goes to Billing instead).
 */
export async function GET() {
  // Same answer as currentUser(), but the closing-account check runs side by side with the reads instead of before them
  // (founder 2026-12-28: a refresh waited too long). A closing account still gets 401 and none of the data.
  const who = authEnabled() ? (await getSessionUser())?.id ?? null : "local";
  if (!who) return signInFirst();
  try {
    if (!cloud()) return (who === "local" || !(await accountClosing(who))) ? Response.json({ picks: null, trial: false, pastDue: false }) : signInFirst();
    const [closing, ...reads] = await Promise.allSettled([who === "local" ? false : accountClosing(who), readPicks(who), trialEligible(who), billingRow(who)]);
    // A closing account is signed out even when a read failed; an unknown closing state is an error, never data.
    if (closing.status === "rejected") throw closing.reason;
    if (closing.value) return signInFirst();
    const failed = reads.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    const [picks, trial, row] = reads.map((r) => (r as PromiseFulfilledResult<unknown>).value) as [Awaited<ReturnType<typeof readPicks>>, boolean, Awaited<ReturnType<typeof billingRow>>];
    return Response.json({ picks, trial, pastDue: row?.status === "past_due" }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("onboarding read", error);
    return Response.json({ error: "Couldn't load. Try again." }, { status: 503 });
  }
}

/** /start saves the picks (app, viral hook, face) on the account before the free trial (src/lib/server/onboarding.ts). */
export async function POST(request: Request) {
  const who = await currentUser();
  if (!who) return signInFirst();
  if (!cloud()) return Response.json({ error: "Saving is unavailable." }, { status: 503 });
  const body = (await request.json().catch(() => null)) as { ref?: unknown; face?: unknown; site?: unknown } | null;
  if (!body) return Response.json({ error: "Bad request" }, { status: 400 });
  try {
    const saved = await savePicks(who, body);
    return "error" in saved ? Response.json({ error: saved.error }, { status: saved.status }) : Response.json({ ok: true, at: saved.picks.at, started: Boolean(saved.picks.runId) });
  } catch (error) {
    console.error("onboarding save", error);
    return Response.json({ error: "Couldn't save. Try again." }, { status: 503 });
  }
}
