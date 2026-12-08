"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Crop, FolderOpen, Loader2, Monitor, Smartphone } from "lucide-react";
import { MediaVideo } from "@/components/media-video";
import { WarmthFilter, useSoundUnlocked } from "@/components/run-preview";
import { fullAdjust, motionAt, panBy, setMotion, videoStyle } from "@/lib/adjust";
import { uid, uploadFile } from "@/lib/client";
import { type Box, type ClipLayer, type Corner, type Preset, type Side, MAX_LAYERS, boxOf, cropLayer, cropOf, layerFileAt, layerShows, layerSpeed, moveLayer, newLayer, presetOf, resizeLayer } from "@/lib/layers";
import { previewOf } from "@/lib/media-preview";

/**
 * Photos and videos over a clip ("Add photos/videos", founder 2026-11-29). The box on the preview: drag to move
 * (snaps to the frame's edges and centre), corners to resize (never stretched), and in Crop mode the sides cut the
 * picture. Plain media, no border. A video plays with the clip, with its own sound.
 */

type Guides = { v: number | null; h: number | null };

/** The media inside its box: the crop shown by placing the whole picture so only the kept part is inside. */
function LayerMedia({ layer, rel, playing }: { layer: ClipLayer; rel: number; playing: boolean }) {
  const place = cropPlacement(layer);
  const file = layerFileAt(layer, rel);
  return (
    <div className="absolute inset-0" style={videoStyle(layer.adjust, file)}>
      {layer.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/media/${layer.mediaId}`} alt="" draggable={false} className="pointer-events-none absolute max-w-none select-none" style={place} />
      ) : (
        <LayerVideo src={previewOf(`/api/media/${layer.mediaId}`)} at={file} playing={playing} rate={layerSpeed(layer)} volume={fullAdjust(layer.adjust).volume / 100} style={place} />
      )}
    </div>
  );
}

/** A layer's video on the clip's clock: follows the playhead when paused, plays (with its sound) when the clip plays. */
function LayerVideo({ src, at, playing, rate, volume, style }: { src: string; at: number; playing: boolean; rate: number; volume: number; style: React.CSSProperties }) {
  const ref = useRef<HTMLVideoElement>(null);
  const unlocked = useSoundUnlocked();
  const atRef = useRef(at);
  useEffect(() => { atRef.current = at; }, [at]);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.volume = Math.max(0, Math.min(1, volume));
    v.muted = !playing || volume <= 0 || !unlocked;
  }, [volume, playing, unlocked]);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.playbackRate = rate;
    // On the clip's clock at the new speed (a small drift would otherwise stay for the rest of the play).
    if (v.readyState >= 1) v.currentTime = atRef.current;
  }, [rate]);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) {
      if (Math.abs(v.currentTime - atRef.current) > 0.25) v.currentTime = atRef.current;
      void v.play().catch(() => undefined);
    } else v.pause();
  }, [playing]);
  useEffect(() => {
    const v = ref.current;
    if (!v || v.readyState < 1) return;
    if (!playing) {
      // Paused: on the playhead's frame.
      if (Math.abs(v.currentTime - at) > 0.04) v.currentTime = at;
      return;
    }
    // Playing (founder 2026-11-29: smooth): a small drift is closed by running a touch faster or slower, never by a
    // jump (a seek stutters); only a large one (a loop, a stall) jumps.
    const drift = at - v.currentTime;
    if (Math.abs(drift) > 0.25) { v.currentTime = at; v.playbackRate = rate; return; }
    const want = Math.abs(drift) < 0.03 ? rate : rate * (1 + Math.max(-0.1, Math.min(0.1, drift * 0.6)));
    if (Math.abs(v.playbackRate - want) > 0.005) v.playbackRate = want;
  }, [at, playing, rate]);
  return (
    <MediaVideo
      ref={ref}
      src={src}
      muted
      playsInline
      preload="auto"
      onLoadedMetadata={(e) => { e.currentTarget.currentTime = atRef.current; e.currentTarget.playbackRate = rate; }}
      className="pointer-events-none absolute max-w-none"
      style={style}
    />
  );
}

/** Edit controls for a box on the frame (a photo or video on top, or a placed clip). */
export type BoxEdit<T extends Box> = {
  selected: boolean;
  cropping: boolean;
  onSelect: () => void;
  onChange: (b: T) => void;
  onGuides: (g: Guides) => void;
  onDelete?: () => void;
  /** A double-click (a placed clip: play it full screen). */
  onOpen?: () => void;
};

/** The grab inside a zoomed box (founder 2026-11-29, like CapCut): drag moves the picture, the ✥ handle the box. */
export type BoxPan = { zoom: number; at: { panX: number; panY: number }; onPan: (p: { panX: number; panY: number }) => void };

/**
 * A box on a preview, its picture inside (`children`, given the box as it is drawn). With `edit`: click selects it;
 * drag moves it (snapping to the frame's edges and centre); when selected, its corners resize it (never stretched)
 * and, in Crop mode, its sides crop. Zoomed (`pan`): a drag inside moves the picture, the ✥ handle moves the box.
 * Smooth (founder 2026-11-29: "smooth af"): while a drag lasts only this box redraws (its own draft and guide
 * lines); the change is handed over once, when it is let go.
 */
export function BoxFrame<T extends Box>({ box, label, shows = true, edit, pan, live = false, children }: { box: T; label: string; shows?: boolean; edit?: BoxEdit<T>; pan?: BoxPan; /** Hand each frame's change over too (its picture is drawn elsewhere, so it must follow the drag). */ live?: boolean; children: React.ReactNode | ((b: T) => React.ReactNode) }) {
  const [draft, setDraft] = useState<T | null>(null);
  const [lines, setLines] = useState<Guides>({ v: null, h: null });
  const [dragging, setDragging] = useState(false);
  // The saved box arrived after a drag: the draft gives way (never a frame of the old place in between).
  const [seenBox, setSeenBox] = useState(box);
  if (seenBox !== box) {
    setSeenBox(box);
    if (draft && !dragging) setDraft(null);
  }
  const cur = draft ?? box;
  const b = boxOf(cur);
  const zoomed = Boolean(pan && pan.zoom > 0);
  function drag(e: React.PointerEvent<HTMLElement>, asked: "move" | "box" | Corner | Side) {
    if (!edit) return;
    e.preventDefault();
    e.stopPropagation();
    edit.onSelect();
    const holder = e.currentTarget.closest("[data-layer-frame]") as HTMLElement | null;
    const frame = holder?.getBoundingClientRect();
    if (!frame) return;
    // Zoomed: inside the box grabs the picture; the ✥ handle ("box") moves the box.
    // Only a selected one: the first press on a zoomed box selects it, the next grabs its picture.
    const mode = asked === "move" && zoomed && edit.selected ? "pan" : asked === "box" ? "move" : asked;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not every element can capture */ }
    const start = box;
    const startPan = pan?.at ?? { panX: 0, panY: 0 };
    const boxPx = { w: (b.w / 100) * frame.width, h: (b.h / 100) * frame.height };
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    let last: T | null = null;
    let raf = 0;
    let queued: PointerEvent | null = null;
    const apply = () => {
      raf = 0;
      const ev = queued;
      if (!ev) return;
      queued = null;
      const dx = ((ev.clientX - sx) / frame.width) * 100;
      const dy = ((ev.clientY - sy) / frame.height) * 100;
      // Alt turns snapping off for a fine placement.
      const snap = !ev.altKey;
      if (mode === "pan") {
        if (pan) pan.onPan(panBy(pan.zoom, ev.clientX - sx, ev.clientY - sy, boxPx.w, boxPx.h, startPan));
        return;
      }
      if (mode === "move") {
        const r = moveLayer(start, { x: start.x, y: start.y }, dx, dy, snap);
        last = r.layer;
        setLines(r.guides);
      } else if (mode === "nw" || mode === "ne" || mode === "sw" || mode === "se") {
        const r = resizeLayer(start, mode, dx, dy, snap);
        last = r.layer;
        setLines(r.guides);
      } else {
        last = cropLayer(start, mode, mode === "l" || mode === "r" ? dx : dy);
      }
      setDraft(last);
      if (live && last) edit.onChange(last);
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      if (!moved) { moved = true; setDragging(true); }
      // At most once per screen frame.
      queued = ev;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (raf) { cancelAnimationFrame(raf); apply(); }
      setLines({ v: null, h: null });
      setDragging(false);
      // The change, once (the draft stays drawn until the saved box comes back).
      if (last) edit.onChange(last);
      // After a drag, the click its release makes (wherever it lands) selects nothing (Codex 2026-11-29: releasing a
      // crop edge over the clip selected the clip and left Crop).
      if (moved) {
        const swallow = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
        window.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }
  const sel = Boolean(edit?.selected);
  const corner = "absolute z-10 h-3.5 w-3.5 rounded-full border-2 border-accent bg-white shadow";
  const side = "absolute z-10 rounded-full bg-white shadow ring-2 ring-accent";
  return (
    <>
      <div
        role={edit ? "button" : undefined}
        tabIndex={edit ? 0 : undefined}
        aria-label={edit ? label : undefined}
        title={edit && !sel ? "Click to select. Drag to move." : edit && zoomed ? "Drag to move the picture. Drag the handle on top to move the box." : undefined}
        onPointerDown={(e) => drag(e, "move")}
        onClick={(e) => { if (!edit) return; e.stopPropagation(); if (e.detail >= 2) edit.onOpen?.(); }}
        onKeyDown={(e) => {
          if (!edit) return;
          if ((e.key === "Delete" || e.key === "Backspace") && edit.onDelete) { e.preventDefault(); e.stopPropagation(); edit.onDelete(); }
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); edit.onSelect(); }
        }}
        className={`absolute ${edit ? `${sel && zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-move"} touch-none select-none outline-none` : "pointer-events-none"} ${shows ? "" : "invisible"} ${dragging ? "will-change-[left,top,width,height]" : ""}`}
        style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}
      >
        <div className="absolute inset-0 overflow-hidden">{typeof children === "function" ? children(cur) : children}</div>
        {/* Selected: a thick border with a dark edge, clear on bright and dark video alike (founder 2026-11-29). */}
        {edit && <span aria-hidden className={`pointer-events-none absolute inset-0 ${sel ? "outline outline-[3px] outline-accent shadow-[0_0_0_5px_rgba(0,0,0,0.35)]" : "hover:outline-dashed hover:outline-2 hover:outline-white/80"}`} />}
        {sel && zoomed && (
          <span role="button" aria-label="Move the box" title="Drag to move the box" onPointerDown={(e) => drag(e, "box")}
            className="absolute left-1/2 top-1.5 z-10 flex h-6 w-6 -translate-x-1/2 cursor-move touch-none items-center justify-center rounded-full bg-accent text-[13px] text-white shadow">
            ✥
          </span>
        )}
        {sel && !edit?.cropping && (["nw", "ne", "sw", "se"] as Corner[]).map((c) => (
          <span key={c} aria-label="Resize" onPointerDown={(e) => drag(e, c)}
            className={`${corner} ${c === "nw" ? "-left-2 -top-2 cursor-nwse-resize" : c === "ne" ? "-right-2 -top-2 cursor-nesw-resize" : c === "sw" ? "-bottom-2 -left-2 cursor-nesw-resize" : "-bottom-2 -right-2 cursor-nwse-resize"}`} />
        ))}
        {sel && edit?.cropping && (["l", "r", "t", "b"] as Side[]).map((sd) => (
          <span key={sd} aria-label="Crop" onPointerDown={(e) => drag(e, sd)}
            className={`${side} ${sd === "l" ? "-left-1 top-1/2 h-6 w-2 -translate-y-1/2 cursor-ew-resize" : sd === "r" ? "-right-1 top-1/2 h-6 w-2 -translate-y-1/2 cursor-ew-resize" : sd === "t" ? "-top-1 left-1/2 h-2 w-6 -translate-x-1/2 cursor-ns-resize" : "-bottom-1 left-1/2 h-2 w-6 -translate-x-1/2 cursor-ns-resize"}`} />
        ))}
      </div>
      {/* Snap lines while dragging (drawn here, so the editor does not redraw for them). */}
      <SnapGuides guides={lines} />
    </>
  );
}

/** Where the whole picture sits inside its box so only its kept part (the crop) shows. */
export function cropPlacement(b: Pick<Box, "crop">): React.CSSProperties {
  const [cl, ct, cr, cb] = cropOf(b);
  return { left: `${(-cl / (1 - cl - cr)) * 100}%`, top: `${(-ct / (1 - ct - cb)) * 100}%`, width: `${100 / (1 - cl - cr)}%`, height: `${100 / (1 - ct - cb)}%`, maxWidth: "none" };
}

/**
 * One photo or video on a preview. With `edit`: click selects it; drag moves it; when selected, its corners resize
 * and, in Crop mode, its sides crop. The box stays mounted while hidden, so a video is loaded when its time comes.
 */
export function LayerBox({ layer, rel, playing, edit }: { layer: ClipLayer; rel: number; playing: boolean; edit?: BoxEdit<ClipLayer> & { onDelete: () => void } }) {
  const shows = layerShows(layer, rel);
  // Zoomed: a drag inside moves its picture (its pan at the playhead, keyframes kept), like a clip's.
  const file = layerFileAt(layer, rel);
  const m = motionAt(layer.adjust, file);
  const pan: BoxPan | undefined = edit && m.zoom > 0 ? { zoom: m.zoom, at: { panX: m.panX, panY: m.panY }, onPan: (p) => edit.onChange({ ...layer, adjust: setMotion(layer.adjust, file, p) }) } : undefined;
  return (
    <>
      <WarmthFilter adjust={layer.adjust} />
      <BoxFrame box={layer} label={`${layer.kind === "image" ? "Photo" : "Video"} on top: ${layer.name}`} shows={shows} edit={edit} pan={pan}>
        {(b) => <LayerMedia layer={b} rel={rel} playing={playing && shows} />}
      </BoxFrame>
    </>
  );
}

/** Thin lines across the frame where a dragged box snapped (its edge or centre on the frame's edge or centre). */
export function SnapGuides({ guides }: { guides: Guides }) {
  return (
    <>
      {guides.v !== null && <span aria-hidden className="pointer-events-none absolute inset-y-0 z-30 w-px -translate-x-1/2 bg-accent" style={{ left: `${guides.v}%` }} />}
      {guides.h !== null && <span aria-hidden className="pointer-events-none absolute inset-x-0 z-30 h-px -translate-y-1/2 bg-accent" style={{ top: `${guides.h}%` }} />}
    </>
  );
}

/** A clip's photos and videos on a preview that only plays (the whole video, fullscreen). */
export function ClipLayers({ layers, rel, playing }: { layers: ClipLayer[]; rel: number; playing: boolean }) {
  return <>{layers.map((l) => <LayerBox key={l.id} layer={l} rel={rel} playing={playing} />)}</>;
}

/** A photo's or video's shape and length, read in the browser (no upload needed to place it). */
export function measureMedia(src: string, kind: "video" | "image"): Promise<{ ratio: number; seconds?: number }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), 30_000);
    if (kind === "image") {
      const img = new Image();
      img.onload = () => { clearTimeout(timer); resolve({ ratio: img.naturalWidth / Math.max(1, img.naturalHeight) }); };
      img.onerror = () => { clearTimeout(timer); reject(new Error("image")); };
      img.src = src;
      return;
    }
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => { clearTimeout(timer); resolve({ ratio: v.videoWidth / Math.max(1, v.videoHeight), seconds: Number.isFinite(v.duration) ? v.duration : undefined }); v.removeAttribute("src"); v.load(); };
    v.onerror = () => { clearTimeout(timer); reject(new Error("video")); };
    v.src = src;
  });
}

/** A file already uploaded (My files, the phone) as a new layer over a clip of length `clipLen`. */
export async function layerFromMedia(media: { mediaId: string; kind: "video" | "image"; name: string }, clipLen: number): Promise<ClipLayer> {
  const m = await measureMedia(media.kind === "video" ? previewOf(`/api/media/${media.mediaId}`) : `/api/media/${media.mediaId}`, media.kind);
  return newLayer({ ...media, ...m }, clipLen, uid());
}

const IMAGE_TYPES = ["image/png", "image/jpeg"];
const kindOf = (type: string): "video" | "image" | null => (type.startsWith("video/") ? "video" : IMAGE_TYPES.includes(type) ? "image" : null);

/**
 * The camera button beside a clip's settings button (founder 2026-11-29: an icon, its name on hover). Three ways in:
 * this computer, the phone (QR code), or My files (the panel on the right). It goes over the whole clip, centred.
 */
export function AddLayerButton({ count, clipLen, onAdd, onPhone, onFiles }: { count: number; clipLen: number; onAdd: (l: ClipLayer) => void; onPhone?: () => void; onFiles?: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = count >= MAX_LAYERS;
  const item = "flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-text hover:bg-raised";
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    // A press anywhere else (the settings button, the video, any other place) closes it (founder 2026-11-29).
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", outside, true);
    return () => { window.removeEventListener("keydown", close); window.removeEventListener("pointerdown", outside, true); };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        disabled={full || busy}
        onClick={() => { setError(null); setOpen((o) => !o); }}
        aria-expanded={open}
        aria-label="Add photos/videos"
        title={full ? `Up to ${MAX_LAYERS} photos and videos per clip` : "Add photos/videos"}
        className={`flex h-10 w-10 items-center justify-center rounded-xl border disabled:opacity-50 ${open ? "border-accent bg-accent-tint text-accent" : "border-line bg-panel text-muted hover:border-line-strong hover:text-text"}`}
      >
        {busy ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Camera className="h-[18px] w-[18px]" />}
      </button>
      {open && (
        <div className="absolute left-0 top-12 z-40 w-52 rounded-xl border border-line bg-panel p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.18)]">
          <label className={item}>
            <Monitor className="h-4 w-4" />
            Computer
            <input
              type="file"
              accept="video/*,image/png,image/jpeg"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                setOpen(false);
                if (!f) return;
                const kind = kindOf(f.type);
                if (!kind) return setError("Use a video, or a PNG or JPG photo.");
                setBusy(true);
                const local = URL.createObjectURL(f);
                try {
                  const [{ mediaId }, m] = await Promise.all([uploadFile(f, true), measureMedia(local, kind)]);
                  onAdd(newLayer({ mediaId, kind, name: f.name, ...m }, clipLen, uid()));
                } catch {
                  setError("Couldn't add it. Try again.");
                } finally {
                  URL.revokeObjectURL(local);
                  setBusy(false);
                }
              }}
            />
          </label>
          {onPhone && (
            <button type="button" onClick={() => { setOpen(false); onPhone(); }} className={item}>
              <Smartphone className="h-4 w-4" />
              Phone
            </button>
          )}
          {onFiles && (
            <button type="button" onClick={() => { setOpen(false); onFiles(); }} className={item}>
              <FolderOpen className="h-4 w-4" />
              My files
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="absolute left-0 top-12 w-52 text-[12.5px] font-medium text-[#b42318]">{error}</p>}
    </div>
  );
}

type Place = "free" | Preset;
const PLACES: { id: Place; label: string; tip: string }[] = [
  { id: "free", label: "On top", tip: "A box over the clip: drag it, drag a corner to resize" },
  { id: "full", label: "Full", tip: "Fill the whole screen" },
  { id: "top", label: "Top half", tip: "Fill the top half (split screen)" },
  { id: "bottom", label: "Bottom half", tip: "Fill the bottom half (split screen)" },
];

/** Where the selected photo or video sits, first in its settings: one of four places, plus Crop. */
export function LayerPlacement({ box, cropping, onPlace, onCrop }: { /** None: Full (a clip covering the frame). */ box: Box | undefined; cropping: boolean; onPlace: (p: Place) => void; onCrop: () => void }) {
  const on: Place = box ? presetOf(box) ?? "free" : "full";
  // A dropdown, not a row of buttons (founder 2026-11-29: the row overflowed), and Crop beside it.
  return (
    <div className="space-y-1.5">
      {/* Wraps in a narrow settings column: Crop drops under, the dropdown keeps room to show its choice (founder
          2026-12-08: it showed "F" for Full). */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-[150px] flex-1 items-center gap-2">
          <span className="text-[14px] font-medium text-text">Place</span>
          <select
            aria-label="Place"
            value={on}
            onChange={(e) => onPlace(e.target.value as Place)}
            title={PLACES.find((p) => p.id === on)?.tip}
            className="h-9 min-w-[96px] flex-1 cursor-pointer rounded-lg border border-line bg-panel px-2.5 py-1.5 text-[14px] font-semibold text-text outline-none hover:border-line-strong focus:border-accent"
          >
            {PLACES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <button type="button" onClick={onCrop} aria-pressed={cropping} title="Cut its edges: drag the white bars on its sides"
          className={`flex h-9 shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[14px] font-semibold ${cropping ? "border-accent bg-accent-tint text-accent" : "border-line bg-panel text-text hover:border-line-strong"}`}>
          <Crop className="h-3.5 w-3.5" />
          Crop
        </button>
      </div>
      {cropping && <p className="text-[12px] text-soft">Drag the white bars on its sides to cut the edges.</p>}
    </div>
  );
}
