import type { Adjust } from "@/lib/adjust";
import { speedOf } from "@/lib/adjust";
const roundTime = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Whether a text shows at time t (end exclusive). Text times are saved to the millisecond and clip edges are not,
 * so a caption made for a clip can start a fraction of a millisecond after it: within 1 ms counts as the same moment.
 */
export const showsAt = (x: { start: number; end: number }, t: number) => t >= x.start - 0.001 && t < x.end - 0.001;
import type { DemoClip, Part, ProductKind, Reference, Run, TextLayer } from "@/lib/types";
import { type ClipLayer, type Place, MAX_LAYERS, fitLayers, layerSpeed, splitLayers } from "@/lib/layers";

/**
 * The finished video is one timeline: the hook, then the demo clips that have a video, in order.
 * Every clip is edited the same way (trim, speed, look, zoom keyframes); its on-screen length is
 * (end - start) / speed. Texts live on the whole timeline, in on-screen seconds.
 */
export type Seg = {
  /** "hook" or a demo clip id */
  id: string;
  label: string;
  /** Video file, or null for a placeholder (no hook yet). */
  src: string | null;
  /** Length of the file; trim points are inside it. */
  seconds: number;
  start: number;
  end: number;
  adjust?: Partial<Adjust>;
  /** Hook only: speed / look apply once the hook is generated. */
  editable: boolean;
  /** The pieces that play, back to back (one piece until the clip is Cut). start / end = the first and last frame used. */
  parts: Part[];
  /** Empty space before it (black), seconds (the editor's magnet off). */
  gap: number;
  /** Timeline position and on-screen length. */
  offset: number;
  len: number;
  /** Photos and videos over it, cut to its length (src/lib/layers.ts). */
  layers: ClipLayer[];
  /** The same as saved (an end may run past the clip): what edits start from, so nothing is lost by showing it cut. */
  storedLayers: ClipLayer[];
  /** Where it sits on the frame; none = Full (covers the frame). */
  place?: Place;
};

/** Length of the whole video (the end of the last clip, gaps included). */
export const videoLength = (segs: Seg[]) => (segs.length ? segs[segs.length - 1].offset + segs[segs.length - 1].len : 0);

/** The clip playing at `time`, or null in an empty space. */
export const segAt = (segs: Seg[], time: number) => segs.find((x) => time >= x.offset && time < x.offset + x.len) ?? null;

/** A clip's pieces; a clip that was never Cut is one piece from start to end. */
export const partsOf = (x: { start: number; end: number; parts?: Part[] }): Part[] => (x.parts?.length ? x.parts : [{ id: "p0", start: x.start, end: x.end }]);

/** start / end / parts to store for a clip with these pieces (one piece = no parts list). */
export const storeParts = (parts: Part[]) => ({
  start: Math.min(...parts.map((p) => p.start)),
  end: Math.max(...parts.map((p) => p.end)),
  // One piece with its own look stays a list, or the look is lost (Codex 2027-01-02: Split inside a styled first piece).
  parts: parts.length > 1 || parts[0]?.id !== "p0" || parts[0]?.adjust ? parts : undefined,
});

const pieceLen = (p: Part, speed: number) => Math.max(0.05, p.end - p.start) / speed;

/**
 * The look and sound of piece i of a clip: the piece's own settings over the clip's (founder 2026-11-03: settings
 * apply to the selected piece). Speed is always the clip's, so every piece keeps its place on the timeline.
 */
export function pieceAdjust(s: Pick<Seg, "parts" | "adjust">, i: number): Partial<Adjust> | undefined {
  const own = s.parts[i]?.adjust;
  if (!own) return s.adjust;
  return { ...s.adjust, ...own, speed: s.adjust?.speed ?? 1 };
}
export const segSpeed = (s: Pick<Seg, "editable" | "adjust">) => (s.editable ? speedOf(s.adjust) : 1);

/** Where each piece starts on screen (from the clip's start), and how long it plays. */
export function pieceSpans(s: Pick<Seg, "parts" | "editable" | "adjust">): { at: number; len: number }[] {
  const sp = segSpeed(s);
  let at = 0;
  return s.parts.map((p) => {
    const len = pieceLen(p, sp);
    const span = { at, len };
    at += len;
    return span;
  });
}

/** The file time (and piece) shown at on-screen time `rel` from the clip's start. */
export function fileAt(s: Pick<Seg, "parts" | "editable" | "adjust">, rel: number): { file: number; i: number } {
  const sp = segSpeed(s);
  const spans = pieceSpans(s);
  let i = spans.findIndex((x) => rel < x.at + x.len);
  if (i < 0) i = spans.length - 1;
  const p = s.parts[i];
  return { file: Math.max(p.start, Math.min(p.end, p.start + (rel - spans[i].at) * sp)), i };
}

/** On-screen time (from the clip's start) where file time `file` shows, or null when that frame was cut away. */
export function relAt(s: Pick<Seg, "parts" | "editable" | "adjust">, file: number): number | null {
  const sp = segSpeed(s);
  const spans = pieceSpans(s);
  const i = s.parts.findIndex((p) => file >= p.start - 0.001 && file <= p.end + 0.001);
  return i < 0 ? null : spans[i].at + Math.max(0, file - s.parts[i].start) / sp;
}

