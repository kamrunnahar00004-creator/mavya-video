"use client";
// The card screen's "Easy editor" row (founder 2026-12-27: the old computer drawing looked fake). A small working copy
// of the Mavya editor playing the founder's latest Mavya export ("my app demo got 40 views..."): its real frames on the video
// track, one block per real caption on the text track, and the caption under the playhead in full below. The reel
// itself drives the playhead. Only its play/pause button is for screen readers and keyboards (a looping reel must be pausable); less motion shows the still first frame.
import { useEffect, useRef, useState } from "react";
import { Download, Music2, Pause, Play, Type, Video } from "lucide-react";
import { EDITOR_BOX, afterLoadIdle, clockStep, playRefused, shouldLoad } from "@/lib/mini-editor-clock";

const REEL = { clip: "/landing/editor-reel.mp4", cover: "/landing/editor-reel.webp", strip: "/landing/editor-strip.webp" };
const TOTAL = 16.09;
// The reel's own parts and on-screen captions (seconds), read off the video frame by frame.
// Cut times measured frame by frame on the export (ffmpeg scene detection, then checked at 20 frames a second).
const CLIPS = [
  { from: 0, to: 2.6, label: "Hook" },
  { from: 2.6, to: 5.6, label: "Proof" },
  { from: 5.6, to: TOTAL, label: "App demo" },
];
const TEXTS = [
  { from: 0, to: 2.6, text: "my app demo got 40 views then I realized why 😜" },
  { from: 2.6, to: 5.6, text: "20.2k views 👉 582 users from this 1 reel" },
  { from: 5.6, to: 7.1, text: "1. copy app link" },
  { from: 7.1, to: 8.73, text: "2. paste it in mavya.app" },
  { from: 8.73, to: 11.5, text: "3. pick viral hook 🔥" },
  { from: 11.5, to: 13.63, text: "4. pick AI girl" },
  { from: 13.63, to: 14.95, text: "done ✅" },
  { from: 14.95, to: TOTAL, text: "link in bio" },
];
// Every moment the screen changes (a caption or clip starts), in order. React redraws only when one is crossed.
const MARKS = [...new Set([...CLIPS, ...TEXTS].map((r) => r.from))].sort((a, b) => a - b);
// A fixed, hand-shaped waveform (no random numbers, so server and browser draw the same bars).
const WAVE = [5, 8, 12, 7, 14, 10, 6, 11, 15, 9, 6, 12, 8, 13, 7, 10, 14, 6, 9, 12, 8, 11, 15, 7, 10, 6, 13, 9, 12, 7, 11, 8, 14, 6, 10, 12, 7, 9, 13, 8, 12, 6, 10, 14, 7, 11];
// Drawn once, not on every time update.
const BARS = WAVE.map((h, k) => <span key={k} className="w-[1.5px] shrink-0 bg-done" style={{ height: `${h * 6}%` }} />);
const fmt = (t: number) => `0:${String(Math.floor(t)).padStart(2, "0")}`;
const at = (from: number, to: number) => ({ left: `${(from / TOTAL) * 100}%`, width: `${((to - from) / TOTAL) * 100}%` });

