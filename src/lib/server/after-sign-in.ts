import "server-only";
import { NextResponse, after, type NextRequest } from "next/server";
import type { User } from "@supabase/supabase-js";
import { safeNext } from "@/lib/auth-next";
import { allowance } from "@/lib/server/usage";
import { billingRow } from "@/lib/server/billing-state";
import { NEW_ACCOUNT_MS, SIGNUP_COOKIE, isNewSignup, signupEventId } from "@/lib/meta-pixel";
import { sendWelcome } from "@/lib/server/welcome-email";
import { SOURCE_COOKIE, beforeSignup, readSource, sourceFromSearch } from "@/lib/first-touch";
import { saveSource } from "@/lib/server/signup-source";
import { PIXEL_OK_COOKIE, clientIp, fbcFrom, sendCapi } from "@/lib/server/meta-capi";

/**
 * Where people land after signing in or signing up (password, Google or the email link).
 * Founder 2026-10-24, changed 2026-12-12: anyone without a plan goes to /start (pick a hook and a face, then the free trial); people with a plan (and admins)
 * continue to where they were going.
 * Used by /auth/continue (password sign-in) and, since 2026-12-13, by /auth/callback itself right after Google: one page
 * hop and one Auth check fewer before /start shows (Clarity: /start took 5.6 to 7.4 s after Google sign-in).
 */
export async function afterSignIn(request: NextRequest, user: User | null) {
  const response = await destination(request, user);
  // A brand-new account: the Meta Pixel fires CompleteRegistration once on the next page (src/components/meta-pixel.tsx).
  if (user && isNewSignup(user.created_at, Date.now())) {
    const eventId = await signupEventId(user.id);
    response.cookies.set(SIGNUP_COOKIE, eventId, { path: "/", maxAge: NEW_ACCOUNT_MS / 1000, sameSite: "lax", secure: true });
    // Welcome email with the link to open on a computer (founder 2026-11-26), after the redirect: signup never waits.
    after(() => sendWelcome(user));
    // Where they came from (the ad's codes from their first tagged visit, made before the account), saved on the account.
    // The cookie stays until it expires: a failed save can be retried, and a saved one is never overwritten (Codex).
    // No cookie (Facebook's in-app browser lost it, founder 2026-12-12): the ad's codes passed along in this link count too.
    const cookie = readSource(request.cookies.get(SOURCE_COOKIE)?.value);
    const source = cookie && beforeSignup(cookie, user.created_at) ? cookie : cookie ? null : sourceFromSearch(new URL(request.url).search, new Date(user.created_at));
    if (source) after(() => saveSource(user.id, source));
    // The same signup from the server too (founder 2026-12-06: Meta saw 2 of 6 ad signups), with the Pixel's event id so
    // Meta counts it once. Only where the Pixel may run (mv_px=1, set by the browser before signup).
    const c = request.cookies;
    after(() => sendCapi({
      name: "CompleteRegistration", eventId, userId: user.id, email: user.email,
      fbc: fbcFrom(c.get("_fbc")?.value, source), fbp: c.get("_fbp")?.value ?? null,
      ip: clientIp(request.headers.get("x-forwarded-for")), userAgent: request.headers.get("user-agent"), url: `${new URL(request.url).origin}/`,
    }, c.get(PIXEL_OK_COOKIE)?.value === "1"));
  }
  return response;
}

async function destination(request: NextRequest, user: User | null) {
  const { searchParams, origin } = new URL(request.url);
  const next = safeNext(searchParams.get("next"), origin);
  // No session after all (another tab signed out meanwhile): sign in again and land where they were going, picks
  // included (Codex 2026-12-28: the bare login link dropped /start's picks). /start reopens its own popup over the
  // same link, so its picks stay on the page even if they close the popup.
  if (!user) {
    const onStart = next === "/start" || next.startsWith("/start?");
    const to = new URL(onStart ? next : "/", origin);
    // set(), not append(): never two `auth` or `next` values (Codex 2026-12-28).
    to.searchParams.set("auth", "login");
    to.searchParams.set("next", next);
    return NextResponse.redirect(to.toString());
  }
  try {
    // Back from Stripe (signed in on the way): the return page records the plan itself, so it goes first.
    if (next.startsWith("/checkout/return?")) return NextResponse.redirect(`${origin}${next}`);
    // The sign-up itself (account made in the last 2 minutes) has no plan and no overdue payment yet: straight to /start,
    // without the two billing reads (founder 2026-12-13, speed). Not the whole 10-minute signup window: an account can
    // pay within it and sign in again, and that one keeps its `next` (Codex P2). /start's gate still sends any plan to the app.
    // /start with picks made before sign-in (founder 2026-12-13): back to the same link, so the flow goes on.
    const start = next === "/start" || next.startsWith("/start?") ? next : "/start";
    if (justCreated(user.created_at)) return NextResponse.redirect(`${origin}${start}`);
    const a = await allowance(user.id);
    if (!a.plan && a.limit !== null) {
      const billing = await billingRow(user.id);
      return NextResponse.redirect(`${origin}${billing?.status === "past_due" ? "/settings/billing" : start}`);
    }
  } catch (error) {
    // Billing unavailable: do not block sign-in; the app asks for a plan when an AI step needs one.
    console.error("auth continue", error);
  }
  return NextResponse.redirect(`${origin}${next}`);
}

/** Made in the last 2 minutes (a minute of clock skew allowed): this arrival is the sign-up itself. */
export function justCreated(createdAt: string | undefined, now = Date.now()): boolean {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  return Number.isFinite(t) && now - t >= -60_000 && now - t <= 120_000;
}