/** Where a demo clip's video plays from: its own file, or its upload; null while it has no video yet. */
export const clipSrc = (c: DemoClip): string | null => c.src ?? (c.mediaId ? `/api/media/${c.mediaId}` : null);

/** Demo clips of a run; older runs with a single demo clip read as one clip. */
export function demoClips(run: Run): DemoClip[] {
  if (run.demo.clips) return run.demo.clips;
  const c = run.demo.clip;
  if (c?.mediaId && c.kind === "video") return [{ id: "demo", label: "Your demo", mediaId: c.mediaId, name: c.name, seconds: c.length ?? 3, start: 0, end: c.length ?? 3 }];
  return [];
}

export const segLen = (s: { start: number; end: number; adjust?: Partial<Adjust> }) => Math.max(0.1, s.end - s.start) / speedOf(s.adjust);

/**
 * Whether the hook is in the video: a hook clip exists (generated or uploaded) and was not deleted in the editor.
 * Founder 2026-12-03: the hook and the demo are independent, the hook is a clip like any other. Without one the video
 * starts on demo clip 1 (no empty hook slot), and either one alone can be exported.
 */
export const hookIn = (run: Run) => Boolean(run.hook.generated) && !run.hook.removed;

type RawSeg = Omit<Seg, "offset" | "len" | "parts" | "layers" | "storedLayers"> & { parts?: Part[]; own?: ClipLayer[] };

/** The hook as a clip, made or not (a hook not made yet stands in as its source, not editable). */
function rawHook(run: Run, source: Reference | null): RawSeg {
  const h = run.hook;
  const hookSrc = h.generated?.src ?? (h.clip?.mediaId ? `/api/media/${h.clip.mediaId}` : source?.mediaId ? `/api/media/${source.mediaId}` : null);
  return h.generated
    ? { id: "hook", label: "Hook", src: hookSrc, seconds: h.generated.seconds, start: h.start ?? 0, end: h.end ?? h.generated.seconds, parts: partsOf({ start: h.start ?? 0, end: h.end ?? h.generated.seconds, parts: h.parts }), adjust: h.adjust, editable: true, gap: 0, own: h.layers, ...(h.place ? { place: h.place } : {}) }
    : { id: "hook", label: "Hook", src: hookSrc, seconds: h.end ?? 3, start: h.clip ? 0 : (h.start ?? 0), end: h.clip ? Math.max(0.5, (h.end ?? 3) - (h.start ?? 0)) : (h.end ?? 3), editable: false, gap: 0 };
}

/** Lays clips one after another (each after its gap). */
function place(raw: RawSeg[]): Seg[] {
  let at = 0;
  return raw.map(({ own, ...s }) => {
    const parts = s.parts ?? [{ id: "p0", start: s.start, end: s.end }];
    const len = s.editable ? parts.reduce((t, p) => t + pieceLen(p, speedOf(s.adjust)), 0) : Math.max(0.5, s.end - s.start);
    at += s.gap;
    // A hook not generated yet has nothing to lay a photo or video over.
    const seg = { ...s, parts, offset: at, len, layers: s.editable ? fitLayers(own, len) : [], storedLayers: s.editable ? own ?? [] : [] };
    at += len;
    return seg;
  });
}

/**
 * The run's timeline: the hook when it is in the video (hookIn), then the demo clips that have a video. No hook = the
 * video starts on demo clip 1; no demo = just the hook; neither = empty.
 */
export function timeline(run: Run, source: Reference | null): Seg[] {
  const segs: RawSeg[] = hookIn(run) ? [rawHook(run, source)] : [];
  const clips = demoClips(run).filter((c) => clipSrc(c));
  clips.forEach((c, i) => {
    const seconds = c.seconds ?? 3;
    segs.push({ id: c.id, label: clips.length > 1 ? `${i + 1}. ${c.label}` : c.label, src: clipSrc(c), seconds, start: c.start ?? 0, end: c.end ?? seconds, parts: partsOf({ start: c.start ?? 0, end: c.end ?? seconds, parts: c.parts }), adjust: c.adjust, editable: true, gap: Math.max(0, c.gap ?? 0), own: c.layers, ...(c.place ? { place: c.place } : {}) });
  });
  return place(segs);
}

/** The hook as a clip at the start, also while it is not in the video (step 4 shows and edits it there). */
export const hookSegment = (run: Run, source: Reference | null): Seg => place([rawHook(run, source)])[0];

/**
 * Text edges that sit a hair off a clip's start or end (older texts were rounded to 0.1s while clips are placed to
 * the millisecond) snap onto it, so a caption starts and ends exactly with its clip. Returns the same array when
 * nothing moved.
 */
export function snapTexts(texts: TextLayer[], segs: Seg[], tol = 0.08): TextLayer[] {
  const edges = segs.flatMap((s) => [s.offset, s.offset + s.len]).map(roundTime);
  const snap = (x: number) => edges.find((e) => Math.abs(e - x) <= tol && Math.abs(e - x) > 0.0005) ?? x;
  let moved = false;
  const next = texts.map((t) => {
    const start = snap(t.start);
    const end = snap(t.end);
    if (start === t.start && end === t.end) return t;
    if (end - start < 0.3) return t;
    moved = true;
    return { ...t, start, end };
  });
  return moved ? next : texts;
}

