"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SOURCE_COOKIE, SOURCE_DAYS, hasSessionCookie, sourceFromSearch, writeSource } from "@/lib/first-touch";

const LATE_KEY = "mavya-src-late";

/**
 * Keeps the ad's codes from the first tagged visit (src/lib/first-touch.ts) so the account remembers where it came
 * from. Never overwrites an earlier one; does nothing on a visit without codes.
 * Signed in already on a tagged page: asks the server to save them late (/api/signup-source), once per tab. The server
 * only does it for an account made in the last 30 minutes without a source (Facebook's in-app browser, founder 2026-12-12).
 */
export function FirstTouch() {
  const pathname = usePathname();
  const query = useSearchParams().toString(); // codes added without a page change count too (Codex)
  useEffect(() => {
    try {
      const s = sourceFromSearch(window.location.search, new Date());
      if (!s) return;
      // The cookie was already here: sign-up saved from it (with the fbclid), so no late save that could race it.
      if (document.cookie.split("; ").some((c) => c.startsWith(`${SOURCE_COOKIE}=`))) return;
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${SOURCE_COOKIE}=${writeSource(s)}; Max-Age=${SOURCE_DAYS * 86400}; Path=/; SameSite=Lax${secure}`;
      if (!hasSessionCookie(document.cookie) || sessionStorage.getItem(LATE_KEY)) return;
      sessionStorage.setItem(LATE_KEY, "1");
      void fetch("/api/signup-source", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ search: window.location.search }), keepalive: true,
      }).catch(() => undefined);
    } catch {}
  }, [pathname, query]);
  return null;
}
