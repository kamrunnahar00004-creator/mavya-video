import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type Stripe from "stripe";
import { stripe } from "@/lib/server/stripe";
import { subscriptionOf } from "@/lib/server/usage";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { SITE, STEP_HOURS, DUE_WINDOW_H, dueStep, recoveryEmail } from "@/lib/recovery-email";
import { readPicks } from "@/lib/server/onboarding";

/** Email 1 only: did they pick a hook and a face on /start? Unreadable: the usual email. */
async function picked(user: string, step: number): Promise<boolean> {
  return step === 0 && Boolean(await readPicks(user).catch(() => null));
}

/**
 * Follow-up emails to everyone who signed up and did not start the trial (founder 2026-12-02: "anyone who signs up,
 * we send them all emails"; was only people who opened checkout). Signups who never opened checkout get the same
 * emails, timed from an hour after signup (the welcome email goes at signup); if they open a checkout later, the
 * checkout path takes over and skips any step already sent from signup (`recovery:signup:<user>:<step>`).
 *
 * Checkout recovery (founder 2026-11-27). Stripe cannot send its own recovery email from this account's country, so
 * Mavya sends three (src/lib/recovery-email.ts) from its cron (/api/internal/recovery, every 15 minutes):
 * - only for a person's LATEST checkout, when it expired unpaid, and only while they have no trial or plan;
 * - each email at most once: it is sent with a Resend Idempotency-Key per checkout and step (two overlapping runs,
 *   or a run that dies before recording, send it once), then recorded in billing_events (`recovery:<session>:<step>`,
 *   no migration needed) so later runs skip it;
 * - never after an unsubscribe (`recovery-stop:<user>`), nor once they started a newer checkout (billing_checkouts).
 * The button opens the pricing page, so a new checkout always goes through Mavya's own checks (Codex 2026-11-27:
 * Stripe's recovery link would skip them and could start a second subscription).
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

/** One cron pass: sends the emails due now. Returns how many went out. */
export async function runRecovery(now = Date.now(), fetcher: typeof fetch = fetch, list: (since: number) => AsyncIterable<Stripe.Checkout.Session> = (since) => stripe().checkout.sessions.list({ created: { gte: since }, limit: 100 }), signups: (since: number) => AsyncIterable<Signup> = recentSignups): Promise<number> {
  if (!process.env.RESEND_API_KEY) return 0;
  // Checkouts open for an hour, then the last email is due within 120 + 24 hours of that: this window covers it.
  const since = Math.floor((now - (STEP_HOURS[STEP_HOURS.length - 1] + DUE_WINDOW_H + 26) * 3600_000) / 1000);
  const latest = new Map<string, Stripe.Checkout.Session>();
  for await (const s of list(since)) {
    const user = s.client_reference_id;
    if (!user || s.mode !== "subscription") continue;
    const seen = latest.get(user);
    if (!seen || s.created > seen.created) latest.set(user, s);
  }
  let sent = 0;
  for (const [user, s] of latest) {
    // Only an expired, unpaid checkout that is their newest (a newer open or finished one means they came back).
    if (s.status !== "expired" || s.payment_status === "paid") continue;
    const step = dueStep(s.expires_at * 1000, now);
    if (step === null) continue;
    const to = (s.customer_details?.email ?? s.customer_email ?? "").trim();
    if (!EMAIL.test(to)) continue;
    const id = `recovery:${s.id}:${step}`;
    if (await recorded(id)) continue;
    // Already sent this step while they had only signed up.
    if (await recorded(`recovery:signup:${user}:${step}`)) continue;
    if (await stopped(user)) continue;
    // Checked last, right before sending (Codex 2026-11-27: a payment can land after the Stripe list was read).
    if (await newerCheckout(user, s.id, s.created)) continue;
    if (await subscriptionOf(user)) continue;
    if (!(await send(to, recoveryEmail(step, `${SITE}/pricing`, stopLink(user), await picked(user, step)), id, fetcher))) continue;
    await record(id);
    sent++;
  }
  // Signed up, never opened checkout: the same emails from an hour after signup.
  for await (const u of signups(since * 1000)) {
    const step = dueStep(Date.parse(u.created_at) + 3600_000, now);
    if (step === null) continue;
    const to = (u.email ?? "").trim();
    if (!EMAIL.test(to)) continue;
    const id = `recovery:signup:${u.id}:${step}`;
    if (latest.has(u.id)) continue;
    if (await recorded(id)) continue;
    if (await stopped(u.id)) continue;
    if (await anyCheckout(u.id)) continue;
    if (await subscriptionOf(u.id)) continue;
    if (!(await send(to, recoveryEmail(step, `${SITE}/pricing`, stopLink(u.id), await picked(u.id, step)), id, fetcher))) continue;
    await record(id);
    sent++;
  }
  return sent;
}
