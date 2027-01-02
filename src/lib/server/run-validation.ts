import { AVATAR_TONES } from "@/lib/client";
import limits from "../../../render/constraints.json";
import { MAX_LAYERS } from "@/lib/layers";

/** Reject broken sections before they can make a saved run impossible to open. */
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const number = (v: unknown, min = 0, max = 3600) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const optional = (v: unknown, check: (v: unknown) => boolean) => v === undefined || check(v);
const string = (v: unknown) => typeof v === "string" && v.length <= 10000;
const nullable = (v: unknown, check: (v: unknown) => boolean) => v === null || check(v);
const mediaId = (v: unknown) => typeof v === "string" && /^[0-9a-f-]{36}\.(mp4|mov|webm|jpg|png|mp3|m4a|aac|wav)$/.test(v);
const localVideo = (v: unknown) => typeof v === "string" && (/^\/api\/media\/[0-9a-f-]{36}\.(mp4|mov|webm)$/.test(v) || /^\/samples\/[A-Za-z0-9._-]+\.mp4$/.test(v));
const id = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v);
const uniqueIds = (values: unknown[]) => new Set(values.map((v) => object(v) ? v.id : undefined)).size === values.length;
const within = (v: Record<string, unknown>, length: unknown) => typeof length !== "number" || [v.start, v.end, ...(Array.isArray(v.parts) ? v.parts.flatMap((p) => object(p) ? [p.start, p.end] : []) : [])].every((n) => n === undefined || (typeof n === "number" && n <= length + 0.001));

function adjust(v: unknown): boolean {
  if (!object(v)) return false;
  const ranges: Record<string, [number, number]> = { brightness: [-50, 50], contrast: [-50, 50], saturation: [-50, 50], warmth: [-50, 50], zoom: [0, 100], panX: [-100, 100], panY: [-100, 100], speed: [0.5, 2], volume: [0, 100] };
  for (const [key, [lo, hi]] of Object.entries(ranges)) if (!optional(v[key], (n) => number(n, lo, hi))) return false;
  return optional(v.flip, (b) => typeof b === "boolean") && optional(v.rotate, (n) => [0, 90, 180, 270].includes(n as number)) && optional(v.keys, (ks) => Array.isArray(ks) && ks.length <= limits.keyframes && ks.every((k) => object(k) && number(k.t) && number(k.zoom, 0, 100) && number(k.panX, -100, 100) && number(k.panY, -100, 100)));
}

function clip(v: unknown): boolean {
  return object(v) && nullable(v.mediaId, mediaId) && string(v.name) && ["video", "image", "placeholder"].includes(String(v.kind)) && number(v.offset) && nullable(v.length, number);
}

function face(v: unknown): boolean {
  if (!object(v)) return false;
  return v.kind === "photo" ? mediaId(v.mediaId) : v.kind === "ai" ? number(v.index, 0, AVATAR_TONES.length - 1) && Number.isInteger(v.index) : v.kind === "character" ? id(v.id) : v.kind === "described" && string(v.text);
}

/** Pieces of a clip after a Cut: file times, each with end > start, and optionally its own settings. */
function parts(v: unknown): boolean {
  return Array.isArray(v) && v.length >= 1 && v.length <= 50 && uniqueIds(v) && v.every((p) => object(p) && id(p.id) && number(p.start) && number(p.end) && (p.end as number) > (p.start as number) && optional(p.adjust, adjust));
}

/** Where a clip sits on the frame (src/lib/layers.ts Place). */
function place(p: unknown): boolean {
  if (!object(p)) return false;
  const crop = p.crop === undefined || (Array.isArray(p.crop) && p.crop.length === 4 && p.crop.every((c) => number(c, 0, 0.95)) && (p.crop[0] as number) + (p.crop[2] as number) <= 0.951 && (p.crop[1] as number) + (p.crop[3] as number) <= 0.951);
  return crop && number(p.ratio, 0.05, 20) && number(p.x, -300, 300) && number(p.y, -300, 300) && number(p.w, 0.5, 300);
}

/** Photos and videos over a clip (src/lib/layers.ts). */
function layers(v: unknown): boolean {
  return Array.isArray(v) && v.length <= MAX_LAYERS && uniqueIds(v) && v.every((l) => {
    if (!object(l) || !id(l.id) || !string(l.name) || !["video", "image"].includes(String(l.kind))) return false;
    const media = typeof l.mediaId === "string" && (l.kind === "video" ? /^[0-9a-f-]{36}\.(mp4|mov|webm)$/ : /^[0-9a-f-]{36}\.(jpg|png)$/).test(l.mediaId);
    const crop = l.crop === undefined || (Array.isArray(l.crop) && l.crop.length === 4 && l.crop.every((c) => number(c, 0, 0.95)) && (l.crop[0] as number) + (l.crop[2] as number) <= 0.951 && (l.crop[1] as number) + (l.crop[3] as number) <= 0.951);
    return media && crop && number(l.at) && number(l.end) && (l.end as number) > (l.at as number) && number(l.from) && optional(l.seconds, (n) => number(n, 0.01))
      && number(l.ratio, 0.05, 20) && number(l.x, -300, 300) && number(l.y, -300, 300) && number(l.w, 0.5, 300) && optional(l.adjust, adjust);
  });
}

