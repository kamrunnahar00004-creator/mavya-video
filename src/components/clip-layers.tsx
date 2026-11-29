"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crop, FolderOpen, ImagePlus, Loader2, Trash2, Upload, X } from "lucide-react";
import { MediaVideo } from "@/components/media-video";
import { WarmthFilter, useSoundUnlocked } from "@/components/run-preview";
import { fullAdjust, videoStyle } from "@/lib/adjust";
import { uid, uploadFile } from "@/lib/client";
import { type ClipLayer, type Corner, type Preset, type Side, MAX_LAYERS, boxOf, cropLayer, cropOf, layerFileAt, layerShows, moveLayer, newLayer, presetOf, resizeLayer } from "@/lib/layers";
import { previewOf } from "@/lib/media-preview";
import type { Asset } from "@/lib/types";

/**
 * Photos and videos over a clip ("Add photos/videos", founder 2026-11-29). The box on the preview: drag to move
 * (snaps to the frame's edges and centre), corners to resize (never stretched), and in Crop mode the sides cut the
 * picture. Plain media, no border. A video plays with the clip, with its own sound.
 */

type Guides = { v: number | null; h: number | null };

/** The media inside its box: the crop shown by placing the whole picture so only the kept part is inside. */
function LayerMedia({ layer, rel, playing }: { layer: ClipLayer; rel: number; playing: boolean }) {
  const [cl, ct, cr, cb] = cropOf(layer);
  const place: React.CSSProperties = { left: `${(-cl / (1 - cl - cr)) * 100}%`, top: `${(-ct / (1 - ct - cb)) * 100}%`, width: `${100 / (1 - cl - cr)}%`, height: `${100 / (1 - ct - cb)}%` };
  const file = layerFileAt(layer, rel);
  return (
    <div className="absolute inset-0" style={videoStyle(layer.adjust, file)}>
      {layer.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/media/${layer.mediaId}`} alt="" draggable={false} className="pointer-events-none absolute max-w-none select-none" style={place} />
      ) : (
        <LayerVideo src={previewOf(`/api/media/${layer.mediaId}`)} at={file} playing={playing} volume={fullAdjust(layer.adjust).volume / 100} style={place} />
      )}
    </div>
  );
}

/** A layer's video on the clip's clock: follows the playhead when paused, plays (with its sound) when the clip plays. */
function LayerVideo({ src, at, playing, volume, style }: { src: string; at: number; playing: boolean; volume: number; style: React.CSSProperties }) {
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
    if (playing) {
      if (Math.abs(v.currentTime - atRef.current) > 0.25) v.currentTime = atRef.current;
      void v.play().catch(() => undefined);
    } else v.pause();
  }, [playing]);
  useEffect(() => {
    const v = ref.current;
    if (!v || v.readyState < 1) return;
    // Paused: on the playhead's frame. Playing: only real drift is corrected (a jump would stutter).
    if (playing ? Math.abs(v.currentTime - at) > 0.35 : Math.abs(v.currentTime - at) > 0.04) v.currentTime = at;
  }, [at, playing]);
  return (
    <MediaVideo
      ref={ref}
      src={src}
      muted
      playsInline
      preload="auto"
      onLoadedMetadata={(e) => { e.currentTarget.currentTime = atRef.current; }}
      className="pointer-events-none absolute max-w-none"
      style={style}
    />
  );
}

/**
 * One photo or video on a preview. With `edit`: click selects it; drag moves it; when selected, its corners resize
 * and, in Crop mode, its sides crop. The box stays mounted while hidden, so a video is loaded when its time comes.
 */
export function LayerBox({ layer, rel, playing, edit }: {
  layer: ClipLayer;
  /** Clip time now (seconds from the clip's start). */
  rel: number;
  playing: boolean;
  edit?: {
    selected: boolean;
    cropping: boolean;
    onSelect: () => void;
    onChange: (l: ClipLayer) => void;
    onGuides: (g: Guides) => void;
    onDelete: () => void;
  };
}) {
  const shows = layerShows(layer, rel);
  const b = boxOf(layer);
  function drag(e: React.PointerEvent<HTMLElement>, mode: "move" | Corner | Side) {
    if (!edit) return;
    e.preventDefault();
    e.stopPropagation();
    edit.onSelect();
    const frame = (e.currentTarget.closest("[data-layer-frame]") as HTMLElement | null)?.getBoundingClientRect();
    if (!frame) return;
    const start = layer;
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = ((ev.clientX - sx) / frame.width) * 100;
      const dy = ((ev.clientY - sy) / frame.height) * 100;
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      moved = true;
      // Alt turns snapping off for a fine placement.
      const snap = !ev.altKey;
      if (mode === "move") {
        const r = moveLayer(start, { x: start.x, y: start.y }, dx, dy, snap);
        edit.onGuides(r.guides);
        edit.onChange(r.layer);
      } else if (mode === "nw" || mode === "ne" || mode === "sw" || mode === "se") {
        const r = resizeLayer(start, mode, dx, dy, snap);
        edit.onGuides(r.guides);
        edit.onChange(r.layer);
      } else {
        edit.onChange(cropLayer(start, mode, mode === "l" || mode === "r" ? dx : dy));
      }
    };
    const up = () => {
      edit.onGuides({ v: null, h: null });
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }
  const sel = Boolean(edit?.selected);
  const corner = "absolute z-10 h-3 w-3 rounded-full border-2 border-accent bg-white shadow";
  const side = "absolute z-10 rounded-full bg-white shadow ring-2 ring-accent";
  return (
    <>
      <WarmthFilter adjust={layer.adjust} />
      <div
        role={edit ? "button" : undefined}
        tabIndex={edit ? 0 : undefined}
        aria-label={edit ? `${layer.kind === "image" ? "Photo" : "Video"} on top: ${layer.name}` : undefined}
        title={edit && !sel ? "Click to select. Drag to move." : undefined}
        onPointerDown={(e) => drag(e, "move")}
        onClick={(e) => edit && e.stopPropagation()}
        onKeyDown={(e) => {
          if (!edit) return;
          if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); edit.onDelete(); }
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); edit.onSelect(); }
        }}
        className={`absolute ${edit ? "cursor-move touch-none select-none outline-none" : "pointer-events-none"} ${shows ? "" : "invisible"}`}
        style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}
      >
        <div className="absolute inset-0 overflow-hidden">
          <LayerMedia layer={layer} rel={rel} playing={playing && shows} />
        </div>
        {edit && <span aria-hidden className={`pointer-events-none absolute inset-0 ${sel ? "outline outline-2 outline-accent" : "hover:outline-dashed hover:outline-[1.5px] hover:outline-white/80"}`} />}
        {sel && !edit?.cropping && (["nw", "ne", "sw", "se"] as Corner[]).map((c) => (
          <span key={c} aria-label="Resize" onPointerDown={(e) => drag(e, c)}
            className={`${corner} ${c === "nw" ? "-left-1.5 -top-1.5 cursor-nwse-resize" : c === "ne" ? "-right-1.5 -top-1.5 cursor-nesw-resize" : c === "sw" ? "-bottom-1.5 -left-1.5 cursor-nesw-resize" : "-bottom-1.5 -right-1.5 cursor-nwse-resize"}`} />
        ))}
        {sel && edit?.cropping && (["l", "r", "t", "b"] as Side[]).map((s) => (
          <span key={s} aria-label="Crop" onPointerDown={(e) => drag(e, s)}
            className={`${side} ${s === "l" ? "-left-1 top-1/2 h-6 w-2 -translate-y-1/2 cursor-ew-resize" : s === "r" ? "-right-1 top-1/2 h-6 w-2 -translate-y-1/2 cursor-ew-resize" : s === "t" ? "-top-1 left-1/2 h-2 w-6 -translate-x-1/2 cursor-ns-resize" : "-bottom-1 left-1/2 h-2 w-6 -translate-x-1/2 cursor-ns-resize"}`} />
        ))}
      </div>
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
function measure(src: string, kind: "video" | "image"): Promise<{ ratio: number; seconds?: number }> {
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

const IMAGE_TYPES = ["image/png", "image/jpeg"];
const kindOf = (type: string): "video" | "image" | null => (type.startsWith("video/") ? "video" : IMAGE_TYPES.includes(type) ? "image" : null);

/**
 * "Add photos/videos", next to a clip's settings button: upload one, or pick one from My files. It goes over the
 * whole clip, centred (src/lib/layers.ts newLayer).
 */
export function AddLayerButton({ count, clipLen, onAdd }: { count: number; clipLen: number; onAdd: (l: ClipLayer) => void }) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = count >= MAX_LAYERS;
  const add = async (media: { mediaId: string; kind: "video" | "image"; name: string }, local?: string) => {
    const m = await measure(local ?? (media.kind === "video" ? previewOf(`/api/media/${media.mediaId}`) : `/api/media/${media.mediaId}`), media.kind);
    onAdd(newLayer({ ...media, ...m }, clipLen, uid()));
  };
  return (
    <div className="relative">
      <button
        type="button"
        disabled={full || busy}
        onClick={() => { setError(null); setOpen((o) => !o); }}
        aria-expanded={open}
        title={full ? `Up to ${MAX_LAYERS} photos and videos per clip` : "Put a photo or video on top of this clip"}
        className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-panel px-3 text-[13px] font-semibold text-text hover:border-line-strong disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <ImagePlus className="h-[18px] w-[18px]" />}
        {busy ? "Adding..." : "Add photos/videos"}
      </button>
      {open && (
        <div className="absolute left-0 top-12 z-40 w-56 rounded-xl border border-line bg-panel p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.18)]">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-text hover:bg-raised">
            <Upload className="h-4 w-4" />
            Upload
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
                  const { mediaId } = await uploadFile(f, true);
                  await add({ mediaId, kind, name: f.name }, local);
                } catch {
                  setError("Couldn't add it. Try again.");
                } finally {
                  URL.revokeObjectURL(local);
                  setBusy(false);
                }
              }}
            />
          </label>
          <button type="button" onClick={() => { setOpen(false); setPicking(true); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-text hover:bg-raised">
            <FolderOpen className="h-4 w-4" />
            From My files
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-[#b42318]">{error}</p>}
      {picking && (
        <FilePicker
          onClose={() => setPicking(false)}
          onPick={async (a) => {
            setPicking(false);
            setBusy(true);
            try { await add({ mediaId: a.mediaId, kind: a.kind as "video" | "image", name: a.name }); } catch { setError("Couldn't add it. Try again."); } finally { setBusy(false); }
          }}
        />
      )}
    </div>
  );
}

/** The user's uploaded photos and videos (My files), newest first: click one to put it on top. */
function FilePicker({ onClose, onPick }: { onClose: () => void; onPick: (a: Asset) => void }) {
  const [items, setItems] = useState<Asset[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stop = false;
    void fetch("/api/assets", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((list: Asset[]) => {
      if (!stop) setItems(list.filter((a) => a.kind === "video" || (a.kind === "image" && /\.(jpg|png)$/.test(a.mediaId))));
    }).catch(() => { if (!stop) setFailed(true); });
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => { stop = true; window.removeEventListener("keydown", key); };
  }, [onClose]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="layer-pick-title" className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fade-in flex max-h-[80vh] w-full max-w-[560px] flex-col rounded-2xl bg-panel p-5 shadow-[0_24px_64px_rgba(15,23,42,0.35)]">
        <div className="flex items-center justify-between">
          <h2 id="layer-pick-title" className="text-[17px] font-bold">Pick a photo or video</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-soft hover:bg-raised hover:text-text" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 min-h-[160px] overflow-y-auto">
          {failed ? (
            <p className="text-[13.5px] text-muted">Couldn&apos;t load your files. Try again.</p>
          ) : !items ? (
            <div className="flex h-40 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted" /></div>
          ) : !items.length ? (
            <p className="text-[13.5px] text-muted">No photos or videos yet. Use Upload instead.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {items.map((a) => (
                <button key={a.mediaId} type="button" onClick={() => onPick(a)} title={a.name} className="group relative aspect-[9/16] overflow-hidden rounded-xl border border-line bg-raised hover:border-accent">
                  {a.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/media/${a.mediaId}`} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <MediaVideo src={`${previewOf(`/api/media/${a.mediaId}`)}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                  )}
                  <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-1 text-left text-[11px] font-semibold text-white">{a.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

const PRESET_LABEL: Record<Preset, string> = { full: "Full", top: "Top half", bottom: "Bottom half" };

/** Tools for the selected photo or video: place it (full, top or bottom half), crop, delete, done. */
export function LayerTools({ layer, cropping, onPreset, onCrop, onDelete, onDone }: { layer: ClipLayer; cropping: boolean; onPreset: (p: Preset) => void; onCrop: () => void; onDelete: () => void; onDone: () => void }) {
  const on = presetOf(layer);
  const btn = (active: boolean) => `rounded-lg border px-2.5 py-1.5 text-[12.5px] font-semibold ${active ? "border-accent bg-accent-tint text-accent" : "border-line bg-panel text-text hover:border-line-strong"}`;
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-panel px-4 pb-3.5 pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-semibold text-text">{layer.kind === "image" ? "Photo" : "Video"} on top</span>
        <span className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={onDelete} title="Delete it (Delete)" aria-label="Delete it" className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-text">
            <Trash2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={onDone} className="rounded-lg px-2 py-1 text-[12.5px] font-bold text-accent hover:bg-accent-tint">Done</button>
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(PRESET_LABEL) as Preset[]).map((p) => (
          <button key={p} type="button" onClick={() => onPreset(p)} className={btn(on === p)} title={p === "full" ? "Fill the whole screen" : `Fill the ${p} half (split screen)`}>
            {PRESET_LABEL[p]}
          </button>
        ))}
        <button type="button" onClick={onCrop} aria-pressed={cropping} className={`${btn(cropping)} flex items-center gap-1`} title="Drag its sides on the video to cut the edges">
          <Crop className="h-3.5 w-3.5" />
          Crop
        </button>
      </div>
      <p className="text-[12px] text-soft">{cropping ? "Drag the white bars on its sides to cut the edges." : "Drag it to move. Drag a corner to resize."}</p>
    </div>
  );
}