/**
 * A text belongs to the clip it starts in and never runs past that clip's end (founder 2026-11-07: a hook caption
 * showed over the next clip after the hook was trimmed). A text starting in a gap ends where the next clip starts;
 * one past the video is left alone. Which clip a text starts in is judged in milliseconds, as starts are saved (a
 * start of 2.345 on an edge at 2.34545 is the next clip's), while the end is clamped to the exact edge: the export
 * rounds both to frames the same way, and a rounded edge could show the text on the next clip's first frame (Codex
 * 2026-11-07). Returns `texts` itself when nothing changes.
 */
export function ownedBy(start: number, offset: number, len: number): boolean {
  const at = roundTime(start);
  return at >= roundTime(offset) && at < roundTime(offset + len);
}
/**
 * Which clip a text belongs to, as containTexts judges it: `seg` is the clip's index in `segs`; `gap` when the text
 * starts in the empty space before that clip. null: before the first clip or past the last. The export puts the text
 * on that clip's frames (render.mjs textFrames), so it never re-judges ownership from its own sums.
 */
export function textOwner(start: number, segs: Seg[]): { seg: number; gap: boolean } | null {
  const own = segs.findIndex((s) => ownedBy(start, s.offset, s.len));
  if (own >= 0) return { seg: own, gap: false };
  const next = segs.findIndex((s) => roundTime(s.offset) > roundTime(start));
  return next >= 0 && gapHolds(segs[next], start) ? { seg: next, gap: true } : null;
}
const gapHolds = (s: Seg, start: number) => s.gap > 0 && roundTime(start) >= roundTime(s.offset - s.gap);
/**
 * A start this little before a clip's start (under one frame) is rounding drift, not a choice: re-timing after a
 * trim and then a speed change put "pick AI face" at 6.288 on a clip starting at 6.289, the text was judged the
 * previous clip's, cut to 1 ms and lost with every other text after the hook (founder 2026-11-12: "after generation
 * where did all my subtitles go?"). Such a start moves onto the clip's edge, so the text stays on its clip.
 */
export const EDGE_DRIFT = 0.02;
export function containTexts(texts: TextLayer[], segs: Seg[]): TextLayer[] {
  let moved = false;
  const next = texts.map((t) => {
    const edge = segs.find((s) => { const d = roundTime(s.offset) - roundTime(t.start); return d > 0 && d <= EDGE_DRIFT + 1e-9 && t.end > s.offset + EDGE_DRIFT; });
    const start = edge ? roundTime(edge.offset) : t.start;
    const seg = segs.find((s) => ownedBy(start, s.offset, s.len));
    const end = seg ? seg.offset + seg.len : segs.find((s) => roundTime(s.offset) > roundTime(start))?.offset;
    const clamp = end !== undefined && t.end > end;
    if (start === t.start && !clamp) return t;
    moved = true;
    return { ...t, start, end: clamp ? end : t.end };
  });
  return moved ? next : texts;
}

type Window = { start: number; end: number; speed: number };

/**
 * Re-times texts after one clip (at timeline `offset`) changes its trim or speed.
 * Texts before it stay, texts after it shift, texts inside it follow the same frames.
 * Edges that sat on the clip's start or end stay on them (a text over the whole clip keeps covering it).
 */
export function retimeTexts(texts: TextLayer[], offset: number, from: Window, to: Window): TextLayer[] {
  const oldLen = Math.max(0.1, from.end - from.start) / from.speed;
  const newLen = Math.max(0.1, to.end - to.start) / to.speed;
  const map = (x: number) => {
    if (x < offset - 0.05) return x;
    if (Math.abs(x - offset) <= 0.05) return offset;
    if (Math.abs(x - (offset + oldLen)) <= 0.05) return offset + newLen;
    if (x > offset + oldLen) return x - oldLen + newLen;
    const file = from.start + (x - offset) * from.speed;
    return offset + Math.max(0, Math.min(newLen, (file - to.start) / to.speed));
  };
  return texts.map((t) => {
    let start = roundTime(map(t.start));
    let end = roundTime(map(t.end));
    // A text of this clip stays on it: one whose frames were cut away keeps the clip's last 0.3 s, never the next
    // clip (Codex 2026-11-07: a shorter regenerated hook moved a hook caption onto the demo).
    const own = ownedBy(t.start, offset, oldLen);
    if (own && start > offset + newLen - 0.3) start = roundTime(Math.max(offset, offset + newLen - 0.3));
    if (end - start < 0.3) end = roundTime(start + 0.3);
    if (own) end = Math.min(end, offset + newLen);
    return { ...t, start, end };
  });
}

type Pieces = { parts: Part[]; speed: number };

/**
 * A clip's photos and videos on top after its pieces change (Cut, trim or delete a piece, Speed): they follow the same
 * frames, like its texts (remapTexts on the clip's own clock); one only over deleted frames goes.
 */
