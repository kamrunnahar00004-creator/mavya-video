"use client";
import { useEffect, useState } from "react";

// Its own small file (founder 2026-12-21: the first trial waited ~11 s on a dark "Making your hook" screen): the making
// screen used to load the whole editor file just for this, so phones saw nothing until it arrived.

const GEN_STAGES = ["Reading the hook", "Matching {who}", "Animating the moves", "Finishing up"];

/** While a hook generates: the character with a scan line, the current stage, a timer and an easing progress bar. */
export function GenerateProgress({ photo, who, startedAt, estimate }: { photo: string | null; who: string; startedAt: number; estimate: number }) {
  const [now, setNow] = useState(() => startedAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  // Fills fast, then slows; never reaches 100% on its own.
  const progress = Math.min(0.96, 1 - Math.exp((-2.4 * elapsed) / estimate));
  const stage = GEN_STAGES[Math.min(GEN_STAGES.length - 1, Math.floor(progress * GEN_STAGES.length))].replace("{who}", who);
  const clock = `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, "0")}`;
  return (
    <div className="absolute inset-0 overflow-hidden bg-ink">
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover object-top opacity-45 saturate-50" />
      )}
      <span className="scanline absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-accent/45 to-transparent" />
      <div className="absolute inset-x-3 bottom-3 rounded-xl bg-black/70 p-3 text-white backdrop-blur-sm">
        <div className="flex items-baseline justify-between gap-2">
          <span key={stage} className="fade-in text-[13px] font-bold">{stage}</span>
          <span className="text-[12.5px] tabular-nums text-white/80">{clock}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-none bg-white/15">
          <div className="h-full rounded-none bg-accent transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
        </div>
        <div className="mt-1.5 text-[11.5px] text-white/60">About {estimate < 60 ? `${estimate} sec` : `${Math.round(estimate / 60)} min`}</div>
      </div>
    </div>
  );
}
