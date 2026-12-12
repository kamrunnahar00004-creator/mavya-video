import { after } from "next/server";
import { PHOTO_LIMIT, PHOTO_MAX } from "@/lib/server/onboarding";
import { cloud, isMediaId } from "@/lib/server/store";
import { expireUploads, finishUpload, startUpload } from "@/lib/server/uploads";
import { currentUser, signInFirst } from "@/lib/server/who";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { BillingBusy, withBillingLock } from "@/lib/server/billing-state";

/**
 * "Use your own photo" on /start, before any plan: the one upload an account without a plan may make. JPEG only (the
 * page shrinks the photo to 1600 px JPEG first), at most PHOTO_MAX, at most PHOTO_LIMIT stored per account, so it is
 * never free storage. Same two steps as /api/uploads: a signed link to upload to, then a check that it arrived.
 */
const MIME = "image/jpeg";
export async function POST(request: Request) {
  const who = await currentUser();
  if (!who) return signInFirst();
  if (!cloud()) return Response.json({ error: "Uploads are unavailable." }, { status: 501 });
  const b = (await request.json().catch(() => null)) as { step?: unknown; size?: unknown; mediaId?: unknown } | null;
  after(async () => { try { await expireUploads(); } catch (error) { console.error("upload cleanup", error); } });
  try {
    if (b?.step === "start") {
      if (typeof b.size !== "number" || !Number.isSafeInteger(b.size) || b.size <= 0 || b.size > PHOTO_MAX) return Response.json({ error: "That photo is too big. Try another one." }, { status: 413 });
      // Stored photos plus uploads still open (started, not finished), counted and reserved under the account's billing
      // lease, so parallel starts cannot each see room (Codex 2026-12-12).
      const db = createSupabaseAdminClient();
      const started = await withBillingLock(who, async () => {
        const [stored, open] = await Promise.all([
          db.from("media").select("id", { count: "exact", head: true }).eq("user_id", who),
          db.from("upload_reservations").select("media_id", { count: "exact", head: true }).eq("user_id", who).neq("state", "done"),
        ]);
        if (stored.error || open.error) throw stored.error ?? open.error;
        if ((stored.count ?? 0) + (open.count ?? 0) >= PHOTO_LIMIT) return null;
        return startUpload(who, MIME, b.size as number);
      });
      if (!started) return Response.json({ error: "You've added enough photos. Pick one of the faces." }, { status: 429 });
      return Response.json(started);
    }
    // Finished under the same lease, so a count never sees a photo halfway between open and stored (Codex 2026-12-12).
    if (b?.step === "finish" && typeof b.mediaId === "string" && isMediaId(b.mediaId)) { const id = b.mediaId; return Response.json(await withBillingLock(who, () => finishUpload(who, id, MIME, null))); }
    return Response.json({ error: "Bad upload." }, { status: 400 });
  } catch (error) {
    if (error instanceof BillingBusy) return Response.json({ error: "One moment. Try again." }, { status: 409 });
    console.error("onboarding photo", error);
    return Response.json({ error: "That photo didn't upload. Try again." }, { status: 409 });
  }
}
