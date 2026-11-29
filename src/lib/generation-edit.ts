import { containTexts, retimeTexts, timeline } from "@/lib/edit";
import { DEFAULT_FONT } from "@/lib/studio-data";
import { runTexts, TEXT_Y } from "@/lib/client";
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
  // A hook deleted in the editor (hook.removed) comes back in front: every text moves later by the new hook's length.
  // The completion (mavya_complete_generation) writes only hook and texts, so texts move by the whole hook length here; a
  // gap a magnet-off delete left stays in front of the demo.
  const texts = hook.removed
    ? runTexts(run).map((t) => ({ ...t, start: Math.round((t.start + newLen) * 1000) / 1000, end: Math.round((t.end + newLen) * 1000) / 1000 }))
    : retimeTexts(runTexts(run), 0, { start: 0, end: timeline(run, null)[0].len * speed, speed }, { start: 0, end: generated.seconds, speed });
  const base = hook.removed ? undefined : texts.find((t) => t.id === "hook");
  const item: TextLayer = base
    ? { ...base, text: suggested && (!base.text || base.text === "How is this tool even legal?" || placeholders.includes(base.text)) ? suggested : base.text || suggested }
    : { id: "hook", text: suggested, start: 0, end: newLen, x: 50, y: TEXT_Y.top, size: 4.6, font: DEFAULT_FONT, color: "#ffffff", style: "outline" };
  if (hook.generated) versions.push(hook.generated);
  // A new hook video may have another shape: its place starts again at Full (Codex 2026-11-29).
  const nextHook = { ...hook, generated, versions: versions.slice(-50), start: 0, end: generated.seconds, parts: undefined, text: item.text, removed: undefined, place: undefined };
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
function reconcile(run: Run, updated: Run, dirty: { texts: boolean; adjust: boolean }): Run {
  if (!dirty.texts && !dirty.adjust) return { ...run, hook: updated.hook, texts: updated.texts, project: null };
  const generated = updated.hook.generated;
  const local = generated ? generationPatch(run, run, generated, updated.hook.text) : { hook: run.hook, texts: runTexts(run) };
  const localTexts = local.texts ?? runTexts(run);
  const texts = dirty.texts ? localTexts : localTexts.map(t => t.id === "hook" ? { ...t, text: updated.hook.text } : t);
  const text = texts.find(t => t.id === "hook")?.text ?? (dirty.texts ? local.hook.text : updated.hook.text);
  return { ...run, hook: { ...updated.hook, adjust: dirty.adjust ? run.hook.adjust : updated.hook.adjust, text }, texts, project: null };
}
