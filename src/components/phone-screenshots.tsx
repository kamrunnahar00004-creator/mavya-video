"use client";

/**
 * Screenshots into shots (founder 2027-01-02, batch E). One page per screenshot, the way Arcade / Supademo set a
 * hotspot: tap the spot a finger would tap. One look for all (Plain or Device, like Control / StoreCut templates),
 * shown as small moving previews. Then the editor makes the clips (no AI, no paid call).
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { useSheetHistory } from "@/components/phone-hook-step";
import { H, W, drawFrame, type ShotLook, type ShotSpec } from "@/lib/screenshot-shot";

const INK = "#0d1117";

export type ShotPick = { file: File; tap: { x: number; y: number }; look: ShotLook };

type Pic = { file: File; url: string; iw: number; ih: number; tap: { x: number; y: number } };

export function ScreenshotsPage({ files, plan, onClose, onMake }: { files: File[]; plan: { len: number; payoff: boolean }[]; onClose: () => void; onMake: (picks: ShotPick[]) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useSheetHistory(onClose, box);
  const [pics, setPics] = useState<Pic[] | null>(null);
  const [bad, setBad] = useState(false);
  const [i, setI] = useState(0);
  const [look, setLook] = useState<ShotLook>("plain");

  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    void Promise.all(files.map(async (file) => {
      const url = URL.createObjectURL(file);
      urls.push(url);
      const img = new Image();
      img.src = url;
      await img.decode();
      return { file, url, iw: img.naturalWidth, ih: img.naturalHeight, tap: { x: 0.5, y: 0.5 } };
    })).then((p) => { if (live) setPics(p); }, () => { if (live) setBad(true); });
    return () => { live = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [files]);

  const pic = pics?.[i] ?? null;
  const last = pics ? i === pics.length - 1 : false;
  const setTap = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setPics((p) => p && p.map((q, k) => (k === i ? { ...q, tap: { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 } } : q)));
  };
  const next = () => {
    if (!pics) return;
    if (!last) { setI(i + 1); return; }
    onMake(pics.map((q) => ({ file: q.file, tap: q.tap, look })));
  };

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Your screenshots" className="fixed inset-0 z-50 flex flex-col text-white" style={{ background: INK }}>
      <div className="flex shrink-0 items-center justify-between px-2 pt-[max(4px,env(safe-area-inset-top))]" style={{ height: 52 }}>
        <button type="button" onClick={() => (i > 0 ? setI(i - 1) : close())} aria-label="Back" className="flex h-11 w-11 items-center justify-center"><ArrowLeft className="h-6 w-6" /></button>
        <p className="text-[16px] font-bold">Tap where you tap</p>
        <span className="min-w-11 pr-2 text-right text-[13px] font-bold tabular-nums text-white/60">{pics ? `${i + 1} of ${pics.length}` : ""}</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <p className="text-[15px] leading-snug text-white/75">Tap the spot a finger would tap. The video zooms in there.</p>
        {bad ? (
          <p className="mt-6 text-[15px] text-white/80">Couldn&apos;t open these pictures. Try other screenshots.</p>
        ) : !pic ? (
          <p className="mt-6 text-[15px] text-white/60">Opening your screenshots</p>
        ) : (
          <>
            <div className="mt-3 flex min-h-0 flex-1 items-center justify-center">
              <div onPointerDown={setTap} role="button" aria-label="Tap where a finger would tap" className="relative max-h-full max-w-full cursor-crosshair touch-none select-none" style={{ aspectRatio: `${pic.iw} / ${pic.ih}`, height: pic.ih >= pic.iw ? "100%" : undefined, width: pic.ih < pic.iw ? "100%" : undefined }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={pic.url} alt="" draggable={false} className="absolute inset-0 h-full w-full object-fill" />
                <span aria-hidden className="pointer-events-none absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-white/40 shadow-[0_0_0_3px_rgba(0,0,0,0.35)]" style={{ left: `${pic.tap.x * 100}%`, top: `${pic.tap.y * 100}%` }} />
              </div>
            </div>
            <p className="mt-3 text-[13px] font-bold text-white/60">Look</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(["plain", "device"] as const).map((k) => (
                <button key={k} type="button" onClick={() => setLook(k)} aria-pressed={look === k} aria-label={`${k === "plain" ? "Plain" : "Device"} look`} className={`flex items-center gap-2 p-1.5 text-left text-[15px] font-bold ${look === k ? "bg-white/15 outline outline-2 outline-white" : "bg-white/5"}`}>
                  <Preview pic={pic} look={k} len={plan[i]?.len ?? 2.5} payoff={plan[i]?.payoff ?? false} />
                  <span className="flex-1">{k === "plain" ? "Plain" : pic.iw > pic.ih * 1.05 ? "Laptop" : "Phone"}</span>
                  {look === k && <Check className="h-5 w-5 shrink-0" />}
                </button>
              ))}
            </div>
            <button type="button" onClick={next} className="btn-primary mt-3 flex min-h-12 items-center justify-center text-[16px] font-bold [border-color:#fff] [box-shadow:2px_2px_0_#fff]">
              {last ? `Make ${pics!.length} clip${pics!.length === 1 ? "" : "s"}` : "Next"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** A small moving preview of the shot, drawn with the same code as the clip. */
function Preview({ pic, look, len, payoff }: { pic: Pic; look: ShotLook; len: number; payoff: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const img = new Image();
    img.src = pic.url;
    let raf = 0;
    let t0 = 0;
    const spec: ShotSpec = { iw: pic.iw, ih: pic.ih, tap: pic.tap, look, len, payoff, seed: 1 };
    const scale = canvas.width / W;
    const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      if (!t0) t0 = now;
      const t = still ? len * 0.7 : ((now - t0) / 1000) % (len + 0.4);
      c.setTransform(scale, 0, 0, scale, 0, 0);
      drawFrame(c, img, Math.min(t, len), spec);
      if (!still) raf = requestAnimationFrame(tick);
    };
    let live = true;
    // Never starts after it was taken down (Codex: a late decode kept the old picture drawing).
    void img.decode().then(() => { if (live) raf = requestAnimationFrame(tick); }, () => {});
    return () => { live = false; cancelAnimationFrame(raf); };
  }, [pic.url, pic.iw, pic.ih, pic.tap, look, len, payoff]);
  return <canvas ref={ref} width={108} height={(108 * H) / W} className="h-[96px] w-[54px] shrink-0 bg-black" />;
}
