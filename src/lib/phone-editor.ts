/**
 * The phone editor's rules, kept pure so they can be tested (phone plan 2027-01-01, Phase 7; founder-approved
 * editor mockup). The editor edits the same Run as the computer: hook, demo clips, texts, sounds.
 */
import type { DemoClip, Part, Run, SoundPiece, TextLayer } from "@/lib/types";
import { type Seg, clipSrc, demoClips } from "@/lib/edit";
import { speedOf } from "@/lib/adjust";

/** Pixels per second on the phone timeline (CapCut zoomed in: a 2 second shot is 100 px). */
export const PX = 50;

/** What is picked on the timeline: the hook, a demo clip, a text, or nothing. */
export type Pick = { kind: "hook" } | { kind: "clip"; id: string } | { kind: "text"; id: string } | null;

/** One undo step: everything an edit can change. */
// sourceRefId: a hook from My files brings its own viral reel, so Undo puts the old one back with the old hook (Codex).
export type Snap = { hook: Run["hook"]; demo: Run["demo"]; texts: TextLayer[]; sounds: SoundPiece[]; sourceRefId?: string | null };

/** Undo keeps this many steps (a phone holds a few big runs in memory). */
export const UNDO_MAX = 40;

/** Adds a step to a stack, dropping the oldest past the limit. Same snapshot twice in a row adds nothing. */
export function pushSnap(stack: Snap[], s: Snap, max = UNDO_MAX): Snap[] {
  const last = stack[stack.length - 1];
  if (last && sameSnap(last, s)) return stack;
  const next = [...stack, s];
  return next.length > max ? next.slice(next.length - max) : next;
}

export const sameSnap = (a: Snap, b: Snap) => a.hook === b.hook && (a.sourceRefId ?? null) === (b.sourceRefId ?? null) && a.demo === b.demo && a.texts === b.texts && JSON.stringify(a.sounds) === JSON.stringify(b.sounds);

/** "Shot N" for a demo clip: its place among all demo clips, filled or not (the script's order). Pieces cut from one
 *  clip share its number. */
export function shotNumber(clips: DemoClip[], id: string): number {
  let n = 0;
  let group: string | null = null;
  for (const c of clips) {
    const g = c.group ?? c.id;
    if (g !== group) { n++; group = g; }
    if (c.id === id) return n;
  }
  return 0;
}

/** The demo shots still to film, in the script's order. */
export const emptyShots = (run: Run): DemoClip[] => demoClips(run).filter((c) => !clipSrc(c));

/** The video has a demo clip in it. */
export const hasDemo = (run: Run) => demoClips(run).some((c) => clipSrc(c));

/** Timeline scroll for a time, and back. The centre line is the playhead, so scroll 0 = the video's start. */
export const scrollFor = (t: number) => Math.round(t * PX);
export const timeFor = (scroll: number, total: number) => Math.max(0, Math.min(Math.max(0, total - 0.01), scroll / PX));

/** 0:01.4 style, like the mockup's play row. */
export function clockTenths(s: number): string {
  const v = Math.max(0, s);
  const m = Math.floor(v / 60);
  const sec = Math.floor(v % 60);
  const tenth = Math.floor((v * 10) % 10);
  return `${m}:${String(sec).padStart(2, "0")}.${tenth}`;
}

/** What the tools bar shows for a pick. */
export function toolsFor(pick: Pick): "main" | "hook" | "clip" | "text" {
  return pick ? pick.kind : "main";
}

/** The pick still points at something in the video (an undo or a delete can take it away). */
/** The same shot, hook or text (tapping it again unpicks it). */
export function samePick(a: Pick, b: Pick): boolean {
  return Boolean(a && b && a.kind === b.kind && ("id" in a ? a.id : "") === ("id" in b ? b.id : ""));
}

/**
 * Where the white line goes when a shot, the hook or a text is tapped on the timeline (live test 2027-01-01): to its
 * start when the line is elsewhere, so the player shows what was picked. Null = stay (already on it, or unpicking).
 */
