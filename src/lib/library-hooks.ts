import type { Reference } from "@/lib/types";

/** Shown in the hook library: curated, with a video or a link, finished (curators also see pending), not dropped in review. */
export function inLibrary(r: Reference, curator = false): boolean {
  return (r.owner ?? "curated") === "curated" && Boolean(r.mediaId || r.sourceUrl) && (!r.pending || curator) && r.review?.verdict !== "drop";
}

/** Hooks the founder took off /start (2026-12-12), by their Instagram code. */
export const START_DROPPED = ["DZ8__oTNbiZ", "DeDepLxNWBO", "Dal4KNut1oI"] as const;

/** A library hook's code (the reel's id in its link): its cut hook clip is stored under it (src/lib/server/hookgen.ts). */
export function hookCode(r: Reference): string | null {
  const code = r.sourceUrl ? r.sourceUrl.replace(/\/+$/, "").split("/").pop() ?? "" : "";
  return /^[A-Za-z0-9_-]{5,40}$/.test(code) ? code : null;
}

/** The video /start plays for a hook: an uploaded hook's file, else the library's cut hook clip. */
export const hookVideoUrl = (r: Reference) => (r.mediaId ? `/api/media/${r.mediaId}` : `/api/examples/${hookCode(r)}?part=hook`);

/** One hook /start can offer: in the library like any other, with a video a hook can be made from. */
export function startHookOk(r: Reference | null | undefined): r is Reference {
  return Boolean(r && inLibrary(r) && (r.mediaId || hookCode(r)) && !START_DROPPED.some((c) => r.sourceUrl?.includes(c)));
}

/** /start (founder 2026-12-12): the whole hook library, same as in the app, most viewed first. */
export function startHooks(refs: readonly Reference[]): Reference[] {
  return refs.filter(startHookOk).sort((a, b) => (b.views ?? 0) - (a.views ?? 0) || a.id.localeCompare(b.id));
}

/** One hook tile on /start (GET /api/start/hooks): its picture and video are links anyone can load. */
export type StartHook = Pick<Reference, "id" | "views" | "sourceUrl" | "coverUrl"> & { clip: string };
export const START_HOOKS_URL = "/api/start/hooks";
