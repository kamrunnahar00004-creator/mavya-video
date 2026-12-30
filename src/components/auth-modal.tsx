"use client";
import { safeNext } from "@/lib/auth-next";
import { pendingStep } from "@/lib/start-pending";
import { authError } from "@/lib/auth-error";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { inAppBrowser, openInBrowserUrl, type InApp } from "@/lib/in-app-browser";
import { suggestEmail } from "@/lib/email-typo";

/*
 * Sign in / sign up, the same popup as the Etsy Mavya app: Google, or email and password, login and signup in one
 * overlay, plus Forgot password (a reset link by email, then /reset-password). It opens over the marketing pages from `?auth=login` or `?auth=signup` (the header buttons, and the
 * proxy sends signed-out visitors here with `next` = where they were going). Access control is server-side; this
 * is only the UI.
 */
type Mode = "login" | "signup" | "forgot";
const AD_KEY = "mavya-ad-params";
const AD_PARAM = /^(fbclid|utm_[a-z_]+)$/;
/** Set when Google starts inside Instagram / Facebook / TikTok; back here still signed out means Google refused that app. */
const GOOGLE_TRY = "mavya-google-try";
const GOOGLE_TRY_MS = 5 * 60_000;

/**
 * A Clarity event (counts Google taps and failures per app). Never throws. Clarity loads lazily, so before it arrives
 * the event waits in Clarity's own queue (the same stub its script installs; the script keeps and replays it).
 */
function track(name: string) {
  try {
    const w = window as unknown as { clarity?: ((...a: unknown[]) => void) & { q?: unknown[][] } };
    if (!w.clarity) { const stub = Object.assign((...a: unknown[]) => { (stub.q ??= []).push(a); }, { q: undefined as unknown[][] | undefined }); w.clarity = stub; }
    w.clarity("event", name);
  } catch {}
}

/** The app Google was started in during the last 5 minutes, or null; the record is used up either way. */
function googleTried(): string | null {
  try {
    const raw = sessionStorage.getItem(GOOGLE_TRY);
    sessionStorage.removeItem(GOOGLE_TRY);
    const tried = raw ? (JSON.parse(raw) as { at?: unknown; app?: unknown }) : null;
    return tried && typeof tried.at === "number" && typeof tried.app === "string" && Date.now() - tried.at < GOOGLE_TRY_MS ? tried.app : null;
  } catch { return null; }
}
const noop = () => () => undefined;

/** When a page last got a real "signed out" answer from the server (/start's own account check). */
let knownOut = 0;
/** /start already knows the visitor is signed out: its popup opens at once, without asking Supabase again (founder
    2026-12-13: the popup at Generate hook took 1 to 2 s, the landing one is instant). Good for 5 minutes. */
export function signedOutNow() { knownOut = Date.now(); }

/**
 * Signed in (true), signed out (false), or unknown (null: the check itself failed, e.g. no network). Supabase answers a
 * signed-out visitor with AuthSessionMissingError, which is a clear "signed out", not a failure (Codex 2026-12-01).
 */
async function sessionState(): Promise<boolean | null> {
  try {
    const { data, error } = await createSupabaseBrowserClient().auth.getUser();
    if (data.user) return true;
    return !error || error.name === "AuthSessionMissingError" ? false : null;
  } catch { return null; }
}


