"use client";

import NextLink, { useLinkStatus } from "next/link";
import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { flushSync } from "react-dom";

function Pending({ clicked, onEnd, href }: { clicked: boolean; onEnd: () => void; /** Where this link goes: the top bar ends only for its own move. */ href: string }) {
  const { pending } = useLinkStatus();
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) {
      onEnd();
      window.dispatchEvent(new CustomEvent("mavya:navigation-end", { detail: href }));
    }
    wasPending.current = pending;
  }, [pending, onEnd, href]);
  useEffect(() => {
    if (!clicked) return;
    let secondFrame = 0;
    const frame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => { if (!wasPending.current) onEnd(); });
    });
    const timer = setTimeout(onEnd, 15_000);
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(secondFrame); clearTimeout(timer); };
  }, [clicked, onEnd]);
  // The bar itself is TopProgress (one for the whole site); this tells screen readers.
  return pending || clicked ? <span role="status" className="sr-only">Opening page</span> : null;
}

/** Keep Next's partial shell prefetch. A loading boundary stops full editor prefetch. */
export default function Link({ children, onNavigate, ...props }: ComponentProps<typeof NextLink>) {
  const [clicked, setClicked] = useState(false);
  const end = useCallback(() => setClicked(false), []);
  const href = typeof props.href === "string" ? props.href : props.href.pathname ?? "";
  return <NextLink {...props} onNavigate={event => {
    let prevented = false;
    onNavigate?.({ preventDefault() { prevented = true; event.preventDefault(); } });
    if (!prevented) {
      flushSync(() => setClicked(true));
      window.dispatchEvent(new CustomEvent("mavya:navigate", { detail: typeof props.href === "string" ? props.href : props.href.pathname ?? window.location.pathname }));
    }
  }}>{children}<Pending clicked={clicked} onEnd={end} href={href} /></NextLink>;
}