export function seekForPick(next: Pick, old: Pick, segs: Seg[], texts: TextLayer[], now: number): number | null {
  if (!next || samePick(next, old)) return null;
  let span: [number, number] | null = null;
  if (next.kind === "text") { const w = texts.find((y) => y.id === next.id); span = w ? [w.start, w.end - w.start] : null; }
  else { const at = segs.find((y) => (next.kind === "hook" ? y.id === "hook" : y.id === next.id)); span = at ? [at.offset, at.len] : null; }
  if (!span || (now >= span[0] && now < span[0] + span[1])) return null;
  return span[0] + Math.min(0.05, span[1] / 2);
}

export function pickAlive(pick: Pick, segs: Seg[], texts: TextLayer[]): Pick {
  if (!pick) return null;
  if (pick.kind === "hook") return segs.some((s) => s.id === "hook") ? pick : null;
  if (pick.kind === "clip") return segs.some((s) => s.id === pick.id) ? pick : null;
  return texts.some((t) => t.id === pick.id) ? pick : null;
}

/** Split a clip at the playhead only inside it, not within a frame of its edges (that would leave a sliver). */
export function canSplitAt(seg: Seg | undefined, t: number): boolean {
  if (!seg || !seg.editable) return false;
  return t > seg.offset + 0.1 && t < seg.offset + seg.len - 0.1;
}

/** Speeds the phone offers (the computer's slider goes 0.5 to 2). */
export const SPEEDS = [0.5, 1, 1.5, 2] as const;

/** Texts laid out on rows so two at the same time never sit on top of each other on the timeline. */
export function textRows(texts: TextLayer[]): { t: TextLayer; row: number }[] {
  const ends: number[] = [];
  return [...texts].filter((t) => t.text.trim()).sort((a, b) => a.start - b.start).map((t) => {
    let row = ends.findIndex((e) => e <= t.start + 0.001);
    if (row < 0) { row = ends.length; ends.push(t.end); } else ends[row] = t.end;
    return { t, row };
  });
}

/** Text sizes the phone steps through with Bigger / Smaller (the computer's range is 2 to 12). */
export const TEXT_SIZES = [2.6, 3.4, 4.2, 5.2, 6.4, 8, 10, 12] as const;

/** The next size up or down from `size` (a size between steps goes to the nearest step that way). */
export function nextSize(size: number, dir: 1 | -1): number {
  if (dir > 0) return TEXT_SIZES.find((v) => v > size + 0.01) ?? size;
  return [...TEXT_SIZES].reverse().find((v) => v < size - 0.01) ?? size;
}

/** Where a new text goes: from the playhead to the end of the clip under it, at most 2 seconds. A playhead in the
 *  clip's last half second starts half a second before the end, so a text is never a sliver. Past the video: the last
 *  clip. null: no clip at all (nothing to put words on). */
export function textWindow(segs: Seg[], t: number): [number, number] | null {
  const seg = segs.find((s) => t >= s.offset && t < s.offset + s.len) ?? segs[segs.length - 1];
  if (!seg) return null;
  const end = seg.offset + seg.len;
  const r = (x: number) => Math.round(x * 1000) / 1000;
  const start = Math.max(seg.offset, Math.min(t, end - 0.5));
  return [r(start), r(Math.min(end, start + 2))];
}

/** Shortest a trimmed clip can be, seconds of the file. */
export const MIN_TRIM = 0.3;

/** A clip's pieces with its outer edges moved (Trim): the first piece starts at `start`, the last ends at `end`, inside
 *  the file and never shorter than MIN_TRIM per edge piece. Pieces in between stay. */
export function trimParts(parts: Part[], start: number, end: number, seconds: number): Part[] {
  if (!parts.length) return parts;
  const r = (x: number) => Math.round(x * 1000) / 1000;
  const last = parts.length - 1;
  // An edge left where it was stays exactly there (Done without moving never stretches a short piece; Codex).
  const keepA = Math.abs(start - parts[0].start) < 0.0005;
  const keepB = Math.abs(end - parts[last].end) < 0.0005;
  const lo = keepA ? parts[0].start : Math.max(0, Math.min(start, (last ? parts[0].end : keepB ? parts[last].end : end) - MIN_TRIM));
  const hi = keepB ? parts[last].end : Math.min(seconds, Math.max(end, (last ? parts[last].start : lo) + MIN_TRIM));
  return parts.map((p, i) => ({ ...p, ...(i === 0 ? { start: r(lo) } : {}), ...(i === last ? { end: r(hi) } : {}) }));
}