export function remapLayers(layers: ClipLayer[] | undefined, from: Pieces, to: Pieces): ClipLayer[] | undefined {
  if (!layers?.length) return layers;
  const spans = pieceSpans({ parts: from.parts, editable: true, adjust: { speed: from.speed } });
  const gone = from.parts.flatMap((p, i) => (to.parts.some((q) => q.id === p.id) ? [] : [[spans[i].at, spans[i].at + spans[i].len]]));
  const keep = layers.filter((l) => !gone.some(([a, b]) => l.at >= a - 0.001 && l.end <= b + 0.001));
  // The same frame's new clip time, exactly (no snapping to the clip's edges, unlike texts: a layer starting one
  // frame in must stay one frame in; Codex 2026-11-29). A frame cut away lands where the next kept one starts.
  const toSpans = pieceSpans({ parts: to.parts, editable: true, adjust: { speed: to.speed } });
  const newLen = toSpans.length ? toSpans[toSpans.length - 1].at + toSpans[toSpans.length - 1].len : 0;
  const oldLen = spans.length ? spans[spans.length - 1].at + spans[spans.length - 1].len : 0;
  const map = (x: number): number => {
    if (x >= oldLen - 1e-9) return x - oldLen + newLen;
    let i = spans.findIndex((s) => x < s.at + s.len - 1e-9);
    if (i < 0) i = spans.length - 1;
    const p = from.parts[i];
    const file = p.start + Math.max(0, x - spans[i].at) * from.speed;
    const has = (q: Part) => file >= q.start - 1e-6 && file <= q.end + 1e-6;
    let j = to.parts.findIndex((q) => q.id === p.id && has(q));
    if (j < 0) j = to.parts.findIndex(has);
    if (j >= 0) return toSpans[j].at + Math.max(0, Math.min(toSpans[j].len, (file - to.parts[j].start) / to.speed));
    for (let n = i; n < from.parts.length; n++) {
      const m = to.parts.findIndex((q) => q.id === from.parts[n].id);
      if (m >= 0) return toSpans[m].at + (n === i && file > to.parts[m].end ? toSpans[m].len : 0);
    }
    return newLen;
  };
  const moved = keep.flatMap((l) => {
    const start = roundTime(map(l.at)), end = roundTime(map(l.end));
    return end - start >= 0.05 ? [{ id: l.id, start, end }] : [];
  });
  // Where new clip time `rel` was before (the same frame of the clip), or null when nothing maps back.
  const oldAt = (rel: number): number | null => {
    let j = toSpans.findIndex((x) => rel < x.at + x.len - 1e-9);
    if (j < 0) j = toSpans.length - 1;
    const q = to.parts[j];
    if (!q) return null;
    const file = q.start + (rel - toSpans[j].at) * to.speed;
    const has = (p: Part) => file >= p.start - 0.001 && file <= p.end + 0.001;
    let k = from.parts.findIndex((p) => p.id === q.id && has(p));
    if (k < 0) k = from.parts.findIndex(has);
    return k < 0 ? null : spans[k].at + (file - from.parts[k].start) / from.speed;
  };
  const out = moved.map((m) => {
    const l = keep.find((x) => x.id === m.id)!;
    // Its start was cut away (the clip trimmed from the front through it): it starts later in its own footage, so the
    // frames left stay in step with the clip (Codex 2026-11-29).
    const was = oldAt(m.start);
    const skipped = was === null ? 0 : was - l.at;
    return { ...l, at: m.start, end: m.end, ...(skipped > 0.001 ? { from: roundTime(l.from + skipped * layerSpeed(l)) } : {}) };
  });
  return out.length ? out : undefined;
}

/**
 * Layers when the stretch [a, b) of a clip (its clip time) leaves as its own clip: what shows inside it goes with it
 * (on the new clip's clock), what shows after it moves up by its length. A layer across an edge is split there.
 */
export function extractLayers(layers: ClipLayer[] | undefined, a: number, b: number, newId: (i: number) => string): { kept: ClipLayer[] | undefined; moved: ClipLayer[] | undefined } | null {
  const len = b - a;
  const kept: ClipLayer[] = [];
  const moved: ClipLayer[] = [];
  // Its own clock carries on (a video's frames, a photo's zoom keyframes).
  const from = (l: ClipLayer, at: number) => roundTime(l.from + (at - l.at) * layerSpeed(l));
  (layers ?? []).forEach((l, i) => {
    let used = false;
    const id = () => (used ? newId(i * 3 + kept.length + moved.length) : ((used = true), l.id));
    // Split at both edges, photos too: each side keeps its own clock, so zoom keyframes stay on their moments.
    // Any part of a frame or more is kept (Codex 2026-11-29: 40 ms past an edge is a visible frame).
    if (l.at < a - 0.001) kept.push({ ...l, id: id(), end: roundTime(Math.min(l.end, a)) });
    if (l.end > b + 0.001) { const at = Math.max(l.at, b); kept.push({ ...l, id: id(), at: roundTime(at - len), end: roundTime(l.end - len), from: from(l, at) }); }
    if (l.at < b - 0.001 && l.end > a + 0.001) { const at = Math.max(l.at, a); moved.push({ ...l, id: id(), at: roundTime(at - a), end: roundTime(Math.min(l.end, b) - a), from: from(l, at) }); }
  });
  // More pieces than a clip can hold: refused, never silently dropped (Codex 2026-11-29).
  if (kept.length > MAX_LAYERS || moved.length > MAX_LAYERS) return null;
  return { kept: kept.length ? kept : undefined, moved: moved.length ? moved : undefined };
}

