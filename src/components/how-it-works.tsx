"use client";

import { createContext, useContext, useEffect, useRef, useState, type RefObject } from "react";
import Link from "@/components/pending-link";
import { HOOKS as LIBRARY } from "@/components/library-strip";
import { ArrowRight, Check, Film, Lock, Music, Plus, Play, Scissors, Search, Type, Upload, Pause } from "lucide-react";

/*
 * How it works, in the Etsy Mavya "Research" layout (2026-10-17): the steps on the left, the active one marked
 * by an accent rail that fills while the steps advance on their own (every 7 s, paused on hover, stopped once a
 * step is clicked); on the right, that step's screen in a browser window. The screens are drawn in code from
 * real material (library covers, the AI cast, a real demo video); they illustrate the app, they are not live.
 */
const ROTATE_MS = 7000;
/** True while the section is on screen and the tab is visible: timers and videos inside run only then. */
export const Live = createContext(true);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function useLiveSection(ref: RefObject<HTMLElement | null>) {
  const [onScreen, setOnScreen] = useState(false);
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    const vis = () => setShown(!document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, [ref]);
  return onScreen && shown;
}
/** A panel video that plays only while the section is live (and never for reduced motion). */
function useLivePlay(paused = false) {
  const live = useContext(Live);
  const ref = useRef<HTMLVideoElement>(null);
  // No deps: also runs after a keyed video remounts.
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // Off screen or paused by hand: pause. Reduced motion: never starts by itself, but a press on Play still plays.
    if (!live || paused) v.pause();
    else if (!reducedMotion()) void v.play().catch(() => undefined);
  });
  return ref;
}

const STEPS = [
  { key: "hook", title: "Find your hook", body: "Hooks with millions of views. Pick your favorite.", url: "mavya.app/library", Panel: LibraryPanel },
  { key: "remix", title: "Make it yours", body: "Your face, one from our library, or one you describe. Mavya recreates the hook with it.", url: "mavya.app/studio/new/character", Panel: CharacterPanel },
  { key: "demo", title: "Viral script + easy editor", body: "Get a viral script for your app, shot by shot. Film it on your phone in a minute.", url: "mavya.app/studio/new/demo", Panel: DemoPanel },
  { key: "sound", title: "Add sound and export", body: "The hook's original audio or a trending track. Ready to post.", url: "mavya.app/studio/new/sound", Panel: SoundPanel },
];

