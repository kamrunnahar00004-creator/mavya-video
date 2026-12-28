import { Suspense } from "react";
import { cookies } from "next/headers";
import { isAuthCookie } from "@/lib/auth-cookie";
import { preload } from "react-dom";
import { START_HOOKS_URL } from "@/lib/library-hooks";
import { AuthModalHost } from "@/components/auth-modal";
import type { Metadata } from "next";
import { StartFlow, StartLoading } from "@/components/start-flow";

// Before the free trial (founder 2026-12-12): pick an app, a viral hook and a face. Nothing is loaded on the server (the
// page reads only its own link), so it streams at once. Signed-out visitors start here too (founder 2026-12-13) and sign
// in with the popup at Generate hook; the proxy sends accounts with a plan to the app (src/lib/supabase/session.ts).
export const metadata: Metadata = { title: "Make your first hook · Mavya", robots: { index: false } };

export default function Start({ searchParams }: { searchParams: Promise<{ resume?: string; picks?: string }> }) {
  // The hook list starts loading with the HTML; the flow's fetch picks this response up.
  preload(START_HOOKS_URL, { as: "fetch", crossOrigin: "anonymous" });
  return (
    <>
      <Suspense fallback={<StartLoading />}>
        <Flow searchParams={searchParams} />
      </Suspense>
      {/* The sign-in popup, opened by ?auth=signup (Generate hook or Use your own photo while signed out). */}
      <Suspense fallback={null}>
        <AuthModalHost />
      </Suspense>
    </>
  );
}

// Back from Stripe (?resume) or from sign-in with picks (?picks): a loading screen until the saved state is read, never
// a flash of the first step (founder 2026-12-13: step 1 showed for a moment before the ticks).
// A refresh while signed in (founder 2026-12-28: step 1 showed for a split second before the card screen) also waits:
// only a Supabase sign-in cookie decides it, so signed-out visitors still see step 1 at once with nothing extra loaded.
async function Flow({ searchParams }: { searchParams: Promise<{ resume?: string; picks?: string }> }) {
  const [sp, jar] = await Promise.all([searchParams, cookies()]);
  const signedIn = jar.getAll().some((c) => isAuthCookie(c.name));
  // Signed in: the saved picks start loading with the page, not after its code runs (founder 2026-12-28).
  if (signedIn) preload("/api/onboarding", { as: "fetch", crossOrigin: "anonymous" });
  return <StartFlow resume={sp.resume !== undefined || sp.picks !== undefined || signedIn} />;
}
