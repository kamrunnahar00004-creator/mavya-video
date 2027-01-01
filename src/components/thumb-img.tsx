"use client";
import { useEffect, useRef, useState } from "react";
import { thumbOf } from "@/lib/thumb";

/**
 * A list's still picture of a stored video (thumbOf), never a video (founder 2026-11-09). A picture not made yet (a big
 * clip waiting for its light copy) is tried again after 1.5, 3, 5, 10 and 20 s (live test 2027-01-01: a fresh upload's
 * picture is usually ready in a second or two, and the old first retry at 5 s left black boxes); then a plain tile.
 * While it loads, the tile pulses. A new `src` starts afresh.
 * Not eager: the picture is asked for only when its tile is on screen or near it (founder 2026-12-05, My files asked
 * for 30 pictures at once on opening; the browser's own lazy loading starts far below the screen).
 */
const RETRY_MS = [1_500, 3_000, 5_000, 10_000, 20_000];

export function ThumbImg({ src, className, eager }: { src: string; className?: string; eager?: boolean }) {
  const [state, setState] = useState({ src, tries: 0 });
  const tries = state.src === src ? state.tries : 0;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [near, setNear] = useState(Boolean(eager));
  const [loaded, setLoaded] = useState<string | null>(null);
  const spot = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (near) return;
    const el = spot.current;
    if (!el || typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  // A retry waiting for another clip's picture is dropped.
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); timer.current = null; }, [src]);
  const thumb = thumbOf(src);
  if (tries > RETRY_MS.length || !thumb) return <span className={`bg-raised ${className ?? ""}`} />;
  // Block, so the caller's width and shape size it before the picture comes (Codex 2026-12-05: inline, it collapsed).
  if (!near) return <span ref={spot} className={`block bg-raised ${className ?? ""}`} />;
  const retry = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState({ src, tries: tries + 1 }), RETRY_MS[tries]);
  };
  const key = `${src}|${tries}`;
  // eslint-disable-next-line @next/next/no-img-element
  return <img key={key} src={tries ? `${thumb}?try=${tries}` : thumb} alt="" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" onError={retry} onLoad={() => setLoaded(key)}
    className={`${loaded === key ? "" : "animate-pulse bg-white/15"} ${className ?? ""}`} />;
}
