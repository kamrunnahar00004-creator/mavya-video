import { updateRun, getRun } from "@/lib/server/store";
import { readProduct } from "@/lib/server/product-read";
import { currentUser, signInFirst } from "@/lib/server/who";

/** Step 1 "Your product" (src/lib/server/product-read.ts). DELETE clears it. */
export const maxDuration = 180;

export async function POST(request: Request, ctx: RouteContext<"/api/runs/[id]/product">) {
  const { id } = await ctx.params;
  const who = await currentUser();
  if (!who) return signInFirst();
  const run = await getRun(id, who);
  if (!run) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  return readProduct(who, run, body?.url);
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/runs/[id]/product">) {
  const { id } = await ctx.params;
  const who = await currentUser();
  if (!who) return signInFirst();
  // A deleted video (hidden, kept for My files) takes no changes.
  if (!(await getRun(id, who))) return Response.json({ error: "Not found" }, { status: 404 });
  const updated = await updateRun(id, { product: null, script: null }, who);
  return updated ? Response.json(updated) : Response.json({ error: "Not found" }, { status: 404 });
}
