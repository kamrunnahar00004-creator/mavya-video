import type { Adjust } from "@/lib/adjust";

/**
 * Photos and videos over a clip ("Add photos/videos", founder 2026-11-29): picture in picture, like CapCut's overlay.
 * Each one belongs to one clip (the hook or a demo clip) and its times are that clip's own on-screen seconds, so it
 * moves with its clip and never lands on another. Plain media, no border; its own settings like a clip's (no Speed);
 * a video plays with its sound, like any clip.
 *
 * Box: on the 9:16 frame in percent (left, top, width); the height follows the media's shape after its crop, so the
 * picture is never stretched. Crop: the share cut from each side of the media (left, top, right, bottom).
 */
export type ClipLayer = {
  id: string;
  mediaId: string;
  kind: "video" | "image";
  name: string;
  /** Clip time (on-screen seconds from the clip's start) where it shows, and where it stops. */
  at: number;
  end: number;
  /** Its own time at `at`: a video's file time, a photo's keyframe clock (both carry on after a Cut or a move). */
  from: number;
  /** Video: the file's length. */
  seconds?: number;
  /** The media's width / height as it plays (rotation applied). */
  ratio: number;
  x: number;
  y: number;
  w: number;
  crop?: [number, number, number, number];
  /** Its own look, zoom and sound (Speed is not used). */
  adjust?: Partial<Adjust>;
};

/** Its playback speed (founder 2026-11-29: every clip the same, Speed too); a photo's keyframe clock runs at 1. */
export const layerSpeed = (l: Pick<ClipLayer, "kind" | "adjust">) => (l.kind === "video" ? Math.max(0.5, Math.min(2, l.adjust?.speed ?? 1)) : 1);

/** Per clip (a Cut makes two, so room for a few). */
export const MAX_LAYERS = 6;
/** The frame's width / height (9:16). */
export const FRAME_RATIO = 9 / 16;
/** Shortest a photo or video can show, seconds. */
export const MIN_LAYER = 0.3;
/** Smallest box width, percent of the frame. */
export const MIN_BOX = 5;
/** At most this much of each axis can be cropped away. */
const MAX_CROP = 0.95;
/** Snap distance for the box edges and centre, percent of the frame. */
export const SNAP = 1.5;

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Shapes and crops keep six digits: a preset must fill its area to the pixel (three gave a 1 px gap on a split screen). */
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** A box on the frame: what both a layer and a placed clip are. */
export type Box = { x: number; y: number; w: number; ratio: number; crop?: [number, number, number, number] };

export const cropOf = (l: Pick<ClipLayer, "crop">): [number, number, number, number] => l.crop ?? [0, 0, 0, 0];

/** The shown part's width / height (the crop applied). */
export function shownRatio(l: Pick<ClipLayer, "ratio" | "crop">): number {
  const [cl, ct, cr, cb] = cropOf(l);
  return (l.ratio * (1 - cl - cr)) / (1 - ct - cb);
}

/** The box in percent of the frame: left, top, width, height. */
export function boxOf(l: Pick<ClipLayer, "x" | "y" | "w" | "ratio" | "crop">): { x: number; y: number; w: number; h: number } {
  return { x: l.x, y: l.y, w: l.w, h: (l.w * FRAME_RATIO) / shownRatio(l) };
}

/** The box in pixels on a W x H frame (whole, even sizes: what both exports draw). */
export function boxPixels(l: Pick<ClipLayer, "x" | "y" | "w" | "ratio" | "crop">, W: number, H: number) {
  const b = boxOf(l);
  const even = (n: number) => Math.max(2, 2 * Math.round(n / 2));
  return { x: Math.round((b.x / 100) * W), y: Math.round((b.y / 100) * H), w: even((b.w / 100) * W), h: even((b.h / 100) * H) };
}

/** A new photo or video over a clip of length `clipLen`: the whole clip (a video no longer than itself), centred. */
export function newLayer(media: { mediaId: string; kind: "video" | "image"; name: string; ratio: number; seconds?: number }, clipLen: number, id: string): ClipLayer {
  const ratio = media.ratio > 0 && Number.isFinite(media.ratio) ? clamp(media.ratio, 0.06, 16) : 1;
  const seconds = media.kind === "video" && media.seconds && media.seconds > 0 ? media.seconds : undefined;
  const end = r3(Math.max(Math.min(clipLen, seconds ?? clipLen), Math.min(clipLen, MIN_LAYER)));
  // 60% wide, unless that makes it taller than 60% of the frame.
  let w = 60;
  if ((w * FRAME_RATIO) / ratio > 60) w = (60 * ratio) / FRAME_RATIO;
  w = r2(clamp(w, MIN_BOX, 100));
  const h = (w * FRAME_RATIO) / ratio;
  return { id, mediaId: media.mediaId, kind: media.kind, name: media.name.slice(0, 200), at: 0, end, from: 0, ...(seconds ? { seconds: r3(seconds) } : {}), ratio: r6(ratio), x: r2((100 - w) / 2), y: r2((100 - h) / 2), w };
}

