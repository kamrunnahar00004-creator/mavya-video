import { connection } from "next/server";
import type Stripe from "stripe";
import { PLANS, type BillingCycle } from "@/lib/plans";
import { planOfPrice, stripe, stripeEnabled } from "@/lib/server/stripe";
import { cancelPlan, changeSubscription, clearPendingChange, startTrialNow, startedAndPaid } from "@/lib/server/billing-change";
import { getSessionUser } from "@/lib/supabase/server";
import { applyBillingAction, BillingBusy, billingRow, pendingCheckout, trialEligible, withBillingLock, type BillingRow } from "@/lib/server/billing-state";
import { encodePicks, readPicks, hookUsable, HOOK_GONE } from "@/lib/server/onboarding";

export const maxDuration = 120;

/**
 * Settings > Billing and Plans.
 * GET: the plan (from our `subscriptions`, written by the webhook), the card on file and the invoices (from Stripe).
 * POST {action}:
 *   "checkout" {plan, cycle}  -> {url}  Stripe Checkout for a first plan (a free trial for an account that never had one)
 *   "change"   {plan, cycle}  -> {ok}   collect same-cycle upgrades; schedule other changes at renewal
 *   "start"                   -> {ok}   end a free trial now: charge the plan and give its full hooks (out-of-hooks popup)
 *   "cancel"                  -> {ok}   ends at the period end (access stays); a failed payment ends now, unpaid invoices voided
 *   "resume"                  -> {ok}   undo a cancel before it ends
 *   "card"                    -> {url}  Stripe's page to update the card
 * Webhooks reconcile current Stripe state. Action writes compare subscription, revision and watermark.
 */
async function context() {
  const user = await getSessionUser();
  if (!user) return null;
  return { user, row: await billingRow(user.id) };
}
const live = (row: BillingRow | null) => Boolean(row?.plan && row.stripe_subscription_id && ["active", "trialing", "past_due"].includes(row.status ?? ""));

export async function GET() {
  await connection();
  if (!stripeEnabled()) return Response.json({ enabled: false, subscription: null, card: null, invoices: [] });
  const ctx = await context().catch(() => undefined);
  if (ctx === undefined) return Response.json({ error: "Billing is unavailable. Try again." }, { status: 503 });
  if (!ctx) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { row } = ctx;
  let pendingChange: { plan: string; cycle: string; at: string } | null = null;
  let card: { brand: string; last4: string; expMonth: number; expYear: number } | null = null;
  let invoices: { id: string; date: string; amount: number; currency: string; status: string; plan: string; pdf: string | null }[] = [];
  if (row?.stripe_customer_id) {
    try {
      const [customer, list, sub] = await Promise.all([
        stripe().customers.retrieve(row.stripe_customer_id, { expand: ["invoice_settings.default_payment_method"] }),
        stripe().invoices.list({ customer: row.stripe_customer_id, limit: 24 }),
        row.stripe_subscription_id ? stripe().subscriptions.retrieve(row.stripe_subscription_id, { expand: ["default_payment_method"] }) : null,
      ]);
      const pm = ((sub?.default_payment_method as Stripe.PaymentMethod | null) ?? (!("deleted" in customer) ? (customer.invoice_settings?.default_payment_method as Stripe.PaymentMethod | null) : null)) || null;
      if (sub?.schedule) {
        const schedule = await stripe().subscriptionSchedules.retrieve(typeof sub.schedule === "string" ? sub.schedule : sub.schedule.id);
        const next = schedule.phases.find(p => p.start_date > Date.now() / 1000);
        const price = next?.items[0]?.price;
        const target = planOfPrice(typeof price === "string" ? price : price?.id);
        if (target && next) pendingChange = { ...target, at: new Date(next.start_date * 1000).toISOString() };
      }
      if (pm?.card) card = { brand: pm.card.brand, last4: pm.card.last4, expMonth: pm.card.exp_month, expYear: pm.card.exp_year };
      invoices = list.data
        .filter((i) => i.status !== "draft")
        .map((i) => ({
          id: i.id ?? "",
          date: new Date(i.created * 1000).toISOString(),
          amount: (i.amount_paid || i.amount_due) / 100,
          currency: i.currency.toUpperCase(),
          status: i.status ?? "",
          plan: i.lines.data[0]?.description ?? "",
          pdf: i.invoice_pdf ?? i.hosted_invoice_url ?? null,
        }));
    } catch (e) {
      console.error("billing details", e);
      return Response.json({error:"Billing is unavailable. Try again."},{status:503});
    }
  }
  return Response.json({
    enabled: true,
    subscription: live(row) ? { plan: row!.plan, cycle: row!.cycle, status: row!.status, periodEnd: row!.current_period_end, cancelAtPeriodEnd: row!.cancel_at_period_end, pendingChange } : null,
    card,
    invoices,
  });
}

