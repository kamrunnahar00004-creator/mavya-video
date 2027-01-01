import { connection } from "next/server";
import { recentApps } from "@/lib/server/store";
import { currentUser, signInFirst } from "@/lib/server/who";

/** The seller's apps from past reels, newest first, each once (phone step 1: "Which app is this reel for?"). No AI. */
export async function GET() {
  await connection();
  const who = await currentUser();
  if (!who) return signInFirst();
  const apps = await recentApps(who).catch((e) => { console.error("recent apps", e); return []; });
  return Response.json({ apps }, { headers: { "cache-control": "private, no-store" } });
}