/** Renders the popup when the URL asks for it; closing removes the parameters. */
export function AuthModalHost() {
  const params = useSearchParams();
  const pathname = usePathname();
  const auth = params.get("auth");
  const authOpen = auth === "login" || auth === "signup";
  const [closed, setClosed] = useState(false);
  // Only the popup's own parameters go: /start's picks (and anything else in the link) stay (Codex 2026-12-28).
  const close = useCallback(() => {
    flushSync(() => setClosed(true));
    const u = new URL(window.location.href);
    for (const k of ["auth", "next", "google", "error"]) u.searchParams.delete(k);
    window.history.replaceState(null, "", `${pathname}${u.search}`);
  }, [pathname]);
  // The popup portals into <body>, so it renders in the browser only.
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  const [signedOut, setSignedOut] = useState(false);
  /** The signed-out answer was a real one (not a failed check): only then can a Google try count as refused. */
  const [sure, setSure] = useState(false);
  const next = safeNext(params.get("next"));
  useEffect(() => {
    // The ad's fbclid / UTMs, kept from the page the visitor landed on: the header's Sign up link replaces the query,
    // and the in-app Google jump (AuthModal) must carry them to Safari / Chrome so the signup still counts for the ad.
    try {
      const keep = [...new URLSearchParams(window.location.search)].filter(([k]) => AD_PARAM.test(k));
      if (keep.length) sessionStorage.setItem(AD_KEY, JSON.stringify(keep));
    } catch {}
  }, []);
  useEffect(() => {
    if (auth !== "login" && auth !== "signup") { queueMicrotask(() => setClosed(false)); return; }
    let active = true;
    // Each opening checks afresh: a popup reopened on this page must not mount on the last check's answer (Codex).
    // /start just got a signed-out answer (signedOutNow, 5 minutes): the popup shows at once, while the real check below
    // still runs; signed in meanwhile (another tab) still goes on as before. `sure` comes only from the real check (Codex).
    const known = Date.now() - knownOut < 5 * 60_000;
    queueMicrotask(() => { if (active) { setSignedOut(known); setSure(false); } });
    void Promise.resolve().then(sessionState).then((state) => {
      if (!active) return;
      // A full load discards any prefetched signed-out app response.
      if (state) {
        try { sessionStorage.removeItem(GOOGLE_TRY); } catch {} // signed in: Google worked, no note later
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/auth/continue?next=${encodeURIComponent(next)}`);
      } else { setSure(state === false); setSignedOut(true); }
    }).catch(() => { if (active) setSignedOut(true); });
    return () => { active = false; };
  }, [auth, next]);
  useEffect(() => {
    if (!authOpen) return;
    // Background video decoding and animation are wasted while an auth overlay covers the page.
    const playing = new Set<HTMLVideoElement>();
    const pause = (video: HTMLVideoElement) => {
      if (!video.paused) { playing.add(video); video.pause(); }
    };
    const onPlay = (event: Event) => { if (event.target instanceof HTMLVideoElement) pause(event.target); };
    document.querySelectorAll("video").forEach(pause);
    document.addEventListener("play", onPlay, true);
    return () => {
      document.removeEventListener("play", onPlay, true);
      // Restore only previously playing muted videos, after the modal's removal can paint.
      requestAnimationFrame(() => setTimeout(() => {
        if (document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        playing.forEach(video => { if (video.isConnected && video.muted) void video.play().catch(() => undefined); });
      }, 0));
    };
  }, [authOpen]);
  if (!inBrowser || closed || (auth !== "login" && auth !== "signup")) return null;
  if (!signedOut) return createPortal(
    <div role="status" aria-label="Checking account" className="landing-theme fixed inset-0 z-50 flex items-center justify-center bg-[rgba(15,13,11,0.55)] px-4 py-8 backdrop-blur-sm">
      <div className="flex min-h-[420px] w-full max-w-[460px] items-center justify-center rounded-2xl border border-line bg-panel p-6">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    </div>, document.body);

  return <AuthModal key={auth} initialMode={auth} next={safeNext(params.get("next"))} autoGoogle={params.get("google") === "1"} sure={sure} error={params.get("error") ? "Sign-in didn't finish. Try again." : null} onClose={close} />;
}

function AuthModal({ initialMode, next, autoGoogle, sure, error: initialError, onClose }: { initialMode: Mode; next: string; autoGoogle: boolean; sure: boolean; error: string | null; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const emailRef = useRef<HTMLInputElement>(null);
  const googleRef = useRef<HTMLButtonElement>(null);
  const [sent, setSent] = useState(false);
  // Founder 2026-12-01: Google opens right here, in every browser (like Notion and Hireline). Tests on iPhone opened
  // Google inside Messenger and Instagram; the old jump to Safari first was blocked by Facebook and lost ad visitors.
  // Where Google still refuses an app (403 disallowed_useragent), coming back here shows `googleFailed`: use email, or
  // open Mavya in Safari / Chrome (the old jump, now only on request), which then starts Google itself (`google=1`).
  const [inApp, setInApp] = useState<InApp | null>(null);
  const [jumpFailed, setJumpFailed] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);
  const autoStarted = useRef(false);
    const gone = useRef(false);
  /** Google was opened from this page and the page stayed alive (an app's separate sign-in view). */
  const leftForGoogle = useRef(false);
  /** Stops a pending jump: its timer and its "did the page hide" listener. */
  const stopJump = useRef<() => void>(() => undefined);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; stopJump.current(); };
  }, []);
  useEffect(() => {
    // Back here in the app after Google, still signed out: Google refused this app. Checked against the session
    // first, so a sign-in that worked never shows the note (Codex 2026-12-01).
    let checking = false;
    async function cameBack() {
      // Back from Google fires pageshow, visibilitychange and focus together: one check at a time (Codex).
      if (checking) return;
      checking = true;
      try {
        const app = inAppBrowser(navigator.userAgent) ? googleTried() : null;
        const user = app ? await sessionState() : false;
        if (gone.current) return;
        setLoading(false);
        // No record, or the session could not be checked: buttons usable again, no note (it might have worked).
        if (!app || user === null) return;
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        if (user) return window.location.assign(`/auth/continue?next=${encodeURIComponent(next)}`);
        setJumpFailed(false);
        setGoogleFailed(true);
        track(`google_failed_${app}`);
      } finally { checking = false; }
    }
    // Back from Google: Safari can restore this page as it was, buttons still waiting. Make them usable again (Codex).
    const back = (e: PageTransitionEvent) => { if (e.persisted) void cameBack(); };
    // Google shown in the app's own sheet and closed: this page never left, it only turns visible again.
    // Some apps close that sheet without hiding the page: focus coming back counts too.
    const seen = () => { if (!document.hidden && leftForGoogle.current) { leftForGoogle.current = false; void cameBack(); } };
    window.addEventListener("pageshow", back);
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("focus", seen);
    return () => { window.removeEventListener("pageshow", back); document.removeEventListener("visibilitychange", seen); window.removeEventListener("focus", seen); };
  }, [next]);
  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  // Founder 2026-12-30: from /start they already picked a hook (and a face), so the popup carries that on instead of
  // "make your first hook". Sign up only: Log in and Reset keep their own words.
  const fromStart = isSignup ? pendingStep(next) : null;
  const suggestion = suggestEmail(email);
  const callback = (to: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(to)}`;

  // Desktop only: on a phone the keyboard would pop up over the Google button (founder 2026-12-29: Google first).
  useEffect(() => {
    if (mode === "forgot" || window.matchMedia("(pointer: fine)").matches) emailRef.current?.focus();
    else googleRef.current?.focus({ preventScroll: true });
  }, [mode]);
  useEffect(() => {
    // Read on the device only (the server never sees it), so the page renders the same everywhere.
    const env = inAppBrowser(navigator.userAgent);
    if (autoGoogle && !env) {
      // Used once in the real browser: Back from Google must not start it again (Codex). Still in the app it stays,
      // so opening this page from the app's menu starts Google over there.
      const url = new URL(window.location.href);
      url.searchParams.delete("google");
      window.history.replaceState(null, "", url);
    }
    // Still in the app with google=1: the jump fell back to this same page (Android without Chrome). Show the tip.
    // Opened fresh after Google (the app reloaded the page): the host just checked the session, so still signed out here.
    if (env) {
      // Only after a real signed-out answer: a failed session check might hide a sign-in that worked.
      const failed = sure ? googleTried() : null;
      if (failed) track(`google_failed_${failed}`);
      queueMicrotask(() => { setInApp(env); if (autoGoogle) setJumpFailed(true); if (failed) setGoogleFailed(true); });
    }
    // Opened from the in-app browser's Google button: start Google once, here in the real browser.
    else if (autoGoogle && !initialError && !autoStarted.current) {
      autoStarted.current = true;
      queueMicrotask(() => void handleGoogle(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
    };
  }, [loading, onClose]);

  function switchMode(to: Mode) {
    setMode(to);
    setError(null);
    setSent(false);
  }

  async function showPending() {
    flushSync(() => setLoading(true));
    // Let the pending button paint before auth setup or redirect work uses the main thread.
    if (typeof requestAnimationFrame === "function") await new Promise<void>(resolve => {
      const fallback = setTimeout(resolve, 100);
      requestAnimationFrame(() => setTimeout(() => { clearTimeout(fallback); resolve(); }, 0));
    });
  }

  function googleInBrowser(env: InApp) {
    const here = new URL(window.location.href);
    here.searchParams.delete("error"); // an old failed try must not stop Google starting over there
    try {
      for (const [k, v] of JSON.parse(sessionStorage.getItem(AD_KEY) ?? "[]") as [string, string][]) {
        if (AD_PARAM.test(k) && typeof v === "string" && !here.searchParams.has(k)) here.searchParams.set(k, v);
      }
    } catch {}
    here.searchParams.set("auth", mode === "signup" ? "signup" : "login");
    here.searchParams.set("google", "1");
    here.searchParams.set("next", next);
    const target = openInBrowserUrl(here.toString(), env.os, env.app);
    // The jump worked when this page hides (Safari / Chrome took over): then no "it was blocked" tip (Codex).
    stopJump.current();
    let left = false;
    const hide = () => { if (document.hidden) left = true; };
    document.addEventListener("visibilitychange", hide);
    if (target) window.location.href = target;
    // Still here a moment later: the app blocked the jump; show the manual way. The address bar takes the full
    // handoff (ad codes and google=1), so opening it from the app's menu also counts for the ad and starts Google.
    const timer = setTimeout(() => {
      stopJump.current();
      if (left || document.hidden) return;
      // `auth` stays as the page has it: changing it would reopen the popup and clear what they typed (Codex).
      const stay = new URL(here);
      const auth = new URL(window.location.href).searchParams.get("auth");
      if (auth) stay.searchParams.set("auth", auth);
      try { window.history.replaceState(null, "", stay); } catch {}
      setJumpFailed(true);
    }, !target ? 0 : env.app === "Instagram" && env.os === "ios" ? 4000 : 1200); // Instagram asks first: give the box time
    stopJump.current = () => { clearTimeout(timer); document.removeEventListener("visibilitychange", hide); stopJump.current = () => undefined; };
  }

  /** `auto`: started by itself after the jump to Safari / Chrome (counted apart from taps). */
  async function handleGoogle(auto = false) {
    // Read now, not only from state: a tap before the first effect commits is still known as in-app (Codex).
    const env = inApp ?? (typeof navigator === "undefined" ? null : inAppBrowser(navigator.userAgent));
    track(auto ? "google_auto_browser" : env ? `google_tap_${env.app.toLowerCase()}` : "google_tap_browser");
    setError(null);
    setGoogleFailed(false);
    setJumpFailed(false);
    stopJump.current(); // a pending jump must not bring its tip (or google=1) back after this retry (Codex)
    await showPending();
    // Closed while it was starting: never send them to Google anyway (Codex).
    if (gone.current) return;
    try {
      // Mavya goes to Google itself, after a last check that the popup is still open (Codex: Supabase's own redirect
      // came after its PKCE setup, so a close in between still left for Google).
      const { data, error: e } = await createSupabaseBrowserClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback(next), skipBrowserRedirect: true } });
      if (e) throw e;
      if (!data?.url) throw new Error("Could not start Google sign-in.");
      if (gone.current) return;
      // Remembered just before leaving: back here still signed out, in this app, means Google refused it.
      if (env) try { sessionStorage.setItem(GOOGLE_TRY, JSON.stringify({ at: Date.now(), app: env.app.toLowerCase() })); } catch {}
      leftForGoogle.current = Boolean(env);
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Google sign-in.");
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (isForgot) return void sendReset();
    if (!email.trim() || !password) return setError("Enter your email and password.");
    if (isSignup && password.length < 8) return setError("Password must be at least 8 characters.");
    await showPending();
    try {
      const supabase = createSupabaseBrowserClient();
      if (isSignup) {
        const { data, error: e } = await supabase.auth.signUp({ email: email.trim(), password });
        if (e) throw e;
        if (!data.session) throw new Error("Sign-up could not sign you in. Try again or contact us.");
      } else {
        const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (e) throw e;
      }
      // A full page load: the router may hold a prefetched "signed out, go to sign-up" answer for `next`.
      // /auth/continue is a route handler (no plan: Plans; else `next`), so this must be a real page load.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/auth/continue?next=${encodeURIComponent(next)}`);
    } catch (err) {
      const result = authError(err, isSignup);
      if (result.login) setMode("login");
      setError(result.message);
      setLoading(false);
    }
  }

  /** Always the same answer, so the form never reveals which emails have an account. */
  async function sendReset() {
    if (!email.trim()) return setError("Enter your email.");
    await showPending();
    try {
      const { error: e } = await createSupabaseBrowserClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: callback("/reset-password") });
      if (e?.status === 429) return setError("Too many tries. Wait a minute and try again.");
      setSent(true);
    } catch {
      // Keep the same non-enumerating response for transport failures too.
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  // Portal to <body>: the sticky header's backdrop blur would otherwise contain the fixed overlay.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isSignup ? "Create your account" : isForgot ? "Reset your password" : "Log in"}
      className="landing-theme fixed inset-0 z-50 flex items-center justify-center bg-[rgba(15,13,11,0.55)] px-4 py-8 backdrop-blur-sm"
      // No close on a click outside (founder 2026-11-27: "clicking anywhere closes that popup", losing what was typed).
      // Only the X button or Esc closes it.
    >
      <div className="relative max-h-full w-full max-w-[460px] overflow-y-auto rounded-2xl border border-line bg-panel p-6 shadow-[0_24px_64px_-16px_rgba(21,18,31,0.45)] sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-none text-soft hover:bg-raised hover:text-text"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <h2 className="text-[24px] font-semibold tracking-[-0.02em]">{fromStart ? "Save your hook" : isSignup ? "Create your account" : isForgot ? "Reset your password" : "Welcome back"}</h2>
        <p className="mt-1 text-[14px] text-muted">{fromStart === "generate" ? "Your viral hook and face are picked. Sign in so we can make it." : fromStart === "face" ? "Your viral hook is picked. Sign in to add your photo." : isSignup ? "Make your first hook + demo video." : isForgot ? "We'll email you a reset link." : "Log in to continue."}</p>

        {isForgot ? (
          sent ? (
            <p role="status" data-clarity-mask="true" className="mt-6 rounded-lg bg-raised px-4 py-3 text-[14px] leading-relaxed text-text">
              If <b>{email.trim()}</b> has an account, a reset link is on its way. Check your inbox.
            </p>
          ) : (
            <form data-clarity-mask="true" onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3.5">
              <Field label="Email">
                <input ref={emailRef} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required className={inputClass} placeholder="you@example.com" />
              </Field>
              {error && <p role="alert" className="text-[13px] font-medium text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-[15px] font-semibold text-white transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Send reset link
              </button>
            </form>
          )
        ) : (
        <>
        {/* Founder 2026-12-29: Google first (one tap, no password) and the one solid button (Google's dark style); email below the "or", quieter. */}
        <div className="mt-6">
        {googleFailed && inApp && !jumpFailed && (
          <div role="status" className="mb-3 rounded-lg bg-raised px-3 py-2.5 text-[13px] leading-relaxed">
            <b>Google didn&apos;t work here.</b> Use your email below, or{" "}
            <button type="button" disabled={loading} onClick={() => { track("google_open_browser"); googleInBrowser(inApp); }} className="font-semibold text-accent underline underline-offset-2 disabled:opacity-60">
              open Mavya in {inApp.os === "android" ? "Chrome" : "Safari"}
            </button>{" "}
            to use Google.
          </div>
        )}
        <button
          type="button"
          ref={googleRef}
          onClick={() => void handleGoogle()}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#8e918f] bg-[#131314] px-4 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#2a2b2e] disabled:opacity-60"
        >
          <GoogleIcon />
          Continue with Google
        </button>
        {jumpFailed && inApp && (
          <p role="status" className="mt-2 rounded-lg bg-raised px-3 py-2 text-[13px] leading-relaxed">
            To open it, tap <b>⋯</b> at the top right, then <b>{inApp.os === "android" ? "Open in Chrome" : "Open in external browser"}</b>{inApp.os === "android" ? " (or your browser)" : ""}. Or sign up with email below.
          </p>
        )}
        </div>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-line" />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-soft">or</span>
          <span className="h-px flex-1 bg-line" />
        </div>

        <form data-clarity-mask="true" onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <Field label="Email">
            <input ref={emailRef} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required className={inputClass} placeholder="you@example.com" />
          </Field>
          {isSignup && suggestion && (
            <button type="button" onClick={() => { setEmail(suggestion); emailRef.current?.focus(); }} className="-mt-2 block text-left text-[13px] text-muted">
              Did you mean <b className="font-semibold text-accent underline underline-offset-2">{suggestion}</b>?
            </button>
          )}
          <Field label="Password">
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isSignup ? "new-password" : "current-password"}
                required
                className={`${inputClass} pr-11`}
                placeholder={isSignup ? "At least 8 characters" : "••••••••"}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-soft hover:text-text"
              >
                {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" /> : <Eye className="h-[18px] w-[18px]" aria-hidden="true" />}
              </button>
            </div>
            {!isSignup && (
              <button type="button" onClick={() => switchMode("forgot")} className="mt-1.5 block text-[12.5px] font-semibold text-accent hover:underline">
                Forgot password?
              </button>
            )}
          </Field>

          {error && <p role="alert" className="text-[13px] font-medium text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="mt-1 inline-flex items-center justify-center gap-2 rounded-lg border border-[#848f9e] bg-panel px-5 py-3 text-[15px] font-semibold text-text transition-colors hover:bg-raised disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {isSignup ? "Create account" : "Log in"}
          </button>
        </form>

        </>
        )}

        <p className="mt-5 text-center text-[13.5px] text-muted">
          {isForgot ? "Remembered it? " : isSignup ? "Already have an account? " : "Don't have an account? "}
          <button type="button" onClick={() => switchMode(isSignup || isForgot ? "login" : "signup")} className="font-semibold text-accent hover:underline">
            {isSignup || isForgot ? "Log in" : "Sign up"}
          </button>
        </p>
        <p className="mt-4 text-center text-[12.5px] leading-relaxed text-soft">
          By continuing, you agree to Mavya&apos;s{" "}
          <a href="/terms" target="_blank" rel="noopener" className="font-medium text-muted underline underline-offset-2 hover:text-text">Terms of Service</a> and{" "}
          <a href="/privacy" target="_blank" rel="noopener" className="font-medium text-muted underline underline-offset-2 hover:text-text">Privacy Policy</a>.
        </p>
      </div>
    </div>,
    document.body,
  );
}

// 16px: a smaller input makes iPhone zoom the page in when it is tapped.
const inputClass = "w-full rounded-lg border border-line bg-panel px-3.5 py-2.5 text-[16px] text-text outline-none transition-colors focus:border-accent placeholder:text-soft";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06L5.84 9.9C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  );
}
