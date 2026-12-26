import "server-only";
import { createHash } from "node:crypto";
import type Stripe from "stripe";
import { planById, type PlanId, type BillingCycle } from "@/lib/plans";
import { planOfPrice, priceFor, stripe, subscriptionPeriod } from "@/lib/server/stripe";
const idOf = (x: string | { id: string }) => typeof x === "string" ? x : x.id;
export async function clearPendingChange(sub: Stripe.Subscription) {
 if (sub.schedule) await stripe().subscriptionSchedules.release(idOf(sub.schedule), { preserve_cancel_date: false });
}
/**
 * Cancel. A plan in good standing ends at the period end (access stays until then). A plan whose payment failed
 * (past_due or unpaid) ends now and its unpaid invoices are voided, so Stripe never retries a charge on someone who
 * said stop (founder 2026-12-26: a trial ended, the card failed, they cancelled, and Stripe kept retrying $29).
 * The status is read fresh first: a retry that just paid keeps the normal period-end cancel. Cancel BEFORE void
 * (Codex 2026-12-26): voiding the last unpaid invoice can make Stripe set a past-due plan back to active, and a
 * cancelled plan can never come back that way. Every page of open invoices is voided.
 */
export async function cancelPlan(sub: Stripe.Subscription): Promise<Stripe.Subscription> {
 const fresh = await stripe().subscriptions.retrieve(sub.id);
 if (fresh.status !== "past_due" && fresh.status !== "unpaid") return stripe().subscriptions.update(sub.id, { cancel_at_period_end: true });
 const ended = await stripe().subscriptions.cancel(sub.id, { prorate: false, invoice_now: false });
 // Stripe's cancel already stops automatic collection of finalized invoices; voiding also closes the invoice page.
 // A failed void is logged, never an error: the plan is already ended and nothing will be retried.
 try {
  let after: string | undefined;
  for (;;) {
   const page = await stripe().invoices.list({ subscription: sub.id, status: "open", limit: 100, ...(after ? { starting_after: after } : {}) });
   // One failed void never stops the rest.
   for (const inv of page.data) await stripe().invoices.voidInvoice(inv.id!).catch((e: unknown) => console.error("cancel: void invoice", inv.id, e));
   if (!page.has_more || !page.data.length) break;
   after = page.data[page.data.length - 1].id;
  }
 } catch (e) { console.error("cancel: void open invoices", sub.id, e); }
 return ended;
}
/** Cycle switches and lower quotas wait for renewal; only a same-cycle upgrade can collect now. */
export async function changeSubscription(sub: Stripe.Subscription, plan: PlanId, cycle: BillingCycle, user: string) {
 const item = sub.items.data[0];
 const old = planOfPrice(item?.price.id);
 if (!old || sub.items.data.length !== 1 || item.quantity !== 1 || !["active", "trialing"].includes(sub.status) || sub.pending_update || sub.pause_collection || sub.collection_method !== "charge_automatically") throw new Error("This subscription needs support to change.");
 const price = priceFor(plan, cycle);
 if (price === item.price.id) { await clearPendingChange(sub); return { sub: await stripe().subscriptions.retrieve(sub.id), scheduled: false }; }
 if (sub.status === "trialing") {
  // Free trial: nothing has been paid, so any plan or cycle switches now and the trial keeps its end date. The first
  // charge is the new price when the trial ends; no proration, no invoice now.
  if (!sub.trial_end || sub.trial_end <= Date.now() / 1000) throw new Error("Trial period needs recovery");
  // A cancelled trial stays cancelled (only Resume undoes it). No idempotency key: setting a price is safe to repeat,
  // and a key per price pair would replay a stale answer after switching A to B, back to A, then to B again.
  await clearPendingChange(sub);
  const updated = await stripe().subscriptions.update(sub.id, {
   items: [{ id: item.id, price }], proration_behavior: "none", trial_end: sub.trial_end, metadata: { user_id: user },
  });
  if (updated.items.data[0]?.price.id !== price) throw new Error("Trial change needs recovery");
  return { sub: await stripe().subscriptions.retrieve(sub.id), scheduled: false };
 }
 const deferred = cycle !== old.cycle || planById(plan).hooks < planById(old.plan).hooks;
 if (deferred) {
  const period = subscriptionPeriod(sub);
  const end = period.end ? Date.parse(period.end) / 1000 : 0;
  if (end <= Date.now() / 1000) throw new Error("Billing period needs recovery");
  const schedule = sub.schedule ? await stripe().subscriptionSchedules.retrieve(idOf(sub.schedule)) : await stripe().subscriptionSchedules.create({ from_subscription: sub.id });
  const phase = schedule.phases.find(p => p.start_date === schedule.current_phase?.start_date);
  if (!phase || phase.items.length !== 1 || phase.add_invoice_items.length || phase.trial_end || phase.transfer_data || phase.application_fee_percent || phase.billing_thresholds) throw new Error("This schedule needs support to change.");
  // Retain Stripe's existing discount/tax/payment configuration; never calculate discounts ourselves.
  const common: Omit<Stripe.SubscriptionScheduleUpdateParams.Phase, "items"> = {
   ...(phase.discounts.length ? { discounts: phase.discounts.map(d => d.discount ? { discount: idOf(d.discount) } : d.promotion_code ? { promotion_code: idOf(d.promotion_code) } : { coupon: idOf(d.coupon!) }) } : {}),
   ...(phase.default_tax_rates?.length ? { default_tax_rates: phase.default_tax_rates.map(idOf) } : {}),
   ...(phase.default_payment_method ? { default_payment_method: idOf(phase.default_payment_method) } : {}),
   ...(phase.automatic_tax ? { automatic_tax: { enabled: phase.automatic_tax.enabled } } : {}),
   ...(phase.collection_method ? { collection_method: phase.collection_method } : {}),
   ...(phase.description ? { description: phase.description } : {}),
   metadata: { ...phase.metadata, user_id: user }, proration_behavior: "none",
  };
  await stripe().subscriptionSchedules.update(schedule.id, { end_behavior: "release", proration_behavior: "none", phases: [
   { ...common, start_date: phase.start_date, end_date: end, items: [{ price: item.price.id, quantity: 1 }] },
   { ...common, start_date: end, duration: { interval: cycle === "annual" ? "year" : "month", interval_count: 1 }, billing_cycle_anchor: "phase_start", items: [{ price, quantity: 1 }] },
  ] });
  return { sub, scheduled: true };
 }
 const period = subscriptionPeriod(sub);
 const key = createHash("sha256").update(JSON.stringify([sub.id, period.start, item.price.id, price])).digest("hex");
 const updated = await stripe().subscriptions.update(sub.id, {
  items: [{ id: item.id, price }], proration_behavior: "always_invoice", payment_behavior: "error_if_incomplete",
  cancel_at_period_end: false, cancel_at: "", metadata: { user_id: user },
 }, { idempotencyKey: `mavya-upgrade-${key}` });
 if (updated.status !== "active" || updated.items.data[0]?.price.id !== price) throw new Error("Upgrade payment needs recovery");
 // Payment failure above leaves both the subscription and any pending downgrade untouched.
 await clearPendingChange(updated);
 const fresh = await stripe().subscriptions.retrieve(sub.id);
 if (fresh.status !== "active" || fresh.items.data[0]?.price.id !== price) throw new Error("Upgrade state changed");
 return { sub: fresh, scheduled: false };
}
/**
 * "Start now" (founder 2026-12-01): a trial that ran out of its free hooks starts the paid plan at once. Stripe ends
 * the trial, charges the plan's first payment now (nothing is prorated: nothing was paid) and starts a new period, so
 * the plan's full hook quota is there right away. A failed card leaves the trial as it was (error_if_incomplete). A
 * cancelled trial is resumed: pressing "Start" is a clear yes. No idempotency key: Stripe would replay a declined card
 * for 24 hours after the card is fixed. A double charge is impossible anyway: the route holds the billing lock and only
 * a subscription still trialing is started (a trial ends once).
 */
