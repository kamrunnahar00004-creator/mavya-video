import { NextResponse, after, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { BillingBusy, billingRpc, withBillingLock } from "@/lib/server/billing-state";
import { stripe, subscriptionRow } from "@/lib/server/stripe";
import { createSupabaseAdminClient, getSessionUser } from "@/lib/supabase/server";
import { advanceDeletion } from "@/lib/server/account-deletion";
import { CONVERSION_COOKIE, conversionCookie, conversionEventId } from "@/lib/meta-pixel";
import { SOURCE_COOKIE, readSource } from "@/lib/first-touch";
import { PIXEL_OK_COOKIE, clientIp, fbcFrom, sendCapi } from "@/lib/server/meta-capi";
import { continueOnboarding, decodePicks, startOnboardingHook } from "@/lib/server/onboarding";
import { WELCOME_PARAM } from "@/lib/welcome";
import { welcomeTrial } from "@/lib/server/trial-reminder";

/**
 * Stripe Checkout's success page (founder 2026-10-26: someone who pays goes straight into the app and can start at
 * once). Instead of waiting for the webhook, ask Stripe for this Checkout Session, check it is complete and belongs to
 * the signed-in user, and record the subscription through the same locked, ordered billing RPC the webhook uses
 * (`mavya_billing_event`, keyed by the session so a replay is a no-op; newer webhook state cannot be overwritten by
 * this session's earlier creation timestamp). Anything unexpected falls back to Billing, which waits for the webhook.
 */
// The /start hook starts after the reply (one Kling start fits well inside 300 s, as on the generate route).
export const maxDuration = 300;
const FALLBACK = "/settings/billing?paid=1";
/** Stripe amounts are in the smallest unit; these currencies have no decimals (https://docs.stripe.com/currencies). */
const ZERO_DECIMAL = new Set(["bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf"]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const to = (path: string) => NextResponse.redirect(`${origin}${path}`);
  const sessionId = searchParams.get("session_id") ?? "";
  const user = await getSessionUser();
  if (!/^cs_(live|test)_[A-Za-z0-9]+$/.test(sessionId)) return to(user ? FALLBACK : `/?auth=login&next=${encodeURIComponent(FALLBACK)}`);
  // Signed out on the way back: sign in, then this same page again (its ownership checks run then; Codex 2026-12-12).
  if (!user) return to(`/?auth=login&next=${encodeURIComponent(`/checkout/return?session_id=${sessionId}`)}`);
  try {
    const session = await stripe().checkout.sessions.retrieve(sessionId);
    const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
    // Only the buyer's own completed, paid (or free with a coupon) subscription checkout.
    if (session.client_reference_id !== user.id || session.status !== "complete" || !subId || !["paid", "no_payment_required"].includes(session.payment_status)) {
      return to(FALLBACK);
    }
    const db = createSupabaseAdminClient();
    const closed = await db.from("account_deletions").select("user_id").eq("user_id", user.id).maybeSingle();
    if (closed.error) throw closed.error;
    if (closed.data) {
      const binding = await db.from("billing_subscription_ids").select("user_id").eq("subscription_id", subId).maybeSingle();
      if (binding.error) throw binding.error;
      if (binding.data && binding.data.user_id !== user.id) throw new Error("Subscription owner mismatch");
      const current = await stripe().subscriptions.retrieve(subId);
      if (current.metadata?.user_id && current.metadata.user_id !== user.id) throw new Error("Subscription metadata mismatch");
      const live = !["canceled", "incomplete_expired"].includes(current.status);
      await billingRpc("mavya_deletion_event", {
        p_user: user.id, p_event: `checkout-return:${session.id}`, p_type: "checkout.return", p_subscription: subId, p_live: live,
      });
      if (live) await advanceDeletion(user.id);
      return to(FALLBACK);
    }
    let confirmed: Stripe.Subscription | null = null;
    // The webhook for this same checkout usually arrives at the same moment and holds the account's billing lease for a
    // second: wait for it (up to 1.5 s) instead of dropping the buyer on Billing (Codex 2026-12-12).
    const locked = async <T,>(work: (token: string) => Promise<T>): Promise<T> => {
      for (let i = 0; ; i++) {
        try { return await withBillingLock(user.id, work); }
        catch (error) {
          if (!(error instanceof BillingBusy) || i >= 3) throw error;
          await new Promise((r) => setTimeout(r, 500));
        }
      }
    };
    const result = await locked(async (token) => {
      const current: Stripe.Subscription = await stripe().subscriptions.retrieve(subId);
      confirmed = current;
      if (current.metadata?.user_id && current.metadata.user_id !== user.id) throw new Error("Subscription metadata mismatch");
      return billingRpc<string>("mavya_billing_event", {
        p_user: user.id, p_token: token, p_event: `checkout-return:${session.id}`, p_type: "checkout.return",
        p_created: session.created, p_state: subscriptionRow(user.id, current, session.created), p_checkout: session.id,
      });
    });
    if (result === "conflict") {
      console.error("checkout return: duplicate subscription, support review required", { user: user.id, session: session.id });
      return to(FALLBACK);
    }
    // Picked on /start before the trial (founder 2026-12-12): the video and its hook start now from the picks this
    // checkout carried, and they land in it, where the editor shows the hook being made. Never blocks the way in: any
    // failure opens the app as before (the webhook has reserved the hook too).
    const sub0 = confirmed as Stripe.Subscription | null;
    const picks = decodePicks(session.metadata?.onboarding);
    const started = picks && sub0 && ["trialing", "active"].includes(sub0.status) ? await startOnboardingHook(user.id, picks).catch((error) => { console.error("onboarding start", error); return null; }) : null;
    if (started) after(() => continueOnboarding(user.id, started));
    // Meta Pixel (src/components/meta-pixel.tsx): StartTrial for a card trial, Subscribe for a direct purchase, once.
    const sub = confirmed as Stripe.Subscription | null;
    // Only on the first return from a fresh checkout (an old link opened again later sends nothing), and the event follows
    // the checkout itself: a trial checkout is StartTrial even after the trial has converted (Codex 2026-11-26).
    const fresh = Date.now() / 1000 - session.created < 3600;
    // A full page load into the app; the proxy gate now sees the plan. Straight from a fresh trial checkout into its first
    // hook, the video says "You're in!" once (founder 2026-12-21: confirm the trial started and nothing is charged).
    // Not on a repeat visit of the same return link (the billing RPC already saw it: "duplicate"; Codex 2026-12-21).
    const welcome = Boolean(started && sub && fresh && result !== "duplicate" && sub.status === "trialing" && sub.trial_end);
    const response = to(started ? `/studio/${started.runId}${welcome ? `?${WELCOME_PARAM}=1` : ""}` : "/studio");
    // The welcome email (founder 2026-12-28), on the first return from a fresh trial checkout: the link to their video
    // goes to their inbox, to finish on a computer. "Being made" only while the hook's job is in progress. Once per
    // account; the recovery cron sends it to anyone this misses (src/lib/server/trial-reminder.ts).
    if (sub && fresh && result !== "duplicate" && sub.status === "trialing") after(() => welcomeTrial(user, started?.runId ?? null, started?.job ?? null));
    if (sub && fresh && ["trialing", "active"].includes(sub.status)) {
      const price = sub.items?.data?.[0]?.price;
      const currency = price?.currency ?? "usd";
      const value = typeof price?.unit_amount === "number" ? price.unit_amount / (ZERO_DECIMAL.has(currency.toLowerCase()) ? 1 : 100) : 0;
      const kind = sub.trial_end ? "trial" : "subscribe";
      const eventId = await conversionEventId(session.id);
      response.cookies.set(CONVERSION_COOKIE, conversionCookie({ kind, eventId, value, currency }), { path: "/", maxAge: 600, sameSite: "lax", secure: true });
      // The same event from the server (founder 2026-12-06), same id as the Pixel's; the ad click from Meta's cookie, the
      // source cookie, or the source saved on the account at signup.
      const c = request.cookies;
      const saved = readSource(JSON.stringify(user.app_metadata?.signup_source ?? null));
      after(() => sendCapi({
        name: kind === "trial" ? "StartTrial" : "Subscribe", eventId, userId: user.id, email: user.email, value, currency,
        fbc: fbcFrom(c.get("_fbc")?.value, readSource(c.get(SOURCE_COOKIE)?.value) ?? saved), fbp: c.get("_fbp")?.value ?? null,
        ip: clientIp(request.headers.get("x-forwarded-for")), userAgent: request.headers.get("user-agent"), url: `${origin}/pricing`,
      }, c.get(PIXEL_OK_COOKIE)?.value === "1"));
    }
    return response;
  } catch (error) {
    console.error("checkout return", sessionId, error);
    return to(FALLBACK);
  }
}
