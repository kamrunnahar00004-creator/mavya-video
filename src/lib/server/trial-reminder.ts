import "server-only";
import type Stripe from "stripe";
import { planOfPrice, stripe } from "@/lib/server/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { accountClosing } from "@/lib/server/account-state";
import { recorded, record, send } from "@/lib/server/checkout-recovery";
import { trialReminderEmail, whenWord } from "@/lib/trial-reminder-email";

/**
 * Trial reminder (founder 2026-12-28): one email in the last day of a free trial, from the recovery cron (every 15
 * minutes). Stripe's own reminder goes 7 days before a trial ends, so on a 3 day trial it would land at sign up.
 * - only a trialing subscription that still renews (no cancel at period end, no cancel date) and ends within a day;
 * - once per subscription and trial end: Resend Idempotency-Key, then billing_events `trial-reminder:<sub>:<end>`;
 * - never to an account being closed; the address is the Mavya account's own email.
 * The date is shown in the buyer's time zone, saved on the subscription at checkout (metadata.tz); without it, no date.
 * Sent after a record failure: the next run sends again with the same Idempotency-Key, so Resend drops the copy.
 */

// 25, not 24: a trial ending just before midnight still gets a run on the day before (Codex 2026-12-28); whenWord
// holds anything still 2 dates away until midnight, so "tomorrow" is always true.
export const REMINDER_WINDOW_H = 25;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;

async function accountEmail(user: string): Promise<string> {
  const { data, error } = await createSupabaseAdminClient().auth.admin.getUserById(user);
  if (error) throw error;
  return (data.user?.email ?? "").trim();
}

/** One cron pass. Returns how many reminders went out. */
export async function runTrialReminders(
  now = Date.now(),
  fetcher: typeof fetch = fetch,
  list: () => AsyncIterable<Stripe.Subscription> = () => stripe().subscriptions.list({ status: "trialing", limit: 100 }),
  emailOf: (user: string) => Promise<string> = accountEmail,
): Promise<number> {
  if (!process.env.RESEND_API_KEY) return 0;
  let sent = 0;
  for await (const sub of list()) {
    if (sub.status !== "trialing" || !sub.trial_end || sub.cancel_at_period_end || sub.cancel_at) continue;
    const left = sub.trial_end * 1000 - now;
    // Not in the last hour: the whole window is then 24 hours, inside Resend's Idempotency-Key memory, so a send whose
    // record failed is never sent twice.
    if (left <= 3600_000 || left > REMINDER_WINDOW_H * 3600_000) continue;
    // Plan day still 2 dates away in their zone (daylight saving): wait for a later run, so "tomorrow" is true.
    if (whenWord(sub.trial_end * 1000, now, sub.metadata?.tz) === null) continue;
    const user = sub.metadata?.user_id;
    if (!user) continue;
    const id = `trial-reminder:${sub.id}:${sub.trial_end}`;
    // One bad account never stops the others: logged, retried on the next run.
    try {
      if (await recorded(id)) continue;
      if (await accountClosing(user)) continue;
      const to = await emailOf(user);
      if (!EMAIL.test(to)) continue;
      // Their own plan and cycle (it can change during the trial); a price that is not ours: no email.
      const plan = sub.items?.data?.length === 1 ? planOfPrice(sub.items.data[0].price?.id) : null;
      if (!plan) continue;
      if (!(await send(to, trialReminderEmail(sub.trial_end * 1000, now, sub.metadata?.tz, plan.plan, plan.cycle), id, fetcher))) continue;
      await record(id, "trial.reminder");
      sent++;
    } catch (error) {
      console.error("trial reminder failed", sub.id, error);
    }
  }
  return sent;
}