export function HowItWorks() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hovering, setHovering] = useState(false);
  const section = useRef<HTMLElement>(null);
  const live = useLiveSection(section);
  // Phones get the standard stacked layout (founder 2026-12-14): each step with its own screen right under it, no
  // tabs, no rotation. Wide screens keep the steps-left, screen-right layout. The section is far below the first
  // screen, so picking the layout after load moves nothing anyone is looking at.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const follow = () => setWide(mq.matches);
    follow();
    mq.addEventListener("change", follow);
    return () => mq.removeEventListener("change", follow);
  }, []);
  const running = wide && auto && !hovering && live;
  useEffect(() => {
    if (!running) return;
    if (reducedMotion()) return;
    const t = window.setTimeout(() => setActive((a) => (a + 1) % STEPS.length), ROTATE_MS);
    return () => window.clearTimeout(t);
  }, [running, active]);
  const pick = (i: number) => {
    setActive(i);
    setAuto(false);
  };
  const current = STEPS[active];
  return (
    <section ref={section} id="how" className="scroll-mt-24 overflow-x-clip border-y border-line bg-panel py-20 sm:py-28">
      <div className="mx-auto max-w-[1280px] px-5">
        <p className="text-[14px] font-semibold text-accent">How it works</p>
        <h2 className="mt-2 max-w-[760px] text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[44px]">From viral hook to finished video in minutes.</h2>

        {!wide ? (
          <ol className="mt-12 flex flex-col gap-16">
            {STEPS.map((s, i) => <PhoneStep key={s.key} step={s} n={i + 1} />)}
          </ol>
        ) : (
        <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,0.74fr)_minmax(0,1.26fr)] lg:gap-16" onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
          <div role="tablist" aria-orientation="vertical" aria-label="How it works" className="flex flex-col">
            {STEPS.map((s, i) => {
              const on = i === active;
              return (
                <div key={s.key} className="relative pl-7">
                  <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-line" />
                  {on && (
                    <span
                      key={`${active}-${running}`}
                      aria-hidden
                      className={`absolute inset-y-0 left-0 w-[3px] origin-top bg-accent ${running ? "animate-[hiw-rail_linear_both] motion-reduce:animate-none" : ""}`}
                      style={running ? { animationDuration: `${ROTATE_MS}ms` } : undefined}
                    />
                  )}
                  <button type="button" role="tab" aria-selected={on} aria-controls="hiw-panel" onClick={() => pick(i)} className="group block w-full cursor-pointer py-6 text-left">
                    <span className={`block text-[13px] font-semibold tabular-nums transition-colors ${on ? "text-accent" : "text-soft"}`}>Step {i + 1}</span>
                    <span className={`mt-1 block text-[20px] font-semibold tracking-[-0.015em] transition-colors ${on ? "text-text" : "text-muted group-hover:text-text"}`}>{s.title}</span>
                    <span className={`mt-2.5 block max-w-[400px] text-[16px] leading-[1.65] transition-colors ${on ? "text-muted" : "text-soft"}`}>{s.body}</span>
                  </button>
                  {on && (
                    <Link href="/studio" className="-mt-2 mb-5 inline-flex items-center gap-1.5 text-[16px] font-semibold text-accent hover:underline">
                      Get started <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>

          <div className="relative">
            <div aria-hidden className="pointer-events-none absolute -inset-16 bg-[radial-gradient(rgba(21,18,31,0.11)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_72%)]" />
            <div id="hiw-panel" role="tabpanel" key={current.key} className="relative animate-[hiw-fade_380ms_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none">
              <AppWindow url={current.url}>
                <div className="flex flex-col overflow-hidden text-left sm:h-[640px]">
                  <Live.Provider value={live}>
                    <current.Panel />
                  </Live.Provider>
                </div>
              </AppWindow>
            </div>
          </div>
        </div>
        )}
      </div>
    </section>
  );
}

/** One step on a phone: its words, then its screen. The screen is drawn only once you scroll near it (step 2 alone
 *  is 16 cast pictures, about 390 KB), and its videos and timers run only while it is on screen. */
function PhoneStep({ step, n }: { step: (typeof STEPS)[number]; n: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const live = useLiveSection(ref);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <li ref={ref} className="flex flex-col">
      <span className="text-[13px] font-semibold tabular-nums text-accent">Step {n}</span>
      <h3 className="mt-1 text-[22px] font-semibold tracking-[-0.015em]">{step.title}</h3>
      <p className="mt-2 text-[16px] leading-[1.65] text-muted">{step.body}</p>
      <div className="mt-6">
        <AppWindow url={step.url}>
          <div className="flex flex-col overflow-hidden text-left sm:h-[640px]">
            {near ? (
              <Live.Provider value={live}>
                <step.Panel />
              </Live.Provider>
            ) : <div className="min-h-[560px] sm:h-[640px]" />}
          </div>
        </AppWindow>
      </div>
      {n === 1 && (
        <Link href="/studio" className="mt-5 inline-flex items-center gap-1.5 text-[16px] font-semibold text-accent hover:underline">
          Get started <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </li>
  );
}

export function AppWindow({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[18px] border border-line bg-panel">
      <div className="flex items-center gap-3 border-b border-line bg-raised/80 px-4 py-3">
        <span className="flex gap-2" aria-hidden>
          <span className="keep-round h-3 w-3 rounded-full bg-[#ff5f57] ring-1 ring-inset ring-black/10" />
          <span className="keep-round h-3 w-3 rounded-full bg-[#febc2e] ring-1 ring-inset ring-black/10" />
          <span className="keep-round h-3 w-3 rounded-full bg-[#28c840] ring-1 ring-inset ring-black/10" />
        </span>
        {/* Bar fills the free width on phones; the text itself truncates so the lock never gets pushed out. */}
        <span className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-panel px-3 py-1.5 text-[12.5px] text-muted shadow-[0_0_0_1px_rgba(21,18,31,0.06)] sm:mx-auto sm:w-[min(360px,60%)] sm:flex-none"><Lock className="h-3 w-3 shrink-0 text-soft" /><span className="min-w-0 truncate">{url}</span></span>
        <span className="hidden w-[42px] shrink-0 sm:block" aria-hidden />
      </div>
      {children}
    </div>
  );
}

/*
 * Step 1: the library like a research tool (same pattern as the Etsy Mavya keyword panel): the selected hook
 * plays on top with its numbers, a table of hooks below. Real hooks from the library with their real numbers;
 * click a row to play it. No auto-advance: the main hook stays selected (founder 2026-12-14: too much swapping).
 */
const HOOKS = [
  { code: "DcOiTp0xxTK", line: "Been living paycheck to paycheck for 3 yrs and NOW I find this??!", app: "Maxle", format: "Text + music", views: "5.6M", likes: "34.7K", comments: "126" },
  { code: "Dd--YQOqo16", line: "My sister is actually nuts why is this her wedding invitation", app: "Replit", format: "Text + music", views: "5.0M", likes: "221K", comments: "335" },
  { code: "DdCqlaoP67w", line: "bro rate my startup idea", app: "Mise", format: "Text + music", views: "4.8M", likes: "71.2K", comments: "380" },
  { code: "DdLjyNctVi9", line: "im so dead look what my sister just sent out to the WHOLE family", app: "Figma", format: "Voiceover", views: "3.6M", likes: "198K", comments: "523" },
  { code: "DbHo7QFIvD4", line: "pov: he airdrops you THIS", app: "Figma", format: "Text + music", views: "3.3M", likes: "29.8K", comments: "202" },
];
export function LibraryPanel() {
  const live = useContext(Live);
  const [sel, pick] = useState(0);
  const video = useLivePlay();
  const h = HOOKS[sel];
  const stat = (label: string, value: string) => (
    <div>
      <p className="text-[12px] text-soft">{label}</p>
      <p className="mt-0.5 text-[20px] font-semibold tabular-nums tracking-[-0.01em]">{value}</p>
    </div>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="shrink-0 text-[16px] font-semibold">Viral library</h3>
        <span className="flex h-9 min-w-0 max-w-[200px] flex-1 items-center gap-2 rounded-lg bg-raised px-3 text-[13px] text-soft"><Search className="h-4 w-4 shrink-0" /><span className="truncate">Search hooks</span></span>
      </div>

      <div className={BODY}>
        <div key={h.code} className={`${MEDIA} ${FADE_IN}`}>
          <video ref={video} src={live ? `/landing/lib-${h.code}.mp4` : undefined} preload="none" poster={`/landing/lib-${h.code}.webp`} muted loop playsInline aria-label={h.line} className="absolute inset-0 h-full w-full object-cover" />
        </div>
        <div className="flex min-h-0 min-w-0 flex-col sm:self-stretch">
          <div key={h.code} className={`flex flex-col pb-6 ${FADE_IN}`}>
          <div className="flex items-center gap-2 text-[12px] font-semibold">
            <span className="rounded-full bg-raised px-2 py-0.5 text-muted">{h.format}</span>
            <span className="rounded-full bg-accent-tint px-2 py-0.5 text-accent">Demo: {h.app}</span>
          </div>
          <p className="mt-3 text-[18px] font-semibold leading-snug tracking-[-0.01em]">“{h.line}”</p>
          <div className="mt-5 grid grid-cols-3 gap-4 border-t border-line pt-4">
            {stat("Views", h.views)}
            {stat("Likes", h.likes)}
            {stat("Comments", h.comments)}
          </div>
          <span className="btn-primary mt-4 h-9 w-fit px-4 text-[13px]">Use this hook</span>
          </div>

      {/* The library as cards, like the real Viral library page: the 5 above, then more fading out, so the panel is
          full (founder 2026-12-14: 5 looked empty). Small stills (about 8 KB), drawn only once this screen is near. */}
      <div className="relative min-h-0 flex-1 overflow-hidden max-sm:max-h-[330px] [mask-image:linear-gradient(to_bottom,#000_45%,transparent)]">
        <div className="grid grid-cols-5 gap-2">
          {LIBRARY.slice(0, 15).map(([code, views], i) => {
            const card = `relative aspect-[9/16] overflow-hidden rounded-lg bg-raised bg-cover bg-center`;
            const label = <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1 pb-1 pt-3 text-left text-[10.5px] font-semibold tabular-nums text-white">{views}</span>;
            const bg = { backgroundImage: `url(/landing/hooks-sm/${code}.webp)` };
            return i < HOOKS.length ? (
              <button key={code} type="button" onClick={() => pick(i)} aria-label={HOOKS[i].line} aria-pressed={i === sel} style={bg} className={`${card} cursor-pointer transition-[box-shadow,opacity] ${i === sel ? "ring-[3px] ring-accent" : "opacity-90 hover:opacity-100"}`}>{label}</button>
            ) : (
              <span key={code} aria-hidden style={bg} className={`${card} opacity-90`}>{label}</span>
            );
          })}
        </div>
      </div>
        </div>
      </div>
    </div>
  );
}

/** Shared by the step screens: which row is selected; it advances on its own until a row is clicked. */
function useCycle(count: number, ms: number) {
  const [sel, setSel] = useState(0);
  const [auto, setAuto] = useState(true);
  const live = useContext(Live);
  useEffect(() => {
    if (!auto || !live || reducedMotion()) return;
    const t = window.setTimeout(() => setSel((x) => (x + 1) % count), ms);
    return () => window.clearTimeout(t);
  }, [auto, live, sel, count, ms]);
  const pick = (i: number) => {
    setSel(i);
    setAuto(false);
  };
  return [sel, pick] as const;
}

/** Every step screen: a big 9:16 media column on the left, the facts and the list on the right. */
const BODY = "mt-6 grid min-h-0 flex-1 grid-cols-1 items-start gap-6 sm:grid-cols-[280px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)] sm:gap-9";
const FADE_IN = "animate-[hiw-fade_380ms_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none";
const MEDIA = "relative mx-auto aspect-[9/16] w-full max-w-[240px] overflow-hidden sm:max-w-none rounded-2xl bg-ink ring-1 ring-black/5 sm:aspect-auto sm:h-full";
const TAG = "rounded-full px-2 py-0.5 text-[12px] font-semibold";

/*
 * Step 2: the selected character large, two choices (use them, or your own photo) and the cast grid below.
 * Founder 2026-12-14: no extra sentences, no auto swapping; click a face to pick it.
 */
const CAST = ["olivia", "ella", "jake", "sienna", "liam", "freya", "ava", "marcus", "zuri", "isla", "noah", "harper", "mei", "emma", "owen", "chloe"];
// The rest of the cast, fading out under the first rows (founder 2026-12-14: fill the panel). 96 px stills, about 3 KB each.
const CAST_MORE = ["andre", "priya", "kenji", "bella", "malik", "yuna", "ryan", "grace", "arjun", "lily", "jordan", "hana", "max", "imani", "ethan", "sophie", "minho", "tiana", "kate", "ayo", "clara", "jun", "nora", "quinn", "aiko", "amara", "ananya", "diya", "eva", "hannah", "isha", "jada", "jiwoo", "josie", "kayla", "kim", "leah", "linh", "maddie", "meera", "mia", "mina", "molly", "nala", "nia", "piper", "riya", "ruby", "simone", "sora", "summer", "tala", "tess", "xiao", "zoe"];
const CAST_TOTAL = 70;
export function CharacterPanel() {
  const [sel, pick] = useState(0);
  const id = CAST[sel];
  const name = id[0].toUpperCase() + id.slice(1);
  return (
    <div className="flex min-h-0 flex-1 flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[16px] font-semibold">Choose your character</h3>
        <span className="text-[13px] text-soft">{CAST_TOTAL} in the library</span>
      </div>

      <div className={BODY}>
        <div key={id} className={`${MEDIA} ${FADE_IN}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/characters/view/${id}.webp`} alt={name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute inset-x-2 bottom-2 rounded-md bg-black/55 px-2 py-1.5 backdrop-blur">
            <span className="block text-[10.5px] font-semibold text-white">Generating hook</span>
            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/25">
              <span className="block h-full w-full origin-left animate-[hiw-grow_2600ms_linear_infinite] rounded-full bg-accent motion-reduce:animate-none" />
            </span>
          </span>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col sm:self-stretch">
          <div key={id} className={`flex flex-col pb-6 ${FADE_IN}`}>
          <p className="text-[22px] font-semibold tracking-[-0.015em]">{name}</p>
          <div className="flex flex-wrap gap-2 pt-3">
            <span className="btn-primary h-9 px-4 text-[13px]">Use {name}</span>
            <span className="flex h-9 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[13px] font-semibold"><Upload className="h-3.5 w-3.5" />Your photo</span>
          </div>
          </div>

      <div className="border-b border-line px-0.5 pb-2 text-[12px] font-semibold text-soft">Characters</div>
      <div className="relative mt-2.5 min-h-0 flex-1 overflow-hidden max-sm:max-h-[260px] [mask-image:linear-gradient(to_bottom,#000_40%,transparent)]">
        <div className="grid grid-cols-8 gap-2">
          {CAST.map((c, i) => (
            <button
              key={c}
              type="button"
              onClick={() => pick(i)}
              aria-label={c}
              aria-pressed={i === sel}
              className={`aspect-square cursor-pointer rounded-lg bg-raised bg-cover bg-center transition-[box-shadow,opacity] ${i === sel ? "ring-[3px] ring-accent" : "opacity-85 hover:opacity-100"}`}
              style={{ backgroundImage: `url(/characters/mini/${c}.webp)` }}
            />
          ))}
          {CAST_MORE.slice(0, 40).map((c) => <span key={c} aria-hidden className="aspect-square rounded-lg bg-raised bg-cover bg-center opacity-85" style={{ backgroundImage: `url(/characters/mini/${c}.webp)` }} />)}
        </div>
      </div>
        </div>
      </div>
    </div>
  );
}

/*
 * Step 3, almost the real editor but simpler (founder 2026-12-14): "Edit video" with Done, the clips on the left,
 * the whole video in the middle, and the timeline under it like the app: play and time, Cut / Text / Sound, a text
 * track, the clips as film strips with their cuts, and the sound. The playhead follows the video; click anywhere on
 * the timeline (or a clip) to jump there. Times are this video's own scenes.
 */
export const DEMO = { src: "/landing/lib-DbHo7QFIvD4.mp4", poster: "/landing/lib-DbHo7QFIvD4.webp" };
export const SHOTS = [
  { from: 0, to: 3, title: "The hook", text: "Your character reacts to the hook. Mavya makes this part.", camera: "Selfie", onScreen: "pov: you’ve been flirting with the guy at your cafe for weeks now and today he airdrops you THIS" },
  { from: 3, to: 6, title: "The AirDrop arrives", text: "Film your laptop over your shoulder as the link pops up in the corner.", camera: "Over the shoulder", onScreen: "pov: you’ve been flirting with the guy at your cafe for weeks now and today he airdrops you THIS" },
  { from: 6, to: 10, title: "The question", text: "The site opens on “wanna go on a date?”. Go for the no: it runs away.", camera: "Close on the screen", onScreen: "the hidden “no”" },
  { from: 10, to: 12, title: "Say yes", text: "Click YES. The page cheers back.", camera: "Close on the screen", onScreen: "I love cats" },
  { from: 12, to: 16, title: "Pick the date", text: "Open the list of date ideas, pick one, hit Next.", camera: "Close on the screen", onScreen: "the options???" },
  { from: 16, to: 20, title: "The payoff", text: "Choose a day. The date lands straight in his calendar.", camera: "Close on the screen", onScreen: "it goes straight to his calendar" },
];
const TEXTS = [
  { from: 0, to: 6, text: "pov: you’ve been flirting with the guy at your cafe…" },
  { from: 6, to: 10, text: "the hidden “no”" },
  { from: 10, to: 12, text: "I love cats" },
  { from: 12, to: 16, text: "the options???" },
  { from: 16, to: 20, text: "it goes straight to his calendar" },
];
const WAVE = Array.from({ length: 90 }, (_, i) => 4 + Math.round(Math.abs(Math.sin(i * 0.9) * 8 + Math.sin(i * 0.23) * 6)));
// `side` fills the right column (script-section.tsx chat); without it the panel is unchanged.
export type DemoReel = { src: string; poster: string; shots: readonly { from: number; to: number; title: string }[]; texts: readonly { from: number; to: number; text: string }[]; thumb: (i: number) => string };
const OWN: DemoReel = { src: DEMO.src, poster: DEMO.poster, shots: SHOTS, texts: TEXTS, thumb: (i) => `/landing/demo-shot-${i}.webp` };
// `captions`: the final page's look (mini-editor.tsx): plain blocks on the text track, the caption in its own box below.
export function DemoPanel({ side, reel = OWN, captions = false, startPaused = false }: { side?: () => React.ReactNode; reel?: DemoReel; captions?: boolean; startPaused?: boolean } = {}) {
  const { shots: SHOTS, texts: TEXTS } = reel;
  const [paused, setPaused] = useState(startPaused);
  const [playing, setPlaying] = useState(false);
  const ref = useLivePlay(paused);
  const live = useContext(Live);
  // The video is attached the first time this screen is near and then kept, so coming back never resets it under a
  // timeline still showing the old spot (Codex 2026-12-14).
  const [armed, setArmed] = useState(live);
  if (live && !armed) setArmed(true);
  const total = SHOTS[SHOTS.length - 1].to;
  // Speed (Codex 2026-12-14): the playhead moves by itself (a ref, no React render); React only redraws when the
  // shown second or the clip on screen changes, about once a second. The loop runs only while the video plays.
  const head = useRef<HTMLSpanElement>(null);
  const [sec, setSec] = useState(0);
  const [cap, setCap] = useState(0); // the caption under the playhead, exact (not rounded to the second)
  const [shot, setShot] = useState(0); // the clip under the playhead, exact
  useEffect(() => {
    const v = ref.current;
    if (!v || !armed) return;
    let raf = 0;
    const draw = () => {
      if (head.current) head.current.style.left = `${(Math.min(v.currentTime, total) / total) * 100}%`;
      setSec(Math.floor(v.currentTime));
      setCap(Math.max(0, reel.texts.findIndex((x) => v.currentTime >= x.from && v.currentTime < x.to)));
      setShot(Math.max(0, reel.shots.findIndex((x) => v.currentTime >= x.from && v.currentTime < x.to)));
    };
    const tick = () => { draw(); raf = v.paused ? 0 : requestAnimationFrame(tick); };
    const start = () => { setPlaying(true); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
    const stop = () => { setPlaying(false); cancelAnimationFrame(raf); draw(); };
    const seeked = () => { if (v.paused) draw(); };
    v.addEventListener("play", start);
    v.addEventListener("pause", stop);
    v.addEventListener("seeked", seeked);
    if (!v.paused) start();
    return () => { cancelAnimationFrame(raf); v.removeEventListener("play", start); v.removeEventListener("pause", stop); v.removeEventListener("seeked", seeked); };
  }, [ref, armed, total]);
  const at = shot;
  const pct = (x: number) => `${(Math.min(x, total) / total) * 100}%`;
  const jump = (to: number) => {
    const v = ref.current;
    if (v) v.currentTime = Math.max(0, Math.min(to, total - 0.05));
  };
  const seek = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    jump(((e.clientX - r.left) / r.width) * total);
  };
  const clock = (x: number) => `0:${String(Math.floor(x)).padStart(2, "0")}`;
  const tool = "flex items-center gap-1 rounded-lg px-1.5 py-1 text-[12px] font-bold text-text";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3">
        <h3 className="text-[15px] font-extrabold tracking-tight">Edit video</h3>
        <span className="btn-primary ml-auto h-8 gap-1 px-3 text-[12.5px]"><Check className="h-3.5 w-3.5" />Done</span>
      </div>

      {/* the clips and the whole video */}
      <div className={`flex min-h-0 flex-1 pt-4 ${side ? "gap-3 px-4 sm:justify-center sm:gap-5 sm:px-5" : "justify-center gap-5 px-5"}`}>
        <div className="hidden w-[92px] shrink-0 flex-col gap-1.5 sm:flex">
          <p className="text-[12px] font-semibold text-soft">Clips</p>
          {SHOTS.map((x, i) => (
            <button key={x.title} type="button" onClick={() => jump(x.from + 0.05)} aria-label={x.title} className={`flex cursor-pointer items-center gap-2 rounded-lg p-1 transition-colors ${i === at ? "bg-accent-tint shadow-[inset_0_0_0_1.5px_var(--accent)]" : "hover:bg-raised"}`}>
              <span className="h-[34px] w-[19px] shrink-0 rounded-[3px] bg-ink bg-cover bg-center" style={{ backgroundImage: `url(${reel.thumb(i)})` }} />
              <span className={`text-[12px] tabular-nums ${i === at ? "font-semibold text-text" : "text-muted"}`}>{i === 0 ? "Hook" : `Clip ${i}`}</span>
            </button>
          ))}
        </div>
        <div className={`relative aspect-[9/16] shrink-0 self-start overflow-hidden rounded-xl bg-ink ring-1 ring-black/5 sm:h-full sm:w-auto sm:self-auto ${side ? "w-[44%] max-w-[190px]" : "w-[190px]"}`}>
          <video ref={ref} src={armed ? reel.src : undefined} preload="none" poster={reel.poster} muted loop playsInline aria-label="A demo" className="absolute inset-0 h-full w-full object-cover" />
        </div>
        {/* keeps the video centred between the clips and this */}
        {side ? side() : <div aria-hidden className="hidden w-[92px] shrink-0 sm:block" />}
      </div>

      {/* the timeline */}
      <div className="px-5 pb-5 pt-4">
        <div className="rounded-2xl border border-line bg-panel p-3">
          <div className="mb-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const v = ref.current;
                if (!v) return;
                if (v.paused) { setPaused(false); void v.play().catch(() => undefined); } else { setPaused(true); v.pause(); }
              }}
              aria-label={playing ? "Pause" : "Play"}
              className="btn-primary h-7 w-7 cursor-pointer p-0"
            >
              {playing ? <Pause className="h-3.5 w-3.5" fill="currentColor" /> : <Play className="ml-0.5 h-3.5 w-3.5" fill="currentColor" />}
            </button>
            <span className="whitespace-nowrap text-[12.5px] tabular-nums text-muted">{clock(sec)} / {clock(total)}</span>
            <span className="ml-auto flex items-center">
              <span className={tool}><Scissors className="h-3.5 w-3.5" />Cut</span>
              <span className={tool}><Type className="h-3.5 w-3.5" />Text</span>
              <span className={`${tool} max-sm:hidden`}><Plus className="h-3.5 w-3.5" />Sound</span>
            </span>
          </div>
          {/* keyboard: the arrow keys move through the video (the tracks below are for the mouse) */}
          <input type="range" min={0} max={total - 1} step={1} value={Math.min(sec, total - 1)} onChange={(e) => jump(Number(e.target.value))} aria-label="Video time" className="peer sr-only" />
          <div aria-hidden className="relative cursor-pointer space-y-1 rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent" onClick={seek}>
            {/* text */}
            <div className={`relative overflow-hidden rounded-md text-[10px] font-semibold ${captions ? "h-3.5" : "h-6"}`}>
              {TEXTS.map((x, i) => captions ? (
                <span key={x.text} className={`absolute inset-y-0 transition-colors duration-150 ${i === cap ? "bg-accent" : "bg-accent/20"}`} style={{ left: `calc(${pct(x.from)} + 1px)`, width: `calc(${pct(x.to - x.from)} - 2px)` }} />
              ) : (
                <span key={x.text} className="absolute inset-y-0 flex items-center overflow-hidden rounded-md bg-texttrack-tint px-1.5 text-texttrack" style={{ left: `calc(${pct(x.from)} + 1px)`, width: `calc(${pct(x.to - x.from)} - 2px)` }}>
                  <span className="truncate">{x.text}</span>
                </span>
              ))}
            </div>
            {/* the clips as film strips; the gaps are the cuts */}
            <div className="relative h-12">
              {SHOTS.map((x, i) => (
                <span key={x.title} className={`absolute inset-y-0 overflow-hidden rounded-md bg-ink bg-repeat-x [background-size:auto_100%] ${i === at ? "ring-2 ring-inset ring-accent" : ""}`} style={{ left: `calc(${pct(x.from)} + 1px)`, width: `calc(${pct(x.to - x.from)} - 2px)`, backgroundImage: `url(${reel.thumb(i)})` }} />
              ))}
            </div>
            {/* the sound */}
            <div className="relative flex h-8 items-center gap-[2px] overflow-hidden rounded-md bg-accent-tint px-2">
              <Music className="mr-1 h-3 w-3 shrink-0 text-accent" />
              {/* spread over the whole track, so the sound runs to the end of the video (founder 2026-12-14) */}
              <span className="flex min-w-0 flex-1 items-center justify-between">
                {WAVE.map((h, i) => <span key={i} className="w-[2px] shrink-0 rounded-full bg-accent/60" style={{ height: h }} />)}
              </span>
            </div>
            <span ref={head} className="pointer-events-none absolute -bottom-1 -top-1 left-0 w-[2px] -translate-x-1/2 rounded-full bg-ink" />
          </div>
          {captions && (
            <div className="mt-2 flex h-9 items-center gap-2 border border-line bg-bg px-2.5">
              <Type className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="truncate text-[13px] font-semibold">{TEXTS[cap]?.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/*
 * Step 4: the selected sound "playing" (visual only, nothing is played) with the part that plays; the sound
 * options below that cycle: trending songs, the hook's own sound, your own file (founder 2026-12-14: keep as is).
 */
const SOUNDS = [
  { title: "Dracula", by: "JENNIE", type: "Trending", art: "linear-gradient(135deg,#4aa8e0,#1f7abb)" },
  { title: "The hook's original sound", by: "Copied from the viral video", type: "Hook sound", art: "linear-gradient(135deg,#1c2633,#2c4a6b)" },
  { title: "APT.", by: "ROSÉ & Bruno Mars", type: "Trending", art: "linear-gradient(135deg,#2c4a6b,#4aa8e0)" },
  { title: "Die With A Smile", by: "Lady Gaga & Bruno Mars", type: "Trending", art: "linear-gradient(135deg,#1f7abb,#8fd0f5)" },
  { title: "Your own sound", by: "Any audio or video file", type: "Upload", art: "linear-gradient(135deg,#4b5767,#9aa5b3)" },
];
export function SoundPanel() {
  const [sel, pick] = useCycle(SOUNDS.length, 3200);
  const x = SOUNDS[sel];
  const wave = Array.from({ length: 48 }, (_, i) => 6 + Math.round(Math.abs(Math.sin(i * 1.3 + sel) * 14 + Math.sin(i * 0.37) * 8)));
  return (
    <div className="flex min-h-0 flex-1 flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[16px] font-semibold">Add sound</h3>
        <span className="flex h-9 w-[200px] items-center gap-2 rounded-lg bg-raised px-3 text-[13px] text-soft"><Search className="h-4 w-4" />Search songs</span>
      </div>

      <div className={BODY}>
        {/* The sound's cover, empty like before (founder 2026-12-14: a still picture looked weird). Same frame as the
            other steps' pictures, so it never stretches into a tall blue block on phones. */}
        <div key={x.title} className={`${MEDIA} flex flex-col items-center justify-center gap-4 ring-0 ${FADE_IN}`} style={{ background: x.art }}>
          {x.type === "Upload" ? <Upload className="h-12 w-12 text-white" /> : x.type === "Hook sound" ? <Film className="h-12 w-12 text-white" /> : <Music className="h-12 w-12 text-white" />}
          <span aria-hidden className="flex h-10 items-end gap-[4px]">
            {[18, 30, 14, 36, 22, 28, 16, 32, 20].map((h, i) => (
              <span key={i} className="w-[3px] origin-bottom rounded-full bg-white/85 animate-[hiw-eq_1s_ease-in-out_infinite] motion-reduce:animate-none" style={{ height: h, animationDelay: `${i * 0.13}s` }} />
            ))}
          </span>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col sm:self-stretch">
          <div key={x.title} className={`flex flex-col pb-6 ${FADE_IN}`}>
          <div className="flex items-center gap-2">
            <span className={`${TAG} ${x.type === "Trending" ? "bg-accent-tint text-accent" : "bg-raised text-muted"}`}>{x.type}</span>
          </div>
          <p className="mt-2.5 truncate text-[22px] font-semibold tracking-[-0.015em]">{x.title}</p>
          <p className="mt-0.5 truncate text-[14px] text-muted">{x.by}</p>
          {/* the whole sound, spread over the full width; the part that plays under the video is coloured */}
          <div aria-hidden className="mt-3 flex h-9 items-center justify-between">
            {wave.map((h, i) => <span key={i} className={`w-[3px] shrink-0 rounded-full ${i >= 14 && i < 34 ? "bg-accent" : "bg-line-strong"}`} style={{ height: h }} />)}
          </div>
          <span className="btn-primary mt-4 h-9 w-fit px-4 text-[13px]">Use this sound</span>
          </div>

      <div className="mt-auto grid grid-cols-[1fr_90px] gap-3 border-b border-line px-2 pb-2 text-[12px] font-semibold text-soft">
        <span>Sound</span>
        <span className="text-right">Type</span>
      </div>
      <div className="mt-1">
        {SOUNDS.map((o, i) => (
          <button key={o.title} type="button" onClick={() => pick(i)} className={`grid w-full cursor-pointer grid-cols-[1fr_90px] items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${i === sel ? "bg-accent-tint shadow-[inset_2px_0_0_var(--accent)]" : "hover:bg-raised"}`}>
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="h-[26px] w-[26px] shrink-0 rounded-md" style={{ background: o.art }} />
              <span className={`truncate text-[13px] ${i === sel ? "font-semibold text-text" : "text-muted"}`}>{o.title} <span className="font-normal text-soft">· {o.by}</span></span>
            </span>
            <span className={`text-right text-[12.5px] ${i === sel ? "font-semibold text-accent" : "text-muted"}`}>{o.type}</span>
          </button>
        ))}
      </div>
        </div>
      </div>
    </div>
  );
}
