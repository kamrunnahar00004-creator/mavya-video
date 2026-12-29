"use client";

/* Landing walkthrough (founder 2026-12-29, mocked on localhost first, then shipped). It reuses how-it-works.tsx's
   DemoPanel and hero-tabs.tsx's StripeCard.
   The product's own script screen, big, in the How it works app window (the part the founder called clean): shot list,
   a "Film like this" clip from a 2.7M-view reel, and the shot itself (text on screen, what to tap, how to film). It
   plays through the 4 shots, then the editor. Script and clips: the hidden hero "App demo" tab (hero-tabs.tsx). */
import { useEffect, useRef, useState } from "react";
import Link from "@/components/pending-link";
import { ArrowRight, X, Info, Bookmark, Camera, Check, Clapperboard, Compass, Heart, Home, PlusSquare, Search, MessageCircle, MoreHorizontal, Send, ChevronLeft, ChevronRight, Copy, Link2, Loader2, Lock, Plus, Scissors, Share, Sparkles, Smartphone, Type, Music } from "lucide-react";
import { hand } from "@/lib/hand-font";
import { DemoPanel, type DemoReel } from "@/components/how-it-works";
import { MavyaMark } from "@/components/marketing-chrome";
import { StripeCard } from "@/components/hero-tabs";
import { HOOKS } from "@/components/library-strip";

const LIKE = { src: "/landing/film-like-this.mp4", poster: "/landing/film-like-this.webp", views: "2.7M" };
const SHOTS = [
  { title: "Paste your link", seconds: 2, steps: ["Open mavya.app, click *New video*", "Paste your link, click *Analyze*"],
    film: [["Phone in hand", "filming the laptop"], ["Close up", "point at the screen with a pen"], ["No zoom", "keep the link readable"]], text: "My app needed viral reels, so I tried this", at: [0.1, 3.27] },
  { title: "Pick a viral hook", seconds: 3, steps: ["Click *Browse hooks*", "Pick one with *millions of views*"],
    film: [["Tight handheld", "over the laptop screen"], ["Follow the cursor", "as you scroll"], ["Pause", "on the view count"]], text: "I picked a hook that got 5M views", at: [3.27, 7.27] },
  { title: "Pick a character", seconds: 3, steps: ["Pick an *AI character*", "Click *Make my hook*"],
    film: [["Medium close up", "screen and keyboard"], ["Show the click", "on the button"], ["Hold still", "as it starts"]], text: "One click and it made the hook for my app", at: [12.27, 15.27] },
  { title: "Your hook is ready", seconds: 2, steps: ["Let the *hook* play", "End on the *finished video*"],
    film: [["Tight framing", "on the finished video"], ["Sound on", ""], ["Let it play", "2 full seconds"]], text: "My hook was ready in under 2 minutes", at: [15.27, 16.75] },
] as const;
const SHOT_MS = 4200;
const EDITOR_MS = 9000;

function bold(text: string) {
  return text.split(/\*([^*]+)\*/g).map((part, i) => (i % 2 ? <b key={i} className="font-semibold text-ink">{part}</b> : part));
}

/** Loops one moment [start, end) of the reel; jumps when the shot changes. Plays only on screen. */
function Clip({ at }: { at: readonly [number, number] }) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, seen = false;
    const end = at[1] - 0.05;
    const go = () => { el.currentTime = at[0]; if (seen && !reduce) void el.play().catch(() => undefined); };
    const tick = () => { if (el.currentTime >= end || el.currentTime < at[0] - 0.3) el.currentTime = at[0]; raf = requestAnimationFrame(tick); };
    const onPlay = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
    const onPause = () => cancelAnimationFrame(raf);
    if (el.readyState >= 1) go(); else el.addEventListener("loadedmetadata", go, { once: true });
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) el.pause(); else if (!reduce) void el.play().catch(() => undefined); }, { threshold: 0.2 });
    io.observe(el);
    return () => { cancelAnimationFrame(raf); io.disconnect(); el.removeEventListener("loadedmetadata", go); el.removeEventListener("play", onPlay); el.removeEventListener("pause", onPause); };
  }, [at]);
  return <video ref={v} src={LIKE.src} poster={LIKE.poster} muted playsInline preload="metadata" aria-hidden className="absolute inset-0 h-full w-full scale-[1.01] object-cover" />;
}


/* ---------- the screens, in /start's words and look ---------- */

const STEPS = [
  { key: "app", label: "Your app", title: "What's your app?", sub: "We'll write a viral hook and demo script for your app.", ms: 5500 },
  { key: "hook", label: "Hook", title: "Pick a viral hook", sub: "These already went viral. Pick one and we'll remake it for mavya.app.", ms: 5500 },
  { key: "face", label: "Character", title: "Pick your AI face", sub: "No filming. Pick who does your hook.", ms: 5000 },
  { key: "generate", label: "Generate", title: "Remade with AI", sub: "Same hook, AI face, made for your app.", ms: 5000 },
  { key: "demo", label: "Demo", title: "Your demo, edited", sub: "We show you what to film. Your clips land in the editor with the text on.", ms: 6000 },
  { key: "post", label: "Post", title: "Post it", sub: "This one got 20.2K views and brought in our first users.", ms: 5500 },
] as const;
type Key = (typeof STEPS)[number]["key"];
// The Demo tab ends in the editor (founder 12-29: demo + edit in one tab). Shot index SHOTS.length = the editor.
const EDIT = { title: "Put it together", sub: "Your clips land in the editor with the text on. Add music and export.", ms: 5200 };

