"use client";

import { createContext, useContext, useEffect, useRef, useState, type RefObject } from "react";
import Link from "@/components/pending-link";
import { ArrowRight, Film, Lock, Music, Search, Sparkles, Type, Upload } from "lucide-react";

/*
 * How it works, in the Etsy Mavya "Research" layout (2026-10-17): the steps on the left, the active one marked
 * by an accent rail that fills while the steps advance on their own (every 7 s, paused on hover, stopped once a
 * step is clicked); on the right, that step's screen in a browser window. The screens are drawn in code from
 * real material (library covers, the AI cast, a real demo video); they illustrate the app, they are not live.
 */
const ROTATE_MS = 7000;
/** True while the section is on screen and the tab is visible: timers and videos inside run only then. */
const Live = createContext(true);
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
function useLivePlay() {
  const live = useContext(Live);
  const ref = useRef<HTMLVideoElement>(null);
  // No deps: also runs after a keyed video remounts.
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (live && !reducedMotion()) void v.play().catch(() => undefined);
    else v.pause();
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
          <div className="flex flex-col overflow-hidden text-left">
            {near ? (
              <Live.Provider value={live}>
                <step.Panel />
              </Live.Provider>
            ) : <div className="min-h-[560px]" />}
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

function AppWindow({ url, children }: { url: string; children: React.ReactNode }) {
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
function LibraryPanel() {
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
        <div className="flex min-w-0 flex-col">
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

      {/* the library: the hooks as cards, like the real Viral library page (founder 2026-12-14) */}
      <div className="mt-auto flex items-center justify-between border-b border-line px-0.5 pb-2 text-[12px] font-semibold text-soft">
        <span>Viral library</span>
        <span>Most viewed</span>
      </div>
      <div className="mt-2.5 grid grid-cols-5 gap-2">
        {HOOKS.map((x, i) => (
          <button
            key={x.code}
            type="button"
            onClick={() => pick(i)}
            aria-label={x.line}
            className={`relative aspect-[9/16] cursor-pointer overflow-hidden rounded-lg bg-raised bg-cover bg-center transition-[box-shadow,opacity] ${i === sel ? "ring-[3px] ring-accent" : "opacity-85 hover:opacity-100"}`}
            style={{ backgroundImage: `url(/landing/lib-${x.code}.webp)` }}
          >
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1 pb-1 pt-3 text-left text-[10.5px] font-semibold tabular-nums text-white">{x.views}</span>
          </button>
        ))}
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
const CAST_TOTAL = 70;
function CharacterPanel() {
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
        <div className="flex min-w-0 flex-col">
          <div key={id} className={`flex flex-col pb-6 ${FADE_IN}`}>
          <p className="text-[22px] font-semibold tracking-[-0.015em]">{name}</p>
          <div className="flex flex-wrap gap-2 pt-3">
            <span className="btn-primary h-9 px-4 text-[13px]">Use {name}</span>
            <span className="flex h-9 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[13px] font-semibold"><Upload className="h-3.5 w-3.5" />Your photo</span>
          </div>
          </div>

      <div className="mt-auto flex items-center justify-between border-b border-line px-0.5 pb-2 text-[12px] font-semibold text-soft">
        <span>Characters</span>
        <span>+{CAST_TOTAL - CAST.length} more</span>
      </div>
      <div className="mt-2.5 grid grid-cols-8 gap-2">
        {CAST.map((c, i) => (
          <button
            key={c}
            type="button"
            onClick={() => pick(i)}
            aria-label={c}
            className={`aspect-square cursor-pointer rounded-lg bg-raised bg-cover bg-center transition-[box-shadow,opacity] ${i === sel ? "ring-[3px] ring-accent" : "opacity-85 hover:opacity-100"}`}
            style={{ backgroundImage: `url(/characters/thumbs/${c}.jpg)` }}
          />
        ))}
      </div>
        </div>
      </div>
    </div>
  );
}

/*
 * Step 3, like the real editor but very easy (founder 2026-12-14): the clips on the left, the video in the middle,
 * and on the right the Viral script (what to film, the camera) with Text and Adjust (Exposure, Contrast, Temp).
 * The clip on screen is highlighted (times are this video's own scenes); click a clip or a shot to jump to it.
 */
const DEMO = { src: "/landing/lib-DbHo7QFIvD4.mp4", poster: "/landing/lib-DbHo7QFIvD4.webp" };
const SHOTS = [
  { from: 0, to: 3, title: "The hook", text: "Your character reacts to the hook. Mavya makes this part.", camera: "Selfie", onScreen: "pov: you’ve been flirting with the guy at your cafe for weeks now and today he airdrops you THIS" },
  { from: 3, to: 6, title: "The AirDrop arrives", text: "Film your laptop over your shoulder as the link pops up in the corner.", camera: "Over the shoulder", onScreen: "pov: you’ve been flirting with the guy at your cafe for weeks now and today he airdrops you THIS" },
  { from: 6, to: 10, title: "The question", text: "The site opens on “wanna go on a date?”. Go for the no: it runs away.", camera: "Close on the screen", onScreen: "the hidden “no”" },
  { from: 10, to: 12, title: "Say yes", text: "Click YES. The page cheers back.", camera: "Close on the screen", onScreen: "I love cats" },
  { from: 12, to: 16, title: "Pick the date", text: "Open the list of date ideas, pick one, hit Next.", camera: "Close on the screen", onScreen: "the options???" },
  { from: 16, to: 20, title: "The payoff", text: "Choose a day. The date lands straight in his calendar.", camera: "Close on the screen", onScreen: "it goes straight to his calendar" },
];
function DemoPanel() {
  const ref = useLivePlay();
  const live = useContext(Live);
  const [t, setT] = useState(0);
  // Follow the video's time (for the clip on screen) only while it can play.
  useEffect(() => {
    const v = ref.current;
    if (!v || !live) return;
    let raf = 0;
    const tick = () => {
      setT(v.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ref, live]);
  const at = Math.max(0, SHOTS.findIndex((x) => t >= x.from && t < x.to));
  const shot = SHOTS[at];
  const seek = (i: number) => {
    const v = ref.current;
    if (v) v.currentTime = SHOTS[i].from + 0.05;
  };
  const name = (i: number) => (i === 0 ? "Hook" : `Shot ${i}`);
  return (
    <div className="flex min-h-0 flex-1 flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="shrink-0 text-[16px] font-semibold">Editor</h3>
        <span className="btn-primary h-8 px-3.5 text-[12.5px]">Export</span>
      </div>

      <div className="mt-5 grid min-h-0 flex-1 grid-cols-1 items-start gap-4 sm:grid-cols-[112px_200px_minmax(0,1fr)]">
        {/* the clips, uploaded, on the left (a row on phones) */}
        <div className="order-2 min-w-0 sm:order-none">
          <p className="mb-2 text-[12px] font-semibold text-soft">Clips</p>
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-col sm:overflow-visible">
            {SHOTS.map((x, i) => (
              <button key={x.title} type="button" onClick={() => seek(i)} className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg p-1 text-left transition-colors ${i === at ? "bg-accent-tint shadow-[inset_0_0_0_1.5px_var(--accent)]" : "hover:bg-raised"}`}>
                <span className="h-[43px] w-[24px] shrink-0 rounded-[4px] bg-ink bg-cover bg-center" style={{ backgroundImage: `url(/landing/demo-shot-${i}.webp)` }} />
                <span className="pr-1">
                  <span className={`block text-[12.5px] ${i === at ? "font-semibold text-text" : "text-muted"}`}>{name(i)}</span>
                  <span className="block text-[11.5px] tabular-nums text-soft">{Math.round(x.to - x.from)}s</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* the video */}
        <div className="order-1 relative mx-auto aspect-[9/16] w-full max-w-[210px] overflow-hidden rounded-xl bg-ink ring-1 ring-black/5 sm:order-none sm:max-w-none">
          <video ref={ref} src={live ? DEMO.src : undefined} preload="none" poster={DEMO.poster} muted loop playsInline aria-label="A demo" className="absolute inset-0 h-full w-full object-cover" />
        </div>

        {/* the viral script for the clip on screen, then Text and Adjust */}
        <div className="order-3 flex min-w-0 flex-col gap-3 sm:order-none">
          <div key={at} className={`rounded-xl border border-line bg-raised/50 p-3 ${FADE_IN}`}>
            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-accent"><Sparkles className="h-3.5 w-3.5" />Viral script</p>
            <p className="mt-2 text-[12px] font-semibold text-soft">{at === 0 ? "Hook, Mavya makes it" : `Shot ${at} of 5, film your demo`}</p>
            <p className="mt-0.5 text-[15px] font-semibold">{shot.title}</p>
            <p className="mt-1 text-[13px] leading-snug text-muted">{shot.text}</p>
            <p className="mt-2 text-[12.5px] text-muted"><span className="font-semibold text-soft">Camera: </span>{shot.camera}</p>
          </div>
          <div className="rounded-xl border border-line p-3">
            <p className="text-[12px] font-semibold text-soft">Text</p>
            <p className="mt-1.5 flex items-center gap-2 rounded-lg bg-raised px-2.5 py-1.5 text-[13px] font-semibold"><Type className="h-3.5 w-3.5 shrink-0 text-soft" /><span className="truncate">{shot.onScreen}</span></p>
            <p className="mt-3 text-[12px] font-semibold text-soft">Adjust</p>
            {[["Exposure", 62], ["Contrast", 55], ["Temp", 45]].map(([label, v]) => (
              <div key={label} className="mt-1.5 grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2 text-[12.5px] text-muted">
                <span>{label}</span>
                <span aria-hidden className="relative h-1 rounded-full bg-line">
                  <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${v}%` }} />
                  <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-panel" style={{ left: `${v}%` }} />
                </span>
              </div>
            ))}
          </div>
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
function SoundPanel() {
  const [sel, pick] = useCycle(SOUNDS.length, 3200);
  const x = SOUNDS[sel];
  const wave = Array.from({ length: 64 }, (_, i) => 6 + Math.round(Math.abs(Math.sin(i * 1.3 + sel) * 14 + Math.sin(i * 0.37) * 8)));
  return (
    <div className="flex min-h-0 flex-1 flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[16px] font-semibold">Add sound</h3>
        <span className="flex h-9 w-[200px] items-center gap-2 rounded-lg bg-raised px-3 text-[13px] text-soft"><Search className="h-4 w-4" />Search songs</span>
      </div>

      <div className={BODY}>
        <div key={x.title} className={`relative flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl ${FADE_IN}`} style={{ background: x.art }}>
          {x.type === "Upload" ? <Upload className="h-12 w-12 text-white" /> : x.type === "Hook sound" ? <Film className="h-12 w-12 text-white" /> : <Music className="h-12 w-12 text-white" />}
          <span aria-hidden className="flex h-10 items-end gap-[4px]">
            {[18, 30, 14, 36, 22, 28, 16, 32, 20].map((h, i) => (
              <span key={i} className="w-[3px] origin-bottom rounded-full bg-white/85 animate-[hiw-eq_1s_ease-in-out_infinite] motion-reduce:animate-none" style={{ height: h, animationDelay: `${i * 0.13}s` }} />
            ))}
          </span>
        </div>
        <div className="flex min-w-0 flex-col">
          <div key={x.title} className={`flex flex-col pb-6 ${FADE_IN}`}>
          <div className="flex items-center gap-2">
            <span className={`${TAG} ${x.type === "Trending" ? "bg-accent-tint text-accent" : "bg-raised text-muted"}`}>{x.type}</span>
          </div>
          <p className="mt-2.5 truncate text-[22px] font-semibold tracking-[-0.015em]">{x.title}</p>
          <p className="mt-0.5 truncate text-[14px] text-muted">{x.by}</p>
          {/* the whole sound; the part under the video is coloured */}
          <div aria-hidden className="mt-3 flex h-9 items-center gap-[2px]">
            {wave.map((h, i) => <span key={i} className={`w-[3px] shrink-0 rounded-full ${i >= 18 && i < 44 ? "bg-accent" : "bg-line-strong"}`} style={{ height: h }} />)}
          </div>
          <div className="mt-4 flex items-center gap-3">
            <span className="btn-primary h-9 px-4 text-[13px]">Use this sound</span>
            <span className="text-[13px] text-muted">Plays under the whole video</span>
          </div>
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