/** The layers that show on a clip of length `len`, cut to it (a clip trimmed shorter keeps what still fits). */
export function fitLayers(layers: ClipLayer[] | undefined, len: number): ClipLayer[] {
  return (layers ?? []).flatMap((l) => {
    const at = clamp(l.at, 0, len);
    let end = Math.min(l.end, len);
    if (l.kind === "video" && l.seconds) end = Math.min(end, at + Math.max(0, l.seconds - l.from) / layerSpeed(l));
    // A frame or more shows (a 40 ms piece left by a move is a visible frame; Codex 2026-11-29). Judged on the times as
    // saved (to the millisecond), so what passes here never rounds to nothing later.
    const a = r3(at), b = r3(end);
    if (b - a < 0.001 - 1e-9) return [];
    return [at === l.at && end === l.end ? l : { ...l, at: a, end: b }];
  });
}

/** Whether a layer shows at clip time `rel` (end exclusive, like texts). */
export const layerShows = (l: Pick<ClipLayer, "at" | "end">, rel: number) => rel >= l.at - 0.001 && rel < l.end - 0.001;

/**
 * The timeline row of each layer (founder 2026-11-30: a Cut piece stays on its row, like CapCut). Layers next to each
 * other in the list that touch end to start (what a Cut makes) move as one: a Cut never changes any row (Codex
 * 2026-11-30: placed one by one, its halves could split). Each group goes on the first row where it overlaps nothing
 * in time, else a new row, so two that play at the same moment never share one.
 */
export function layerLanes(layers: Pick<ClipLayer, "at" | "end">[]): number[] {
  const groups: { at: number; end: number; items: number[] }[] = [];
  layers.forEach((l, i) => {
    const g = groups[groups.length - 1];
    if (g && i > 0 && Math.abs(layers[i - 1].end - l.at) < 0.002) { g.items.push(i); g.at = Math.min(g.at, l.at); g.end = Math.max(g.end, l.end); }
    else groups.push({ at: l.at, end: l.end, items: [i] });
  });
  const rows: { at: number; end: number }[][] = [];
  const lanes: number[] = new Array(layers.length);
  for (const g of groups) {
    let row = rows.findIndex((r) => r.every((o) => g.end <= o.at + 0.001 || g.at >= o.end - 0.001));
    if (row < 0) row = rows.push([]) - 1;
    rows[row].push(g);
    for (const i of g.items) lanes[i] = row;
  }
  return lanes;
}

/** The video's file time at clip time `rel`. */
export function layerFileAt(l: Pick<ClipLayer, "at" | "from" | "seconds"> & Partial<Pick<ClipLayer, "kind" | "adjust">>, rel: number): number {
  const t = l.from + Math.max(0, rel - l.at) * layerSpeed(l as ClipLayer);
  return l.seconds ? Math.min(Math.max(0, l.seconds - 0.03), t) : t;
}

/**
 * New timing from a drag on its bar: both ends = moved (the same frames play later or earlier); only the start = its
 * left end trimmed (a video then starts later in its file, so the frames stay where they were); only the end = its
 * right end trimmed. Kept inside the clip, at least MIN_LAYER long, and a video never past its file's ends.
 */
export function retimeLayer(l: ClipLayer, p: { start?: number; end?: number }, len: number): ClipLayer {
  const video = l.kind === "video" && l.seconds ? l.seconds : null;
  if (p.start !== undefined && p.end !== undefined) {
    const size = l.end - l.at;
    const at = clamp(p.start, 0, Math.max(0, len - size));
    return { ...l, at: r3(at), end: r3(at + size) };
  }
  if (p.start !== undefined) {
    // Not before the file's first frame.
    const sp = layerSpeed(l);
    const lo = video ? Math.max(0, l.at - l.from / sp) : 0;
    const at = clamp(p.start, lo, l.end - MIN_LAYER);
    return { ...l, at: r3(at), from: r3(Math.max(0, l.from + (at - l.at) * sp)) };
  }
  if (p.end !== undefined) {
    const hi = Math.min(len, video ? l.at + (video - l.from) / layerSpeed(l) : len);
    return { ...l, end: r3(clamp(p.end, l.at + MIN_LAYER, Math.max(l.at + MIN_LAYER, hi))) };
  }
  return l;
}