/**
 * Re-times texts after one clip (at timeline `offset`) changes its pieces or speed (Cut, trim or delete a
 * piece, Undo). Texts before it stay, texts after it shift, edges inside it follow the same frames, edges on
 * the clip's start or end stay on them. An edge on a frame that was cut away lands where that frame was.
 */
export function remapTexts(texts: TextLayer[], offset: number, from: Pieces, to: Pieces, keepAfter = false): TextLayer[] {
  const oldL = from.parts.map((p) => pieceLen(p, from.speed));
  const newL = to.parts.map((p) => pieceLen(p, to.speed));
  const sum = (l: number[], n = l.length) => l.slice(0, n).reduce((a, x) => a + x, 0);
  const oldLen = sum(oldL);
  const newLen = sum(newL);
  // keepAfter (magnet off): what comes after the clip stays where it is.
  const map = (x: number, isStart: boolean) => {
    if (x < offset - 0.05) return x;
    if (Math.abs(x - offset) <= 0.05) return offset;
    if (keepAfter && isStart && x >= offset + oldLen - 0.05) return x;
    if (Math.abs(x - (offset + oldLen)) <= 0.05) return offset + newLen;
    if (x > offset + oldLen) return keepAfter ? x : x - oldLen + newLen;
    let rel = x - offset;
    let i = 0;
    while (i < oldL.length - 1 && rel > oldL[i]) rel -= oldL[i++];
    const p = from.parts[i];
    const file = p.start + rel * from.speed;
    const has = (q: Part) => file >= q.start - 0.01 && file <= q.end + 0.01;
    let j = to.parts.findIndex((q) => q.id === p.id && has(q));
    if (j < 0) j = to.parts.findIndex(has);
    if (j >= 0) return offset + sum(newL, j) + Math.max(0, Math.min(newL[j], (file - to.parts[j].start) / to.speed));
    const k = to.parts.findIndex((q) => q.id === p.id);
    if (k >= 0) return offset + sum(newL, k) + (file < to.parts[k].start ? 0 : newL[k]);
    for (let n = i + 1; n < from.parts.length; n++) {
      const m = to.parts.findIndex((q) => q.id === from.parts[n].id);
      if (m >= 0) return offset + sum(newL, m);
    }
    return offset + newLen;
  };
  return texts.flatMap((t) => {
    const start = roundTime(map(t.start, true));
    const end = roundTime(map(t.end, false));
    // Deleted frames must not turn into an invented 0.3s subtitle on the next clip.
    return end > start ? [{ ...t, start, end }] : [];
  });
}

/** The id a hook text gets once it is no longer the hook's (the hook left the video, the text stayed on a demo clip). */
export const FREED_HOOK_TEXT = "freed-hook-text";

/** Removes a clip of on-screen length `len` at `offset`: texts only inside it go, later texts move up. */
export function cutOutTexts(texts: TextLayer[], offset: number, len: number): TextLayer[] {
  const out: TextLayer[] = [];
  for (const t of texts) {
    if (t.start >= offset - 0.05 && t.end <= offset + len + 0.05) continue;
    const map = (x: number) => (x <= offset ? x : x >= offset + len ? x - len : offset);
    const start = roundTime(map(t.start));
    const end = roundTime(Math.max(start + 0.3, map(t.end)));
    out.push({ ...t, start, end });
  }
  return out;
}

/** Delete a demo and its preceding gap together, or leave that space before its successor. */
export function removeDemoClip(run: Run, clipId: string, texts: TextLayer[], hold = false): Pick<Run, "hook" | "demo" | "texts"> {
  const segs = timeline(run, null);
  const index = segs.findIndex((s) => s.id === clipId);
  const seg = segs[index];
  const after = segs[index + 1];
  // With a hook made, the last clip on the timeline never goes: there is always something to play (with the hook
  // deleted, that can be a demo clip). With no hook made, the only demo clip can go and the video is empty again, as
  // before the hook slot left the timeline (founder 2026-12-03).
  if (seg && segs.length < 2 && run.hook.generated) return { hook: run.hook, demo: run.demo, texts };
  // The hook goes like a clip (its texts with it), but stays in the run marked removed: Undo and a new hook bring it
  // back (founder 2026-11-19: the editor edits anything).
  const hook = clipId === "hook" && seg ? { ...run.hook, removed: true } : run.hook;
  // A hook text moved off the hook stays, as a plain text: with no hook in the video no text is the hook's (2026-12-03).
  if (clipId === "hook" && seg) texts = texts.map((t) => (t.id === "hook" && !(t.start >= seg.offset - 0.05 && t.end <= seg.offset + seg.len + 0.05) ? { ...t, id: FREED_HOOK_TEXT } : t));
  let clips = demoClips(run).filter((c) => c.id !== clipId);
  if (!seg) return { hook, demo: { ...run.demo, clips }, texts };
  if (hold && after) clips = clips.map((c) => c.id === after.id ? { ...c, gap: roundTime((c.gap ?? 0) + seg.gap + seg.len) } : c);
  const nextTexts = hold
    ? texts.filter((t) => !(t.start >= seg.offset - 0.001 && t.end <= seg.offset + seg.len + 0.001))
    : cutOutTexts(texts, seg.offset - seg.gap, seg.gap + seg.len);
  return { hook, demo: { ...run.demo, clips }, texts: nextTexts };
}

