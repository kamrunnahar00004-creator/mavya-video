import { Suspense } from "react";
import { preload } from "react-dom";
import { START_HOOKS_URL } from "@/lib/library-hooks";
import { AuthModalHost } from "@/components/auth-modal";
import type { Metadata } from "next";
import { StartFlow, StartLoading } from "@/components/start-flow";

// Before the free trial (founder 2026-12-12): pick an app, a viral hook and a face. Nothing is loaded on the server (the
// page reads only its own link), so it streams at once. Signed-out visitors start here too (founder 2026-12-13) and sign
// in with the popup at Generate hook; the proxy sends accounts with a plan to the app (src/lib/supabase/session.ts).
export const metadata: Metadata = { title: "Make your first hook · Mavya", robots: { index: false } };

export default function Start() {
  // The hook list starts loading with the HTML; the flow's fetch picks this response up.
  // Low priority: step 1 needs only the page's own code; the list is first used two steps later (speed, 2026-12-29).
  preload(START_HOOKS_URL, { as: "fetch", crossOrigin: "anonymous", fetchPriority: "low" });
  return (
    <>
      {/* Speed (founder 2026-12-29: the landing button "doesn't work on the first tap", "has to be super fast"): the page
          is fully static, step 1 is in the HTML, so a tap from the landing opens it at once and a phone sees the first
          question with the HTML (it waited 1.5 to 3 s for the server before). One flow, no swap. Signed in, or back from
          Stripe / sign-in (?resume, ?picks, a Supabase sign-in cookie): the inline check below shows the spinner before the
          first paint (founder 2026-12-13 and 12-28: step 1 must never flash for them); after a tap from the landing the
          flow itself decides before it paints (startWaits in start-flow.tsx). */}
      <script dangerouslySetInnerHTML={{ __html: WAIT }} />
      <div className="[html.start-wait_&]:hidden"><StartFlow /></div>
      <div aria-hidden className="hidden [html.start-wait_&]:block"><StartLoading /></div>
      {/* The sign-in popup, opened by ?auth=signup (Generate hook or Use your own photo while signed out). */}
      <Suspense fallback={null}>
        <AuthModalHost />
      </Suspense>
    </>
  );
}

// Same rule as startWaits() in start-flow.tsx, for the moment before the page's code runs. It also starts loading the saved
// picks with the page, not after its code runs (founder 2026-12-28).
const WAIT = `if(/[?&](resume|picks)(=|&|$)/.test(location.search)||document.cookie.split("; ").some(function(c){return /^sb-[a-z0-9]+-auth-token(\\.\\d+)?=/.test(c)})){document.documentElement.classList.add("start-wait");var l=document.createElement("link");l.rel="preload";l.as="fetch";l.crossOrigin="anonymous";l.href="/api/onboarding";document.head.appendChild(l)}`;
