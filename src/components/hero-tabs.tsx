"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ChevronRight, Globe, Smartphone, Type, Upload } from "lucide-react";
import { HookSlides, type HookPairData } from "@/components/hook-pair";

/**
 * Landing hero (founder 2026-12-02): three tabs over one card the size of the Hook pair. Hook: viral hook next to the
 * same hook made in Mavya (the slides as before). App demo: a viral script for an app, shot by shot, each shot with
 * its matching labelled moment from a real viral reel ("Like this"). Result: a reel made with Mavya and example
 * numbers (hover a day for its count). Only the open tab's videos load.
 */

type Tab = "hook" | "demo" | "result";
// App demo is hidden, not deleted (founder 2026-12-03: it felt like too much work, words and information for a
// first look). Remove `hidden` to bring the tab back; ScriptDemo below is kept as it was.
const TABS: { id: Tab; label: string; hidden?: true }[] = [
  { id: "hook", label: "Hook" },
  { id: "demo", label: "App demo", hidden: true },
  { id: "result", label: "Result" },
];
const SHOWN = TABS.filter((t) => !t.hidden);

export function HeroTabs({ pairs }: { pairs: HookPairData[] }) {
  const [tab, setTab] = useState<Tab>("hook");
  return (
    // Up to 560 px wide (founder 2026-12-02: the 460 px pair looked small); the pair and the other cards fill it.
    <div className="flex w-full max-w-[560px] flex-col items-center gap-4">
      <div role="group" aria-label="What Mavya makes" className={`grid w-full ${SHOWN.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-[3px] border border-line bg-panel p-1`}>
        {SHOWN.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}
            className={`py-2.5 text-[14.5px] font-bold transition-colors ${tab === t.id ? "bg-accent text-white" : "text-muted hover:text-text"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {/* Kept mounted while hidden: a picked example survives a look at the other tabs; hidden, it is paused. */}
      <div className={tab === "hook" ? "contents" : "hidden"}><HookSlides pairs={pairs} /></div>
      {tab === "demo" && <ScriptDemo />}
      {tab === "result" && <Result />}
    </div>
  );
}

/** The card's frame: the Hook pair's size (two 9:16 halves) and its ink border with the hard shadow. */
const FRAME = "w-full aspect-[9/8] overflow-hidden border-2 border-ink bg-ink shadow-[6px_6px_0_var(--ink)]";

/*
 * App demo. The script is for mavya.app; each "Like this" is that shot's labelled moment (start to end, seconds) of a
 * library reel filmed on a laptop: DZQq5b8y5-X (2.7M views), whose demo shots are "Show the opportunity",
 * "Connect integration", "Input prompt", "Trigger execution", "Reveal output".
 */
// The reel's demo part at 720 x 1280 (founder 2026-12-02: the 360 px landing copy looked blurry), so times are the
// demo's own: the landing copy's time minus its 3.23 s hook.
const LIKE = { src: "/landing/film-like-this.mp4", poster: "/landing/film-like-this.webp", views: "2.7M" };
const SHOTS = [
  { title: "Paste your link", seconds: 2, steps: ["Open mavya.app, click *New video*", "Paste your link, click *Analyze*"],
    film: [["Phone in hand", "filming the laptop"], ["Close up", "point at the screen with a pen"], ["No zoom", "link readable"]], text: "My app needed viral reels, so I tried this", at: [0.1, 3.27] },
  { title: "Pick a viral hook", seconds: 3, steps: ["Click *Browse hooks*", "Pick one with *millions of views*"],
    film: [["Tight handheld", "over the laptop screen"], ["Follow the cursor", "as you scroll"], ["Pause", "on the view count"]], text: "I picked a hook that got 5M views", at: [3.27, 7.27] },
  { title: "Pick a character", seconds: 3, steps: ["Pick an *AI character*", "Click *Make my hook*"],
    film: [["Medium close up", "screen + keyboard"], ["Show the click", "on the button"], ["Hold still", "as it starts"]], text: "One click and it made the hook for my app", at: [12.27, 15.27] },
  { title: "Your hook is ready", seconds: 2, steps: ["Let the *hook* play", "End on the *finished video*"],
    film: [["Tight framing", "on the finished video"], ["Sound on", ""], ["Let it play", "2 full seconds"]], text: "My hook was ready in under 2 minutes", at: [15.27, 16.75] },
] as const;

/** Plays only [start, end) of the reel, on a loop; jumps when the shot changes. */
/** `className` goes on the play/pause button that holds the video (founder 2026-12-02: it fills the clip's box). */
function LikeThis({ at, label, className }: { at: readonly [number, number]; label: string; className?: string }) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A hair before the moment's end, checked every frame: never a flash of the next shot, and the last shot (which
    // ends with the file) restarts instead of stopping at the end (Codex 2026-12-02).
    const end = Math.min(at[1] - 0.05, (el.duration || at[1] + 1) - 0.08);
    let raf = 0, seen = false; // plays once the observer reports it on screen
    const go = () => { el.currentTime = at[0]; if (!reduce && seen) void el.play().catch(() => undefined); };
    const tick = () => { if (el.currentTime >= end || el.currentTime < at[0] - 0.3) el.currentTime = at[0]; raf = requestAnimationFrame(tick); };
    // The frame check runs only while it plays (Codex 2026-12-02: paused or off screen it wasted a phone's battery).
    const onPlay = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
    const onPause = () => cancelAnimationFrame(raf);
    // It was playing, so it keeps playing from the moment's start (also when someone pressed Play with reduced motion),
    // unless it has gone off screen meanwhile (Codex 2026-12-02).
    const onEnd = () => { el.currentTime = at[0]; if (seen) void el.play().catch(() => undefined); };
    if (el.readyState >= 1) go(); else el.addEventListener("loadedmetadata", go, { once: true });
    el.addEventListener("ended", onEnd);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    if (!el.paused) onPlay();
    // Off screen (scrolled down the page): paused; back on screen: plays again.
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting && e.intersectionRatio >= 0.25; if (!seen) el.pause(); else if (!reduce) void el.play().catch(() => undefined); }, { threshold: [0, 0.25] });
    io.observe(el);
    return () => { cancelAnimationFrame(raf); io.disconnect(); el.removeEventListener("loadedmetadata", go); el.removeEventListener("ended", onEnd); el.removeEventListener("play", onPlay); el.removeEventListener("pause", onPause); el.pause(); };
  }, [at]);
  // A click plays or pauses it (also the way to watch it with reduced motion on).
  const toggle = () => { const el = v.current; if (!el) return; if (el.paused) void el.play().catch(() => undefined); else el.pause(); };
  return (
    <button type="button" onClick={toggle} aria-label={`Example of how to film: ${label}. Play or pause`} className={`block focus-visible:outline-offset-[-3px] ${className ?? ""}`}>
      <video ref={v} src={LIKE.src} poster={LIKE.poster} muted playsInline preload="metadata" aria-hidden className="block h-full w-full object-contain" />
    </button>
  );
}

function ScriptDemo() {
  const [open, setOpen] = useState(0); // the first shot open (founder 2026-12-02)
  // One layout everywhere (founder 2026-12-02: two columns squeezed every line into three on phones; "same layout,
  // much cleaner"): the clip on top, then Do this, How to film and Text on screen as rows that open on tap, one at a
  // time. All start closed (founder 2026-12-02: few read a landing page; the curious tap).
  const [fold, setFold] = useState<Fold | null>(null);
  const pick = (i: number) => { setOpen(i === open ? -1 : i); setFold(null); };
  const toggle = (f: Fold) => setFold(fold === f ? null : f);
  return (
    // Much taller than the Hook pair (founder 2026-12-02: "really congested"): a long scroll area, room to breathe.
    // contain inline-size: the one-line previews never widen the card past a phone screen.
    <div className={`${FRAME.replace("aspect-[9/8]", "aspect-[3/5] sm:aspect-[3/4]")} flex bg-panel [contain:inline-size]`}>
      <div className="flex min-w-0 flex-1 flex-col bg-panel pl-4 pt-4 sm:pl-6 sm:pt-6">
        <p className="pr-4 text-[16px] font-black leading-tight tracking-[-0.02em] sm:pr-6 sm:text-[19px]">Viral scripts, remade for your app. Shot by shot.</p>
        <div className="mt-2 flex items-center justify-between gap-2 pr-4 text-[13px] sm:pr-6 sm:text-[14px]">
          <span className="font-bold text-accent">My app: <b className="text-text">mavya.app</b>
            <a href="https://mavya.app" target="_blank" rel="noopener" aria-label="Open mavya.app" className="ml-1.5 inline-flex h-5 w-5 items-center justify-center border border-line align-[-5px] text-accent hover:border-accent"><Globe className="h-3 w-3" /></a>
          </span>
          <span className="whitespace-nowrap font-bold text-soft">4 shots · 10 sec</span>
        </div>
        {/* Only the list scrolls; its scrollbar runs its full height (founder 2026-12-02). */}
        <ol className="mt-4 min-h-0 flex-1 overflow-y-scroll pb-4 pr-3 sm:pr-4 [scrollbar-color:var(--line-strong)_var(--raised)] [scrollbar-width:thin]">
          {SHOTS.map((s, i) => {
            const on = i === open;
            return (
              <li key={s.title} className={`border-t border-line last:border-b ${on ? "bg-[#f4f8fc]" : ""}`}>
                <button type="button" aria-expanded={on} onClick={() => pick(i)} className="flex w-full items-center gap-3 px-1 py-4 text-left">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center border-2 text-[12px] font-bold ${on ? "border-accent text-accent" : "border-line-strong text-muted"}`}>{i + 1}</span>
                  <span className="flex-1 text-[15px] font-bold sm:text-[16px]">{s.title}</span>
                  <span className="text-[12px] font-bold text-soft">{s.seconds} sec</span>
                </button>
                {on && (
                  <div className="flex flex-col pb-5 pr-1 sm:px-2">
                    <figure>
                      {/* The whole tall clip on black (founder 2026-12-02: no crop), set absolutely: its 720 px never widens the card. */}
                      <div className="relative aspect-square w-full overflow-hidden bg-black sm:aspect-[4/3]">
                        <LikeThis at={s.at} label={s.title} className="absolute inset-0" />
                        <figcaption className="pointer-events-none absolute left-0 top-0 bg-accent px-2 py-1 text-[11.5px] font-bold text-white">Film like this</figcaption>
                      </div>
                      <span className="mt-1.5 block text-[11.5px] text-soft">From a {LIKE.views}-view reel</span>
                    </figure>
                    <div className="mt-3">
                      <FoldRow icon={<Smartphone />} title="Do this" preview={s.steps.map((st) => st.replaceAll("*", "")).join(" · ")} open={fold === "do"} onToggle={() => toggle("do")}>
                        <ol className="space-y-2.5">
                          {s.steps.map((st, k) => (
                            <li key={st} className="flex items-center gap-2.5 text-[15px] leading-snug"><b className="flex h-[20px] w-[20px] shrink-0 items-center justify-center bg-accent text-[11.5px] text-white">{k + 1}</b><span>{bold(st)}</span></li>
                          ))}
                        </ol>
                      </FoldRow>
                      <FoldRow icon={<Camera />} title="How to film" preview={s.film.map(([b]) => b).join(" · ")} open={fold === "film"} onToggle={() => toggle("film")}>
                        <FilmList film={s.film} />
                      </FoldRow>
                      <FoldRow icon={<Type />} title="Text on screen" preview={s.text} open={fold === "text"} onToggle={() => toggle("text")}>
                        <TextChip text={s.text} />
                      </FoldRow>
                    </div>
                    <Buttons />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** Bullets with the reason again (founder 2026-12-02); the card is tall enough, the list scrolls. */
function FilmList({ film }: { film: readonly (readonly [string, string])[] }) {
  return (
    <ul className="space-y-1.5">
      {film.map(([b, rest]) => (
        <li key={b} className="relative pl-3.5 text-[14px] font-bold leading-snug before:absolute before:left-0 before:top-[8px] before:h-[5px] before:w-[5px] before:bg-accent">{b}{rest && <span className="font-medium text-muted"> {rest}</span>}</li>
      ))}
    </ul>
  );
}

function TextChip({ text }: { text: string }) {
  return <span className="inline-block bg-ink px-2.5 py-1.5 text-[13px] font-bold text-white">{text}</span>;
}

function Buttons() {
  return (
    <div className="mt-4 flex flex-wrap gap-2.5">
      <span className="btn-primary px-3 py-1.5 text-[12.5px]"><Upload className="h-3.5 w-3.5" />Upload clip</span>
      <span className="inline-flex items-center gap-1.5 border border-line-strong bg-panel px-3 py-1.5 text-[12.5px] font-bold"><Smartphone className="h-3.5 w-3.5" />Film on phone</span>
    </div>
  );
}

type Fold = "do" | "film" | "text";

/** A row that opens on tap; closed, it shows a one-line preview so the gist is seen without tapping. */
function FoldRow({ icon, title, preview, open, onToggle, children }: { icon: React.ReactNode; title: string; preview: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="border-t border-dashed border-line last:border-b">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-2 py-3 text-left">
        <ChevronRight className={`h-4 w-4 shrink-0 text-accent transition-transform ${open ? "rotate-90" : ""}`} />
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.05em] text-soft [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-accent">{icon}{title}</span>
        {!open && <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{preview}</span>}
      </button>
      {open && <div className="pb-4 pl-6 pt-0.5">{children}</div>}
    </div>
  );
}

/** "*words*" in a step render bold: the button or thing to look for (founder 2026-12-02). */
function bold(text: string) {
  return text.split(/\*([^*]+)\*/g).map((part, i) => (i % 2 ? <b key={i} className="font-bold">{part}</b> : part));
}

/* Result: a reel made with Mavya, and example numbers with a realistic shape (posted, spikes, tails off). */
const VIEWS = [["Oct 31", 412], ["Nov 1", 388], ["Nov 2", 1960], ["Nov 3", 14210], ["Nov 4", 11380], ["Nov 5", 7920], ["Nov 6", 5640], ["Nov 7", 3980], ["Nov 8", 2321]] as const;
const VISITS = [["Oct 31", 12], ["Nov 1", 9], ["Nov 2", 14], ["Nov 3", 31], ["Nov 4", 88], ["Nov 5", 164], ["Nov 6", 187], ["Nov 7", 151], ["Nov 8", 139], ["Nov 9", 131], ["Nov 10", 128], ["Nov 11", 122]] as const;

function Result() {
  const reel = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = reel.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Plays only while on screen (Codex 2026-12-02: it kept looping below the fold).
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) void el.play().catch(() => undefined); else el.pause(); }, { threshold: 0.25 });
    io.observe(el);
    return () => { io.disconnect(); el.pause(); };
  }, []);
  return (
    <div className={`${FRAME} grid grid-cols-2 gap-[2px]`}>
      <div className="relative bg-black">
        <video ref={reel} src="/landing/result-reel.mp4" poster="/landing/result-reel.webp" muted loop playsInline preload="metadata" aria-label="A reel made with Mavya" className="absolute inset-0 h-full w-full object-cover" />
        <span className="absolute bottom-2.5 left-2.5 bg-accent px-2 py-1 text-[11.5px] font-bold text-white">Made with Mavya</span>
      </div>
      <div className="grid grid-rows-2 gap-[2px]">
        <ViewsCard />
        <VisitorsCard />
      </div>
    </div>
  );
}