/**
 * Room for a deleted hook coming back in front (founder 2026-11-19): it first fills the empty space a magnet-off delete
 * left before the first clip, and only what is left pushes the clips and every text later. `len` is the hook's length
 * on the timeline.
 */
export function roomForHook(run: Run, len: number, texts: TextLayer[]): Pick<Run, "demo" | "texts"> {
  const clips = demoClips(run);
  const first = clips.find((c) => clipSrc(c));
  const fill = Math.min(Math.max(0, first?.gap ?? 0), len);
  const push = roundTime(len - fill);
  const nextClips = fill > 0 ? clips.map((c) => (c === first ? { ...c, gap: roundTime((c.gap ?? 0) - fill) || undefined } : c)) : clips;
  return {
    demo: fill > 0 ? { ...run.demo, clips: nextClips } : run.demo,
    texts: push > 0 ? texts.map((t) => ({ ...t, start: roundTime(t.start + push), end: roundTime(t.end + push) })) : texts,
  };
}

/**
 * Cut a demo clip in two at file time `file`, like CapCut's split: the second half becomes its own clip right after
 * it (same file and settings), so each half is then edited on its own (founder 2026-11-03). Nothing moves on the
 * timeline, so texts stay where they are.
 */
export function splitDemoClip(run: Run, clipId: string, file: number, newId: string, partId: string): Pick<Run, "demo"> | null {
  const clips = demoClips(run);
  const own = clips.find((c) => c.id === clipId);
  const seg = timeline(run, null).find((s) => s.id === clipId);
  if (!own || !seg || !seg.editable) return null;
  const i = seg.parts.findIndex((p) => file > p.start && file < p.end);
  if (i < 0) return null;
  const p = seg.parts[i];
  const cut = roundTime(file);
  const first = storeParts([...seg.parts.slice(0, i), { ...p, end: cut }]);
  // The second half keeps the piece's own look and zoom keyframes (Codex 2027-01-02: it lost them; keyframes are file
  // times, so they stay on their moments).
  const second = storeParts([{ ...p, id: partId, start: cut }, ...seg.parts.slice(i + 1)]);
  const group = own.group ?? own.id;
  const rest: DemoClip = { ...own };
  delete rest.gap;
  // Photos and videos over it: what shows before the cut stays on the first half, the rest goes with the second.
  const at = relAt(seg, cut) ?? seg.len;
  // The stored layers, not the ones fitted to the clip's length: a layer trimmed out of view stays stored (Codex).
  const [mine, theirs] = splitLayers(seg.storedLayers, at, (k) => `${newId}-${k}`.slice(0, 40));
  const next: DemoClip = { ...rest, id: newId, group, ...second, layers: theirs };
  return { demo: { ...run.demo, mode: "clips", clips: clips.flatMap((c) => (c.id === clipId ? [{ ...c, group, ...first, layers: mine }, next] : [c])) } };
}

/** The clips shown together with clip `id`: it and its neighbours cut from the same clip (one tile, one box). */
export function clipGroup(clips: DemoClip[], id: string): DemoClip[] {
  const i = clips.findIndex((c) => c.id === id);
  if (i < 0) return [];
  const g = clips[i].group;
  if (!g) return [clips[i]];
  let a = i, b = i;
  while (a > 0 && clips[a - 1].group === g) a--;
  while (b < clips.length - 1 && clips[b + 1].group === g) b++;
  return clips.slice(a, b + 1);
}

