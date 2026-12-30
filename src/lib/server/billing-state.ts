import "server-only";
import { readPhase } from "@/lib/server/read-timing";
import type Stripe from "stripe";
import { TRIAL, trialCancelBy, type BillingCycle, type PlanId } from "@/lib/plans";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { priceFor, stripe, subscriptionRow } from "@/lib/server/stripe";

export type BillingRow = {
  plan: PlanId | null; cycle: BillingCycle | null; status: string | null;
  current_period_end: string | null; cancel_at_period_end: boolean;
  stripe_customer_id: string | null; stripe_subscription_id: string | null;
  last_event_created: number; billing_revision: number;
};
const db = () => createSupabaseAdminClient();
export async function billingRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(name, args);
  if (error) throw error;
  return data as T;
}
export async function billingRow(user: string): Promise<BillingRow | null> {
  const { data, error } = await readPhase("sql", async () => await db().from("subscriptions").select("plan,cycle,status,current_period_end,cancel_at_period_end,stripe_customer_id,stripe_subscription_id,last_event_created,billing_revision").eq("user_id", user).maybeSingle<BillingRow>());
  if (error) throw error;
  return data;
}
/**
 * Whether this account gets the free trial: never had a Stripe subscription (migration 0021). Before the migration
 * runs (the function is missing) nobody gets one. Any other failure throws, so someone shown "Start free trial" is
 * never sent to a paid checkout by a passing database error (Codex 2026-11-21).
 */
export async function trialEligible(user: string): Promise<boolean> {
  try { return (await billingRpc<boolean>("mavya_trial_eligible", { p_user: user })) === true; }
  catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "PGRST202" || code === "42883") return false;
    throw error;
  }
}
export class BillingBusy extends Error {}
export async function withBillingLock<T>(user: string, work: (token: string) => Promise<T>): Promise<T> {
  const token = await billingRpc<string | null>("mavya_billing_lock", { p_user: user });
  if (!token) throw new BillingBusy("Billing is updating. Try again.");
  try { return await work(token); }
  finally {
    try { await billingRpc("mavya_billing_unlock", { p_user: user, p_token: token }); }
    catch (error) { console.error("billing unlock", user, error); }
  }
}
export async function applyBillingAction(user: string, token: string, before: BillingRow, sub: Stripe.Subscription) {
  const applied = await billingRpc<boolean>("mavya_billing_action", {
    p_user: user, p_token: token, p_subscription: before.stripe_subscription_id,
    p_revision: before.billing_revision, p_watermark: before.last_event_created,
    p_state: subscriptionRow(user, sub, before.last_event_created),
  });
  if (!applied) throw new Error("Billing changed. Reload before trying again.");
}

type Pending = { request_key: string; params: Stripe.Checkout.SessionCreateParams; session_id: string | null; created_at: string };
const terminal = (status: string | null) => status === "canceled" || status === "incomplete_expired";
/** Caller holds the account lease. Persist exact request parameters BEFORE an idempotent Stripe create. */
/**
 * `from`: "start" when the checkout opens from /start. Its picks (src/lib/server/onboarding.ts encodePicks) go into the
 * session's metadata, so the video is made from the picks they saw when they paid, and Stripe's Back link returns
 * to /start. Everyone else goes back to Pricing.
 */
