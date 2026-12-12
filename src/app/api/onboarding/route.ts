import { readPicks, savePicks } from "@/lib/server/onboarding";
import { billingRow, trialEligible } from "@/lib/server/billing-state";
import { currentUser, signInFirst } from "@/lib/server/who";
import { cloud } from "@/lib/server/store";

/**
 * GET: what /start needs after it shows (the page itself is static, so it opens at once): the saved picks, whether the
 * free trial is still open, and whether a payment is overdue (that account goes to Billing instead).
 */
export async function GET() {
  const who = await currentUser();
  if (!who) return signInFirst();
  if (!cloud()) return Response.json({ picks: null, trial: false, pastDue: false });
  try {
    const [picks, trial, row] = await Promise.all([readPicks(who), trialEligible(who), billingRow(who)]);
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