/** Reorder a clip, or extract one piece, preserving text attached to its frames. */
export function moveClipPiece(run: Run, texts: TextLayer[], segId: string, partId: string, beforeId: string | null, newId: string): Pick<Run, "hook" | "demo" | "texts"> | null {
  const before = timeline(run, null);
  const seg = before.find((s) => s.id === segId);
  const clips = demoClips(run);
  if (!seg || !seg.editable || (beforeId !== null && !clips.some((c) => c.id === beforeId))) return null;
  const partIndex = seg.parts.findIndex((p) => p.id === partId);
  if (partIndex < 0) return null;
  const part = seg.parts[partIndex];
  let hook = run.hook;
  let kept = [...clips];
  let moved: DemoClip;
  const extracted = seg.parts.length > 1;
  if (extracted) {
    const own = clips.find((c) => c.id === segId);
    // Its photos and videos on top go with it; the ones after it move up (Codex 2026-11-29: they were left behind,
    // past the shortened clip's end, and disappeared).
    const span0 = pieceSpans(seg)[partIndex];
    const split = extractLayers(seg.layers, span0.at, span0.at + span0.len, (k) => `${newId}-${k}`.slice(0, 40));
    if (!split) return null;
    moved = own
      ? { ...own, id: newId, label: `${own.label} (part)`, start: part.start, end: part.end, parts: undefined, gap: undefined, adjust: pieceAdjust(seg, partIndex), layers: split.moved }
      : { id: newId, label: "Hook (part)", src: seg.src ?? undefined, name: "Hook", seconds: seg.seconds, start: part.start, end: part.end, adjust: pieceAdjust(seg, partIndex), layers: split.moved, ...(seg.place ? { place: seg.place } : {}) };
    const rest = storeParts(seg.parts.filter((p) => p.id !== partId));
    if (segId === "hook") hook = { ...hook, ...rest, layers: split.kept };
    else kept = kept.map((c) => c.id === segId ? { ...c, ...rest, layers: split.kept } : c);
  } else {
    if (segId === "hook" || beforeId === segId) return null;
    moved = clips.find((c) => c.id === segId)!;
    kept = kept.filter((c) => c.id !== segId);
  }
  const pos = beforeId === null ? kept.length : kept.findIndex((c) => c.id === beforeId);
  kept.splice(pos, 0, moved);
  const demo = { ...run.demo, mode: "clips" as const, clips: kept };
  const after = timeline({ ...run, hook, demo }, null);
  const destination = after.find((s) => s.id === moved.id)!;
  const span = pieceSpans(seg)[partIndex];
  const pieceStart = seg.offset + span.at;
  const pieceEnd = pieceStart + span.len;
  const mapped = texts.flatMap((t) => {
    if (extracted && t.start >= pieceStart - 0.001 && t.end <= pieceEnd + 0.001) {
      const delta = destination.offset - pieceStart;
      return [{ ...t, start: roundTime(t.start + delta), end: roundTime(t.end + delta) }];
    }
    const home = before.find((s) => t.start >= s.offset - 0.001 && t.end <= s.offset + s.len + 0.001);
    if (!home) return [t];
    if (extracted && home.id === segId) {
      const target = after.find((s) => s.id === segId)!;
      return remapTexts([t], seg.offset, { parts: seg.parts, speed: segSpeed(seg) }, { parts: target.parts, speed: segSpeed(target) })
        .map((x) => ({ ...x, start: roundTime(x.start + target.offset - seg.offset), end: roundTime(x.end + target.offset - seg.offset) }));
    }
    const target = after.find((s) => s.id === home.id);
    const delta = target ? target.offset - home.offset : 0;
    return [{ ...t, start: roundTime(t.start + delta), end: roundTime(t.end + delta) }];
  });
  return { hook, demo, texts: mapped };
}

/** A library reel's Instagram shortcode, from the path of its link (a "?igsh=" or "#" after it is ignored). */
export function reelCode(link: string | undefined): string {
  let pathname = "";
  try { pathname = new URL(link ?? "").pathname; } catch { return ""; }
  const code = pathname.replace(/\/+$/, "").split("/").pop() ?? "";
  return /^[A-Za-z0-9_-]{5,40}$/.test(code) ? code : "";
}

/** The library reel's demo shots as "Like this" moments, in order (shots without times are skipped as undefined). */
export function exampleShots(source: Reference | null): ((NonNullable<DemoClip["example"]> & { label?: string }) | undefined)[] {
  const code = reelCode(source?.sourceUrl);
  // The user's own uploaded reel (founder 2026-11-28): its moments play from their own file.
  // Always their own file, even when they also pasted a reel link: the times describe that file (Codex 2026-11-28).
  const media = source?.owner === "user" && /^[0-9a-f-]{36}\.(mp4|mov|webm)$/.test(source.mediaId ?? "") ? source.mediaId : "";
  if (!code && !media) return [];
  return (source?.recipe?.demo?.shots ?? []).map((s) => {
    const t = s as { start?: number; end?: number; label?: string };
    if (typeof t.start !== "number" || typeof t.end !== "number" || t.end <= t.start) return undefined;
    return media ? { code: "", media, start: t.start, end: t.end, label: t.label } : { code, start: t.start, end: t.end, label: t.label };
  });
}

/** Step 1 told Mavya about the product: a website read, the seller's own words, or screens of it. */
export function knowsProduct(run: Run): boolean {
  return Boolean(run.product?.brief || run.productNotes?.trim() || run.productScreens?.length);
}

/**
 * Ask "What are you showing?" before the demo's shots go in (founder 2027-01-02): step 1 gave nothing, no script
 * was written for this product and the seller has not answered (or skipped) yet.
 */
export function needsProductKind(run: Run, source: Reference | null): boolean {
  if (knowsProduct(run) || run.productKind || demoClips(run).length) return false;
  if (run.script?.shots.length && run.script.refId === (source?.id ?? null)) return false;
  return Boolean(source?.recipe?.demo?.shots?.length);
}

