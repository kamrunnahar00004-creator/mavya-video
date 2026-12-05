"use client";

/* "Pick a hook" slideshow (founder 2026-12-05) between the hero and the explainer, on a white band with hairline
   edges (blue and near-black bands both looked off).
   50 hand-picked library hooks (on-screen people picked to match the US audience, founder: "close to home"; real view
   counts from the library table) drift past on a loop, each playing a 2.8 s silent preview. A tile has a video only
   while it is on screen (a still image otherwise); the drift never stops (founder: continuous); reduced motion: no drift, no autoplay, scroll by hand. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const HOOKS = [["DcOiTp0xxTK", "5.6M"], ["Dd--YQOqo16", "5.0M"], ["DdCqlaoP67w", "4.8M"], ["DdLjyNctVi9", "3.6M"], ["DbHo7QFIvD4", "3.3M"], ["DWp_8nwCPSF", "1.8M"], ["DeDo3iHKIKh", "1.6M"], ["DajwiOOtvDL", "1.6M"], ["DaFCnEnNxTM", "1.6M"], ["Dd5IUdKphv8", "1.5M"], ["Da8y1bfqG4V", "1.4M"], ["DdCZhNzvbK2", "1.1M"], ["DZzQN_uKt5o", "1.1M"], ["Dd2QhtfoiVH", "839K"], ["DdprTHqpqo9", "828K"], ["DbyMLGeR6X3", "816K"], ["Dar4NYPNt5Z", "775K"], ["Da01AJnh_hI", "768K"], ["DaJtKjbNN1B", "765K"], ["DcxMcXbNUXx", "668K"], ["DeDoqKlNhTK", "664K"], ["Ddp57DeKBLM", "656K"], ["DTbW0LVEm8h", "651K"], ["DcTqzq1KhEQ", "651K"], ["DWuK12ejIqm", "592K"], ["DdyXeFvpr3w", "567K"], ["DWHSAyajDEQ", "529K"], ["DSYg10ZkvXk", "491K"], ["DeEcVfBKHA6", "458K"], ["DdQZ1NNNIZs", "453K"], ["DaBzNCqtACr", "443K"], ["DcZybqpRqfh", "443K"], ["Dbn8iNux_6X", "425K"], ["DcRMD5fJIdD", "414K"], ["DahXL7It-7K", "414K"], ["Dd7Q9U6tdj-", "392K"], ["Ddhz7IvySf_", "356K"], ["Dd-2_awNGyy", "338K"], ["DSYg0-XEqI3", "338K"], ["DczbLF7JC4H", "335K"], ["DTR2ioVjvUz", "317K"], ["Dc7gmPuBLj8", "294K"], ["DZ8__oTNbiZ", "260K"], ["DeDepLxNWBO", "254K"], ["DdR8ruEz7LQ", "249K"], ["Dal4KNut1oI", "248K"], ["DadCdcRKumj", "247K"], ["DXdEc03CX63", "245K"], ["DeKGf9wJnvF", "234K"], ["DeLibSEK8lY", "231K"]] as const;

export function LibraryStrip() {
  const band = useRef<HTMLElement>(null);
  // Speed (2026-12-05): drawing the 100 tiles while the page starts cost phones about 1 s of freeze, so the row is
  // drawn only once the band is near the screen and the page is idle. Until then an empty row holds its height.
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = band.current;
    if (!el) return;
    let idle = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(() => setNear(true), { timeout: 1500 }) : setTimeout(() => setNear(true), 300) as unknown as number;
    }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => { io.disconnect(); if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle); clearTimeout(idle); };
  }, []);
  // Tiles on screen right now (by position in the row). Only these get a video; the rest are still images.
  const [live, setLive] = useState<ReadonlySet<number>>(() => new Set());
  useEffect(() => {
    const el = band.current;
    if (!near || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // 100 video players made at once froze phones for about 2 s, so a tile gets its video only while it is on screen
    // (about 9 at a time) and loses it when it leaves.
    const io = new IntersectionObserver((entries) => {
      setLive((prev) => {
        const next = new Set(prev);
        for (const e of entries) {
          const i = Number((e.target as HTMLElement).dataset.i);
          if (e.isIntersecting) next.add(i); else next.delete(i);
        }
        return next;
      });
    });
    for (const t of el.querySelectorAll("[data-i]")) io.observe(t);
    return () => io.disconnect();
  }, [near]);
  const row = near ? [...HOOKS, ...HOOKS] : []; // twice, so the loop has no seam
  return (
    <section ref={band} className="group/band overflow-hidden border-y border-line bg-panel py-16 sm:py-24">
      <div className="mx-auto flex max-w-[1160px] flex-wrap items-end justify-between gap-x-8 gap-y-3 px-5">
        <h2 className="text-balance text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[44px]">Pick a hook that already went viral.</h2>
        <Link href="/studio" className="group/link inline-flex items-center gap-1.5 pb-1 text-[15px] font-bold text-accent underline decoration-accent/30 underline-offset-[5px] transition-colors hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
          Browse hooks
          <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform group-hover/link:translate-x-0.5" aria-hidden><path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
      </div>
      <div className="mt-10 overflow-x-auto [scrollbar-width:none] motion-safe:overflow-hidden motion-safe:[mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]">
        <div className="flex min-h-[240px] w-max gap-3 px-5 pb-2.5 pr-2 sm:min-h-[312px] motion-safe:animate-[hooks-drift_160s_linear_infinite] sm:gap-4">
          {row.map(([code, views], i) => (
            <div key={i} data-i={i} aria-hidden={i >= HOOKS.length || undefined} className="relative aspect-[9/16] w-[128px] shrink-0 overflow-hidden border-2 border-ink bg-ink shadow-[4px_4px_0_var(--ink)] sm:w-[168px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/landing/hooks/${code}.webp`} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              {live.has(i) && <video src={`/landing/hooks/${code}.mp4`} muted loop playsInline autoPlay className="absolute inset-0 h-full w-full object-cover" />}
              <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/80 to-transparent" />
              <span className="absolute bottom-2 left-2 flex items-center gap-1 text-[13px] font-bold text-white sm:text-[14px]">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
                {views}
              </span>
            </div>
          ))}
        </div>
      </div>
      <style>{`@keyframes hooks-drift { to { transform: translateX(-50%); } }`}</style>
    </section>
  );
}