const PICKS = [HOOKS[0], ["DaBzNCqtACr", "443K"] as const, ...HOOKS.filter(([c]) => c !== "DaBzNCqtACr").slice(1, 23)];
// The step grid shows more than fits, so on every screen a row is cut at the bottom edge: the library goes on (founder 2026-12-29).
const GRID_PICKS = [HOOKS[0], ["DaBzNCqtACr", "443K"] as const, ...HOOKS.filter(([c]) => c !== "DaBzNCqtACr").slice(1, 39)];
const START_FACES = ["olivia", "emma", "ava", "chloe", "grace", "harper", "isla", "jada", "kate", "aiko", "amara", "bella", "clara", "ella", "eva", "freya", "hana", "imani", "ethan", "jake", "arjun", "ayo", "diya"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const FACES = ["olivia", "emma", "ava", "mia", "chloe", "sophie", "grace", "harper", "lily", "zoe", "nora", "ruby"];

function Ticks({ items }: { items: string[] }) {
  const [n, setN] = useState(0);
  useEffect(() => { if (n >= items.length) return; const t = setTimeout(() => setN(n + 1), 850); return () => clearTimeout(t); }, [n, items.length]);
  return (
    <ul className="flex flex-col gap-4">
      {items.map((t, k) => (
        <li key={t} className={`flex items-center gap-3 text-[16px] transition-opacity ${k <= n ? "opacity-100" : "opacity-35"}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center ${k < n ? "bg-accent text-white" : "border-2 border-line-strong"}`}>
            {k < n ? <Check className="h-4 w-4" /> : k === n ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : null}
          </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

function Left({ step, shot }: { step: Key; shot: number }) {
  if (step === "app") return (
    <div className="flex flex-col gap-6">
      <div className="flex h-14 items-center gap-3 border-2 border-accent bg-panel px-4"><Link2 className="h-5 w-5 shrink-0 text-muted" /><span className="link-type text-[17px] font-semibold">mavya.app</span></div>
      <div className="link-card"><Ticks items={["Reading mavya.app", "Finding what your app does best", "Lining up hooks that went viral"]} /></div>
    </div>
  );
  if (step === "hook") return (
    <div className="grid grid-cols-4 gap-2 lg:grid-cols-6">
      {PICKS.map(([code, views]) => {
        const on = code === "DaBzNCqtACr";
        return (
          <span key={code} className={`relative aspect-[9/16] overflow-hidden bg-raised ${on ? "ring-[3px] ring-accent" : ""}`}>
            <img src={`/landing/hooks-sm/${code}.webp`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute bottom-1 left-1 bg-black/65 px-1 py-0.5 text-[10.5px] font-bold text-white">{views}</span>
            {on && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center bg-accent text-white"><Check className="h-3.5 w-3.5" /></span>}
          </span>
        );
      })}
    </div>
  );
  if (step === "face") return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
      {FACES.map((f) => {
        const on = f === "olivia";
        return (
          <span key={f} className={`relative aspect-square overflow-hidden bg-raised ${on ? "ring-[3px] ring-accent" : ""}`}>
            <img src={`/characters/mini/${f}.webp`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            {on && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center bg-accent text-white"><Check className="h-3.5 w-3.5" /></span>}
          </span>
        );
      })}
    </div>
  );
  if (step === "generate") return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4 border border-line bg-panel p-3">
        <img src="/landing/pair3-before.webp" alt="" className="h-20 w-[45px] object-cover" />
        <div><p className="text-[13px] font-semibold text-soft">Viral hook · 443K views</p><p className="mt-0.5 text-[15.5px] font-semibold">“I can’t decide if my sister is a genius…”</p></div>
      </div>
      <Ticks items={["Copying her face and moves", "Swapping in Olivia", "Writing the text for mavya.app"]} />
    </div>
  );
  // The real editor from the /start card screen (mini-editor.tsx), a little bigger (founder 12-29: "exactly like the end screen editor").
  if (step === "demo") return (
    <div className="flex justify-center">
      <DemoPanel />
    </div>
  );
  if (step === ("old-demo" as Key)) {
    const s = SHOTS[shot];
    return (
      <div key={shot} className="script-shot flex flex-col gap-5">
        <div className="flex gap-1.5">{SHOTS.map((x, i) => <span key={x.title} className={`h-1.5 flex-1 ${i <= shot ? "bg-accent" : "bg-line"}`} />)}</div>
        <div>
          <p className="text-[13px] font-semibold text-soft">Shot {shot + 1} of 4 · {s.seconds} sec</p>
          <p className="mt-1 text-[24px] font-semibold tracking-[-0.02em]">{s.title}</p>
        </div>
        <div>
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted"><Type className="h-3.5 w-3.5 text-accent" />Text on screen</p>
          <p className="mt-2 w-fit bg-ink px-3 py-2 text-[15px] font-bold text-white">{s.text}</p>
        </div>
        <div>
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted"><Smartphone className="h-3.5 w-3.5 text-accent" />Do this</p>
          <ol className="mt-2 space-y-1.5">{s.steps.map((st, k) => <li key={st} className="flex items-center gap-2.5 text-[15.5px] text-muted"><b className="grid h-5 w-5 shrink-0 place-items-center bg-accent text-[11.5px] text-white">{k + 1}</b><span>{bold(st)}</span></li>)}</ol>
        </div>
        <div>
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted"><Camera className="h-3.5 w-3.5 text-accent" />How to film</p>
          <ul className="mt-2 space-y-1">{s.film.map(([b, rest]) => <li key={b} className="relative pl-4 text-[15.5px] before:absolute before:left-0 before:top-[9px] before:h-[6px] before:w-[6px] before:bg-accent"><b className="font-semibold">{b}</b>{rest && <span className="text-muted"> {rest}</span>}</li>)}</ul>
        </div>
      </div>
    );
  }
  return <Results />;
}

function Editor() {
  return (
    <div className="border border-line bg-panel p-3">
      <div className="flex items-center justify-end gap-4 pb-2 text-[13px] font-semibold"><span className="flex items-center gap-1"><Scissors className="h-3.5 w-3.5" />Cut</span><span className="flex items-center gap-1"><Type className="h-3.5 w-3.5" />Text</span><span className="flex items-center gap-1"><Music className="h-3.5 w-3.5" />Sound</span></div>
      <div className="relative">
        <div className="grid grid-cols-[1fr_1.4fr_1fr_1fr] gap-1 text-[11.5px] font-semibold">
          {["500 users from 1 reel??", "copy app link", "pick viral hook", "hook + demo done"].map((t) => <span key={t} className="truncate bg-accent/10 px-1.5 py-1">{t}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-[1fr_1.4fr_1fr_1fr] gap-1">
          {["demo-shot-0", "demo-shot-1", "demo-shot-2", "demo-shot-3"].map((f) => <span key={f} className="h-14 bg-ink bg-cover bg-center" style={{ backgroundImage: `url(/landing/${f}.webp)` }} />)}
        </div>
        <div className="mt-1 flex h-7 items-center gap-[3px] bg-accent/10 px-2">{Array.from({ length: 48 }, (_, i) => <span key={i} className="w-[2px] bg-accent/60" style={{ height: `${6 + Math.round(Math.abs(Math.sin(i * 0.9) * 10 + Math.sin(i * 0.23) * 5))}px` }} />)}</div>
        <span aria-hidden className="edit-head pointer-events-none absolute -bottom-1 -top-1 w-[2px] bg-ink" />
      </div>
      <span className="mt-4 flex h-12 w-full items-center justify-center gap-2 bg-accent text-[16px] font-semibold text-white">Export</span>
    </div>
  );
}

function Results() {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="border border-line bg-panel p-4"><p className="text-[13px] font-semibold text-soft">Views</p><p className="mt-1 text-[34px] font-semibold tracking-[-0.03em]">20.2K</p><p className="text-[13px] text-muted">99% not followers</p></div>
      <div className="border border-line bg-panel p-4"><p className="text-[13px] font-semibold text-soft">Active users</p><p className="mt-1 text-[34px] font-semibold tracking-[-0.03em]">582</p><p className="text-[13px] text-muted">from this 1 reel</p></div>
    </div>
  );
}


/* ---------- Demo tab: the viral script as a chat, next to the editor (founder 12-29) ---------- */

// The founder's running ad H03 (founder 12-29: "the ad is the same girl as the hook"): export am_i_wrong_for_dec23_952pm
// (18.88 s). Cuts by ffmpeg scene detection (3.17, 5.43, 11.1, 13.47, 15.87); caption changes at 0.5 s frames.
// Files in public/landing/walkthrough (h03.*).
// Copy and paste: a 1.82M-view library reel (DWp_8nwCPSF, 3.55-5.0 s) copying a URL from the browser bar; its paste part
// shows a competitor (Yorby), so only the copy moment is used.
// Each shot copies one moment of the viral reel the visitor picked (DaBzNCqtACr, 443K, orig.mp4): `like` = that moment.
const AD_SHOTS = [
  { from: 0, to: 3.17, like: [0, 3.5], title: "The hook", camera: "Selfie", onScreen: "am i wrong for firing my UGC creator? 😳", text: "Olivia copies her face and moves. Mavya makes this part." },
  { from: 3.17, to: 9, like: [0, 1.45], src: "/landing/walkthrough/copy-link2", title: "Copy and paste your link", camera: "Phone in hand", onScreen: "copy app link", text: "Copy your app link, then paste it in mavya.app." },
  { from: 9, to: 11.1, like: [8, 10], title: "Pick a viral hook", camera: "Close on the screen", onScreen: "pick viral hook 🔥", text: "Tap a hook, like she taps an answer." },
  { from: 11.1, to: 13.47, like: [10, 12], title: "Pick your AI face", camera: "Close on the screen", onScreen: "pick AI girl", text: "Tap a face and hit Continue." },
  { from: 13.47, to: 15.87, like: [12, 13.5], title: "Show the result", camera: "Close on the screen", onScreen: "AI made my app hook + demo", text: "Let your new hook play on the screen." },
  { from: 15.87, to: 18.88, like: [13.5, 16], title: "The proof", camera: "Close on the screen", onScreen: "20.2k views 👉 582 users from this 1 reel", text: "End on your reel's views and users." },
] as const;
const VIRAL = { src: "/landing/walkthrough/orig.mp4", poster: "/landing/walkthrough/orig.jpg", views: "443K" };
const AD: DemoReel = {
  src: "/landing/walkthrough/h03.mp4", poster: "/landing/walkthrough/h03.jpg", shots: AD_SHOTS,
  texts: [
    { from: 0, to: 3.17, text: "am i wrong for firing my UGC creator? 😳" },
    { from: 3.17, to: 5.43, text: "copy app link" },
    { from: 5.43, to: 9, text: "paste it in mavya.app" },
    { from: 9, to: 11.1, text: "pick viral hook 🔥" },
    { from: 11.1, to: 13.47, text: "pick AI girl" },
    { from: 13.47, to: 15.87, text: "AI made my app hook + demo" },
    { from: 15.87, to: 18.88, text: "20.2k views 👉 582 users from this 1 reel" },
  ],
  thumb: (i) => `/landing/walkthrough/h03-shot-${i}.jpg`,
};
const DEMO_SHOTS = AD_SHOTS;
const secs = (n: number) => `${Math.round(n * 10) / 10}s`;

/** One shot's moment of the reel, looping: what to copy. */
function MomentLoop({ from, to, src }: { from: number; to: number; src?: string }) {
  // Always loops (founder 12-29: "this should keep on looping"), like the rest of the walkthrough; not tied to reduced motion.
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const play = () => void el.play().catch(() => undefined);
    const start = () => { if (from > 0) el.currentTime = from; play(); };
    const loop = () => { if (el.currentTime >= to - 0.05 || el.currentTime < from - 0.3) { el.currentTime = from; play(); } };
    if (el.readyState >= 1) start(); else el.addEventListener("loadedmetadata", start, { once: true });
    el.addEventListener("timeupdate", loop);
    el.addEventListener("ended", start);
    return () => { el.removeEventListener("loadedmetadata", start); el.removeEventListener("timeupdate", loop); el.removeEventListener("ended", start); el.pause(); };
  }, [from, to]);
  return <video ref={v} src={src ? `${src}.mp4` : VIRAL.src} poster={src ? `${src}.jpg` : VIRAL.poster} muted autoPlay loop playsInline preload="auto" aria-hidden className="absolute inset-0 h-full w-full object-cover" />;
}

function ScriptChat() {
  // Only "Copy and paste your link" is open, its clip looping; the cards are not buttons (founder 12-29).
  const at: number = 1;
  // Plays like a chat once: the ask, a short "writing", then the shots one by one. Less motion: all at once.
  // Client only (the walkthrough loads after the page, never on the server), so window can be read at once.
  const [shown, setShown] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? DEMO_SHOTS.length : -1));
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ts = [setTimeout(() => setShown(0), 1100), ...DEMO_SHOTS.map((_, i) => setTimeout(() => setShown(i + 1), 1300 + i * 160))];
    return () => ts.forEach(clearTimeout);
  }, []);
  const list = useRef<HTMLDivElement>(null); // the selection stays put, so the chat never scrolls by itself
  const total = DEMO_SHOTS[DEMO_SHOTS.length - 1].to;

  return (
    <div className="flex min-w-0 max-w-[340px] flex-1 flex-col border-l border-line pl-3 sm:pl-5">
      <div ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto pb-8 [scrollbar-width:none] [mask-image:linear-gradient(to_bottom,#000_calc(100%-32px),transparent)]">
        <div>
          <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <MavyaMark className="h-6 w-6 shrink-0" />
            Your viral script
            {shown < 0 && <span className="ml-1 flex items-center gap-1" aria-label="Writing">{[0, 1, 2].map((i) => <span key={i} className="chat-dot h-1.5 w-1.5 bg-muted" style={{ animationDelay: `${i * 160}ms` }} />)}</span>}
          </p>
          <div>
            <ol className="mt-3 space-y-1.5">
              {DEMO_SHOTS.slice(0, Math.max(0, shown)).map((x, i) => {
                const on = i === at;
                return (
                  <li key={x.title} data-shot={i} className="step-in">
                    <div aria-current={on || undefined} className={`w-full text-left ${on ? "border border-accent bg-panel p-2.5 shadow-[0_6px_16px_-10px_rgba(28,116,180,0.45)]" : "border border-line bg-panel px-2.5 py-2"}`}>
                      <span className="flex items-center gap-2">
                        <b className={`grid h-5 w-5 shrink-0 place-items-center text-[11px] ${on ? "bg-accent text-white" : "bg-raised text-muted"}`}>{i + 1}</b>
                        <span className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${on ? "text-ink" : "text-muted"}`}>{x.title}</span>
                        <span className="hidden shrink-0 text-[11.5px] tabular-nums text-soft sm:inline">{secs(x.to - x.from)}</span>
                      </span>
                      {on && (
                        <span className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:gap-3">
                          <span className="relative block aspect-[9/16] w-[88px] shrink-0 overflow-hidden bg-ink sm:w-[72px]">
                            <MomentLoop from={x.like[0]} to={x.like[1]} src={"src" in x ? x.src : undefined} />
                            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent pb-1 pt-4 text-center text-[9px] font-bold leading-none whitespace-nowrap text-white">{i === 0 ? "Viral hook" : "Film like this"}</span>
                          </span>
                          <span className="min-w-0">
                            <span className="hidden w-fit items-center gap-1 bg-accent/10 px-1.5 py-0.5 text-[11px] font-semibold text-accent sm:flex"><Camera className="h-3 w-3" />{x.camera}</span>
                            <span className="block text-[12px] leading-snug text-muted sm:mt-1.5 sm:text-[12.5px]">{x.text}</span>
                          </span>
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- the fake cursor: moves to an element, clicks it ---------- */

type Pt = { x: number; y: number; click: number };
/** A timeline for one step: each event runs at its time (ms) after the step opens. Cleared when the step closes. */
/** Calls fn at most once (the cursor and a visitor may both press the button). */
function useOnce(fn: () => void) {
  const fired = useRef(false);
  return () => { if (!fired.current) { fired.current = true; fn(); } };
}
function useTimeline(events: [number, () => void][]) {
  useEffect(() => {
    const ids = events.map(([ms, fn]) => setTimeout(fn, ms));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
/** Where an element's centre (or a point in it) sits inside the step's box. */
function spot(root: HTMLElement | null, el: HTMLElement | null, fx = 0.5, fy = 0.5) {
  if (!root || !el) return { x: 0, y: 0 };
  const r = root.getBoundingClientRect(), e = el.getBoundingClientRect();
  return { x: e.left - r.left + e.width * fx, y: e.top - r.top + e.height * fy };
}
function Cursor({ pt }: { pt: Pt }) {
  return (
    <span aria-hidden className="pointer-events-none absolute left-0 top-0 z-30 transition-transform duration-[700ms] ease-[cubic-bezier(0.45,0,0.2,1)]" style={{ transform: `translate(${pt.x}px, ${pt.y}px)` }}>
      {pt.click > 0 && <span key={pt.click} className="cursor-ring absolute -left-4 -top-4 h-8 w-8 rounded-full border-2 border-accent" />}
      <svg key={`c${pt.click}`} width="24" height="24" viewBox="0 0 24 24" className={pt.click > 0 ? "cursor-press" : ""} style={{ filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.3))" }}>
        <path d="M5 2.5v17.2l4.6-4.4 2.9 6.6 2.7-1.2-2.9-6.5h6.4L5 2.5z" fill="#111" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
/** The /start Continue button: grey until the step is answered, then blue. */
function Continue({ on, btn, label = "Continue", onClick }: { on: boolean; btn: React.RefObject<HTMLButtonElement | null>; label?: string; onClick: () => void }) {
  return (
    <button ref={btn} type="button" onClick={onClick} className={`flex h-14 w-full items-center justify-center gap-2 text-[17px] font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] ${on ? "turn-hint bg-accent text-white hover:bg-accent-hover" : "bg-line text-muted"}`}>
      {label} <ArrowRight className="h-5 w-5" />
    </button>
  );
}
function useCursor(root: React.RefObject<HTMLDivElement | null>) {
  const [pt, setPt] = useState<Pt>({ x: 640, y: 470, click: 0 });
  const move = (el: HTMLElement | null, fx?: number, fy?: number) => setPt((p) => ({ ...spot(root.current, el, fx, fy), click: p.click }));
  const click = () => setPt((p) => ({ ...p, click: p.click + 1 }));
  return { pt, move, click };
}

function AppStep({ next: onNext, ready }: { next: () => void; ready: () => void }) {
  onNext = useOnce(onNext);
  const root = useRef<HTMLDivElement>(null), box = useRef<HTMLSpanElement>(null), go = useRef<HTMLSpanElement>(null), next = useRef<HTMLButtonElement>(null);
  const { pt, move, click } = useCursor(root);
  const [text, setText] = useState("");
  const [focus, setFocus] = useState(false);
  const [phase, setPhase] = useState<"idle" | "spin" | "done">("idle");
  // Typed like a person: a pause before starting, quick bursts, a slip (comma for the dot) fixed with backspace.
  const keys: [number, string][] = [
    [1650, "m"], [1740, "ma"], [1830, "mav"], [1990, "mavy"], [2070, "mavya"],
    [2380, "mavya,"], [2780, "mavya"], [2960, "mavya."],
    [3130, "mavya.a"], [3210, "mavya.ap"], [3300, "mavya.app"],
  ];
  useTimeline([
    [300, () => move(box.current, 0.3)],
    [1150, () => { click(); setFocus(true); }],
    ...keys.map(([ms, t]) => [ms, () => setText(t)] as [number, () => void]),
    [3800, () => move(go.current)],
    [4650, () => { click(); setFocus(false); setPhase("spin"); }],
    [5700, () => { setPhase("done"); ready(); }],
    [6300, () => move(next.current)], // rests on Continue, no click: the visitor clicks

  ]);
  return (
    <div ref={root} className="relative flex h-full flex-col justify-center">
      <StepHead title="What's your app?" sub="We'll write a viral hook and demo script for your app." />
      <div className="mt-7 flex gap-2">
        <span ref={box} className={`flex h-14 min-w-0 flex-1 items-center gap-2.5 overflow-hidden border-2 bg-panel px-3 sm:gap-3 sm:px-4 ${focus || text ? "border-accent" : "border-line-strong"}`}>
          <Link2 className="h-5 w-5 shrink-0 text-muted" />
          <span className="relative flex min-w-0 items-center whitespace-nowrap text-[15px] sm:text-[17px]">
            {text}
            {/* The caret stays solid while keys are pressed and blinks once typing stops (keyed by text, so each key restarts it). */}
            {focus && <span key={text} className="caret inline-block h-[22px] shrink-0 w-[1.5px] bg-ink" />}
            {!text && !focus && <span className="truncate text-soft">Paste your website or type its name</span>}
          </span>
        </span>
        <span ref={go} className="flex h-14 w-[104px] shrink-0 items-center sm:w-[136px] justify-center gap-2 bg-accent text-[16px] font-semibold text-white">
          {phase === "idle" && "Analyze"}
          {phase === "spin" && <Loader2 className="h-5 w-5 animate-spin" aria-label="Analyzing" />}
          {phase === "done" && <span className="check-pop flex items-center gap-2"><Check className="h-5 w-5" strokeWidth={3} />Done</span>}
        </span>
      </div>
      <div className="mt-6"><Continue on={phase === "done"} btn={next} onClick={onNext} /></div>
      <Cursor pt={pt} />
    </div>
  );
}

function PickStep({ kind, next: onNext, ready }: { kind: "hook" | "face"; next: () => void; ready: () => void }) {
  onNext = useOnce(onNext);
  const root = useRef<HTMLDivElement>(null), target = useRef<HTMLSpanElement>(null), next = useRef<HTMLButtonElement>(null);
  const { pt, move, click } = useCursor(root);
  const [picked, setPicked] = useState(false);
  useTimeline([
    [300, () => move(target.current, 0.55, 0.55)],
    [1250, () => { click(); setPicked(true); ready(); }],
    [2300, () => move(next.current)], // rests on the button, no click: the visitor clicks
  ]);
  const hook = kind === "hook";
  return (
    <div ref={root} className="relative flex h-full flex-col">
      <StepHead title={hook ? "Pick a viral hook" : "Pick your AI face"} sub={hook ? "These already went viral. Pick one and we'll remake it for mavya.app." : "No filming. Pick who does your hook."} />
      {/* Looks like a scroll box but does not scroll (it plays like a video). The tiny thumb says the library goes on much further. */}
      <div className="relative -ml-[6px] mt-[14px] min-h-0 flex-1 overflow-hidden pr-4">
        <span aria-hidden className="absolute right-0 top-[6px] bottom-0 w-[5px] bg-line" />
        <span aria-hidden className="absolute right-0 top-[6px] h-[22px] w-[5px] bg-ink/45" />
        {/* 6px of room so the picked tile's ring is not cut off at the top or left. */}
        {/* Faces: 3 a row under 360px, 4 on phones, 6 from sm, 8 from md, so names and "Use your own photo" fit their tile (6 a row on a phone
            cut the names and made the photo tile taller than its row, founder 2026-12-29). Hooks are tall, so 6 a row fits. */}
        <div className="grid gap-2 p-[6px] pr-0 grid-cols-3 min-[360px]:grid-cols-4 sm:grid-cols-6">
          {hook ? GRID_PICKS.map(([id, views]) => {
            const on = id === "DaBzNCqtACr";
            return (
              <span key={id} ref={on ? target : undefined} className={`relative aspect-[9/16] overflow-hidden bg-raised ${on && picked ? "ring-[3px] ring-accent ring-offset-2 ring-offset-bg" : ""}`}>
                <img src={`/landing/hooks-sm/${id}.webp`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                {on && picked && <video src="/landing/pair3-before.mp4" muted loop autoPlay playsInline className="absolute inset-0 h-full w-full object-cover" />}
                <span className="absolute bottom-1 left-1 bg-black/65 px-1 py-0.5 text-[10px] font-bold text-white">{views}</span>
                {on && picked && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center bg-accent text-white"><Check className="h-3.5 w-3.5" /></span>}
              </span>
            );
          }) : <>
            {/* As in /start: "Use your own photo" first, then the faces with their names. */}
            <span className="flex aspect-[4/5] min-h-0 flex-col items-center justify-center gap-1 overflow-hidden border-2 border-dashed border-accent bg-accent/10 text-center">
              <span className="keep-round grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-white"><Camera className="h-4 w-4" /></span>
              <span className="px-1 text-[11px] font-semibold leading-[1.15] text-accent">Use your own photo</span>
            </span>
            {/* A 4th row peeks in under the edge, so the list reads as longer than what fits. */}
            {[...START_FACES, ...START_FACES.slice(1), ...START_FACES.slice(1, 9)].map((f, i) => {
              const on = i === 0;
              return (
                <span key={i} ref={on ? target : undefined} className={`relative aspect-[4/5] overflow-hidden bg-raised ${on && picked ? "ring-[3px] ring-accent ring-offset-2 ring-offset-bg" : ""}`}>
                  <img src={`/start/faces/${f}.webp`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent truncate px-1.5 pb-1 pt-4 text-[11px] font-semibold text-white">{cap(f)}</span>
                  {on && picked && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center bg-accent text-white"><Check className="h-3.5 w-3.5" /></span>}
                </span>
              );
            })}
          </>}
        </div>
      </div>
      <div className="mt-4 shrink-0"><Continue on={picked} btn={next} label={hook ? "Use this hook" : "Use this face"} onClick={onNext} /></div>
      <Cursor pt={pt} />
    </div>
  );
}

/** Step 4, as in the real Generate step: the phone with the hook and Olivia as small pictures in the corner, a blurred
 *  Olivia behind a "Generate hook" button; the click runs the real making screen (copied from generate-progress.tsx,
 *  without its time estimate) for a few seconds, then the made hook (the clip running as the ad) plays. */
const GEN_STAGES = ["Reading the hook", "Matching Olivia", "Animating the moves", "Finishing up"];
const GEN_MS = 3600;
function Making() {
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(t0);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(id); }, []);
  const p = Math.min(0.97, (now - t0) / GEN_MS);
  const stage = GEN_STAGES[Math.min(GEN_STAGES.length - 1, Math.floor(p * GEN_STAGES.length))];
  return (
    <div className="absolute inset-0 overflow-hidden bg-ink">
      <img src="/start/faces/olivia.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-top opacity-45 saturate-50" />
      <span className="scanline absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-accent/45 to-transparent" />
      <div className="absolute inset-x-2.5 bottom-2.5 bg-black/70 p-2.5 text-white backdrop-blur-sm">
        <div className="flex items-baseline justify-between gap-2">
          <span key={stage} className="fade-in text-[12.5px] font-bold">{stage}</span>
          <span className="text-[12px] tabular-nums text-white/80">0:0{Math.floor((now - t0) / 1000)}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden bg-white/15"><div className="h-full bg-accent transition-[width] duration-100" style={{ width: `${p * 100}%` }} /></div>
      </div>
    </div>
  );
}
/** instagram.com's own insights panel (founder's screenshot 12-29): dark, white tracks, magenta / purple fills, thick
    section breaks. NOT MEASURED for this reel: everything but the 50.8K is scaled from the founder's real 1,157-view reel
    (screenshot) to look real; founder to confirm before anything ships. */
const IG = { views: "50,812", viewers: "44,931", vFollowers: 0.8, interactions: "1,284", iFollowers: 4.5, likes: "412", comments: "37", saves: "768", shares: "67", engaged: "1,102", profile: "58", follows: "31" };
function IgViews() {
  const row = (label: React.ReactNode, value: string, bold = false) => (
    <p className={`mt-3 flex items-center justify-between text-[13px] ${bold ? "font-semibold" : ""}`}><span className="flex items-center gap-2">{label}</span><span className="tabular-nums">{value}</span></p>
  );
  const bar = (label: string, pct: number, fill: string) => (
    <div className="mt-2.5">
      <p className="text-[13px]">{label}</p>
      <div className="mt-1 flex items-center gap-3">
        <span className="keep-round relative h-[7px] flex-1 overflow-hidden rounded-full bg-[#f5f5f5]"><span className="keep-round absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: fill }} /></span>
        <span className="w-[38px] shrink-0 text-right text-[12px] tabular-nums sm:w-[42px] sm:text-[13px]">{pct.toFixed(1)}%</span>
      </div>
    </div>
  );
  const head = (t: string) => <p className="flex items-center gap-1.5 text-[17px] font-bold">{t} <Info className="h-[14px] w-[14px]" strokeWidth={2.2} /></p>;
  const sec = "border-b-[5px] border-[#262a2f] px-3 py-3 sm:px-5 sm:py-4";
  const hr = <div className="mt-3 border-t border-[#262a2f]" />;
  const ic = "h-[15px] w-[15px]";
  return (
    <div className="h-full overflow-hidden bg-[#0c1014] font-[system-ui,-apple-system,'Segoe_UI',Roboto,sans-serif] text-[#f5f5f5]">
      <div className="flex items-center gap-3 border-b border-[#262a2f] px-3 py-3 sm:px-5 sm:py-3.5">
        <span className="keep-round h-[48px] w-[27px] shrink-0 rounded-[4px] bg-cover bg-center" style={{ backgroundImage: `url(${AD.poster})` }} />
        <div className="min-w-0">
          <p className="text-[15px] font-bold">Reel insights</p>
          <p className="truncate text-[12.5px] text-[#a8a8a8]">am i wrong for firing my UGC creator? 😳</p>
        </div>
      </div>
      <div className={sec}>
        {head("Views")}
        {row("Views", IG.views, true)}
        {bar("Followers", IG.vFollowers, "#d300c5")}
        {bar("Non-followers", 100 - IG.vFollowers, "#5b17d8")}
        {hr}
        {row("Viewers", IG.viewers, true)}
      </div>
      <div className={sec}>
        {head("Interactions")}
        {row("Interactions", IG.interactions, true)}
        {bar("Followers", IG.iFollowers, "#d300c5")}
        {bar("Non-followers", 100 - IG.iFollowers, "#5b17d8")}
        {hr}
        {row(<><Heart className={ic} strokeWidth={2} />Likes</>, IG.likes)}
        {row(<><MessageCircle className={`${ic} -scale-x-100`} strokeWidth={2} />Comments</>, IG.comments)}
        {row(<><Bookmark className={ic} strokeWidth={2} />Saves</>, IG.saves)}
        {row(<><Send className={ic} strokeWidth={2} />Shares</>, IG.shares)}
        {hr}
        {row("Accounts engaged", IG.engaged, true)}
      </div>
      <div className="px-5 py-4">
        {head("Profile")}
        {row("Profile activity", IG.profile, true)}
        {row("Follows", IG.follows)}
      </div>
    </div>
  );
}

/** Post: instagram.com's Reels page (left icon rail, the reel, actions beside it) with the reel's Instagram insights
    and the Stripe-style users chart (founder 12-29: "really really real"). */
function PostStep() {
  const side = "border border-[#dbdbdb] bg-white shadow-[0_10px_28px_-18px_rgba(15,23,42,0.4)]";
  const ico = "h-[24px] w-[24px]";
  return (
    <div className="relative flex h-full bg-white font-[system-ui,-apple-system,'Segoe_UI',Roboto,sans-serif] text-black">
      {/* Instagram's left rail, Reels open */}
      <nav aria-hidden className="hidden w-[64px] shrink-0 lg:flex flex-col items-center gap-[26px] border-r border-[#dbdbdb] pt-6">
        <svg viewBox="0 0 24 24" className="mb-2 h-[24px] w-[24px]"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4.3" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.4" cy="6.6" r="1.2" fill="currentColor" /></svg>
        <Home className={ico} strokeWidth={1.9} /><Search className={ico} strokeWidth={1.9} /><Compass className={ico} strokeWidth={1.9} />
        <Clapperboard className={ico} strokeWidth={2.6} /><Send className={ico} strokeWidth={1.9} /><Heart className={ico} strokeWidth={1.9} /><PlusSquare className={ico} strokeWidth={1.9} />
        <span className="keep-round h-[26px] w-[26px] rounded-full bg-cover bg-center" style={{ backgroundImage: `url(${AD.poster})` }} />
      </nav>
      {/* The reel and its actions */}
      <div className="flex min-w-0 flex-1 items-center justify-center gap-4 lg:py-5">
        <div className="keep-round relative h-full w-full overflow-hidden bg-black lg:aspect-[9/16] lg:w-auto lg:shrink-0 lg:rounded-[6px] bg-black text-white">
          {/* Below lg the reel's box is narrower than 9:16: show the whole reel (black bars, like Instagram) instead of cutting its
              sides (founder 2026-12-29 "the reel also gets cut off"). Under sm the Stripe window covers the bottom 224px, so the reel ends above it and has no caption. */}
          <video src={AD.src} poster={AD.poster} muted autoPlay loop playsInline aria-hidden className="absolute inset-x-0 top-0 bottom-[224px] h-auto w-full object-contain object-top sm:bottom-0 sm:h-full sm:object-center lg:object-cover" />
          <div className="absolute inset-x-0 bottom-0 hidden h-36 bg-gradient-to-t from-black/60 to-transparent sm:block" />
          <div className="absolute inset-x-0 bottom-0 hidden px-4 pb-4 sm:block">
            <div className="flex items-center gap-2.5">
              <span className="keep-round h-8 w-8 shrink-0 rounded-full bg-cover bg-center" style={{ backgroundImage: `url(${AD.poster})` }} />
              <b className="truncate text-[14px] font-semibold">summe.rviola</b>
              <span className="hidden text-[14px] text-white/80 sm:inline">•</span>
              <span className="keep-round hidden rounded-[8px] border border-white/60 px-2.5 py-[3px] text-[13px] font-semibold sm:inline">Follow</span>
            </div>
            <p className="mt-2 truncate text-[13.5px]">am i wrong for firing my UGC creator? 😳</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-white/90"><Music className="h-3 w-3" />summe.rviola · Original audio</p>
          </div>
        </div>
        <div aria-hidden className="hidden flex-col items-center gap-6 self-end pb-1 lg:flex">
          <Heart className={ico} strokeWidth={1.9} /><MessageCircle className={`${ico} -scale-x-100`} strokeWidth={1.9} /><Send className={ico} strokeWidth={1.9} />
          <Bookmark className={ico} strokeWidth={1.9} /><MoreHorizontal className={ico} strokeWidth={1.9} />
          <span className="keep-round h-[26px] w-[26px] rounded-[6px] border border-[#dbdbdb] bg-cover bg-center" style={{ backgroundImage: `url(${AD.poster})` }} />
        </div>
      </div>
      {/* The results: the reel's Instagram insights and the Stripe-style users chart */}
      <div className="relative w-[50%] shrink-0 min-[360px]:w-[44%] sm:w-[300px] lg:w-[330px]">
        {/* Instagram's insights side panel, docked full height like on instagram.com */}
        <div className="absolute inset-y-0 right-0 w-full border-l border-[#262a2f] sm:w-[300px]"><IgViews /></div>
      </div>
      {/* Stripe, a second app on top: its own small window, layered over the corner (on phones it spans the bottom) */}
      <div className="stripe-pop keep-round absolute inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-6 sm:right-8 sm:w-[300px] overflow-hidden rounded-[10px] bg-white shadow-[0_30px_60px_-20px_rgba(15,23,42,0.55),0_0_0_1px_rgba(15,23,42,0.08)]">
          <div className="flex items-center gap-2 border-b border-[#ebeef1] px-3 py-2">
            <span className="flex gap-1.5">{["#ff5f57", "#febc2e", "#28c840"].map((c) => <i key={c} className="keep-round h-2.5 w-2.5 rounded-full" style={{ background: c }} />)}</span>
            <span className="ml-1 text-[11.5px] text-[#6a7383]">dashboard.stripe.com</span>
          </div>
          <div className="flex h-[176px] flex-col"><StripeCard /></div>
      </div>
    </div>
  );
}

/** Demo: the editor starts paused; the cursor clicks Play, the whole ad plays once, then the cursor rests on Done. */
function DemoStep({ ready }: { ready: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const { pt, move, click } = useCursor(root);
  const q = <T extends HTMLElement>(sel: string) => root.current?.querySelector<T>(sel) ?? null;
  const playBtn = () => q<HTMLButtonElement>('button[aria-label="Play"], button[aria-label="Pause"]');
  const done = () => q<HTMLElement>(".btn-primary");
  const finished = useOnce(() => { move(done()); ready(); });
  const later = useRef<number[]>([]);
  useEffect(() => {
    const v = q<HTMLVideoElement>("video[aria-label]");
    if (!v) return;
    let last = 0, armed = false, fallback = 0;
    const onPlay = () => { if (armed) return; armed = true; fallback = window.setTimeout(finished, (AD_SHOTS[AD_SHOTS.length - 1].to + 1.5) * 1000); };
    const onTime = () => { if (armed && v.currentTime < last - 1) finished(); last = v.currentTime; }; // the reel loops: its first wrap = played once
    v.addEventListener("play", onPlay);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("ended", finished);
    return () => { clearTimeout(fallback); later.current.forEach(clearTimeout); v.removeEventListener("play", onPlay); v.removeEventListener("timeupdate", onTime); v.removeEventListener("ended", finished); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useTimeline([
    [500, () => move(playBtn())],
    [1400, () => { const b = playBtn(); if (b?.getAttribute("aria-label") === "Play") { click(); b.click(); } }],
  ]);
  return (
    <div ref={root} className="relative flex h-full flex-col">
      <DemoPanel reel={AD} captions startPaused side={() => <ScriptChat />} />
      <Cursor pt={pt} />
    </div>
  );
}

function GenStep({ ready }: { ready: () => void }) {
  const root = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null), phone = useRef<HTMLDivElement>(null);
  const { pt, move, click } = useCursor(root);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const started = useRef(false);
  const later = useRef<number[]>([]);
  useEffect(() => () => later.current.forEach(clearTimeout), []);
  // The cursor or a visitor's own click starts it; whichever is first, it runs once. Its timer dies with the step.
  const start = () => { if (started.current) return; started.current = true; setState("busy"); later.current.push(window.setTimeout(() => { setState("done"); ready(); }, GEN_MS)); };
  // The viral hook plays through once; then the cursor goes to Generate and clicks it.
  const played = useRef(false);
  const lastT = useRef(0); // the hook loops nonstop; its first wrap back to the start means it played once
  const afterHook = () => {
    if (played.current) return;
    played.current = true;
    if (started.current) return;
    move(btn.current);
    later.current.push(window.setTimeout(() => { if (!started.current) { click(); start(); } }, 900));
    later.current.push(window.setTimeout(() => move(btn.current, 0.5, 2.2), 900 + GEN_MS + 500)); // off the button, the made hook in full view
  };
  useTimeline([[4400, afterHook]]); // in case the video never reports its time (3.43 s clip: the full hook at normal speed)
  return (
    <div ref={root} className="relative flex h-full flex-col">
      {/* /start's laptop "Ready to make your hook" screen: the hook playing on the phone, the 3 picks ticked green, the button. */}
      <StepHead title="Ready to make your hook" sub="Olivia remakes this hook for mavya.app." />
      <div className="mt-5 flex min-h-0 flex-1 flex-col items-center gap-5 sm:flex-row sm:gap-7">
        <div ref={phone} className="relative aspect-[9/16] min-h-0 flex-1 shrink-0 overflow-hidden sm:h-full sm:flex-none bg-black shadow-[0_18px_40px_-20px_rgba(15,23,42,0.55)]">
          {state === "done"
            ? <video key="made" src="/landing/walkthrough/made-hook-v2.mp4" poster="/landing/walkthrough/made-hook.jpg" muted loop autoPlay playsInline className="step-in absolute inset-0 h-full w-full object-cover" />
            : <video key="viral" src="/landing/walkthrough/viral-hook-v2.mp4" poster="/landing/walkthrough/viral-hook.jpg" muted loop autoPlay playsInline onTimeUpdate={(e) => { const t = e.currentTarget.currentTime; if (t < lastT.current - 1) afterHook(); lastT.current = t; }} className="absolute inset-0 h-full w-full object-cover" />}
          {state !== "busy" && (
            <div className="absolute inset-x-0 -bottom-px flex items-center gap-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2.5 pb-2.5 pt-8">
              <img src="/start/faces/olivia.webp" alt="" className="keep-round h-7 w-7 shrink-0 rounded-full border-2 border-white object-cover" />
              <p className="truncate text-[12.5px] font-semibold text-white">Starring Olivia</p>
            </div>
          )}
          {state === "busy" && <Making />}
        </div>
        <div className="w-full min-w-0 sm:flex-1">
          <div className="hidden border border-line bg-panel p-4 sm:block shadow-[0_10px_30px_-18px_rgba(15,23,42,0.35)]">
            <span className="inline-flex items-center gap-1.5 bg-done/10 px-2.5 py-1 text-[12.5px] font-bold text-done"><span className="h-2 w-2 animate-pulse bg-done" />All set</span>
            <div className="mt-3 flex flex-col divide-y divide-line [&>*]:py-2.5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
              <GenPick title="Viral hook" sub="Went viral, 443K views"><img src="/landing/pair3-before.webp" alt="" className="h-12 w-[34px] object-cover" /></GenPick>
              <GenPick title="Your AI face" sub="Olivia"><img src="/start/faces/olivia.webp" alt="" className="keep-round h-10 w-10 rounded-full object-cover" /></GenPick>
              <GenPick title="Made for" sub="mavya.app"><span className="grid h-10 w-10 place-items-center bg-accent-tint text-[18px] font-bold text-accent">M</span></GenPick>
            </div>
          </div>
          <button ref={btn} type="button" onClick={start} className={`flex h-14 w-full items-center justify-center gap-2 bg-accent sm:mt-5 text-[17px] font-semibold text-white shadow-[0_8px_24px_-8px_var(--accent)] active:scale-[0.98] ${state === "idle" ? "turn-hint hover:bg-accent-hover" : ""}`}>
            {state === "idle" && <><Sparkles className="h-5 w-5" /> Generate hook</>}
            {state === "busy" && <Loader2 className="h-5 w-5 animate-spin" aria-label="Generating" />}
            {state === "done" && <span className="check-pop flex items-center gap-2"><Check className="h-5 w-5" strokeWidth={3} />Done</span>}
          </button>
        </div>
      </div>
      <Cursor pt={pt} />
    </div>
  );
}

function GenPick({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid w-10 shrink-0 place-items-center">{children}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] text-muted">{title}</span>
        <span className="block truncate text-[15px] font-semibold">{sub}</span>
      </span>
      <span className="keep-round grid h-6 w-6 shrink-0 place-items-center rounded-full bg-done text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
    </div>
  );
}

/** A macOS Safari window: rounded corners (keep-round opts out of the landing's square rule), a hairline edge, layered
 *  soft shadow, traffic lights, back/forward, a centred address field and the share/new-tab icons on the right. */
function MacWindow({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="keep-round overflow-hidden rounded-[12px] bg-panel shadow-[0_0_0_1px_rgba(15,23,42,0.10),0_2px_4px_rgba(15,23,42,0.04),0_28px_70px_-22px_rgba(15,23,42,0.38)]">
      <div className="grid h-[52px] grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-black/[0.08] bg-[linear-gradient(#f7f8fa,#eef0f3)] px-[18px]">
        <div className="flex items-center gap-5">
          <span className="flex gap-2" aria-hidden>
            <span className="keep-round h-3 w-3 rounded-full bg-[#ff5f57] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.18)]" />
            <span className="keep-round h-3 w-3 rounded-full bg-[#febc2e] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.18)]" />
            <span className="keep-round h-3 w-3 rounded-full bg-[#28c840] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.18)]" />
          </span>
          <span className="hidden items-center gap-3 text-[#8a8f98] sm:flex" aria-hidden><ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2} /><ChevronRight className="h-[18px] w-[18px] opacity-50" strokeWidth={2} /></span>
        </div>
        <span className="keep-round flex h-[30px] w-[min(440px,52vw)] items-center justify-center gap-1.5 rounded-[7px] bg-black/[0.055] px-3 text-[13px] text-[#3c4149]">
          <Lock className="h-3 w-3 shrink-0 text-[#8a8f98]" /><span className="min-w-0 truncate">{url}</span>
        </span>
        <span className="hidden items-center justify-end gap-4 text-[#8a8f98] sm:flex" aria-hidden><Share className="h-[17px] w-[17px]" strokeWidth={1.8} /><Plus className="h-[18px] w-[18px]" strokeWidth={1.8} /><Copy className="h-[16px] w-[16px]" strokeWidth={1.8} /></span>
      </div>
      {children}
    </div>
  );
}

function StepHead({ title, sub }: { title: string; sub: string }) {
  return (
    <>
      <h3 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] lg:text-[36px]">{title}</h3>
      <p className="mt-2 text-[16px] leading-[1.5] text-muted lg:text-[17px]">{sub}</p>
    </>
  );
}

const URLS: Record<Key, string> = { app: "mavya.app/start", hook: "mavya.app/start", face: "mavya.app/start", generate: "mavya.app/studio/new/generate", demo: "mavya.app/studio/new/demo", post: "instagram.com" };
const CURSOR_STEPS: Key[] = ["app", "hook", "face", "generate", "demo"];

export function ScriptSection() {
  // Founder 12-29: opens on the hook step; the app step stays one click back. Mock only: ?step5 opens step 5, clamped so
  // ?step0 / ?step9 do not crash. Client only (loaded after the page), so window is there.
  const [step, setStep] = useState(() => { const m = /step(\d)/.exec(window.location.search); return m ? Math.min(STEPS.length - 1, Math.max(0, Number(m[1]) - 1)) : 1; });
  const [shot, setShot] = useState(0);
  const [run, setRun] = useState(0); // remounts a step so its cursor plays again
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [started, setStarted] = useState(false); // the first time it is on screen; the cursor starts then

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Reduced motion only turns off the small CSS effects; the steps still move on, or the walkthrough would stop at step 1.
    const io = new IntersectionObserver(([e]) => { setSeen(e.isIntersecting); if (e.isIntersecting) setStarted(true); }, { threshold: 0.3 });
    io.observe(el);
    // Backup for browsers that are slow to report: already on screen at load means start now.
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.7 && r.bottom > 0) { setSeen(true); setStarted(true); }
    return () => io.disconnect();
  }, []);

  // Off screen, nothing plays (saves the phone's battery and main thread); back on screen, what was playing plays again.
  // A video that starts while off screen (a step's timer mounted it) is stopped as it starts.
  const seenRef = useRef(seen);
  useEffect(() => {
    seenRef.current = seen;
  }, [seen]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onPlay = (e: Event) => { const v = e.target as HTMLVideoElement; if (!seenRef.current) { v.pause(); v.dataset.offscreen = "1"; } };
    el.addEventListener("play", onPlay, true);
    return () => el.removeEventListener("play", onPlay, true);
  }, []);
  useEffect(() => {
    const vids = box.current?.querySelectorAll("video");
    vids?.forEach((v) => {
      if (!seen && !v.paused) { v.pause(); v.dataset.offscreen = "1"; }
      else if (seen && v.dataset.offscreen) { delete v.dataset.offscreen; void v.play().catch(() => undefined); }
    });
  }, [seen]);

  const cur = STEPS[step];
  const cursorStep = CURSOR_STEPS.includes(cur.key);
  const last = step === STEPS.length - 1;
  const editing = false;
  const [ready, setReady] = useState(false);

  // No auto-play between steps: each step plays once, then waits for a click. Demo walks its 4 shots once, then opens the editor and stops.
  useEffect(() => {
    if (!seen || cursorStep || ready) return;
    const more = false; // Demo is one screen now (the editor), no shots to walk
    const ms = cur.key === "demo" && shot >= SHOTS.length ? EDIT.ms : cur.ms;
    const t = setTimeout(() => (more ? setShot(shot + 1) : setReady(true)), ms);
    return () => clearTimeout(t);
  }, [seen, step, shot, cur, cursorStep, ready, run]);

  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    const b = bar.current;
    // The open step sits in the middle. Measured against the bar itself (offsetLeft counted from a far parent, so on phones
    // the open tab ended up half cut at the edge, founder 2026-12-29).
    if (el && b) b.scrollTo({ left: b.scrollLeft + el.getBoundingClientRect().left - b.getBoundingClientRect().left - (b.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [step]);
  const go = (i: number) => { setStep(i); setShot(0); setReady(false); setRun((r) => r + 1); }; // opens a step and plays it from the start
  const next = () => { if (!last) go(step + 1); };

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

        <div ref={box} className="mt-12">
          <MacWindow url={editing ? "mavya.app/studio/new/edit" : URLS[cur.key]}>
            <div className="landing-theme bg-bg">
              {/* The real app's step bar (run-view.tsx STEP_TABS): short names, a check once a step is done. */}
              <div className="border-b border-line bg-panel p-2 sm:p-3">
                <div ref={bar} role="tablist" aria-label="Steps" className="flex gap-1 overflow-x-auto border border-line bg-panel p-1 [scrollbar-width:none] max-md:[mask-image:linear-gradient(to_right,transparent,#000_28px,#000_calc(100%-28px),transparent)]">
                  {STEPS.map((x, i) => {
                    const on = i === step;
                    const hint = ready && i === step + 1; // once a step has played, the next one pulses: "click me"
                    return (
                      <button key={x.key} type="button" role="tab" aria-selected={on} onClick={() => go(i)} className={`relative flex h-10 flex-1 shrink-0 basis-auto items-center justify-center gap-1.5 whitespace-nowrap px-3.5 text-[14px] font-semibold ${on ? "bg-accent text-white" : hint ? "tab-hint text-accent hover:bg-raised" : "text-muted hover:bg-raised hover:text-ink"}`}>
                        {x.label}
                        {i < step && <span className="grid h-4 w-4 shrink-0 place-items-center bg-[#1f9d55] text-white"><Check className="h-2.5 w-2.5" strokeWidth={3} aria-label="done" /></span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Every step is the same size. */}
              <div className={`h-[640px] overflow-hidden ${cur.key === "demo" ? "" : cur.key === "post" ? "" : "px-5 py-8"}`}>
                <div key={`${cur.key}-${run}`} className={`step-in mx-auto h-full ${cur.key === "demo" ? "flex flex-col" : cur.key === "post" ? "" : "max-w-[620px]"}`}>
                  {!started ? null
                    : cur.key === "post" ? <PostStep />
                    : cur.key === "demo" ? <DemoStep ready={() => setReady(true)} /> /* founder 12-29: the full How it works editor, Clips on the left */
                    : cur.key === "app" ? <AppStep next={next} ready={() => setReady(true)} />
                    : cur.key === "hook" ? <PickStep kind="hook" next={next} ready={() => setReady(true)} />
                    : cur.key === "face" ? <PickStep kind="face" next={next} ready={() => setReady(true)} />
                    : cur.key === "generate" ? <GenStep ready={() => setReady(true)} />
                    : null}
                </div>
              </div>
            </div>
          </MacWindow>
        </div>

        <div className="mt-9 flex flex-col items-center gap-3">
          <Link href="/start" className="btn-primary h-[52px] px-6 text-[16px] sm:px-8">Make my viral reel<ArrowRight className="h-4 w-4" /></Link>
          <p className="text-[13.5px] font-semibold text-soft">$0 today. 3 days free. Cancel anytime.</p>
        </div>
      </div>
      <style>{`
        .script-shot, .step-in { animation: script-in 380ms cubic-bezier(0.16, 1, 0.3, 1) both; }
        @keyframes script-in { from { opacity: 0.001; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .cursor-press { animation: cursor-press 260ms ease-out; }
        @keyframes cursor-press { 50% { transform: scale(0.82); } }
        .cursor-ring { animation: cursor-ring 500ms ease-out both; }
        @keyframes cursor-ring { from { opacity: 0.9; transform: scale(0.4); } to { opacity: 0; transform: scale(1.4); } }
        .caret { animation: caret 1.06s steps(1) 0.5s infinite; }
        .check-pop { animation: check-pop 280ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        @keyframes check-pop { from { opacity: 0; transform: scale(0.6); } to { opacity: 1; transform: none; } }
        @keyframes caret { 50% { opacity: 0; } }
        .tab-hint { animation: tab-hint 1.6s ease-in-out infinite; }
        @keyframes tab-hint { 0%, 100% { box-shadow: inset 0 0 0 2px transparent; background: transparent; } 50% { box-shadow: inset 0 0 0 2px var(--accent); background: var(--accent-tint); } }
        .turn-hint { animation: turn-hint 1.6s ease-in-out infinite; }
        @keyframes turn-hint { 0%, 100% { box-shadow: 0 0 0 0 transparent; } 50% { box-shadow: 0 0 0 5px var(--accent-line); } }
        .stripe-pop { animation: stripe-pop 600ms cubic-bezier(0.16, 1, 0.3, 1) 1000ms both; }
        @keyframes stripe-pop { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
        .strike-in { stroke-dasharray: 1 2; stroke-dashoffset: 1.01; animation: strike-in 520ms cubic-bezier(0.65, 0, 0.35, 1) both; }
        @keyframes strike-in { to { stroke-dashoffset: 0; } }
        .chat-dot { animation: chat-dot 900ms ease-in-out infinite; }
        @keyframes chat-dot { 0%, 100% { opacity: 0.3; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-2px); } }
        .edit-head { left: 8px; animation: edit-play 5s linear infinite; }
        @keyframes edit-play { from { left: 0; } to { left: calc(100% - 2px); } }
        @media (prefers-reduced-motion: reduce) { .script-shot, .step-in, .cursor-press, .cursor-ring, .caret, .check-pop, .strike-in, .stripe-pop, .chat-dot, .edit-head, .tab-hint, .turn-hint { animation: none; } .strike-in { stroke-dashoffset: 0; } }
      `}</style>
    </section>
  );
}