/** Cut a layer in two at clip time `rel` (like a clip's Cut): the second half keeps playing the same frames. */
export function cutLayer(l: ClipLayer, rel: number, newId: string): [ClipLayer, ClipLayer] | null {
  if (rel <= l.at + MIN_LAYER - 1e-9 || rel >= l.end - MIN_LAYER + 1e-9) return null;
  const at = r3(rel);
  return [{ ...l, end: at }, { ...l, id: newId, at, from: r3(l.from + (at - l.at) * layerSpeed(l)) }];
}

export type Preset = "full" | "top" | "bottom";
/** The boxes the presets fill: the whole frame, or its top or bottom half (split screen). */
const PRESETS: Record<Preset, { x: number; y: number; w: number; h: number }> = { full: { x: 0, y: 0, w: 100, h: 100 }, top: { x: 0, y: 0, w: 100, h: 50 }, bottom: { x: 0, y: 50, w: 100, h: 50 } };

/** Fill a preset area exactly: cropped from the centre to its shape, like a clip covers the frame. */
export function placePreset<T extends Box>(l: T, preset: Preset): T {
  const p = PRESETS[preset];
  const target = (p.w * FRAME_RATIO) / p.h; // the area's width / height in pixels
  const m = l.ratio;
  // At most what can be saved (an extreme shape, 12:1, would need more: it then shows a little less than the area).
  const half = (k: number) => r6(Math.min(MAX_CROP / 2, (1 - k) / 2));
  const crop: [number, number, number, number] = m > target ? [half(target / m), 0, half(target / m), 0] : [0, half(m / target), 0, half(m / target)];
  const none = crop.every((c) => c === 0);
  const out: T = { ...l, x: p.x, y: p.y, w: p.w };
  if (none) delete out.crop;
  else out.crop = crop;
  return out;
}

/**
 * A new speed: the same frames play, so it gets shorter or longer on the clip (like a clip's Speed), never past the
 * clip's end or its file's end.
 */
export function speedLayer(l: ClipLayer, speed: number, len: number): ClipLayer {
  const before = layerSpeed(l);
  const next = { ...l, adjust: { ...l.adjust, speed: Math.max(0.5, Math.min(2, speed)) } };
  const after = layerSpeed(next);
  let end = l.at + ((l.end - l.at) * before) / after;
  if (l.seconds) end = Math.min(end, l.at + (l.seconds - l.from) / after);
  // Exactly its frames: no minimum added (that showed trimmed-away footage), and not cut to the clip (stored longer,
  // fitLayers shows it to the clip's end), so going back to the old speed gives back the same piece (Codex 2026-11-29).
  void len;
  return { ...next, end: r3(Math.max(l.at + 0.001, end)) };
}

/** "On top": back to a free box, uncropped, 60% wide and centred (as it first came in). */
export function placeFree<T extends Box>(l: T): T {
  let w = 60;
  if ((w * FRAME_RATIO) / l.ratio > 60) w = (60 * l.ratio) / FRAME_RATIO;
  w = r2(clamp(w, MIN_BOX, 100));
  const h = (w * FRAME_RATIO) / l.ratio;
  const out: T = { ...l, x: r2((100 - w) / 2), y: r2((100 - h) / 2), w };
  delete out.crop;
  return out;
}

/**
 * Where a clip itself sits on the frame (founder 2026-11-29: the main clip gets the same places as a photo or video
 * on top). None = Full: it covers the frame, as always. Anywhere else the frame around it is black, like CapCut.
 */
export type Place = Box;
export function placeClip(ratio: number, p: "free" | Preset): Place | undefined {
  if (p === "full") return undefined;
  const base: Place = { x: 0, y: 0, w: 100, ratio: r6(clamp(ratio, 0.06, 16)) };
  return p === "free" ? placeFree(base) : placePreset(base, p);
}
/** Fit (phone Edit, batch B): the whole picture shows, as big as the frame allows, in the middle; black around it.
 *  `ratio` is the picture's width / height as it shows (turned, if it is). */
