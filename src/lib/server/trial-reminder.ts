import "server-only";
import type Stripe from "stripe";
import { planOfPrice, stripe } from "@/lib/server/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { accountClosing } from "@/lib/server/account-state";
import { recorded, record, send } from "@/lib/server/checkout-recovery";
import { trialReminderEmail, whenWord } from "@/lib/trial-reminder-email";
import { sendWelcome, type WelcomeUser } from "@/lib/server/welcome-email";

/**
 * Trial reminder (founder 2026-12-28): one email in the last day of a free trial, from the recovery cron (every 15
 * minutes). Stripe's own reminder goes 7 days before a trial ends, so on a 7 day trial (founder 2026-12-31, was 3) it would land at sign up.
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

/** True when they have exported at least one video (export_jobs done), to pick the reminder's line. */
async function exportedAny(user: string): Promise<boolean> {
  const { data, error } = await createSupabaseAdminClient().from("export_jobs").select("id").eq("user_id", user).eq("state", "done").limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

/** The subscription as it is now: a cancel between the list and the send means no "your plan starts" email. */
const freshSub = (id: string) => stripe().subscriptions.retrieve(id);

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
  exported: (user: string) => Promise<boolean> = exportedAny,
  fresh: (id: string) => Promise<Stripe.Subscription> = freshSub,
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
      const done = await exported(user).catch(() => null);
      // Re-read right before sending (Codex 2026-12-28): cancelled, moved or on another price since the list: their
      // current plan, or no reminder.
      const cur = await fresh(sub.id);
      if (cur.status !== "trialing" || cur.cancel_at_period_end || cur.cancel_at || cur.trial_end !== sub.trial_end) continue;
      const now2 = cur.items?.data?.length === 1 ? planOfPrice(cur.items.data[0].price?.id) : null;
      if (!now2) continue;
      if (!(await send(to, trialReminderEmail(sub.trial_end * 1000, now, sub.metadata?.tz, now2.plan, now2.cycle, done), id, fetcher))) continue;
      await record(id, "trial.reminder");
      sent++;
    } catch (error) {
      console.error("trial reminder failed", sub.id, error);
    }
  }
  return sent;
}

/**
 * Welcome email when the trial starts (founder 2026-12-28). Sent by the checkout return page the moment they come back,
 * and by the recovery cron as a fallback for anyone it missed (closed the tab at Stripe, came back late, or the send
 * failed). Once per account: billing_events `trial-welcome:<user>`, plus Resend's Idempotency-Key.
 * "Being made" only while the hook's job is really still in progress, and the link opens their video only when it
 * exists and was not deleted; otherwise the app (Codex 2026-12-28).
 */
export type WelcomeLook = { running: (job: string) => Promise<boolean>; open: (user: string, run: string) => Promise<boolean> };
const LOOK: WelcomeLook = {
  running: async (job) => {
    const { data, error } = await createSupabaseAdminClient().from("generations").select("state").eq("id", job).maybeSingle<{ state: string }>();
    if (error) throw error;
    return ["reserved", "starting", "running"].includes(data?.state ?? ""); // "uncertain" shows as failed (generation-jobs.ts)
  },
  open: async (user, run) => {
    const { data, error } = await createSupabaseAdminClient().from("runs").select("id,deletedAt:data->deletedAt").eq("id", run).eq("user_id", user).maybeSingle<{ id: string; deletedAt: unknown }>();
    if (error) throw error;
    return Boolean(data && !data.deletedAt);
  },
};

export async function welcomeTrial(user: WelcomeUser, run: string | null, job: string | null, sender: typeof sendWelcome = sendWelcome, look: WelcomeLook = LOOK): Promise<boolean> {
  const id = `trial-welcome:${user.id}`;
  try {
    if (await recorded(id)) return false;
    if (await accountClosing(user.id)) return false;
    const making = job ? await look.running(job).catch(() => false) : false;
    const video = run && (await look.open(user.id, run).catch(() => false)) ? run : null;
    if (!(await sender(user, video, making && Boolean(video)))) return false;
    await record(id, "trial.welcome");
    return true;
  } catch (error) {
    console.error("trial welcome failed", user.id, error);
    return false;
  }
}

/** Welcome fallback window: trials started 20 minutes to a day ago (the return page goes first). */
export const WELCOME_FALLBACK = { fromMin: 20, toH: 24 } as const;

/** The account and the video its first hook goes in (app_metadata.onboarding_ids, set when the hook is started). */
async function accountUser(user: string): Promise<{ user: WelcomeUser; run: string | null } | null> {
  const { data, error } = await createSupabaseAdminClient().auth.admin.getUserById(user);
  if (error) throw error;
  const u = data.user;
  if (!u) return null;
  const run = (u.app_metadata?.onboarding_ids as { run?: unknown } | undefined)?.run;
  return { user: { id: u.id, email: u.email, user_metadata: u.user_metadata }, run: typeof run === "string" ? run : null };
}

/** One cron pass of the welcome fallback. Returns how many went out. */
export async function runTrialWelcomes(
  now = Date.now(),
  list: () => AsyncIterable<Stripe.Subscription> = () => stripe().subscriptions.list({ status: "trialing", created: { gte: Math.floor((now - WELCOME_FALLBACK.toH * 3600_000) / 1000) }, limit: 100 }),
  userOf: (user: string) => Promise<{ user: WelcomeUser; run: string | null } | null> = accountUser,
  sender: typeof sendWelcome = sendWelcome,
  look: WelcomeLook = LOOK,
): Promise<number> {
  if (!process.env.RESEND_API_KEY) return 0;
  let sent = 0;
  for await (const sub of list()) {
    const age = now - sub.created * 1000;
    if (sub.status !== "trialing" || age < WELCOME_FALLBACK.fromMin * 60_000 || age > WELCOME_FALLBACK.toH * 3600_000) continue;
    const user = sub.metadata?.user_id;
    if (!user) continue;
    try {
      if (await recorded(`trial-welcome:${user}`)) continue;
      const u = await userOf(user);
      if (!u) continue;
      if (await welcomeTrial(u.user, u.run, null, sender, look)) sent++;
    } catch (error) {
      console.error("trial welcome fallback failed", sub.id, error);
    }
  }
  return sent;
}
