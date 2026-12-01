import { getRun } from "@/lib/server/store";
import { currentUser, signInFirst } from "@/lib/server/who";
import { getSessionUser } from "@/lib/supabase/server";
import { maskEmail, sendHandoff } from "@/lib/server/handoff-email";

/**
 * "Finish this video on your computer" (founder 2026-12-01): on a phone, once the hook is ready, the link to this video
 * goes to the account's own email (never an address from the request). At most one per video per day.
 * Answers { sent, to } with the address masked, for "Link sent to f•••@gmail.com".
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/runs/[id]/handoff">) {
  const { id } = await ctx.params;
  const who = await currentUser();
  if (!who) return signInFirst();
  const run = await getRun(id, who);
  if (!run) return Response.json({ error: "Not found" }, { status: 404 });
  // Only once a hook is ready: the email says so (Codex 2026-12-01).
  if (!run.hook.generated) return Response.json({ sent: false, to: null });
  const user = await getSessionUser();
  if (!user || user.id !== who) return Response.json({ sent: false, to: null });
  const sent = await sendHandoff(user, { id: run.id, title: run.title });
  return Response.json({ sent, to: sent ? maskEmail(user.email) : null });
}
