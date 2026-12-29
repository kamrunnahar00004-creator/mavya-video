"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/pending-link";

/** True when this browser holds a Mavya sign-in (Supabase's auth cookie, readable by the page). */
export function hasSession(cookie: string): boolean {
  return /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=[^;]/.test(cookie);
}

/**
 * The marketing header's right side. Signed out: Log in and Sign up. Signed in: Open app (founder 2026-12-06: a new
 * account landed on /pricing after Google, still saw Sign up, pressed it 3 times and left). Read after load, so the
 * landing page stays static; signed-out visitors never see a change. On /pricing a signed-in person sees nothing here:
 * the plan buttons are the next step, and the app sends anyone without a plan back to /pricing (Codex 2026-12-06).
 */
export function HeaderAuth({ pricing = false }: { pricing?: boolean }) {
  const [signedIn, setSignedIn] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (!hasSession(document.cookie)) return;
    queueMicrotask(() => setSignedIn(true));
    // Signed in only: the app is loaded in the background, so Open app opens at once (founder 2026-12-07). Signed-out
    // visitors load nothing extra.
    if (!pricing) router.prefetch("/studio");
  }, [router, pricing]);
  if (signedIn && pricing) return <div className="ml-auto" />;
  if (signedIn) {
    return (
      <div className="ml-auto flex items-center gap-3">
        <Link prefetch={false} href="/studio" className="btn-primary px-4 py-2 text-[14px]">
          Open app
        </Link>
      </div>
    );
  }
  return (
    <div className="ml-auto flex items-center gap-3">
      <Link href="?auth=login" scroll={false} className="-my-3 whitespace-nowrap py-3 text-[14px] font-semibold text-muted hover:text-text">
        Log in
      </Link>
      <Link href="?auth=signup" scroll={false} className="btn-primary whitespace-nowrap px-4 py-2 text-[14px] max-[360px]:px-3">
        Sign up
      </Link>
    </div>
  );
}