/**
 * Drag to trim (batch A, founder 2027-01-02: "you can drag from the clip itself to trim", like CapCut / Edits): a
 * clip's edge handle moved dx pixels on the timeline. Screen seconds become file seconds at the clip's speed (Codex:
 * 1 s of timeline at 2x is 2 s of file). Returns the new pieces and how far the edge moved on screen (seconds), both
 * kept inside the file and never shorter than MIN_TRIM.
 */
export function dragTrim(seg: Pick_<Seg, "parts" | "seconds" | "adjust" | "editable">, edge: "start" | "end", dx: number): { parts: Part[]; moved: number } {
  const parts = seg.parts;
  if (!parts.length) return { parts, moved: 0 };
  const speed = seg.editable ? speedOf(seg.adjust) : 1;
  const first = parts[0], last = parts[parts.length - 1];
  const max = Math.max(seg.seconds, last.end);
  const d = (dx / PX) * speed;
  const r = (x: number) => Math.round(x * 1000) / 1000;
  if (edge === "start") {
    const a = r(Math.min(Math.max(0, first.start + d), (parts.length > 1 ? first.end : last.end) - MIN_TRIM));
    return { parts: trimParts(parts, a, last.end, max), moved: (a - first.start) / speed };
  }
  const b = r(Math.max(Math.min(max, last.end + d), (parts.length > 1 ? last.start : first.start) + MIN_TRIM));
  return { parts: trimParts(parts, first.start, b, max), moved: (b - last.end) / speed };
}

/** Shortest a text can be, seconds. */
export const MIN_TEXT = 0.3;

/**
 * A text bar's edge dragged dx pixels: its start or end moves, inside the clip it belongs to (founder 2026-11-07: a
 * caption stays inside its own clip) and never shorter than MIN_TEXT.
 */
export function dragText(t: Pick_<TextLayer, "start" | "end">, segs: Seg[], edge: "start" | "end", dx: number): { start: number; end: number } {
  const own = segs.find((s) => t.start >= s.offset - 0.001 && t.start < s.offset + s.len - 0.001) ?? null;
  const lo = own ? own.offset : 0, hi = own ? own.offset + own.len : Math.max(t.end, ...segs.map((s) => s.offset + s.len));
  const d = dx / PX;
  const r = (x: number) => Math.round(x * 1000) / 1000;
  // The clip's edges win over the shortest length (a caption already shorter than MIN_TEXT never leaves its clip; Codex).
  if (edge === "start") return { start: r(Math.max(lo, Math.min(t.start + d, t.end - MIN_TEXT))), end: t.end };
  return { start: t.start, end: r(Math.min(hi, Math.max(t.end + d, t.start + MIN_TEXT))) };
}
type Pick_<T, K extends keyof T> = { [P in K]: T[P] };

/** What a shot holds (its video and how it is cut); the rest (label, how to film it, "Like this") stays with the shot. */
const HELD = ["mediaId", "src", "name", "seconds", "start", "end", "parts", "adjust", "layers", "place"] as const;

/**
 * "Check your shots" (founder-approved editor mockup 0d): two shots trade their videos; each shot keeps its place,
 * label and example. Texts move with the shots they are on (moveTexts).
 */
export function swapShots(clips: DemoClip[], a: string, b: string): DemoClip[] {
  const x = clips.find((c) => c.id === a), y = clips.find((c) => c.id === b);
  if (!x || !y || a === b) return clips;
  const take = (c: DemoClip) => Object.fromEntries(HELD.map((k) => [k, c[k as keyof DemoClip]])) as Partial<DemoClip>;
  const tx = take(x), ty = take(y);
  return clips.map((c) => (c.id === a ? { ...c, ...ty } : c.id === b ? { ...c, ...tx } : c));
}

