import { Suspense } from "react";
import { preload } from "react-dom";
import { URL_CATALOG } from "@/lib/library-cache";
import type { Metadata } from "next";
import { StartFlow, StartLoading } from "@/components/start-flow";

// After sign-up, before the free trial (founder 2026-12-12): pick an app, a viral hook and a face. Nothing is loaded on the
// server (the page reads only its own link), so it streams at once; the proxy sends signed-out visitors to sign up and
// accounts with a plan to the app (src/lib/supabase/session.ts).
export const metadata: Metadata = { title: "Make your first hook · Mavya", robots: { index: false } };

export default function Start({ searchParams }: { searchParams: Promise<{ resume?: string }> }) {
  // The hook library starts loading with the HTML, as on the app's library page; loadLibrary() picks this response up.
  preload(URL_CATALOG, { as: "fetch", crossOrigin: "anonymous" });
  return (
    <Suspense fallback={<StartLoading />}>
      <Flow searchParams={searchParams} />
    </Suspense>
  );
}

async function Flow({ searchParams }: { searchParams: Promise<{ resume?: string }> }) {
  return <StartFlow resume={(await searchParams).resume !== undefined} />;
}
