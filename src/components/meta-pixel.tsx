"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { CONVERSION_COOKIE, PIXEL_OK_COOKIE, SIGNUP_COOKIE, pixelAllowed, readConversionCookie, readSignupCookie } from "@/lib/meta-pixel";

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; loaded: boolean; version: string; push: unknown };
declare global { interface Window { fbq?: Fbq; _fbq?: Fbq } }

let added = false;
/** Adds Meta's script once. */
function addScript() {
  if (added) return;
  added = true;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
}

/**
 * Meta's standard loader, written out so nothing runs until the time-zone check passes. Page speed (founder
 * 2026-11-26, later 2026-12-05): Meta's script froze phones for about 0.9 s while the page started, so it loads on the
 * visitor's first scroll (not a tap, 2026-12-30), or 5 s after the page has loaded, whichever comes first; fbq() queues every
 * event until then. A signup or purchase loads it at once, even if a later load is still waiting (Codex 2026-11-26).
 * A visitor from a Meta ad (fbclid in the link) gets it 1 s after load instead of 5 s (founder 2026-12-05): a quick
 * bounce must still count as a landing page view, or the ad has less to learn from.
 */
function load(id: string, now: boolean) {
  if (!window.fbq) {
    const fbq = function (...args: unknown[]) { if (fbq.callMethod) fbq.callMethod(...args); else fbq.queue.push(args); } as Fbq;
    fbq.push = fbq; fbq.loaded = true; fbq.version = "2.0"; fbq.queue = [];
    window.fbq = fbq; window._fbq = fbq;
    fbq("init", id);
  }
  if (now) addScript();
  else later(addScript, fromAd() ? 1000 : 5000);
}

const AD_KEY = "mavya_ad";
/** True when this visit came from a Meta ad: fbclid in the link now, or earlier in this tab. */
export function fromAd(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has("fbclid")) {
      // Remembered when storage allows; the link alone is enough (Codex 2026-12-05).
      try { sessionStorage.setItem(AD_KEY, "1"); } catch { /* Storage can be unavailable. */ }
      return true;
    }
    return sessionStorage.getItem(AD_KEY) === "1";
  } catch { return false; }
}

// No tap or key press (bug 2026-12-30): the visitor's first tap is often "Make my viral reel", and starting Meta's
// script on that tap slowed the move to /start on slow phones. Scroll, or the timer below (1 s for ad visitors).
const FIRST_TOUCH = ["scroll", "wheel", "touchmove"] as const;
/** Runs `fn` once: on the first scroll, or `wait` ms after the page has loaded. */
function later(fn: () => void, waitMs: number) {
  let done = false;
  let timer = 0;
  const go = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    for (const e of FIRST_TOUCH) window.removeEventListener(e, go);
    fn();
  };
  for (const e of FIRST_TOUCH) window.addEventListener(e, go, { once: true, passive: true });
  const wait = () => { timer = window.setTimeout(go, waitMs); };
  if (document.readyState === "complete") wait();
  else window.addEventListener("load", wait, { once: true });
}

/** PageView on each page, CompleteRegistration once after a new account's first sign-in (set by /auth/continue). */
export function MetaPixel({ id }: { id: string }) {
  const pathname = usePathname();
  useEffect(() => {
    const signup = readSignupCookie(document.cookie);
    // Read once: delete it whether or not the Pixel may run here.
    if (signup) document.cookie = `${SIGNUP_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
    const conversion = readConversionCookie(document.cookie);
    if (conversion) document.cookie = `${CONVERSION_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
    let zone: string | undefined;
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { zone = undefined; }
    const allowed = pixelAllowed(zone);
    // Tells the server whether it may report this visitor's signup or trial to Meta too (same rule as the Pixel). Rewritten
    // on every page and kept one day only, so a changed time zone cannot keep an old "yes" for long (Codex 2026-12-06).
    document.cookie = `${PIXEL_OK_COOKIE}=${allowed ? 1 : 0}; Max-Age=${86400}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    if (!allowed) return;
    load(id, Boolean(signup || conversion));
    window.fbq?.("track", "PageView");
    if (signup) window.fbq?.("track", "CompleteRegistration", {}, { eventID: signup });
    // A card trial (or a direct purchase) just confirmed by Stripe: the buyer signal Meta can optimise for.
    if (conversion) {
      const data = { value: conversion.value, currency: conversion.currency };
      window.fbq?.("track", conversion.kind === "trial" ? "StartTrial" : "Subscribe", conversion.kind === "trial" ? { ...data, predicted_ltv: conversion.value } : data, { eventID: conversion.eventId });
    }
  }, [id, pathname]);
  return null;
}