export function placeFit(ratio: number): Place {
  const m = r6(clamp(ratio, 0.06, 16));
  let w = 100;
  if ((w * FRAME_RATIO) / m > 100) w = (100 * m) / FRAME_RATIO;
  w = r2(clamp(w, MIN_BOX, 100));
  const h = (w * FRAME_RATIO) / m;
  return { x: r2((100 - w) / 2), y: r2((100 - h) / 2), w, ratio: m };
}
/**
 * A place made on the computer by hand: cropped, moved or resized away from Fit. Rule (D0, Codex 2027-01-02): Turn and
 * Fit on the phone replace it with the whole picture, Reset with full screen; each says so and Undo brings it back.
 * Shared by both editors.
 */
export function customPlace(pl: Place | undefined): boolean {
  if (!pl) return false;
  const fit = placeFit(pl.ratio), a = boxOf(pl), b = boxOf(fit);
  return Boolean(pl.crop) || Math.abs(a.x - b.x) > 0.5 || Math.abs(a.y - b.y) > 0.5 || Math.abs(pl.w - fit.w) > 0.5;
}
/** Full, as an explicit box (Crop starts from what shows: the clip covering the frame). */
export const fullPlace = (ratio: number): Place => placePreset({ x: 0, y: 0, w: 100, ratio: r6(clamp(ratio, 0.06, 16)) }, "full");

/** Which preset the layer fills now, if any (the button shows as on). */
export function presetOf(l: Box): Preset | null {
  const b = boxOf(l);
  const near = (a: number, c: number) => Math.abs(a - c) < 0.2;
  return (Object.keys(PRESETS) as Preset[]).find((k) => near(b.x, PRESETS[k].x) && near(b.y, PRESETS[k].y) && near(b.w, PRESETS[k].w) && near(b.h, PRESETS[k].h)) ?? null;
}

type Guides = { v: number | null; h: number | null };
/** The point of a box (left, centre or right; top, middle or bottom) nearest a guide, within SNAP. */
function snapAxis(start: number, size: number): { pos: number; line: number | null } {
  let best: { pos: number; line: number; d: number } | null = null;
  for (const target of [0, 50, 100]) {
    for (const k of [0, 0.5, 1]) {
      const d = Math.abs(start + size * k - target);
      if (d <= SNAP && (!best || d < best.d)) best = { pos: target - size * k, line: target, d };
    }
  }
  return best ? { pos: best.pos, line: best.line } : { pos: start, line: null };
}

/** Drag the box by (dx, dy) percent from where it was: its edges and centre snap to the frame's edges and centre. */
export function moveLayer<T extends Box>(l: T, from: { x: number; y: number }, dx: number, dy: number, snap = true): { layer: T; guides: Guides } {
  const b = boxOf(l);
  // At least a fifth of the box stays on the frame, so it can always be grabbed again.
  const x = clamp(from.x + dx, -b.w * 0.8, 100 - b.w * 0.2);
  const y = clamp(from.y + dy, -b.h * 0.8, 100 - b.h * 0.2);
  const sx = snap ? snapAxis(x, b.w) : { pos: x, line: null };
  const sy = snap ? snapAxis(y, b.h) : { pos: y, line: null };
  return { layer: { ...l, x: r2(sx.pos), y: r2(sy.pos) }, guides: { v: sx.line, h: sy.line } };
}

export type Corner = "nw" | "ne" | "sw" | "se";
/**
 * Resize from a corner, keeping its shape (never stretched): the opposite corner stays put. (dx, dy) is how far the
 * corner moved, percent of the frame; the larger of the two (in pixels) decides. The moving edges snap to the frame.
 */
