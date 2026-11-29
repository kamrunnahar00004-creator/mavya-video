"use client";
import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
const posters = new Map<string, string>();
const empty = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='720' height='1280'/%3E";
/** Reuse an already decoded frame as a poster; never fetch a second video or post-process a hook. */
export function MediaVideo({ src, poster, preload = "metadata", onLoadedData, ref, ...props }: ComponentProps<"video">) {
  // A paused video at exactly 0 keeps showing its poster (an empty picture here) instead of its first frame, so 0.0
  // looked blank in every clip editor (founder 2026-11-29; seen in Chrome). Whenever it has a frame and sits paused at
  // 0, it moves to its first millisecond, which shows that frame. Native listeners: a seek back to 0 later (Undo, the
  // playhead) is caught too.
  const own = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const v = own.current;
    // A poster the caller chose stays until Play (Codex 2026-11-29); only the empty stand-in is replaced.
    if (!v || poster) return;
    const show = () => { if (v.paused && v.currentTime < 0.0005 && v.readyState >= 2) v.currentTime = 0.001; };
    show();
    v.addEventListener("loadeddata", show);
    v.addEventListener("seeked", show);
    return () => { v.removeEventListener("loadeddata", show); v.removeEventListener("seeked", show); };
  }, [src, poster]);
  // Stable while the caller's ref is, and hands back a cleanup (React 19), so the caller's own cleanup runs and a stable
  // ref is never reset on a re-render (Codex 2026-11-29).
  const setRef = useCallback((el: HTMLVideoElement | null) => {
    own.current = el;
    if (typeof ref === "function") {
      const undo = ref(el);
      return () => { own.current = null; if (typeof undo === "function") undo(); else ref(null); };
    }
    if (ref) (ref as React.RefObject<HTMLVideoElement | null>).current = el;
    return () => { own.current = null; if (ref) (ref as React.RefObject<HTMLVideoElement | null>).current = null; };
  }, [ref]);
  const [captured, setCaptured] = useState<{src: string; url: string} | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => { cleanup.current?.(); cleanup.current = null; }, [src]);
  const key = typeof src === "string" ? src : null;
  const cached = key ? posters.get(key) : undefined;
  return <video {...props} ref={setRef} src={src} preload={preload} poster={poster ?? (captured?.src === src ? captured?.url : cached) ?? empty} onLoadedData={event => {
    onLoadedData?.(event);
    if (poster || !key || posters.has(key)) return;
    const video = event.currentTarget;
    // A normal storage player has no canvas permission. Do not taint a canvas on every load, or fetch a second
    // video just for a poster. The decoded frame still displays; existing supplied posters remain preferred.
    if (!video.crossOrigin && !/^(blob:|data:)/.test(video.currentSrc || key)) return;
    cleanup.current?.();
    if (!video.videoWidth || !video.videoHeight) return;
    const grab = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = Math.min(320, video.videoWidth); canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
        const context = canvas.getContext("2d");
        if (!context) return;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        // A frame grabbed before it was decoded comes out as pure black; such a poster would show as a black box
        // (and as a black flash when the next clip starts). Keep the default poster instead.
        if (isBlank(context, canvas.width, canvas.height)) return;
        const url = canvas.toDataURL("image/jpeg", 0.75);
        if (posters.size >= 100) posters.delete(posters.keys().next().value!);
        posters.set(key, url); setCaptured({src: key, url});
      } catch { /* Cross-origin video without canvas permission still displays its decoded frame normally. */ }
    };
    // "loadeddata" can fire before the first frame is painted: wait for a presented frame when the browser can say so.
    const rvfc = (video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback;
    if (rvfc) {
      let done = false;
      const once = () => {
        if (done) return;
        done = true; clearTimeout(timer);
        video.cancelVideoFrameCallback?.(frame);
        grab();
      };
      const frame = rvfc.call(video, once);
      const timer = setTimeout(once, 400);
      cleanup.current = () => { done = true; clearTimeout(timer); video.cancelVideoFrameCallback?.(frame); };
    } else grab();
  }} />;
}

/** Every sampled pixel is (near) pure black: an undecoded frame, not a picture. */
function isBlank(context: CanvasRenderingContext2D, w: number, h: number): boolean {
  try {
    const { data } = context.getImageData(0, 0, w, h);
    for (let i = 0; i < data.length; i += 4 * 97) if (data[i] > 8 || data[i + 1] > 8 || data[i + 2] > 8) return false;
    return true;
  } catch {
    return false;
  }
}