/** The shots a multi-pick filled that "Check your shots" shows: two or more, still there, with a video, not split. */
export function shotsToCheck(clips: DemoClip[], ids: string[]): string[] {
  const ok = ids.filter((id) => clips.some((c) => c.id === id && !c.group && clipSrc(c)));
  return ok.length >= 2 ? ok : [];
}

type Span = { id: string; offset: number; len: number };
/**
 * Texts after the clips changed length (a swap): each text stays on the clip it starts on, moved by how far that clip
 * moved, and kept inside it when the clip got shorter (Codex 2027-01-01: texts on a shot between two swapped shots
 * were left at their old times).
 */
export function moveTexts(texts: TextLayer[], before: Span[], after: Span[]): TextLayer[] {
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return texts.map((t) => {
    const was = before.find((s) => t.start >= s.offset - 0.001 && t.start < s.offset + s.len - 0.001);
    const now = was && after.find((s) => s.id === was.id);
    if (!was || !now || (now.offset === was.offset && now.len === was.len)) return t;
    const end = now.offset + now.len;
    let start = t.start + now.offset - was.offset;
    let stop = Math.min(end, t.end + now.offset - was.offset);
    if (start >= end - 0.1) start = Math.max(now.offset, end - Math.min(0.5, now.len));
    if (stop <= start) stop = Math.min(end, start + 0.5);
    return { ...t, start: r(start), end: r(stop) };
  });
}

/** Put clip `id` just before clip `before` (null = the end). Unknown ids leave the order as it is. */
export function moveClipBefore(clips: readonly DemoClip[], id: string, before: string | null): DemoClip[] {
  const moved = clips.find((c) => c.id === id);
  if (!moved || before === id) return [...clips];
  const rest = clips.filter((c) => c.id !== id);
  const pos = before === null ? rest.length : rest.findIndex((c) => c.id === before);
  if (pos < 0) return [...clips];
  rest.splice(pos, 0, moved);
  return rest;
}

/**
 * Hold and drag to move a clip (batch F, like CapCut / Edits): where clip `id`, dragged to track x (px), lands.
 * It goes in front of the first other clip whose middle is right of the finger; the hook always stays first.
 * Past the last clip it goes after it, still in front of the empty shots. `at` is the white line's x (px).
 * null: it would stay where it is.
 */
export function reorderDrop(segs: readonly Seg[], clips: readonly DemoClip[], id: string, x: number): { before: string | null; at: number } | null {
  const demo = segs.filter((s) => s.id !== "hook");
  if (!demo.some((s) => s.id === id)) return null;
  const others = demo.filter((s) => s.id !== id);
  if (!others.length) return null;
  const next = others.find((s) => x < (s.offset + s.len / 2) * PX);
  let before: string | null;
  let at: number;
  if (next) {
    before = next.id;
    at = next.offset * PX;
  } else {
    const last = others[others.length - 1];
    const rest = clips.filter((c) => c.id !== id);
    before = rest[rest.findIndex((c) => c.id === last.id) + 1]?.id ?? null;
    at = (last.offset + last.len) * PX;
  }
  // Same order of the clips on screen: nothing to do. An empty shot between them never counts (Codex: [A, empty, B],
  // A dropped where it was, went past the empty shot and renumbered the shots).
  const shown = (xs: readonly DemoClip[]) => xs.filter((c) => c.id === id || demo.some((s) => s.id === c.id)).map((c) => c.id).join();
  if (shown(moveClipBefore(clips, id, before)) === shown(clips)) return null;
  return { before, at };
}

/** Alt + arrow on a clip: one place left or right (the keyboard way to move a clip). */
export function reorderStep(segs: readonly Seg[], clips: readonly DemoClip[], id: string, dir: -1 | 1): { before: string | null } | null {
  const demo = segs.filter((s) => s.id !== "hook");
  const i = demo.findIndex((s) => s.id === id);
  const n = demo[i + dir];
  if (i < 0 || !n) return null;
  return reorderDrop(segs, clips, id, dir < 0 ? n.offset * PX + 0.5 : (n.offset + n.len) * PX - 0.5);
}
