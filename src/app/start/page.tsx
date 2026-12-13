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

export default function Start({ searchParams }: { searchParams: Promise<{ resume?: string }> }) {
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

async function Flow({ searchParams }: { searchParams: Promise<{ resume?: string }> }) {
  return <StartFlow resume={(await searchParams).resume !== undefined} />;
}
