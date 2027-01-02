import { readResponse } from "@/lib/server/read-timing";
import { deleteRun, getRun, getReference, updateRun, updateRunChecked } from "@/lib/server/store";
import type { Run } from "@/lib/types";
import { validRunPatch } from "@/lib/server/run-validation";
import { currentUser, signInFirst } from "@/lib/server/who";
import { renderLimitError } from "@/lib/render-limits";
import { FREED_HOOK_TEXT, containTexts, hookIn, timeline, videoLength } from "@/lib/edit";
import { runTexts } from "@/lib/client";
import { STALE_MESSAGE, byGeneration, staleEdit, touchesEdit } from "@/lib/edit-version";
import { pickedWith } from "@/lib/my-files";

export async function GET(request: Request, ctx: RouteContext<"/api/runs/[id]">) {
  return readResponse(() => readGET(request, ctx));
}

async function readGET(request: Request, ctx: RouteContext<"/api/runs/[id]">) {
  const { id } = await ctx.params;
  const who = await currentUser();
  if (!who) return signInFirst();
  const run = await getRun(id, who);
  if (new URL(request.url).searchParams.get("view") === "editor") {
    if (!run) return Response.json({ error: "Not found" }, { status: 404 });
    const source = run.sourceRefId ? await getReference(run.sourceRefId, who) : null;
    if (run.sourceRefId && !source) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json({ run, source }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return run ? Response.json(run) : Response.json({ error: "Not found" }, { status: 404 });
}

/** Local prototype: the browser sends whole run sections (title, hook, demo, project). */
export async function PATCH(request: Request, ctx: RouteContext<"/api/runs/[id]">) {
  const { id } = await ctx.params;
  const who = await currentUser();
  if (!who) return signInFirst();
  const body = (await request.json().catch(() => null)) as Partial<Run> | null;
  if (body) {
    const candidates = [body.hook, ...(Array.isArray(body.demo?.clips) ? body.demo.clips : [])].filter(Boolean);
    const bounds = renderLimitError(candidates as Parameters<typeof renderLimitError>[0], body.texts?.length, body.sounds?.length);
    if (bounds) return Response.json({ error: bounds }, { status: 400 });
  }
  if (!validRunPatch(body)) return Response.json({ error: "Invalid run sections" }, { status: 400 });
  let current: Run | null | undefined;
  if (body?.hook || body?.demo) {
    current = await getRun(id, who);
    if (!current) return Response.json({ error: "Not found" }, { status: 404 });
    // The browser sends the whole hook section. A save without the generated clip was made before the clip landed (the
    // script's hook line can arrive seconds after a reused clip): the clip and its timing stay, only the words are
    // taken. Replace is the one action that takes the clip out on purpose: it moves the clip into the hook's history
    // first, so a save whose history holds the current clip is kept (Codex 2026-12-03: Replace came back on reload).
    const gone = current.hook.generated;
    const replaced = Boolean(gone && body?.hook?.versions?.some((v) => v.src === gone.src && v.at === gone.at));
    if (body?.hook && !body.hook.generated && current.hook.generated && !replaced) {
      const words = body.hook.text;
      body.hook = { ...current.hook, text: words };
      if (Array.isArray(body.texts) && current.texts) body.texts = current.texts.map((t) => (t.id === "hook" ? { ...t, text: words } : t));
    }
    const merged = { ...current, ...body };
    const segments = timeline(merged, null);
    const bounds = renderLimitError(segments, merged.texts?.length, merged.sounds?.length, videoLength(segments.filter(s => s.src)));
    if (bounds) return Response.json({ error: bounds }, { status: 400 });
  }
  if (!body) return Response.json({ error: "Bad request" }, { status: 400 });
  // Every save needs a live video: a deleted one (hidden, kept for My files) takes no edits, not even a new title.
  current ??= await getRun(id, who);
  if (!current) return Response.json({ error: "Not found" }, { status: 404 });
  // A save made from an older copy of the video (another tab or window) never overwrites newer edits (edit-version.ts).
  const editing = touchesEdit(body);
  if (editing) {
    current ??= await getRun(id, who);
    if (!current) return Response.json({ error: "Not found" }, { status: 404 });
    if (staleEdit(current.editVersion, (body as { base?: unknown }).base, current.editSave, (body as { mine?: unknown }).mine)) return Response.json({ error: STALE_MESSAGE, stale: true, byGeneration: byGeneration(current, (body as { base?: unknown }).base) }, { status: 409 });
  }
  const patch: Partial<Omit<Run, "id" | "createdAt">> = {};
  if (typeof body.title === "string") patch.title = body.title.trim().slice(0, 140) || "Untitled run";
  if (body.sourceRefId === null || typeof body.sourceRefId === "string") patch.sourceRefId = body.sourceRefId;
  if (body.hook && typeof body.hook === "object") patch.hook = body.hook;
  if (body.demo && typeof body.demo === "object") patch.demo = body.demo;
  if (Array.isArray(body.texts)) patch.texts = body.texts;
  // Every saved text stays inside the clip it starts in (containTexts), also when only the clips changed.
  if (patch.texts || patch.hook || patch.demo) {
    current ??= await getRun(id, who);
    if (current) {
      const merged = { ...current, ...patch } as Run;
      const texts = runTexts(merged);
      // No hook in the video: no text is the hook's (founder 2026-12-03; an older open tab could still send one, Codex
      // 2026-12-03). One left on the timeline (moved onto a demo clip before the hook was deleted) stays, as a plain text.
      const own = hookIn(merged) || !texts.some((t) => t.id === "hook") ? texts : texts.map((t) => (t.id === "hook" ? { ...t, id: FREED_HOOK_TEXT } : t));
      const contained = containTexts(own, timeline(merged, null));
      if (contained !== texts) patch.texts = contained;
    }
  }
  if (body.project === null || (body.project && typeof body.project === "object")) patch.project = body.project;
  // Screenshots of the seller's own product (uploaded images); the script reads them through the owner's media access.
  if (Array.isArray(body.productScreens)) patch.productScreens = body.productScreens;
  if (typeof body.productNotes === "string") patch.productNotes = body.productNotes.slice(0, 2000);
  if (body.productKind === "app" || body.productKind === "web" || body.productKind === "other" || body.productKind === "skip") patch.productKind = body.productKind;
  if (Array.isArray(body.sounds)) {
    const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
    patch.sounds = body.sounds
      .slice(0, 20)
      // Sounds only play from our own files: an upload, a saved song, or a library video on disk.
      .filter((s) => s && typeof s.src === "string" && /^\/api\/(media|sounds)\/[A-Za-z0-9._-]+$/.test(s.src) && ["hook", "song", "upload"].includes(s.kind))
      .map((s) => ({
        id: String(s.id ?? "").slice(0, 40) || Math.random().toString(36).slice(2, 10),
        kind: s.kind,
        src: s.src,
        name: String(s.name ?? "").slice(0, 120),
        ...(typeof s.refId === "string" ? { refId: s.refId } : {}),
        at: num(s.at, 0, 3600, 0),
        ...(typeof s.end === "number" ? { end: num(s.end, 0, 3600, 0) } : {}),
        ...(typeof s.row === "number" ? { row: Math.round(num(s.row, 0, 20, 0)) } : {}),
        start: num(s.start, 0, 3600, 0),
        volume: num(s.volume, 0, 100, 100),
        ...(typeof s.length === "number" ? { length: num(s.length, 0, 3600, 0) } : {}),
      }));
  }
  if (body.sound === null) patch.sound = null;
  else if (body.sound && typeof body.sound === "object") {
    const s = body.sound;
    // Sounds only play from our own files: an upload, or a library video on disk.
    if (typeof s.src === "string" && /^\/api\/(media|sounds)\/[A-Za-z0-9._-]+$/.test(s.src) && ["hook", "song", "upload"].includes(s.kind)) {
      const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
      patch.sound = {
        kind: s.kind,
        src: s.src,
        name: String(s.name ?? "").slice(0, 120),
        ...(typeof s.refId === "string" ? { refId: s.refId } : {}),
        start: num(s.start, 0, 3600, 0),
        ...(typeof s.at === "number" ? { at: num(s.at, 0, 3600, 0) } : {}),
        ...(typeof s.end === "number" ? { end: num(s.end, 0, 3600, 0) } : {}),
        volume: num(s.volume, 0, 100, 100),
        ...(typeof s.length === "number" ? { length: num(s.length, 0, 3600, 0) } : {}),
      };
    }
  }
  // My files lists every hook, character and sound ever picked, also after it is replaced (founder 2026-11-09).
  // The video's current picks go in first (Codex 2026-11-09: a video from before this history lost them on replace).
  if (current && (patch.sourceRefId !== undefined || patch.hook || patch.sounds || patch.sound !== undefined)) {
    const seeded = pickedWith(current.picked, current, current.updatedAt);
    const picked = pickedWith(seeded ?? current.picked, patch, new Date().toISOString()) ?? seeded;
    if (picked) patch.picked = picked;
  }
  // The check above answers fast; this one is the guarantee: compared again under the row lock as the save is written,
  // so two copies saving at the same moment cannot both pass (Codex 2026-11-08).
  const run = editing ? await updateRunChecked(id, patch, who, (body as { base?: unknown }).base, (body as { save?: unknown }).save, (body as { mine?: unknown }).mine) : await updateRun(id, patch, who);
  if (run && "stale" in run) return Response.json({ error: STALE_MESSAGE, stale: true, byGeneration: run.byGeneration }, { status: 409 });
  return run ? Response.json(run) : Response.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/runs/[id]">) {
  const { id } = await ctx.params;
  const who = await currentUser();
  if (!who) return signInFirst();
  try { await deleteRun(id, who); }
  catch { return Response.json({ error: "Couldn't delete the video. Try again." }, { status: 503 }); }
  return new Response(null, { status: 204 });
}
