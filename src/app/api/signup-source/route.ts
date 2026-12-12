import { after } from "next/server";
import { getSessionUser } from "@/lib/supabase/server";
import { lateSaveOk, sourceFromSearch } from "@/lib/first-touch";
import { saveSource } from "@/lib/server/signup-source";

/**
 * Late signup source (founder 2026-12-12, src/lib/first-touch.ts): a page with the ad's codes, opened by an account made
 * in the last 30 minutes that has no source yet, saves them. Facebook's in-app browser lost the codes before sign-up and
 * added them back after it. Only the caller's own account; set once, never overwritten (saveSource checks again).
 */
export async function POST(request: Request) {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  try {
    const user = await getSessionUser();
    if (!user || user.app_metadata?.signup_source || !lateSaveOk(user.created_at, Date.now())) return done;
    const body = (await request.json().catch(() => null)) as { search?: unknown } | null;
    const search = typeof body?.search === "string" ? body.search.slice(0, 4000) : "";
    const source = sourceFromSearch(search, new Date());
    if (source) after(() => saveSource(user.id, source));
  } catch {
    console.error("signup source late", "error");
  }
  return done;
}