/** `w`: the card's width; the tip stays inside it (the hero frame clips anything past its edge; Codex 2026-12-02). */
function Tip({ x, y, w, head, value }: { x: number; y: number; w: number; head: string; value: string }) {
  const left = Math.min(Math.max(x, 58), Math.max(58, w - 58));
  return (
    <span role="status" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap bg-ink px-2 py-1 text-white shadow-[0_8px_18px_-8px_rgba(0,0,0,0.5)]" style={{ left, top: y }}>
      <span className="block text-[10.5px] text-[#c9d2dc]">{head}</span>
      <b className="block text-[12.5px]">{value}</b>
    </span>
  );
}

function CardHead({ logo, title }: { logo: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2">
      {logo}
      <b className="whitespace-nowrap text-[12px] sm:text-[13px]">{title}</b>
      {/* Phones: no room for it beside the title. */}
      <span className="ml-auto hidden text-[10.5px] font-bold text-soft sm:inline">30 days</span>
    </div>
  );
}

function ViewsCard() {
  const [tip, setTip] = useState<{ i: number; x: number; y: number; w: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const max = Math.max(...VIEWS.map((v) => v[1]));
  const show = (i: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect(), c = box.current!.getBoundingClientRect();
    setTip({ i, x: r.left - c.left + r.width / 2, y: r.top - c.top - 4, w: c.width });
  };
  return (
    <div ref={box} className="relative flex min-w-0 flex-col bg-panel p-2.5 sm:p-3.5">
      <CardHead title="Reel views" logo={
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-label="Instagram"><defs><radialGradient id="ig-hero" cx="30%" cy="107%" r="150%"><stop offset="0" stopColor="#fdf497" /><stop offset=".45" stopColor="#fd5949" /><stop offset=".6" stopColor="#d6249f" /><stop offset=".9" stopColor="#285AEB" /></radialGradient></defs><rect width="24" height="24" rx="6" fill="url(#ig-hero)" /><rect x="5" y="5" width="14" height="14" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" /><circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" strokeWidth="1.8" /><circle cx="16.4" cy="7.6" r="1" fill="#fff" /></svg>
      } />
      <div className="mt-1.5 text-[20px] font-black leading-none tracking-[-0.03em] sm:mt-2 sm:text-[28px]">48,231</div>
      <div className="mt-1 text-[10.5px] font-bold text-soundtrack sm:text-[11.5px]">▲ 40× my usual reel</div>
      <div className="mt-auto flex h-[30px] shrink-0 items-end gap-[3px] sm:h-[52px]" onMouseLeave={() => setTip(null)}>
        {VIEWS.map(([d, v], i) => (
          <button key={d} type="button" aria-label={`${d}: ${v.toLocaleString()} views`} onMouseEnter={(e) => show(i, e.currentTarget)} onFocus={(e) => show(i, e.currentTarget)} onBlur={() => setTip(null)} onClick={(e) => show(i, e.currentTarget)}
            className={`flex-1 transition-opacity ${i < 2 ? "bg-line-strong" : "bg-accent"} ${tip && tip.i !== i ? "opacity-45" : ""}`} style={{ height: `${Math.max(12, (v / max) * 100)}%` }} />
        ))}
      </div>
      <div className="mt-1.5 flex gap-3 border-t border-line pt-1 text-[10.5px] text-muted sm:mt-2 sm:pt-1.5 sm:text-[11px]"><span><b className="text-text">2.9K</b> likes</span><span><b className="text-text">1.4K</b> shares</span></div>
      {tip && <Tip x={tip.x} y={tip.y} w={tip.w} head={VIEWS[tip.i][0] + (tip.i === 3 ? " · reel posted" : "")} value={`${VIEWS[tip.i][1].toLocaleString()} views`} />}
    </div>
  );
}

function VisitorsCard() {
  // The picked day and where its point is drawn, measured when picked (never during render).
  const [at, setAt] = useState<{ i: number; px: number; py: number; w: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const max = Math.max(...VISITS.map((v) => v[1]));
  const pts = VISITS.map(([, v], i) => [(i / (VISITS.length - 1)) * 200, 48 - (v / max) * 42] as const);
  const path = "M" + pts.map((p) => p.join(" ")).join(" L");
  const place = (i: number) => {
    const r = wrap.current!.getBoundingClientRect(), card = wrap.current!.parentElement!.getBoundingClientRect();
    setAt({ i, px: (pts[i][0] / 200) * r.width, py: (pts[i][1] / 50) * r.height, w: card.width - (r.left - card.left) * 2 });
  };
  const pick = (clientX: number) => {
    const r = wrap.current!.getBoundingClientRect();
    place(Math.round((Math.min(Math.max(clientX - r.left, 0), r.width) / r.width) * (VISITS.length - 1)));
  };
  // Keyboard: focus the chart, arrows move day by day (Codex 2026-12-02).
  const key = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const now = at?.i ?? VISITS.length - 1;
    place(Math.min(VISITS.length - 1, Math.max(0, now + (e.key === "ArrowRight" ? 1 : -1))));
  };
  return (
    <div className="relative flex min-w-0 flex-col bg-panel p-2.5 sm:p-3.5">
      <CardHead title="Site visitors" logo={<svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-label="Vercel"><rect width="24" height="24" rx="6" fill="#000" /><path d="M12 6.5 18 17H6z" fill="#fff" /></svg>} />
      <div className="mt-1.5 text-[20px] font-black leading-none tracking-[-0.03em] sm:mt-2 sm:text-[28px]">3,142</div>
      <div className="mt-1 text-[10.5px] font-bold text-soundtrack sm:text-[11.5px]">▲ from 140</div>
      <div ref={wrap} className="relative mt-auto h-[30px] shrink-0 cursor-crosshair sm:h-[52px]" onMouseMove={(e) => pick(e.clientX)} onTouchStart={(e) => pick(e.touches[0].clientX)} onMouseLeave={() => setAt(null)}
        tabIndex={0} role="group" aria-label="Visitors per day; use the arrow keys for each day" onFocus={() => place(at?.i ?? VISITS.length - 1)} onBlur={() => setAt(null)} onKeyDown={key}>
        <svg viewBox="0 0 200 50" preserveAspectRatio="none" className="block h-full w-full" aria-hidden>
          <path d={`${path} L200 50 L0 50Z`} fill="#23726422" />
          <path d={path} fill="none" stroke="#237264" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
        {at !== null && (
          <>
            <i className="absolute inset-y-0 w-px bg-line-strong" style={{ left: at.px }} />
            <i className="absolute h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-soundtrack bg-white" style={{ left: at.px, top: at.py }} />
            <Tip x={at.px} y={at.py - 8} w={at.w} head={VISITS[at.i][0]} value={`${VISITS[at.i][1]} visitors`} />
          </>
        )}
      </div>
      <div className="mt-1.5 border-t border-line pt-1 text-[10.5px] text-muted sm:mt-2 sm:pt-1.5 sm:text-[11px]"><b className="text-text">71%</b> from Instagram</div>
    </div>
  );
}
