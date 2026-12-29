"use client";

import Link from "@/components/pending-link";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/* Founder 12-29: phone-only bar with the main button, so it is one tap away on a long page. It shows once
   the hero button has scrolled away and hides whenever another "Make my viral reel" button is already on screen. */
export function StickyCta() {
  const [show, setShow] = useState(false);

  // Phone only (md:hidden). Followed live, so a phone turned from landscape to portrait gets the bar.
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767.98px)");
    const follow = () => setPhone(mq.matches);
    follow();
    mq.addEventListener("change", follow);
    return () => mq.removeEventListener("change", follow);
  }, []);

  useEffect(() => {
    if (!phone) return;
    const visible = new Set<Element>();
    const watched = new Set<Element>();
    const update = () => setShow(window.scrollY > 400 && visible.size === 0);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target));
      update();
    });
    // Buttons can appear later (the walkthrough loads on scroll and brings its own), so new ones are watched too.
    const scan = () => {
      for (const b of document.querySelectorAll('a.btn-primary[href="/start"]:not([data-sticky])')) if (!watched.has(b)) { watched.add(b); io.observe(b); }
      for (const b of [...watched]) if (!b.isConnected) { watched.delete(b); visible.delete(b); io.unobserve(b); }
      update();
    };
    let raf = 0;
    const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; scan(); }); });
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", update, { passive: true });
    scan();
    return () => { io.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); window.removeEventListener("scroll", update); };
  }, [phone]);

  const on = show && phone;

  // Hidden while focused (keyboard): focus would sit on an invisible button, so it moves off it.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!on && bar.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); }, [on]);

  return (
    <div
      ref={bar}
      aria-hidden={!on}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-transform duration-300 md:hidden ${on ? "translate-y-0" : "pointer-events-none translate-y-full"}`}
    >
      <Link data-sticky href="/start" tabIndex={on ? 0 : -1} className="btn-primary h-12 w-full text-[16px]">
        Make my viral reel
        <ArrowRight className="h-4 w-4" />
      </Link>
      <p className="mt-1.5 text-center text-[12px] font-semibold text-soft">$0 today. 3 days free. Cancel anytime.</p>
    </div>
  );
}
