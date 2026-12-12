import { safeNext } from "@/lib/auth-next";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adQuery } from "@/lib/first-touch";
import { afterSignIn } from "@/lib/server/after-sign-in";

const RESET = "/reset-password";

/**
 * Google and the password-reset email send people back here. A `code` (same browser) or a `token_hash` (the reset
 * email template, works on any device) becomes the session cookie. A reset goes straight to /reset-password, never
 * through afterSignIn (which sends accounts without a plan to /start); everything else continues to `next`.
 * Google runs afterSignIn here with the user the code exchange returned (founder 2026-12-13, speed): no extra hop to
 * /auth/continue and no second Auth check. The ad's codes in this link reach it the same way.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const next = safeNext(searchParams.get("next"), origin);
  const reset = Boolean(tokenHash) || next === RESET || searchParams.get("type") === "recovery";
  if (code || tokenHash) {
    try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = tokenHash
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })
      : await supabase.auth.exchangeCodeForSession(code!);
    if (!error) {
      if (reset) return NextResponse.redirect(`${origin}${RESET}`);
      // Fallback, the old hop: /auth/continue reads the account again. The ad's codes go along (it saves them if the cookie was lost).
      const ad = adQuery(request.nextUrl.search);
      const viaContinue = () => NextResponse.redirect(`${origin}/auth/continue?next=${encodeURIComponent(next)}${ad ? `&${ad}` : ""}`);
      return data?.user ? await afterSignIn(request, data.user).catch(viaContinue) : viaContinue();
    }
    } catch {
      console.error("auth_callback_failed");
    }
  }
  return NextResponse.redirect(reset ? `${origin}${RESET}?expired=1` : `${origin}/?auth=login&error=1`);
}
