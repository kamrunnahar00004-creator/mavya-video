import { containTexts, hookIn, retimeTexts, timeline } from "@/lib/edit";
import { hookTextItem, runTexts } from "@/lib/client";
import { speedOf } from "@/lib/adjust";
import type { Run, TextLayer } from "@/lib/types";

type Generated = NonNullable<Run["hook"]["generated"]>;
/**
 * Attach to the current run, preserving later edits. Changed inputs keep the result in history only.
 * The hook text becomes `suggested` (the line written for this product) unless the seller typed their own:
 * `placeholders` are the texts that were never theirs (the stolen video's caption, its title).
 */
export function generationPatch(run: Run, input: Run, generated: Generated, suggested: string, placeholders: string[] = []): Pick<Run, "hook" | "texts"> {
  const hook = run.hook;
  const versions = [...(hook.versions ?? [])];
  // The demo script is written while the hook generates (same click), so it is not part of what the clip was made from.
  const context = (r: Run) => [r.sourceRefId, r.hook.mode, r.hook.source, r.hook.face, r.hook.describe];
  const same = JSON.stringify(context(run)) === JSON.stringify(context(input));
  if (!same) return { hook: { ...hook, versions: [...versions.filter((g) => g.src !== generated.src), generated].slice(-50) }, texts: runTexts(run) };
  if (hook.generated?.src === generated.src) return { hook, texts: runTexts(run) };
  const speed = speedOf(hook.adjust);
  const newLen = Math.round(generated.seconds / speed * 1000) / 1000;
  // No hook in the video (none made yet, or deleted in the editor): the new one goes in front and every text moves later
  // by its length (founder 2026-12-03: the hook is a clip like any other). The completion (mavya_complete_generation)
  // writes only hook and texts, so texts move by the whole hook length here; a gap a magnet-off delete left stays in
  // front of the demo.
  const out = !hookIn(run);
  const old = out ? undefined : timeline(run, null).find((s) => s.id === "hook");
  const texts = out || !old
    ? runTexts(run).map((t) => ({ ...t, start: Math.round((t.start + newLen) * 1000) / 1000, end: Math.round((t.end + newLen) * 1000) / 1000 }))
    : retimeTexts(runTexts(run), 0, { start: 0, end: old.len * speed, speed }, { start: 0, end: generated.seconds, speed });
  const base = out ? undefined : texts.find((t) => t.id === "hook");
  const pick = (own: string | undefined) => (suggested && (!own || own === "How is this tool even legal?" || placeholders.includes(own)) ? suggested : own || suggested);
  // A hook text not on the timeline yet keeps the words and look saved on the hook.
  const item: TextLayer = base ? { ...base, text: pick(base.text) } : hookTextItem(hook, pick(hook.text), newLen);
  if (hook.generated) versions.push(hook.generated);
  // A new hook video may have another shape: its place starts again at Full (Codex 2026-11-29).
  // The reel's moment survives the new trim (refStart/refEnd), so making it again cuts the same moment (2026-12-07).
  const nextHook = { ...hook, generated, versions: versions.slice(-50), start: 0, end: generated.seconds, refStart: hook.refStart ?? (hook.generated ? undefined : hook.start), refEnd: hook.refEnd ?? (hook.generated ? undefined : hook.end), parts: undefined, text: item.text, removed: undefined, place: undefined };
  // Each text inside its own clip on the new timeline (containTexts).
  const all = [item, ...texts.filter((t) => t.id !== "hook")];
  return { hook: nextHook, texts: containTexts(all, timeline({ ...run, hook: nextHook, texts: all }, null)) };
}

/** A completion snapshot must not erase edits still waiting for their debounce save. */
export function reconcileGeneration(run: Run, updated: Run, dirty: { texts: boolean; adjust: boolean }): Run {
  const result = reconcile(run, updated, dirty);
  const texts = runTexts(result);
  const contained = containTexts(texts, timeline(result, null));
  return contained === texts ? result : { ...result, texts: contained };
}
/** The website brief read on the server while the editor was open (/start, src/lib/server/onboarding.ts) comes in with
 * the finished hook, unless this page already has its own (Codex 2026-12-12). */
const serverProduct = (run: Run, updated: Run): Partial<Run> => (!run.product && updated.product ? { product: updated.product, script: updated.script ?? null } : {});
function reconcile(run: Run, updated: Run, dirty: { texts: boolean; adjust: boolean }): Run {
  if (!dirty.texts && !dirty.adjust) return { ...run, ...serverProduct(run, updated), hook: updated.hook, texts: updated.texts, project: null };
  const generated = updated.hook.generated;
  const local = generated ? generationPatch(run, run, generated, updated.hook.text) : { hook: run.hook, texts: runTexts(run) };
  const localTexts = local.texts ?? runTexts(run);
  const texts = dirty.texts ? localTexts : localTexts.map(t => t.id === "hook" ? { ...t, text: updated.hook.text } : t);
  const text = texts.find(t => t.id === "hook")?.text ?? (dirty.texts ? local.hook.text : updated.hook.text);
  return { ...run, ...serverProduct(run, updated), hook: { ...updated.hook, adjust: dirty.adjust ? run.hook.adjust : updated.hook.adjust, text }, texts, project: null };
}
