import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { CHARACTERS } from "@/lib/characters";
import { hookCode, startHookOk } from "@/lib/library-hooks";
import { pickedWith } from "@/lib/my-files";
import { advanceGeneration, reserveGeneration } from "@/lib/server/generation-jobs";
import { readProduct } from "@/lib/server/product-read";
import { createRun, getReference, getRun, getRunStored, isMediaId, libraryHas, mediaStored, ownMedia, updateRun } from "@/lib/server/store";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { Run } from "@/lib/types";

/**
 * The /start flow (founder 2026-12-12): a new account picks its app, a viral hook and a face BEFORE the free trial.
 * The picks live on the account (app_metadata.onboarding: no migration, only the server writes it) so /start can
 * resume. The checkout copies them into the Stripe Checkout Session (metadata.onboarding, encodePicks), so the video is
 * always made from the picks that were on screen when they paid, even if another tab changes them later (Codex).
 * Nothing is made and no AI runs until the trial (or a plan) starts: then startOnboardingHook makes the video and
 * reserves its hook (1 of the trial's hooks; a failed one is refunded as usual). The return page starts it and reads
 * the website; the Stripe webhook reserves it before answering Stripe (a failure makes Stripe retry), so the hook is
 * made even when the return page never loads (the per-minute recovery cron advances reserved jobs). Idempotent: the
 * video id and the hook key are fixed per account, so one video and one hook per account, whoever comes first.
 */
