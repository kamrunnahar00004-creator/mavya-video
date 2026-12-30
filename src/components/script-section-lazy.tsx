"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Link from "@/components/pending-link";
import { ArrowRight } from "lucide-react";
import { hand } from "@/lib/hand-font";

/* Founder 12-29: "nothing here should slow anything down"). The walkthrough is the heaviest part of the page,
   so it is not part of the first load: this shell has the same heading, window size (759px on phones, 767px from 640px,
   measured) and button, and the real walkthrough loads once the visitor starts scrolling and is within a screen of it. Measured on a
   production build, phone Lighthouse: loading it with the page cost ~1.3 s of first paint and ~1.2 s of blocking time. */

function Shell({ children }: { children?: React.ReactNode }) {
  return (
    <section id="how" className="relative scroll-mt-24 border-y border-line bg-panel">
      <div className="mx-auto max-w-[1160px] px-5 py-20 sm:py-24">
        <h2 className="mx-auto max-w-[720px] text-center text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] min-[360px]:text-[34px] sm:text-[48px]">
          <span className="block">We market Mavya</span>
          <span className="block">with only <span className="text-accent">Mavya.</span></span>
        </h2>
        {/* Same hand-drawn note as the hero's "this UGC ad cost $0.63" (founder 2026-12-30). */}
        <p className="mt-3 flex items-end justify-center gap-1 text-ink">
          <span className={`${hand.className} mb-3 -rotate-[4deg] whitespace-nowrap text-[24px] leading-none sm:text-[26px]`}>{"here's how"}</span>
          <svg aria-hidden viewBox="0 0 48 48" className="h-[40px] w-[40px] shrink-0 translate-y-2 text-ink/80" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 10c18-6 32 4 28 30" /><path d="M25 34l7 7 6-9" />
          </svg>
        </p>
        <div className="mt-12">
          {children ?? <div className="keep-round h-[759px] rounded-[12px] bg-panel shadow-[0_0_0_1px_rgba(15,23,42,0.10),0_2px_4px_rgba(15,23,42,0.04),0_28px_70px_-22px_rgba(15,23,42,0.38)] sm:h-[767px]" />}
        </div>
        <div className="mt-9 flex flex-col items-center gap-3">
          <Link href="/start" className="btn-primary h-[52px] px-6 text-[16px] sm:px-8">Make my viral reel<ArrowRight className="h-4 w-4" /></Link>
          <p className="text-[13.5px] font-semibold text-soft">$0 today. 3 days free. Cancel anytime.</p>
        </div>
      </div>
    </section>
  );
}

const ScriptSection = dynamic(() => import("@/components/script-section").then((m) => m.ScriptSection), { ssr: false, loading: () => <Shell /> });

export function LazyScriptSection() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const load = () => setNear(true);
    // ?stepN (mock) or a link straight to #how: load at once.
    if (/step\d/.test(window.location.search) || window.location.hash === "#how") { load(); return; }
    // Peeking above the fold (wide screens): wait until the page has loaded and gone quiet, so the first screen is
    // never slowed by it. A scroll before that loads it sooner.
    let idle = 0, ric = 0;
    const later = () => { idle = window.setTimeout(() => { if ("requestIdleCallback" in window) ric = window.requestIdleCallback(load, { timeout: 2000 }); else load(); }, 2500); };
    const peeks = el.getBoundingClientRect().top < window.innerHeight;
    if (peeks) { if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true }); }
    // Otherwise only after the visitor starts to scroll or touch, then once it is within a screen. Nothing of it runs
    // while the first screen is loading.
    let io: IntersectionObserver | null = null;
    const arm = () => {
      off();
      io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { load(); io?.disconnect(); } }, { rootMargin: "100% 0px" });
      io.observe(el);
    };
    // No touchstart or pointerdown (bug 2026-12-30): loading this during a touch made iPhone drop the first tap on
    // "Make my viral reel". A finger drag is touchmove, then scroll.
    const evs = ["scroll", "touchmove", "keydown", "wheel"] as const;
    const off = () => evs.forEach((t) => window.removeEventListener(t, arm));
    evs.forEach((t) => window.addEventListener(t, arm, { passive: true, once: true }));
    return () => {
      off(); io?.disconnect(); clearTimeout(idle);
      if (ric) window.cancelIdleCallback(ric);
      window.removeEventListener("load", later);
    };
  }, []);
  // A keyboard user on the shell's button keeps focus on the same button in the real walkthrough once it is in.
  const hadFocus = useRef(false);
  useEffect(() => {
    if (!near || !hadFocus.current) return;
    const id = window.setInterval(() => {
      const btn = ref.current?.querySelector("[role=tablist]") ? ref.current.querySelector<HTMLElement>('a.btn-primary[href="/start"]') : null;
      if (btn) { btn.focus(); window.clearInterval(id); }
    }, 50);
    const stop = window.setTimeout(() => window.clearInterval(id), 5000);
    return () => { window.clearInterval(id); window.clearTimeout(stop); };
  }, [near]);
  return (
    <div ref={ref} onFocusCapture={() => { if (!near) hadFocus.current = true; }} onBlurCapture={() => { if (!near) hadFocus.current = false; }}>
      {near ? <ScriptSection /> : <Shell />}
    </div>
  );
}