export async function POST(request: Request) {
  if (!stripeEnabled()) return Response.json({ error: "Checkout is not connected yet." }, { status: 503 });
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { action?: unknown; plan?: unknown; cycle?: unknown; expect?: unknown; from?: unknown; trial?: unknown; picks?: unknown; tz?: unknown } | null;
  const origin = new URL(request.url).origin;
  const plan = PLANS.find((p) => p.id === body?.plan)?.id;
  const cycle: BillingCycle = body?.cycle === "annual" ? "annual" : "monthly";

  try {
    return await withBillingLock(user.id, async (token) => {
      const row = await billingRow(user.id);
      switch (body?.action) {
        case "checkout": {
          if (!plan) return Response.json({ error: "Pick a plan." }, { status: 400 });
          if (live(row)) return Response.json({ error: "You already have a plan. Change it instead." }, { status: 409 });
          const trial = await trialEligible(user.id);
          // A free trial only starts from /start, with its picks, so the hook is made when the trial begins (founder
          // 2026-12-12: Pricing only shows prices; Codex: an old request without "from" could still open one).
          // Checked before the stale-offer answer, so every page sends them to /start instead of repeating an error.
          if (trial && body.from !== "start") return Response.json({ error: "Your free trial is open. Pick your hook first.", trial, stale: true, start: true }, { status: 409 });
          // The offer on screen (trial or not) must be the one Stripe opens; a stale page looks again (Codex 2026-12-12).
          if (typeof body.trial === "boolean" && body.trial !== trial) return Response.json({ error: trial ? "Good news: your free trial is open. Have a look again." : "Your free trial was used. Have a look again.", trial, stale: true }, { status: 409 });
          // From /start: its saved picks travel with the checkout (src/lib/server/onboarding.ts).
          let from: { onboarding: string } | null = null;
          if (body.from === "start") {
            const picks = await readPicks(user.id);
            if (!picks) return Response.json({ error: "Pick a hook first." }, { status: 400 });
            // The picks this page saved, not ones another tab saved since (Codex 2026-12-12).
            if (picks.at !== body.picks) return Response.json({ error: "Your picks changed in another tab. Have a look again.", picksChanged: true }, { status: 409 });
            // The hook can still be made (it may have changed since the picks were saved): never a checkout otherwise.
            if (!(await hookUsable(user.id, picks.ref))) return Response.json({ error: HOOK_GONE }, { status: 409 });
            from = { onboarding: encodePicks(picks) };
          }
          return Response.json({ url: await pendingCheckout(user, token, row, plan, cycle, origin, trial, from, body.tz) });
        }
        case "change": {
          if (!plan || !live(row)) return Response.json({ error: "Pick a plan." }, { status: 400 });
          const sub = await stripe().subscriptions.retrieve(row!.stripe_subscription_id!);
          // Confirmed as a free trial switch, but the trial ended meanwhile: never charge on that confirmation.
          if (body.expect === "trialing" && sub.status !== "trialing") return Response.json({ error: "Your trial has ended. Review the change again." }, { status: 409 });
          // From the out-of-hooks popup: the plan it showed must still be the plan (a stale offer never charges).
          // Same cycle too: a popup upgrade always collects now and is never scheduled for later (Codex 2026-12-01).
          if (body.from !== undefined && (body.from !== planOfPrice(sub.items.data[0]?.price.id)?.plan || planOfPrice(sub.items.data[0]?.price.id)?.cycle !== cycle || body.from !== row!.plan || sub.status !== "active")) return Response.json({ error: "Your plan changed. Have a look again.", stale: true }, { status: 409 });
          const changed = await changeSubscription(sub, plan, cycle, user.id);
          if (!changed.scheduled) await applyBillingAction(user.id, token, row!, changed.sub);
          return Response.json({ ok: true, scheduled: changed.scheduled });
      }
      case "start": {
          if (!live(row)) return Response.json({ error: "No plan to start." }, { status: 400 });
          const sub = await stripe().subscriptions.retrieve(row!.stripe_subscription_id!, { expand: ["latest_invoice"] });
          // The plan and cycle the popup showed (its price) must still be the subscription's (Codex 2026-12-01).
          const shown = planOfPrice(sub.items.data[0]?.price.id);
          if (!shown || shown.plan !== plan || shown.cycle !== cycle) return Response.json({ error: "Your plan changed. Have a look again.", stale: true }, { status: 409 });
          // Already started (an earlier press reached Stripe but not our database): record it, no second charge.
          if (sub.status !== "trialing") {
            if (!startedAndPaid(sub)) return Response.json({ error: "Your plan has already started." }, { status: 409 });
            await applyBillingAction(user.id, token, row!, sub);
            return Response.json({ ok: true });
          }
          await applyBillingAction(user.id, token, row!, await startTrialNow(sub, user.id));
          return Response.json({ ok: true });
      }
      case "cancel":
      case "resume": {
        if (!live(row)) return Response.json({ error: "No plan to change." }, { status: 400 });
        const current = await stripe().subscriptions.retrieve(row!.stripe_subscription_id!);
        await clearPendingChange(current);
        // Cancel: a failed payment ends the plan now with its unpaid invoices voided (src/lib/server/billing-change.ts).
        const updated = body.action === "cancel" ? await cancelPlan(current) : await stripe().subscriptions.update(current.id, { cancel_at_period_end: false, cancel_at: "" });
        await applyBillingAction(user.id, token, row!, updated);
        // ended: the plan stopped now (a failed payment), not at the period end; the screen says which.
        return Response.json({ ok: true, ended: updated.status === "canceled" });
      }
      case "card": {
        if (!row?.stripe_customer_id) return Response.json({ error: "No card on file yet." }, { status: 400 });
        const portal = await stripe().billingPortal.sessions.create({ customer: row.stripe_customer_id, return_url: `${origin}/settings/billing`, flow_data: { type: "payment_method_update" } });
        return Response.json({ url: portal.url });
      }
      default:
        return Response.json({ error: "Bad request" }, { status: 400 });
    }
    });
  } catch (e) {
    console.error("billing", body?.action, e);
    if ((e as { statusCode?: number; type?: string }).statusCode === 402 || (e as { type?: string }).type === "StripeCardError") return Response.json({ error: "Payment failed. Update your card." }, { status: 402 });
    if (e instanceof BillingBusy) return Response.json({ error: e.message }, { status: 409 });
    return Response.json({ error: "Billing is not available right now. Try again." }, { status: 502 });
  }
}