export function MiniEditor({ motion }: { motion: boolean }) {
  // `t` = the start of the caption under the playhead, so the screen redraws exactly when one starts, on that frame.
  const [t, setT] = useState(0);
  const [sec, setSec] = useState(0);
  // Playing = their choice (the button) and the motion setting together, so a less motion change while open is followed.
  const [want, setWant] = useState(true);
  const playing = want && motion;
  const ref = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLSpanElement>(null);
  // The reel loads and the clock runs only while the row is really on screen (no margin; Codex 2026-12-27).
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // The page comes first (founder 2026-12-27: this screen cannot be slow): the reel is fetched only after the page
  // has loaded and the browser is idle. Until then the still picture shows.
  const [idle, setIdle] = useState(false);
  useEffect(() => afterLoadIdle(() => setIdle(true)), []);
  const load = shouldLoad({ motion, near, idle });

  // The reel is the clock. The playhead moves smoothly every frame by itself (no React work); React redraws only when
  // a caption or clip starts (on that very frame) and when the shown second changes. The loop runs only while the reel really plays on screen.
  useEffect(() => {
    const v = ref.current;
    if (!v || !load || !playing) { v?.pause(); return; }
    let raf = 0, alive = true;
    const last = { mark: -1, sec: -1 };
    const tick = () => {
      if (head.current) head.current.style.left = `${(v.currentTime / TOTAL) * 100}%`;
      const now = clockStep(MARKS, v.currentTime, last);
      if (now.changed) { last.mark = now.mark; last.sec = now.sec; setT(now.mark); setSec(now.sec); }
      raf = requestAnimationFrame(tick);
    };
    void v.play().then(() => { if (alive) raf = requestAnimationFrame(tick); }).catch((e) => { if (playRefused(e, alive)) setWant(false); });
    return () => { alive = false; cancelAnimationFrame(raf); v.pause(); };
  }, [playing, load]);

  const on = (r: { from: number; to: number }) => t >= r.from && t < r.to;

  return (
    <div ref={box} className={EDITOR_BOX}>
      {/* Top bar: play, time, Export (the real editor's main button). */}
      <div className="flex shrink-0 items-center justify-between border-b border-line bg-panel px-1.5 py-1 lg:px-2 lg:py-1.5">
        <button type="button" disabled={!motion} aria-label={playing ? "Pause video" : "Play video"} onClick={() => setWant(!playing)} className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent flex items-center gap-1 text-[9.5px] font-semibold tabular-nums lg:text-[11px]">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-text text-white lg:h-5 lg:w-5">{playing ? <Pause className="h-2 w-2 lg:h-2.5 lg:w-2.5" fill="currentColor" /> : <Play className="h-2 w-2 translate-x-px lg:h-2.5 lg:w-2.5" fill="currentColor" />}</span>
          <span aria-hidden>{fmt(sec)}</span><span aria-hidden className="text-muted">/ {fmt(TOTAL)}</span>
        </button>
        <span aria-hidden className="flex items-center gap-0.5 bg-accent px-1.5 py-0.5 text-[9px] font-bold text-white lg:text-[10.5px]"><Download className="h-2.5 w-2.5" />Export</span>
      </div>

      {/* Preview: the finished reel as it plays. */}
      {/* Light dotted canvas with a rounded video, like the real Mavya editor (founder 2026-12-27: black stage looked out of place; no blurred edges). */}
      <div aria-hidden className="relative grid min-h-0 flex-1 place-items-center overflow-hidden bg-bg bg-[radial-gradient(rgba(15,23,42,0.10)_1px,transparent_1px)] [background-size:8px_8px] py-2">
        <div className="relative aspect-[9/16] w-[78px] overflow-hidden rounded-lg bg-black shadow-[0_8px_18px_-8px_rgba(15,23,42,0.45)] ring-1 ring-line lg:w-[104px]">
          <video ref={ref} src={load ? REEL.clip : undefined} poster={near ? REEL.cover : undefined} muted playsInline loop preload="none" className="absolute inset-0 h-full w-full scale-[1.01] object-cover" />
        </div>
      </div>

      {/* Timeline: text, video (hook, proof, app demo), music. The playhead crosses all three. */}
      <div aria-hidden className="relative flex shrink-0 flex-col gap-[3px] border-t border-line bg-panel py-1.5 pr-1.5 pl-5 lg:gap-1 lg:pl-6">
        <Lane icon={<Type className="h-2.5 w-2.5" />}>
          {/* One clean block per caption, no words inside (they read in full in the line below). */}
          {TEXTS.map((x) => (
            <span key={x.from} className="absolute inset-y-0 px-[1px]" style={at(x.from, x.to)}>
              <span className={`block h-full w-full rounded-[2px] transition-colors duration-150 ${on(x) ? "bg-accent" : "bg-accent/20"}`} />
            </span>
          ))}
        </Lane>
        <Lane icon={<Video className="h-2.5 w-2.5" />} tall>
          {/* The reel's real frames, one per second, under the three parts. */}
          <span className="absolute inset-0" style={{ backgroundImage: near ? `url(${REEL.strip})` : undefined, backgroundSize: `${(17 / TOTAL) * 100}% 100%`, backgroundRepeat: "no-repeat" }} />
          {CLIPS.map((c) => (
            <span key={c.label} className={`absolute inset-y-0 border-x border-panel ${on(c) ? "ring-2 ring-accent ring-inset" : ""}`} style={at(c.from, c.to)}>
              <span className="absolute top-0 left-0 bg-black/60 px-0.5 text-[6.5px] leading-[1.35] font-bold whitespace-nowrap text-white lg:text-[7.5px]">{c.label}</span>
            </span>
          ))}
        </Lane>
        <Lane icon={<Music2 className="h-2.5 w-2.5" />}>
          <span className="absolute inset-0 flex items-center justify-between overflow-hidden bg-done/15 px-0.5">
            {BARS}
          </span>
        </Lane>
        {/* Playhead, over the lanes only (the icon column stays clear). */}
        <span className="pointer-events-none absolute inset-y-0.5 right-1.5 left-5 lg:left-6">
          <span ref={head} className="absolute inset-y-0 w-[1.5px] -translate-x-1/2 bg-text" style={{ left: `${(t / TOTAL) * 100}%` }}>
            <span className="absolute -top-0.5 left-1/2 h-1.5 w-2 -translate-x-1/2 bg-text [clip-path:polygon(0_0,100%_0,50%_100%)]" />
          </span>
        </span>
      </div>

      {/* The caption under the playhead, in full, like the editor's text box. */}
      <div aria-hidden className="flex h-[30px] shrink-0 items-center gap-1 border-t border-line bg-panel px-1.5 lg:h-[34px] lg:px-2">
        <Type className="h-2.5 w-2.5 shrink-0 text-accent" />
        <span className="line-clamp-2 min-w-0 text-[8.5px] leading-tight font-semibold lg:text-[10px]">{TEXTS.find(on)?.text ?? TEXTS[0].text}</span>
      </div>
    </div>
  );
}

function Lane({ icon, tall, children }: { icon: React.ReactNode; tall?: boolean; children: React.ReactNode }) {
  return (
    <div className={`relative ${tall ? "h-6 lg:h-7" : "h-3 lg:h-3.5"}`}>
      <span className="absolute top-1/2 -left-4 -translate-y-1/2 text-muted lg:-left-5">{icon}</span>
      {children}
    </div>
  );
}
