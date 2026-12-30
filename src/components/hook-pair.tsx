"use client";

import { useEffect, useRef, useState } from "react";

export type HookSide = { src: string; poster: string; label: string };
export type HookPairData = { before: HookSide; after: HookSide };

/** How many times a pair plays before the slideshow moves to the next one. */
export const PLAYS_PER_PAIR = 2;

/**
 * Landing hero: viral hooks next to the same hooks made in Mavya, one pair at a time, with square dots to pick one.
 * Each pair plays PLAYS_PER_PAIR times, then the next one shows, forever. Picking a dot jumps to that pair and the
 * rotation carries on from there (founder 2026-12-14: it must never stop; it used to freeze on a still frame after a
 * dot was picked).
 */
export function HookSlides({ pairs }: { pairs: HookPairData[] }) {
  const [index, setIndex] = useState(0);
  // Set while a tap on a link to /start is leaving this page: no new video downloads start (2026-12-30, see HookPair).
  const leaving = useRef(false);
  const pair = pairs[index];
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <HookPair key={index} {...pair} leaving={leaving} onDone={() => setIndex((i) => (i + 1) % pairs.length)} />
      <div className="flex gap-5" role="group" aria-label="Examples">
        {pairs.map((p, i) => (
          <button
            key={p.after.src}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Example ${i + 1}: ${p.before.label}`}
            aria-current={i === index}
            className={`relative h-3 w-3 border-2 border-ink transition-colors before:absolute before:-inset-x-3 before:-inset-y-[18px] before:content-[''] ${i === index ? "bg-accent" : "bg-panel hover:bg-line"}`}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * A viral hook and the same hook made in Mavya, side by side in one card, played in lockstep.
 * Both clips are the same length; when the original ends, both restart together so they never drift apart.
 * Plays only while on screen and the tab is visible; stays two still pictures for people who prefer reduced motion.
 */
function HookPair({ before, after, onDone, leaving }: HookPairData & { onDone: () => void; leaving: React.RefObject<boolean> }) {
  const a = useRef<HTMLVideoElement>(null);
  const b = useRef<HTMLVideoElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    const va = a.current, vb = b.current;
    if (!va || !vb || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    let plays = 0;
    const both = (fn: (v: HTMLVideoElement) => void) => { fn(va); fn(vb); };
    const live = () => visible && !document.hidden;
    // Attach both files on first view, then play only once both can, so a slower download does not put one behind.
    // Any later "canplay" (first load, or recovery after a stall) tries again, so nothing stays stuck paused.
    const start = () => {
      if (leaving.current) return;
      both((v) => { if (!v.getAttribute("src")) { v.preload = "auto"; v.src = v.dataset.src ?? ""; v.load(); } });
      if (va.readyState >= 3 && vb.readyState >= 3) both((v) => { if (v.paused) void v.play().catch(() => undefined); });
    };
    const onReady = () => { if (live()) start(); };
    // The original keeps the clock: if the copy drifts (a stall, a dropped frame), snap it back.
    const follow = () => { if (Math.abs(vb.currentTime - va.currentTime) > 0.12) vb.currentTime = va.currentTime; };
    const restart = () => both((v) => { v.currentTime = 0; });
    const onEnd = () => {
      plays += 1;
      if (plays >= PLAYS_PER_PAIR) { finish(); return; }
      restart();
      if (live()) start();
    };
    // Rewind only when it comes back into view, not on every threshold crossing while it stays visible.
    const io = new IntersectionObserver(([e]) => {
      const was = visible;
      visible = e.isIntersecting;
      if (visible && !was && !document.hidden) { restart(); start(); }
      else if (!visible) both((v) => v.pause());
    }, { threshold: 0.33 });
    const hide = () => { if (document.hidden) both((v) => v.pause()); else if (visible) start(); };
    // Never stuck on a still picture (founder 2026-12-14: the slideshow must never stop; Codex 2026-12-14). Once a
    // second while it is on screen and the tab is visible: if the original's clock has not moved, count it. A clip
    // that failed to load moves on after 4 such seconds; one that has loaded but does not play (the phone refused
    // autoplay, e.g. Low Power Mode) after 8; one still downloading after 30, so a slow phone is not skipped past.
    // Offscreen or hidden time never counts, so the picked example is still there on return.
    // finish() runs once per pair, so "ended" and the watchdog can never both advance it.
    let finished = false;
    const finish = () => { if (finished) return; finished = true; done.current(); };
    let errored = false;
    let stuck = 0;
    let last = -1;
    const onError = () => { errored = true; };
    const watchdog = setInterval(() => {
      if (!live() || leaving.current) { stuck = 0; return; }
      const t = va.currentTime;
      stuck = t !== last ? 0 : stuck + 1;
      last = t;
      const loaded = va.readyState >= 3 && vb.readyState >= 3;
      if (stuck >= (errored ? 4 : loaded ? 8 : 30)) finish();
    }, 1000);
    // Bug 2026-12-30: on a slow phone, a tap on "Make my viral reel" while these clips were downloading waited for
    // them (1.5 to 4 s before /start showed). On a click of any link to /start, stop the downloads so /start gets the
    // connection. Still on this page 3 s later (the tap did not leave): play again, nothing stays stuck.
    let resume = 0;
    // On the click, never the touch (bug 2026-12-30): iPhone drops a tap when the page changes during the touch itself.
    const leave = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('a[href^="/start"]')) return;
      leaving.current = true;
      both((v) => { v.pause(); if (v.getAttribute("src")) { v.removeAttribute("src"); v.load(); } });
      clearTimeout(resume);
      resume = window.setTimeout(() => { leaving.current = false; if (live()) start(); }, 3000);
    };
    document.addEventListener("click", leave, true);
    va.addEventListener("ended", onEnd);
    both((v) => v.addEventListener("error", onError));
    va.addEventListener("timeupdate", follow);
    both((v) => v.addEventListener("canplay", onReady));
    io.observe(va);
    document.addEventListener("visibilitychange", hide);
    return () => {
      va.removeEventListener("ended", onEnd);
      both((v) => v.removeEventListener("error", onError));
      clearInterval(watchdog);
      va.removeEventListener("timeupdate", follow);
      both((v) => v.removeEventListener("canplay", onReady));
      io.disconnect();
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("click", leave, true);
      clearTimeout(resume);
      // Never hand a stopped state to the next example (Codex 2026-12-30): a switch inside the 3 s would block it for good.
      if (resume) leaving.current = false;
      both((v) => v.pause());
    };
  }, [leaving]);
  return (
    <div data-hook-pair className="grid w-full grid-cols-2 gap-[2px] overflow-hidden border-2 border-ink bg-ink shadow-[6px_6px_0_var(--ink)]">
      {[{ side: before, ref: a }, { side: after, ref: b }].map(({ side, ref }, i) => (
        <figure key={side.src} className="relative aspect-[9/16] bg-black">
          <video ref={ref} data-src={side.src} poster={side.poster} muted playsInline preload="none" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
          <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pb-2.5 pt-10 text-[11px] font-semibold text-white sm:px-3 sm:pb-3 sm:text-[13px]">
            <span className={i === 1 ? "text-[#8fd0ff]" : "text-white/70"}>{i === 0 ? "Before" : "After"}</span>
            <span className="block text-white">{side.label}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