export function resizeLayer<T extends Box>(start: T, corner: Corner, dx: number, dy: number, snap = true): { layer: T; guides: Guides } {
  const b = boxOf(start);
  const shown = shownRatio(start);
  const sx = corner === "ne" || corner === "se" ? 1 : -1;
  const sy = corner === "sw" || corner === "se" ? 1 : -1;
  // Both moves as a change of width: dy in percent of the height turns into width through the shape.
  const fromX = sx * dx;
  const fromY = (sy * dy * shown) / FRAME_RATIO;
  // At most 300% wide or tall: with the opposite corner on screen, the box then always stays inside what can be saved
  // (Codex 2026-11-29: a 1:10 photo grown from a top corner put its top at -374%, which the server refused).
  const most = Math.min(300, (300 * shown) / FRAME_RATIO);
  let w = clamp(b.w + (Math.abs(fromX) >= Math.abs(fromY * FRAME_RATIO) ? fromX : fromY), Math.min(MIN_BOX, most), most);
  let guides: Guides = { v: null, h: null };
  if (snap) {
    // The moving vertical edge onto 0 / 50 / 100.
    const edge = sx > 0 ? b.x + w : b.x + b.w - w;
    const target = [0, 50, 100].find((g) => Math.abs(edge - g) <= SNAP);
    if (target !== undefined) {
      const sw = sx > 0 ? target - b.x : b.x + b.w - target;
      if (sw >= MIN_BOX && sw <= most) { w = sw; guides = { v: target, h: null }; }
    }
  }
  const h = (w * FRAME_RATIO) / shown;
  const x = sx > 0 ? b.x : b.x + b.w - w;
  const y = sy > 0 ? b.y : b.y + b.h - h;
  // Never somewhere that cannot be saved (Codex 2026-11-29): the box as it was.
  // Nor where a fifth of it is no longer on screen (like a move), so it can always be grabbed again.
  if (Math.abs(x) > 300 || Math.abs(y) > 300 || x + w < w * 0.2 - 1e-6 || x > 100 - w * 0.2 + 1e-6 || y + h < h * 0.2 - 1e-6 || y > 100 - h * 0.2 + 1e-6) return { layer: start, guides: { v: null, h: null } };
  return { layer: { ...start, x: r2(x), y: r2(y), w: r2(w) }, guides };
}

export type Side = "l" | "t" | "r" | "b";
/**
 * Crop from one side (CapCut's crop): the picture stays where it is and that side of the box moves in or out over
 * it. `d` is how far the side moved, percent of the frame (rightward / downward positive).
 */
export function cropLayer<T extends Box>(start: T, side: Side, d: number): T {
  const b = boxOf(start);
  const [cl, ct, cr, cb] = cropOf(start);
  const fullW = b.w / (1 - cl - cr); // the whole picture's width on the frame, percent
  const fullH = b.h / (1 - ct - cb);
  const next: [number, number, number, number] = [cl, ct, cr, cb];
  let { x, y, w } = start;
  if (side === "l") {
    next[0] = clamp(cl + d / fullW, 0, MAX_CROP - cr);
    const moved = (next[0] - cl) * fullW;
    x += moved;
    w -= moved;
  } else if (side === "r") {
    next[2] = clamp(cr - d / fullW, 0, MAX_CROP - cl);
    w += (cr - next[2]) * fullW;
  } else if (side === "t") {
    next[1] = clamp(ct + d / fullH, 0, MAX_CROP - cb);
    y += (next[1] - ct) * fullH;
  } else {
    next[3] = clamp(cb - d / fullH, 0, MAX_CROP - ct);
  }
  const out: T = { ...start, x: r2(x), y: r2(y), w: r2(Math.max(0.5, w)) };
  const crop = next.map(r6) as [number, number, number, number];
  if (crop.every((c) => c === 0)) delete out.crop;
  else out.crop = crop;
  // Never bigger or further out than can be saved (Codex 2026-11-29: uncropping a big box went past 300%).
  const ob = boxOf(out);
  if (ob.w > 300 || ob.h > 300 || ob.x < -300 || ob.y < -300 || ob.x > 300 || ob.y > 300) return start;
  // Nor cropped to where less than a fifth of it shows on either axis (it could no longer be grabbed).
  if (ob.x + ob.w < ob.w * 0.2 - 1e-6 || ob.x > 100 - ob.w * 0.2 + 1e-6 || ob.y + ob.h < ob.h * 0.2 - 1e-6 || ob.y > 100 - ob.h * 0.2 + 1e-6) return start;
  return out;
}

/**
 * A demo clip split in two at clip time `rel` (the full editor's Split): what shows before stays on the first half,
 * what shows after moves to the second (its times from the second half's start), a layer across the cut goes on both.
 */
export function splitLayers(layers: ClipLayer[] | undefined, rel: number, newId: (i: number) => string): [ClipLayer[] | undefined, ClipLayer[] | undefined] {
  const first: ClipLayer[] = [];
  const second: ClipLayer[] = [];
  (layers ?? []).forEach((l, i) => {
    if (l.at < rel - 0.05) first.push({ ...l, end: r3(Math.min(l.end, rel)) });
    if (l.end > rel + 0.05) {
      const at = Math.max(l.at, rel);
      second.push({ ...l, id: l.at < rel - 0.05 ? newId(i) : l.id, at: r3(at - rel), end: r3(l.end - rel), from: r3(l.from + (at - l.at) * layerSpeed(l)) });
    }
  });
  return [first.length ? first : undefined, second.length ? second : undefined];
}