/** Words for each kind of product (12-year-old simple, no other product's buttons). */
const KIND_WORDS: Record<ProductKind, { camera: string; open: string[]; act: string; end: string }> = {
  app: { camera: "Hold your phone close. Its screen fills the picture.", open: ["Open your app", "Let it load"], act: "Tap the main button", end: "Show what your app made" },
  web: { camera: "Film your laptop screen from behind your shoulder.", open: ["Type your website", "Let the page load"], act: "Click the main button", end: "Show what your website made" },
  other: { camera: "Hold it close to the camera, in good light.", open: ["Pick up your product", "Show it to the camera"], act: "Use it, one clear move", end: "Show the result" },
  skip: { camera: "Keep the phone steady. Your product fills the picture.", open: ["Open your product", "Let it load"], act: "Do the main thing, one tap", end: "Show the result" },
};
const MIDDLE = ["Do the main thing", "Show the next step", "One more step"];

/** General shots in the viral reel's rhythm: open it, 1 to 3 one-action steps, then the result (top demos: 3 to 5 shots). */
export function generalShots(kind: ProductKind, recipe: { seconds?: number; example?: NonNullable<DemoClip["example"]> }[]): Omit<DemoClip, "id">[] {
  const w = KIND_WORDS[kind];
  const n = Math.max(3, Math.min(5, recipe.length));
  const secs = (i: number) => Math.round(Math.max(1.5, Math.min(4, recipe[i]?.seconds ?? 2.5)) * 10) / 10;
  return Array.from({ length: n }, (_, i) => {
    const last = i === n - 1;
    const base = { target: secs(i), camera: w.camera, text: "", ...(recipe[i]?.example ? { example: recipe[i].example } : {}) };
    if (i === 0) return { ...base, label: "Open it", hint: `About ${secs(i)} seconds.`, steps: w.open };
    if (last) return { ...base, label: "Show the result", hint: `The best part. Hold it about ${secs(i)} seconds.`, steps: [w.end, "End on the best part"] };
    return { ...base, label: MIDDLE[i - 1], hint: `One move, about ${secs(i)} seconds.`, steps: [w.act] };
  });
}

/** Shot list for "Build it clip by clip": from the hook's analysis when there is one, else a proven default
 *  for the reaction + demo format (phone filming the laptop). Suggested texts are samples until the AI writes them per product. */
export function shotList(source: Reference | null, run?: Run): Omit<DemoClip, "id">[] {
  // The script written for this product and this hook comes first; then the hook's own recipe; then a default.
  const script = run?.script;
  if (script?.shots.length && script.refId === (source?.id ?? null))
    return script.shots.map((s) => ({ label: s.label, hint: s.hint, target: s.seconds, camera: s.camera, steps: s.steps, text: s.text, ...(s.example ? { example: s.example } : {}) }));
  const fromRecipe = source?.recipe?.demo?.shots;
  // With no script yet, each recipe shot is its own "Like this" example (its moment in the library reel).
  const code = reelCode(source?.sourceUrl);
  const own = (s: { start?: number; end?: number }) => (code && typeof s.start === "number" && typeof s.end === "number" && s.end > s.start ? { example: { code, start: s.start, end: s.end } } : {});
  // Nothing known about the seller's product: the viral reel's steps name another product's screens and buttons
  // (founder 2027-01-02: "i didn't add any website so how are you telling me how to film?"). Keep its shot count,
  // timing and "Like this" moments; every word is general, in the kind the seller picked.
  if (fromRecipe?.length && run && !knowsProduct(run)) return generalShots(run.productKind ?? "skip", fromRecipe.map((s) => ({ seconds: s.seconds, ...own(s as { start?: number; end?: number }) })));
  if (fromRecipe?.length) return fromRecipe.map((s) => ({ label: s.label, hint: s.hint, target: s.seconds, camera: s.camera, steps: s.steps, text: s.text, ...own(s as { start?: number; end?: number }) }));
  return [
    { label: "Show the problem", target: 2, camera: "Over your shoulder, screen fills the frame", steps: ["Open the old, messy way", "Scroll so it looks endless"], text: "doing this by hand again 😩" },
    { label: "Open your product", target: 1.5, camera: "Same angle, phone steady", steps: ["Open your site or app", "Let it fully load"], text: "then I found this" },
    { label: "The magic moment", target: 3, camera: "Closer, button in frame", steps: ["Click the main button", "Film until the result shows"], text: "one click..." },
    { label: "The result", target: 2, camera: "Slow push in", steps: ["Scroll the finished result", "End on the best part"], text: "how is this free 😭" },
  ];
}

/** The six steps of a video, done or not, in order (the run page and the videos grid both use this). */
/** The six steps' names, as the editor's tabs show them (src/components/run-view.tsx STEP_TABS keeps the same list). */
export const STEP_NAMES = ["Your app", "Hook", "Character", "Generate", "Demo", "Sound"] as const;

export function runSteps(run: Run): boolean[] {
  const h = run.hook;
  const hasDemo = demoClips(run).some((c) => clipSrc(c));
  const hasSound = run.sounds ? run.sounds.length > 0 : Boolean(run.sound);
  // Step 1: the website read, or the seller's own description (founder 2026-12-07: describing the app is enough).
  return [Boolean(run.product?.brief || run.productNotes?.trim()), Boolean(run.sourceRefId) || Boolean(h.source === "describe" && h.describeReady && h.describe?.trim()), Boolean(h.face), Boolean(h.generated), hasDemo, hasSound];
}