export type OnboardingFace = { kind: "character"; id: string } | { kind: "photo"; mediaId: string };
export type Picks = { ref: string; face: OnboardingFace; site: string; at: string; runId?: string };
export type Started = { runId: string; job: string | null; site: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** Largest photo the page may upload (it shrinks photos to 1600 px JPEG first, so this is generous). */
export const PHOTO_MAX = 8 * 1024 * 1024;
/** Photos an account without a plan may store: enough to change their mind, not free storage. */
export const PHOTO_LIMIT = 5;

/** A version 4 UUID from a hash, so the same account always gets the same video and the same hook request. */
function uuidFrom(seed: string): string {
  const h = createHash("sha256").update(seed).digest("hex").slice(0, 32).split("");
  h[12] = "4";
  h[16] = "89ab"[parseInt(h[16], 16) % 4];
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
// Salted with a server secret, so nobody can work out an account's video id and take it first (ids picked by the
// browser are allowed elsewhere; Codex 2026-12-12).
const salt = () => createHash("sha256").update(`mavya-onboarding:${process.env.SUPABASE_SERVICE_ROLE_KEY ?? "local"}`).digest("hex");
export const onboardingIds = (user: string) => ({ run: uuidFrom(`mavya-onboarding-run:${salt()}:${user}`), key: uuidFrom(`mavya-onboarding-hook:${salt()}:${user}`) });

import { cleanSite, safeSite, siteUrl } from "@/lib/site-name";
export { cleanSite, safeSite, siteUrl };

/** A library hook id (the stored row id). */
const REF_ID = /^[\w-]{1,64}$/;

function parseFace(raw: unknown): OnboardingFace | null {
  const f = raw as { kind?: unknown; id?: unknown; mediaId?: unknown } | null;
  if (f?.kind === "character" && typeof f.id === "string" && CHARACTERS.some((c) => c.id === f.id)) return { kind: "character", id: f.id };
  if (f?.kind === "photo" && typeof f.mediaId === "string" && isMediaId(f.mediaId)) return { kind: "photo", mediaId: f.mediaId };
  return null;
}

/** The saved picks, checked again on every read (app_metadata could hold anything an older build wrote). */
export function parsePicks(raw: unknown): Picks | null {
  const p = raw as Partial<Record<keyof Picks, unknown>> | null;
  if (!p || typeof p !== "object" || typeof p.ref !== "string" || !REF_ID.test(p.ref) || typeof p.at !== "string") return null;
  const face = parseFace(p.face);
  if (!face) return null;
  return {
    ref: p.ref, face, site: safeSite(p.site), at: p.at,
    ...(typeof p.runId === "string" && UUID.test(p.runId) ? { runId: p.runId } : {}),
  };
}

/** The picks for Stripe metadata: at most 500 characters a value, so a site full of escaped characters is shortened. */
export const METADATA_MAX = 500;
export function encodePicks(p: Picks): string {
  const enc = (site: string) => JSON.stringify({ r: p.ref, f: p.face.kind === "character" ? `c:${p.face.id}` : `p:${p.face.mediaId}`, s: site, a: p.at });
  // Cleaned again here: picks saved before safeSite existed never carry a token to Stripe.
  let site = safeSite(p.site);
  while (enc(site).length > METADATA_MAX) site = site.slice(0, -10);
  return enc(site);
}
export function decodePicks(raw: unknown): Picks | null {
  try {
    const j = typeof raw === "string" ? (JSON.parse(raw) as { r?: unknown; f?: unknown; s?: unknown; a?: unknown }) : null;
    if (!j || typeof j.f !== "string") return null;
    const [kind, id] = [j.f.slice(0, 2), j.f.slice(2)];
    return parsePicks({ ref: j.r, site: j.s, at: j.a, face: kind === "c:" ? { kind: "character", id } : kind === "p:" ? { kind: "photo", mediaId: id } : null });
  } catch {
    return null;
  }
}

/** The saved picks; runId once their video was made (its own key, so a save in flight can never erase it). */
export async function readPicks(user: string, db = createSupabaseAdminClient()): Promise<Picks | null> {
  const { data, error } = await db.auth.admin.getUserById(user);
  if (error || !data?.user) throw error ?? new Error("Account unavailable");
  const picks = parsePicks(data.user.app_metadata?.onboarding);
  const run = data.user.app_metadata?.onboarding_run;
  return picks ? { ...picks, ...(typeof run === "string" && UUID.test(run) ? { runId: run } : {}) } : null;
}

async function writePicks(user: string, picks: Picks, db = createSupabaseAdminClient()) {
  // GoTrue merges app_metadata keys: only `onboarding` changes, the signup source and provider stay.
  const { error } = await db.auth.admin.updateUserById(user, { app_metadata: { onboarding: picks } });
  if (error) throw error;
}

export const HOOK_GONE = "That hook is gone. Pick another one.";
/**
 * Whether a hook from /start can really be made for this account, checked on save and again right before checkout
 * (Codex 2026-12-12): offered on /start, and the video the generator reads is there and theirs to read, in its order
 * (src/lib/server/hookgen.ts hookVideo): the library's cut clip by reel code, else the hook's stored video. A storage
 * error throws (never read as "gone").
 */
export async function hookUsable(user: string, ref: string): Promise<boolean> {
  const source = REF_ID.test(ref) ? await getReference(ref, user) : null;
  if (!startHookOk(source)) return false;
  const code = hookCode(source);
  if (code && (await libraryHas("hooks", code))) return true;
  return Boolean(source.mediaId && (await mediaStored(source.mediaId, user))?.mime.startsWith("video/"));
}

/** Saves the picks from /start. A video already made from them keeps them (the trial started; the editor takes over). */
export async function savePicks(user: string, input: { ref?: unknown; face?: unknown; site?: unknown }): Promise<{ picks: Picks } | { error: string; status: number }> {
  if (typeof input.ref !== "string" || !REF_ID.test(input.ref)) return { error: "Pick a hook first.", status: 400 };
  // Any hook in the library, same as in the app (founder 2026-12-12), still there: never checkout for a hook that can
  // no longer be made.
  if (!(await hookUsable(user, input.ref))) return { error: HOOK_GONE, status: 400 };
  const face = parseFace(input.face);
  if (!face) return { error: "Pick a face first.", status: 400 };
  if (face.kind === "photo") {
    const photo = await ownMedia(face.mediaId, user);
    if (!photo || !/^image\/(jpeg|png|webp)$/.test(photo.mime)) return { error: "Your photo is missing. Upload it again.", status: 400 };
  }
  const db = createSupabaseAdminClient();
  const had = await readPicks(user, db);
  if (had?.runId) return { picks: had };
  // `at` is also the revision the checkout must carry: the time plus a random part, so two saves never share one.
  const picks: Picks = { ref: input.ref, face, site: safeSite(input.site), at: `${new Date().toISOString()}~${randomUUID().slice(0, 8)}` };
  await writePicks(user, picks, db);
  return { picks };
}

/** The website, compared without scheme, www, slash or case (yourapp.com = https://www.yourapp.com/). */
const sameSite = (a: string, b: string) => {
  // Case only matters after the host.
  const k = (u: string) => u.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/^[^/?#]+/, (h) => h.toLowerCase()).replace(/\/+$/, "");
  return k(a) === k(b);
};

/**
 * Once the account has a plan (trial or paid): the video from `picks` (the ones bound to the Checkout Session), with
 * its hook reserved. Safe from two places at once and again later: the video id and the hook request key are fixed
 * per account, so every call finds the same video and the same job (a finished or refunded one included). Returns null
 * when the video was deleted since (they open the app instead). Throws on storage errors (the webhook then retries).
 */
export async function startOnboardingHook(user: string, picks: Picks): Promise<Started | null> {
  // Once made, the stored video and key are used for good (a changed server secret can never make a second one).
  const admin = createSupabaseAdminClient();
  const me = await admin.auth.admin.getUserById(user);
  if (me.error) throw me.error;
  const kept = me.data?.user?.app_metadata?.onboarding_ids as { run?: unknown; key?: unknown } | undefined;
  const valid = (k: typeof kept) => k && typeof k.run === "string" && UUID.test(k.run) && typeof k.key === "string" && UUID.test(k.key) ? { run: k.run, key: k.key } : null;
  let ids = valid(kept);
  if (!ids) {
    // Stored BEFORE anything is made, then read back, so every later call uses this pair; no store, no hook.
    const put = await admin.auth.admin.updateUserById(user, { app_metadata: { onboarding_ids: onboardingIds(user) } });
    if (put.error) throw put.error;
    const back = await admin.auth.admin.getUserById(user);
    ids = valid(back.data?.user?.app_metadata?.onboarding_ids);
    if (back.error || !ids) throw back.error ?? new Error("Onboarding ids unavailable");
  }
  const stored = await getRunStored(ids.run, user);
  if (stored?.deletedAt) return null;
  let run: Run | null = stored;
  if (!run) {
    const source = await getReference(picks.ref, user);
    // Removed from the library after checkout: nothing to make; they still get the app (logged for support).
    if (!source) { console.error("onboarding_terminal", { user, reason: "hook gone" }); return null; }
    run = await createRun(user, ids.run, source);
  }
  if (!run.hook.face) {
    const hook = { ...run.hook, face: picks.face, ...(picks.face.kind === "photo" ? { faceMode: "upload" as const } : {}) };
    run = await updateRun(ids.run, { hook, picked: pickedWith(run.picked, { sourceRefId: run.sourceRefId ?? undefined, hook }, new Date().toISOString()) ?? run.picked }, user);
    if (!run) return null;
  }
  const reserved = await reserveGeneration(user, ids.run, ids.key);
  // No plan seen yet (the webhook before the plan is recorded, say) or too many failed tries: the video is there with
  // its picks and a Make button; a later call reserves it.
  if (!reserved.job) { console.error("onboarding_not_reserved", { user, reason: reserved.error ?? "none" }); return { runId: ids.run, job: null, site: null }; }
  // Its own key: /start then knows the video was made (merged by GoTrue, never overwritten by a save of picks).
  const { error } = await admin.auth.admin.updateUserById(user, { app_metadata: { onboarding_run: ids.run } });
  if (error) console.error("onboarding mark", error.status ?? "error");
  // The website: unless this video already has a brief of that same site (a replay, or one carried from an older video).
  const site = siteUrl(picks.site);
  return { runId: ids.run, job: reserved.job.id, site: site && !(run.product?.url && sameSite(run.product.url, site)) ? site : null };
}

/**
 * After the return page's reply: start the hook (the editor and the cron also carry it on) and read the website, side
 * by side. Only the return page calls this, so the website is read once (the webhook leaves the job to the cron).
 */
export async function continueOnboarding(user: string, started: Started): Promise<void> {
  const work: Promise<unknown>[] = [];
  if (started.job) work.push(advanceGeneration(user, started.job));
  if (started.site) {
    const site = started.site;
    work.push(getRun(started.runId, user).then((run) => (run && !(run.product?.url && sameSite(run.product.url, site)) ? readProduct(user, run, site) : null)));
  }
  for (const r of await Promise.allSettled(work)) if (r.status === "rejected") console.error("onboarding start", r.reason);
}
