"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * The thin loading bar at the very top (founder 2026-12-07: "the site is fast, the user should feel it": like the mirror
 * by the elevator). Every move to another page announces itself with `mavya:navigate` (links, New video, Open app):
 * the bar shoots forward at once and crawls while the page comes, then fills and fades when it is there. Pages are not
 * slower for it: it only draws a 3 px line.
 */
export function TopProgress() {
  const pathname = usePathname();
  // With the query: a redirect back to the same page with another query (/ to /?auth=signup) still ends the bar.
  const here = `${pathname}?${useSearchParams().toString()}`;
  const [state, setState] = useState<"idle" | "run" | "done">("idle");
  // The page the move started on (path and query): the bar finishes once another one shows. `to`: where it goes.
  const from = useRef<string | null>(null);
  const to = useRef<string | null>(null);
  useEffect(() => {
    const go = (event: Event) => {
      const url = new URL((event as CustomEvent<string>).detail, window.location.href);
      // Same page (a ?query or #hash change) or another site: nothing to wait for.
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      from.current = `${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`;
      to.current = url.pathname;
      // Drawn inside the click itself, before the router starts work.
      flushSync(() => setState("run"));
    };
    // A link that stopped waiting: only the move still shown ends (an older link finishing leaves a newer move running).
    const end = (event: Event) => {
      const detail = (event as CustomEvent<string | undefined>).detail;
      if (detail && to.current && new URL(detail, window.location.href).pathname !== to.current) return;
      setState((s) => (s === "run" ? "done" : s));
    };
    window.addEventListener("mavya:navigate", go);
    window.addEventListener("mavya:navigation-end", end);
    return () => {
      window.removeEventListener("mavya:navigate", go);
      window.removeEventListener("mavya:navigation-end", end);
    };
  }, []);
  useEffect(() => {
    if (from.current === null || here === from.current) return;
    from.current = null;
    queueMicrotask(() => setState((s) => (s === "run" ? "done" : s)));
  }, [here]);
  useEffect(() => {
    if (state === "idle") return;
    // Done: fill, fade, gone. Running: never stuck on screen (a move that never lands).
    const timer = setTimeout(() => setState(state === "done" ? "idle" : "done"), state === "done" ? 450 : 15_000);
    return () => clearTimeout(timer);
  }, [state]);
  if (state === "idle") return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[200] h-[3px]">
      <div
        data-top-progress={state}
        className={`h-full origin-left bg-accent shadow-[0_0_8px_var(--color-accent)] ${state === "run" ? "animate-[top-progress_8s_cubic-bezier(0.08,0.85,0.2,1)_forwards] motion-reduce:animate-none motion-reduce:[transform:scaleX(0.6)]" : "opacity-0 [transform:scaleX(1)] transition-[transform,opacity] duration-[200ms,300ms] [transition-delay:0ms,150ms] motion-reduce:transition-none"}`}
      />
    </div>
  );
}