export async function startTrialNow(sub: Stripe.Subscription, user: string) {
 const item = sub.items.data[0];
 if (sub.status !== "trialing" || !planOfPrice(item?.price.id) || sub.items.data.length !== 1 || item.quantity !== 1 || sub.pending_update || sub.pause_collection || sub.collection_method !== "charge_automatically") throw new Error("This subscription needs support to change.");
 if (!sub.trial_end || sub.trial_end <= Date.now() / 1000) throw new Error("Trial period needs recovery");
 await clearPendingChange(sub);
 const updated = await stripe().subscriptions.update(sub.id, {
  trial_end: "now", proration_behavior: "none", payment_behavior: "error_if_incomplete",
  cancel_at_period_end: false, cancel_at: "", metadata: { user_id: user },
 });
 if (updated.status !== "active") throw new Error("Start payment needs recovery");
 const fresh = await stripe().subscriptions.retrieve(sub.id, { expand: ["latest_invoice"] });
 if (!startedAndPaid(fresh)) throw new Error("Start state changed");
 return fresh;
}
/** A trial that has really become a paid plan: active, no trial left, and its latest invoice paid (Codex 2026-12-01:
 *  hooks unlock only after the money is in). */
export function startedAndPaid(sub: Stripe.Subscription): boolean {
 const invoice = sub.latest_invoice as Stripe.Invoice | string | null;
 return sub.status === "active" && !(sub.trial_end && sub.trial_end > Date.now() / 1000) && typeof invoice === "object" && invoice?.status === "paid";
}
