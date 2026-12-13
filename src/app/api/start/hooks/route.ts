import { connection } from "next/server";
import { listPage } from "@/lib/server/list-pages";
import { cloud, libraryLink } from "@/lib/server/store";
import { hookCode, hookVideoUrl, startHooks, type StartHook } from "@/lib/library-hooks";
import type { Reference } from "@/lib/types";

/**
 * The hooks /start offers, for everyone, signed in or not (founder 2026-12-13: sign-in moved to the Generate hook tap,
 * so visitors pick a hook and a face first). Only what a hook tile needs: id, views, picture, video. Same list and order
 * as before (startHooks over the curated catalog). The pictures and videos are short-lived storage links signed here,
 * so no signed-in media route is needed. Cached at the edge for 5 minutes: a burst of ad visitors costs one database read.
 */
export async function GET(request: Request) {
  await connection();
  try {
    const catalog = new Request(new URL("/api/references?view=catalog&scope=curated&all=1", request.url));
    // Curated only: the account id is never read on this path (listPage's curatedOnly filter).
    const { items } = await listPage("references", "public", catalog);
    // Signed side by side (local work, no network): a cold edge miss stays quick.
    const hooks = (await Promise.all(startHooks(items as Reference[]).map(async (r): Promise<StartHook | null> => {
      // A picture anyone can load: the signed cover, or an outside thumbnail. Signed-in-only pictures are left out.
      const cover = r.coverUrl ?? (r.thumbUrl && /^https:\/\//.test(r.thumbUrl) ? r.thumbUrl : undefined);
      if (!cover && cloud()) return null;
      // Only the library's own cut hook clips. A hook made from an uploaded video is left out: that file belongs to
      // an account, and its media route checks the owner (Codex P1, 2026-12-13; none in the library today).
      const code = hookCode(r);
      if (r.mediaId || !code) return null;
      const clip = cloud() ? await libraryLink("hooks", code) : hookVideoUrl(r);
      return { id: r.id, views: r.views ?? null, sourceUrl: r.sourceUrl, coverUrl: cover ?? r.thumbUrl, clip };
    }))).filter((h): h is StartHook => h !== null);
    // Phones keep it a minute (a remount or Back reuses it), the edge 5 minutes; signed links last 30 minutes or more.
    return Response.json(hooks, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch (error) {
    console.error("start hooks", error);
    return Response.json({ error: "Couldn't load the hooks. Try again." }, { status: 503 });
  }
}
