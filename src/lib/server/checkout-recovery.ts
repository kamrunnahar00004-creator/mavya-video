import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type Stripe from "stripe";
import { stripe } from "@/lib/server/stripe";
import { subscriptionOf } from "@/lib/server/usage";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { SITE, STEP_HOURS, DUE_WINDOW_H, dueStep, recoveryEmail, type Series } from "@/lib/recovery-email";
import { trialEligible } from "@/lib/server/billing-state";
import { accountClosing } from "@/lib/server/account-state";
import { readPicks } from "@/lib/server/onboarding";

/** Signup email 1 only: did they pick a hook and a face on /start? Unreadable: the "pick a hook" copy, which never
    claims picks were saved (Codex 2026-12-28). */
async function picked(user: string, series: Series, step: number): Promise<boolean> {
  if (series !== "signup" || step !== 0) return true;
  return Boolean(await readPicks(user).catch(() => null));
}
/** The button: /start, which reopens their saved picks on the card screen (signed in) or starts fresh. */
export const START_LINK = `${SITE}/start`;

/**
 * Follow-up emails to everyone who signed up and did not start the trial (founder 2026-12-02: "anyone who signs up,
 * we send them all emails"). Two series since 2026-12-28 (src/lib/recovery-email.ts): "checkout" for people who opened
 * the Stripe card page and left (timed from the checkout's expiry), "signup" for people who never opened it (timed
 * from an hour after signup). Someone who opens a checkout later moves to the checkout series and the signup one stops.
 *
 * Sent from the recovery cron (/api/internal/recovery, every 15 minutes); Stripe cannot send its own recovery email
 * from this account's country.
 * - only for a person's LATEST checkout, when it expired unpaid;
 * - each email at most once PER PERSON (Codex 2026-12-28: it was per checkout, so a second checkout restarted the
 *   series): Resend Idempotency-Key, then billing_events `recovery:user:<user>:<series>:<step>` (no migration);
 * - only while they have no plan, can still get the trial (never a trial pitch to a former trial or paid account),
 *   are not an admin, are not being deleted, and have not unsubscribed (`recovery-stop:<user>`);
 * - one person's failure is logged and never stops the others.
 * The button opens /start, which reopens their saved picks on the card screen, so a new checkout always goes through
 * Mavya's own checks (Codex 2026-11-27: Stripe's recovery link would skip them and could start a second subscription).
 */

const db = () => createSupabaseAdminClient();
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

/** Signed unsubscribe token for a user, so the link cannot be forged for someone else. */
export const stopToken = (user: string) => createHmac("sha256", key()).update(`recovery-stop:${user}`).digest("hex").slice(0, 32);
export function validStop(user: string, token: string): boolean {
  if (!/^[0-9a-f-]{36}$/.test(user) || !/^[0-9a-f]{32}$/.test(token) || !key()) return false;
  return timingSafeEqual(Buffer.from(stopToken(user)), Buffer.from(token));
}
export const stopLink = (user: string) => `${SITE}/api/email/stop?u=${user}&t=${stopToken(user)}`;