export async function pendingCheckout(user: { id: string; email?: string }, token: string, row: BillingRow | null, plan: PlanId, cycle: BillingCycle, origin: string, trial = false, from: { onboarding: string } | null = null, timeZone?: unknown): Promise<string> {
  if (row?.stripe_subscription_id) {
    if (!terminal(row.status)) throw new BillingBusy("You already have a plan. Change it instead.");
    const current = await stripe().subscriptions.retrieve(row.stripe_subscription_id);
    if (!terminal(current.status)) throw new BillingBusy("Your plan is updating. Try again.");
  }
  const price = priceFor(plan, cycle);
  const cancelUrl = `${origin}${from ? "/start?resume=1" : "/pricing"}`;
  // Founder 2026-12-08: trial signups opened Checkout but never added a card; say plainly that today costs nothing.
  // Founder 2026-12-27: the real last day ("before day 3" read unclear), in the buyer's own time zone.
  // Founder 2026-12-30: Stripe's button always says "Subscribe" (no setting changes it), which reads like paying now.
  const submit = trial ? `"Subscribe" starts your ${TRIAL.days}-day free trial. $0 today. Cancel before ${trialCancelBy(Date.now(), timeZone)} and pay nothing.` : undefined;
  // The buyer's time zone, so the trial reminder email shows the same date the card screen did (founder 2026-12-28).
  const zone = typeof timeZone === "string" && /^[A-Za-z0-9_+\-/]{1,64}$/.test(timeZone) ? timeZone : undefined;
  for (let i = 0; i < 2; i++) {
    const pending = await billingRpc<Pending>("mavya_checkout_prepare", { p_user: user.id, p_token: token, p_params: {
      mode: "subscription", line_items: [{ price, quantity: 1 }], client_reference_id: user.id,
      // Free trial: Checkout always takes the card; no card at the end cancels instead of billing (founder 2026-11-21).
      subscription_data: { metadata: { user_id: user.id, ...(trial && zone ? { tz: zone } : {}) }, ...(trial ? { trial_period_days: TRIAL.days, trial_settings: { end_behavior: { missing_payment_method: "cancel" } } } : {}) },
      payment_method_collection: "always",
      ...(submit ? { custom_text: { submit: { message: submit } } } : {}),
      ...(row?.stripe_customer_id ? { customer: row.stripe_customer_id } : { customer_email: user.email }),
      // No "Add promotion code" link (founder 2026-12-14): it sends people off to look for a code and they do not come back.
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      // The return page confirms the payment with Stripe itself and opens the app at once (no waiting for the webhook).
      success_url: `${origin}/checkout/return?session_id={CHECKOUT_SESSION_ID}`, cancel_url: cancelUrl,
      ...(from ? { metadata: { onboarding: from.onboarding } } : {}),
    } });
    let session: Stripe.Checkout.Session;
    if (pending.session_id) session = await stripe().checkout.sessions.retrieve(pending.session_id);
    else {
      // Stripe may prune idempotency keys after 24h. Never replay an unknown create beyond that window.
      if (Date.now() - Date.parse(pending.created_at) > 23 * 3600_000) throw new BillingBusy("Checkout needs recovery. Email hello@mavya.app.");
      session = await stripe().checkout.sessions.create(pending.params, { idempotencyKey: `mavya-checkout-${pending.request_key}` });
    }
    await billingRpc("mavya_checkout_record", { p_user: user.id, p_token: token, p_key: pending.request_key, p_session: session.id, p_status: session.status });
    if (session.status === "expired") {
      await billingRpc("mavya_checkout_clear", { p_user: user.id, p_token: token, p_key: pending.request_key });
      continue;
    }
    const sessionSub = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
    if (session.status === "complete" && row && row.stripe_subscription_id === sessionSub && terminal(row.status)) {
      await billingRpc("mavya_checkout_clear", { p_user: user.id, p_token: token, p_key: pending.request_key, p_subscription: sessionSub });
      continue;
    }
    if (session.status !== "open" || !session.url) throw new BillingBusy("Your payment is updating. Try again.");
    // An open checkout made with other trial terms (say, paid before the trial went live) is replaced first, whatever
    // its plan, so the page Stripe shows always matches what the button said.
    const wantTrial = trial ? TRIAL.days : undefined;
    // Same for an open checkout from the other page, or with other /start picks (Codex 2026-12-12): replaced, so the
    // video is made from the picks on screen and Back returns to the page they came from.
    // And an open trial checkout whose cancel date differs (another time zone, or a new day): Codex 2026-12-27.
    if (pending.params.subscription_data?.trial_period_days !== wantTrial || (pending.params.custom_text?.submit || undefined)?.message !== submit || pending.params.cancel_url !== cancelUrl || (pending.params.metadata?.onboarding ?? null) !== (from?.onboarding ?? null)) {
      // The clear only removes a checkout recorded as expired: record Stripe's own answer first (Codex 2026-12-12: the
      // first tap after a switch failed). Paid in that same moment: never cleared, the plan is updating.
      const gone = await stripe().checkout.sessions.expire(session.id);
      await billingRpc("mavya_checkout_record", { p_user: user.id, p_token: token, p_key: pending.request_key, p_session: session.id, p_status: gone.status });
      if (gone.status !== "expired") throw new BillingBusy("Your payment is updating. Try again.");
      await billingRpc("mavya_checkout_clear", { p_user: user.id, p_token: token, p_key: pending.request_key });
      continue;
    }
    if (pending.params.line_items?.[0]?.price !== price) throw new BillingBusy("Finish your open checkout first.");
    return session.url;
  }
  throw new BillingBusy("Checkout is updating. Try again.");
}