function hook(v: unknown): boolean {
  if (!object(v) || !["upload", "avatar"].includes(String(v.mode)) || !string(v.text) || !nullable(v.clip, clip)) return false;
  if (!optional(v.face, (f) => nullable(f, face)) || !optional(v.adjust, adjust) || !optional(v.parts, parts)) return false;
  if (!optional(v.start, number) || !optional(v.end, number) || (typeof v.start === "number" && typeof v.end === "number" && v.end <= v.start)) return false;
  for (const key of ["original", "note", "describe", "color", "font", "textStyle"]) if (!optional(v[key], string)) return false;
  const gen = (g: unknown) => object(g) && localVideo(g.src) && number(g.seconds, 0.1) && string(g.at) && optional(g.note, string);
  return optional(v.generated, gen) && within(v, object(v.generated) ? v.generated.seconds : undefined)
    && optional(v.source, (s) => ["library", "upload", "describe"].includes(String(s)))
    && optional(v.refStart, number) && optional(v.refEnd, number) && !(typeof v.refStart === "number" && typeof v.refEnd === "number" && v.refEnd <= v.refStart)
    && optional(v.faceMode, (s) => ["upload", "describe"].includes(String(s)))
    && optional(v.versions, (a) => Array.isArray(a) && a.length <= 50 && a.every(gen)) && optional(v.describeReady, (b) => typeof b === "boolean") && optional(v.removed, (b) => typeof b === "boolean") && optional(v.layers, layers) && optional(v.place, place);
}

function demo(v: unknown): boolean {
  if (!object(v) || !nullable(v.clip, clip) || !["none", "laptop", "overlay"].includes(String(v.frame))) return false;
  return optional(v.clips, (cs) => Array.isArray(cs) && cs.length < limits.segments && uniqueIds(cs) && cs.every((c) => {
    if (!object(c) || !id(c.id) || c.id === "hook" || !string(c.label) || !optional(c.mediaId, mediaId) || !optional(c.src, localVideo) || !optional(c.adjust, adjust) || !optional(c.parts, parts)) return false;
    for (const key of ["name", "hint", "camera", "text"]) if (!optional(c[key], string)) return false;
    for (const key of ["seconds", "start", "end", "target"]) if (!optional(c[key], number)) return false;
    if (!optional(c.gap, (g) => number(g, 0))) return false;
    if (!optional(c.layers, layers) || !optional(c.place, place)) return false;
    // A library reel's moment by its code, or the user's own reel's moment by its media id (code "").
    if (!optional(c.example, (x) => object(x) && typeof x.code === "string" && (/^[A-Za-z0-9_-]{5,40}$/.test(x.code) ? x.media === undefined : x.code === "" && /^[0-9a-f-]{36}\.(mp4|mov|webm)$/.test(String(x.media))) && number(x.start, 0) && number(x.end, 0) && (x.end as number) > (x.start as number))) return false;
    return within(c, c.seconds) && optional(c.steps, (s) => Array.isArray(s) && s.every(string)) && !(typeof c.start === "number" && typeof c.end === "number" && c.end <= c.start);
  }));
}

function texts(v: unknown): boolean {
  return Array.isArray(v) && v.length <= limits.overlays && uniqueIds(v) && v.every((t) => object(t) && id(t.id) && string(t.text) && number(t.start) && number(t.end) && (t.end as number) > (t.start as number) && number(t.x, -100, 200) && number(t.y, -100, 200) && number(t.size, 0.1, 100) && string(t.font) && string(t.color) && string(t.style) && optional(t.second, string));
}

export function validAnalysis(v: unknown): boolean {
  return object(v) && number(v.duration, 0.001) && number(v.width, 1, 32768) && number(v.height, 1, 32768) && string(v.analyzedAt)
    && Array.isArray(v.cuts) && v.cuts.length <= 1000 && v.cuts.every((n) => number(n, 0, v.duration as number))
    && Array.isArray(v.segments) && v.segments.length <= 1000 && v.segments.every((s) => object(s) && number(s.start) && number(s.end) && (s.end as number) > (s.start as number) && (s.end as number) <= (v.duration as number) + 0.1 && ["hook", "body", "cta"].includes(String(s.role)) && string(s.note) && optional(s.thumb, (t) => typeof t === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(t) && t.length <= 100000));
}

export function validRunPatch(body: unknown): boolean {
  return object(body) && optional(body.hook, hook) && optional(body.demo, demo) && optional(body.texts, texts)
    && optional(body.sounds, (v) => Array.isArray(v) && v.every(object))
    && optional(body.productScreens, (v) => Array.isArray(v) && v.length <= 5 && v.every((x) => typeof x === "string" && /^[0-9a-f-]{36}\.(png|jpe?g|webp|mp4|mov|webm)$/i.test(x)))
    && optional(body.productNotes, (v) => typeof v === "string" && v.length <= 2000)
    && optional(body.productKind, (v) => v === "app" || v === "web" || v === "other" || v === "skip")
    && optional(body.project, (v) => nullable(v, (p) => object(p) && Array.isArray(p.texts) && (Array.isArray(p.clips) || Array.isArray(p.slots))));
}