/** Records an unsubscribe (idempotent). */
export async function stopRecovery(user: string): Promise<void> {
  const { error } = await db().from("billing_events").upsert({ id: `recovery-stop:${user}`, type: "recovery.stop" }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
}

export async function recorded(id: string): Promise<boolean> {
  const { data, error } = await db().from("billing_events").select("id").eq("id", id).limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}
export async function record(id: string, type = "recovery.email") {
  const { error } = await db().from("billing_events").upsert({ id, type }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
}
/** True when they opened another checkout after this one (it is recorded before Stripe opens it). */
async function newerCheckout(user: string, session: string, created: number): Promise<boolean> {
  const { data, error } = await db().from("billing_checkouts").select("session_id,created_at").eq("user_id", user).limit(1);
  if (error) throw error;
  const row = data?.[0] as { session_id: string | null; created_at: string } | undefined;
  return Boolean(row && row.session_id !== session && Date.parse(row.created_at) > created * 1000);
}
async function stopped(user: string): Promise<boolean> {
  const { data, error } = await db().from("billing_events").select("id").eq("id", `recovery-stop:${user}`).limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

export async function send(to: string, mail: { subject: string; html: string; text: string }, idem: string, fetcher: typeof fetch): Promise<boolean> {
  const res = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": idem },
    body: JSON.stringify({ from: "Mavya <hello@mavya.app>", to: [to], reply_to: "hello@mavya.app", subject: mail.subject, html: mail.html, text: mail.text }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) console.error("recovery email failed", res?.status ?? "network");
  return Boolean(res?.ok);
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;

export type Signup = { id: string; email: string | null; created_at: string };

/** Accounts created since `since` (ms), from Supabase Auth. */
async function* recentSignups(since: number): AsyncIterable<Signup> {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) if (Date.parse(u.created_at) >= since) yield { id: u.id, email: u.email ?? null, created_at: u.created_at };
    if (data.users.length < 1000) return;
  }
}

/** True when they ever opened a checkout (it is recorded before Stripe opens it). */
async function anyCheckout(user: string): Promise<boolean> {
  const { data, error } = await db().from("billing_checkouts").select("session_id,created_at").eq("user_id", user).limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

/** Founder/admin accounts (ADMIN_USER_IDS): full access already, never a trial pitch. */
const adminId = (user: string) => (process.env.ADMIN_USER_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean).includes(user);

/** Who may get a follow-up at all, checked right before each send (Codex 2026-12-28): no plan now, a trial still
    open to them (former trial or paid accounts are never offered one), not an admin, not being deleted. */
export type Gate = { subscribed: (u: string) => Promise<boolean>; eligible: (u: string) => Promise<boolean>; closing: (u: string) => Promise<boolean> };
const GATE: Gate = { subscribed: async (u) => Boolean(await subscriptionOf(u)), eligible: trialEligible, closing: accountClosing };

/** Already sent this step to this person: the per-person key, or the old per-checkout / per-signup keys (before
    2026-12-28), so a person never gets a step twice, however many checkouts they open. Old per-checkout keys are only
    found for the checkout being read; the old keys stop mattering a few days after 2026-12-28 (the series is 3 days). */
async function sentBefore(user: string, series: Series, step: number, session?: string): Promise<boolean> {
  if (await recorded(`recovery:user:${user}:${series}:${step}`)) return true;
  if (session && await recorded(`recovery:${session}:${step}`)) return true;
  return recorded(`recovery:signup:${user}:${step}`);
}

/** One cron pass: sends the emails due now. Returns how many went out. One person's failure never stops the others. */
export async function runRecovery(now = Date.now(), fetcher: typeof fetch = fetch, list: (since: number) => AsyncIterable<Stripe.Checkout.Session> = (since) => stripe().checkout.sessions.list({ created: { gte: since }, limit: 100 }), signups: (since: number) => AsyncIterable<Signup> = recentSignups, gate: Gate = GATE): Promise<number> {
  if (!process.env.RESEND_API_KEY) return 0;
  // Checkouts open for an hour, then the last email is due within 72 + 24 hours of that: this window covers it.
  const since = Math.floor((now - (STEP_HOURS[STEP_HOURS.length - 1] + DUE_WINDOW_H + 26) * 3600_000) / 1000);
  const latest = new Map<string, Stripe.Checkout.Session>();
  for await (const s of list(since)) {
    const user = s.client_reference_id;
    if (!user || s.mode !== "subscription") continue;
    const seen = latest.get(user);
    if (!seen || s.created > seen.created) latest.set(user, s);
  }
  let sent = 0;
  const attempt = async (user: string, to: string, series: Series, step: number, session: string | undefined, checks: () => Promise<boolean>) => {
    try {
      if (!EMAIL.test(to) || adminId(user)) return;
      if (await sentBefore(user, series, step, session)) return;
      if (await stopped(user)) return;
      if (!(await checks())) return;
      // Checked last, right before sending (a payment or a deletion can land after the lists were read).
      if (await gate.closing(user)) return;
      if (await gate.subscribed(user)) return;
      if (!(await gate.eligible(user))) return;
      const id = `recovery:user:${user}:${series}:${step}`;
      if (!(await send(to, recoveryEmail(series, step, START_LINK, stopLink(user), await picked(user, series, step)), id, fetcher))) return;
      await record(id);
      sent++;
    } catch (error) {
      console.error("recovery email skipped", user, error);
    }
  };
  for (const [user, s] of latest) {
    // Only an expired, unpaid checkout that is their newest (a newer open or finished one means they came back).
    if (s.status !== "expired" || s.payment_status === "paid") continue;
    const step = dueStep(s.expires_at * 1000, now);
    if (step === null) continue;
    await attempt(user, (s.customer_details?.email ?? s.customer_email ?? "").trim(), "checkout", step, s.id, async () => !(await newerCheckout(user, s.id, s.created)));
  }
  // Signed up, never opened checkout: their own series, from an hour after signup.
  for await (const u of signups(since * 1000)) {
    if (latest.has(u.id)) continue;
    const step = dueStep(Date.parse(u.created_at) + 3600_000, now);
    if (step === null) continue;
    await attempt(u.id, (u.email ?? "").trim(), "signup", step, undefined, async () => !(await anyCheckout(u.id)));
  }
  return sent;
}
