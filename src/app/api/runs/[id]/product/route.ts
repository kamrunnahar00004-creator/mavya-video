import { updateRun, getRun } from "@/lib/server/store";
import { readProduct } from "@/lib/server/product-read";
import { appKey } from "@/lib/apps";
import { currentUser, signInFirst } from "@/lib/server/who";

/** Step 1 "Your product" (src/lib/server/product-read.ts). DELETE clears it. */
export const maxDuration = 180;

export async function POST(request: Request, ctx: RouteContext<"/api/runs/[id]/product">) {
  const { id } = await ctx.params;
  const who = await currentUser();
  if (!who) return signInFirst();
  const run = await getRun(id, who);
  if (!run) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { url?: unknown; fromRun?: unknown } | null;
  // Phone step 1 "Which app is this reel for?": the app already read for another of the seller's reels is copied
  // (link, brief, words, photos). No AI, no allowance used. The script is written again for it later.
  if (typeof body?.fromRun === "string") {
    const from = body.fromRun === run.id ? run : await getRun(body.fromRun, who);
    if (!from?.product?.brief) return Response.json({ error: "That app is gone. Type it again." }, { status: 404 });
    // The app the seller tapped, not whatever that reel holds now (it may have switched apps since the list loaded; Codex).
    if (typeof body.url === "string" && appKey(from.product.url) !== appKey(body.url)) return Response.json({ error: "That app changed. Pick it again.", changed: true }, { status: 409 });
    const same = from.id === run.id;
    const updated = await updateRun(id, {
      product: { ...from.product, at: new Date().toISOString() },
      productNotes: from.productNotes ?? "",
      productScreens: from.productScreens ?? [],
      ...(same ? {} : { script: null }),
    }, who);
    return updated ? Response.json(updated) : Response.json({ error: "Not found" }, { status: 404 });
  }
  return readProduct(who, run, body?.url);
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/runs/[id]/product">) {
  const { id } = await ctx.params;
  const who = await currentUser();
  if (!who) return signInFirst();
  // A deleted video (hidden, kept for My files) takes no changes.
  if (!(await getRun(id, who))) return Response.json({ error: "Not found" }, { status: 404 });
  // A new app (phone step 1): its words and photos go with it, so nothing of the old app is mixed in (Codex).
  const updated = await updateRun(id, { product: null, script: null, productNotes: "", productScreens: [] }, who);
  return updated ? Response.json(updated) : Response.json({ error: "Not found" }, { status: 404 });
}
