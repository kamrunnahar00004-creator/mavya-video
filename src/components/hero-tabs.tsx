"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ChevronRight, Globe, Smartphone, Type, Upload } from "lucide-react";
import { hand } from "@/lib/hand-font";
import { HookSlides, type HookPairData } from "@/components/hook-pair";

/**
 * Landing hero (founder 2026-12-02): three tabs over one card the size of the Hook pair. Hook: viral hook next to the
 * same hook made in Mavya (the slides as before). App demo: a viral script for an app, shot by shot, each shot with
 * its matching labelled moment from a real viral reel ("Like this"). Result (open first 2026-12-05 to 12-14, now Hook opens first): a reel
 * made with Mavya, its Instagram insights and a subscribers chart. Only the open tab's videos load.
 */

type Tab = "hook" | "demo" | "result";
// App demo is hidden, not deleted (founder 2026-12-03: it felt like too much work, words and information for a
// first look). Remove `hidden` to bring the tab back; ScriptDemo below is kept as it was.
const TABS: { id: Tab; label: string; hidden?: true }[] = [
  { id: "hook", label: "Hook" },
  { id: "demo", label: "App demo", hidden: true },
  { id: "result", label: "Result", hidden: true }, // founder 2026-12-29: almost nobody opened Result
];
const SHOWN = TABS.filter((t) => !t.hidden);

export function HeroTabs({ pairs }: { pairs: HookPairData[] }) {
  // Hook open first (founder 2026-12-14): only 4 of 109 Meta visitors ever tapped a tab, so the AI hook, the core
  // feature, was almost never seen. Result stays one tap away.
  const [tab, setTab] = useState<Tab>("hook");
  // The note disappears when it opens Result, so keyboard focus moves to the Result tab instead of being lost.
  const resultTab = useRef<HTMLButtonElement>(null);
  return (
    // Up to 560 px wide (founder 2026-12-02: the 460 px pair looked small); the pair and the other cards fill it.
    <div className="relative flex w-full max-w-[560px] flex-col items-center gap-4">
      {/* Hand-drawn note in the empty space above the tabs, pointing at Result. Absolute, so the layout never moves
          (founder 2026-12-14 sketch). Gone once Result is open. */}
      {/* Founder 2026-12-29: the note names an outcome and stays the same on every example. */}
      {SHOWN.length === 1 && (
        <span className="pointer-events-none absolute bottom-[calc(100%+4px)] right-[10%] flex items-end gap-1.5 text-ink">
          <span className={`${hand.className} mb-4 -rotate-[4deg] whitespace-nowrap text-[24px] leading-none`}>this UGC ad cost <span className="text-accent">$0.63</span></span>
          <svg aria-hidden viewBox="0 0 48 48" className="h-[44px] w-[44px] shrink-0 text-ink/80" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 10c18-6 32 4 28 30" /><path d="M25 34l7 7 6-9" />
          </svg>
        </span>
      )}
      {SHOWN.length > 1 && tab !== "result" && (
        <button type="button" onClick={() => { setTab("result"); requestAnimationFrame(() => resultTab.current?.focus()); }} className="absolute bottom-[calc(100%+2px)] right-[15%] flex min-h-[44px] items-end gap-1 text-soft transition-colors hover:text-accent">
          <span className={`${hand.className} mb-3 -rotate-3 text-[19px] leading-none`}>see the result</span>
          <svg aria-hidden viewBox="0 0 40 40" className="h-[34px] w-[34px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 8c16-4 28 4 26 26" /><path d="M23 29l6 6 4-8" />
          </svg>
        </button>
      )}
      {SHOWN.length > 1 && <div role="group" aria-label="What Mavya makes" className={`grid w-full ${SHOWN.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-[3px] border border-line bg-panel p-1`}>
        {SHOWN.map((t) => (
          <button key={t.id} ref={t.id === "result" ? resultTab : undefined} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}
            className={`py-2.5 text-[14.5px] font-bold transition-colors ${tab === t.id ? "bg-accent text-white" : "text-muted hover:text-text"}`}>
            {t.label}
          </button>
        ))}
      </div>}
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

/* Result (founder 2026-12-05): the "500 users from 1 reel" reel playing, with a bar that shows its two parts (hook,
   then app demo), next to an Instagram "Reel insights" card and a Stripe-style subscribers card. */
// The AI-face hook runs 0 to 2 s, then the app demo.
const REEL = { src: "/landing/result-reel.mp4", poster: "/landing/result-reel.webp", hookEnd: 2, length: 9.47 };

function Result() {
  const ref = useRef<HTMLVideoElement>(null);
  const hookBar = useRef<HTMLDivElement>(null);
  const demoBar = useRef<HTMLDivElement>(null);
  const [inHook, setInHook] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Speed (2026-12-05): the bars are moved straight on the page, once a frame and only while playing; React redraws
    // only when the reel crosses from hook to demo. (A state update every frame cost about 4 s of blocking on phones.)
    let raf = 0;
    const draw = () => {
      const t = el.currentTime;
      if (hookBar.current) hookBar.current.style.transform = `scaleX(${Math.min(1, t / REEL.hookEnd)})`;
      if (demoBar.current) demoBar.current.style.transform = `scaleX(${Math.max(0, Math.min(1, (t - REEL.hookEnd) / (REEL.length - REEL.hookEnd)))})`;
      setInHook(t < REEL.hookEnd);
    };
    const tick = () => { draw(); raf = requestAnimationFrame(tick); };
    const onPlay = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
    const onPause = () => { cancelAnimationFrame(raf); draw(); };
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !still) void el.play().catch(() => undefined); else el.pause(); }, { threshold: 0.25 });
    io.observe(el);
    return () => { cancelAnimationFrame(raf); io.disconnect(); el.removeEventListener("play", onPlay); el.removeEventListener("pause", onPause); el.pause(); };
  }, []);
  return (
    <div className={`${FRAME.replace("aspect-[9/8]", "aspect-[3/4] sm:aspect-[9/8]")} grid grid-cols-2 gap-[2px]`}>
      <div className="relative bg-black">
        <video ref={ref} src={REEL.src} poster={REEL.poster} muted loop playsInline preload="metadata" aria-label="A reel made with Mavya: an AI-face hook, then the app demo" className="absolute inset-0 h-full w-full object-contain sm:object-cover" />
        {/* Phones (founder 2026-12-05): the column is taller than 9:16, so the whole reel shows on black instead of being cropped and looking squeezed. */}
        {/* Dark fade behind the bars: in the demo part the laptop's key row sits right under them and read as a broken line. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[72px] bg-gradient-to-t from-black/85 via-black/50 to-transparent" />
        <div className="absolute inset-x-2 bottom-2 flex gap-[3px]">
          <Seg label="Hook" bar={hookBar} on={inHook} grow={1} />
          <Seg label="Your app demo" bar={demoBar} on={!inHook} grow={2.6} />
        </div>
      </div>
      <div className="grid grid-rows-[auto_1fr] gap-[2px] overflow-hidden">
        <InsightsCard />
        <StripeCard />
      </div>
    </div>
  );
}

function Seg({ label, bar, on, grow }: { label: string; bar: React.RefObject<HTMLDivElement | null>; on: boolean; grow: number }) {
  return (
    <div className="min-w-0" style={{ flexGrow: grow, flexBasis: 0 }}>
      <span className={`mb-1 inline-block px-1.5 py-0.5 text-[10.5px] font-bold sm:text-[11.5px] ${on ? "bg-accent text-white" : "bg-black/55 text-white/80"}`}>{label}</span>
      <div className="h-[5px] bg-[#5c5c5c]">
        <div ref={bar} className="h-full origin-left bg-white" style={{ transform: "scaleX(0)" }} />
      </div>
    </div>
  );
}

/* Instagram "Reel insights", dark mode: the reel's cover, then Overview with views in a followers ring. */
function InsightsCard() {
  return (
    <div className="flex min-w-0 flex-col bg-black px-3 pb-3 pt-2.5 font-[system-ui,-apple-system,'Segoe_UI',Roboto,sans-serif] text-[#f5f5f5] sm:px-4 sm:pt-3">
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5" aria-hidden>
          <defs><linearGradient id="ig-g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#feda75" /><stop offset=".35" stopColor="#fa7e1e" /><stop offset=".6" stopColor="#d62976" /><stop offset="1" stopColor="#4f5bd5" /></linearGradient></defs>
          <rect x="2" y="2" width="20" height="20" rx="6" fill="none" stroke="url(#ig-g)" strokeWidth="2.2" />
          <circle cx="12" cy="12" r="4.4" fill="none" stroke="url(#ig-g)" strokeWidth="2.2" />
          <circle cx="17.4" cy="6.6" r="1.3" fill="url(#ig-g)" />
        </svg>
        <b className="text-[12.5px] font-semibold sm:text-[14px]">Reel insights</b>
      </div>
      <div className="mt-2.5 flex items-center gap-3 sm:mt-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/landing/result-reel.webp" alt="" className="h-[54px] w-[31px] shrink-0 rounded-[4px] object-cover sm:h-[70px] sm:w-[40px]" />
        <div className="min-w-0 text-[10.5px] leading-snug text-[#a8a8a8] sm:text-[12px]">500 users from 1 reel??<br />Nov 26</div>
      </div>
      <div className="mt-2.5 border-t border-[#262626] pt-2 sm:mt-3 sm:pt-2.5">
        <b className="text-[12px] font-semibold sm:text-[13.5px]">Overview</b>
        {/* Ring with the views in the middle, then the followers / non-followers split. */}
        <div className="mt-2 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="relative shrink-0">
            <Ring nonFollowers={0.99} />
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-[8.5px] text-[#a8a8a8] sm:text-[9.5px]">Views</span>
              <b className="mt-0.5 text-[14px] font-bold tracking-[-0.02em] sm:text-[17px]">20.2K</b>
            </div>
          </div>
          <div className="w-full min-w-0 space-y-1 text-[10px] sm:w-auto sm:flex-1 sm:text-[11px]">
            <div className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-[#7638fa]" /><span className="text-[#a8a8a8]">Followers</span><b className="ml-auto font-semibold">1%</b></div>
            <div className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-[#e1306c]" /><span className="text-[#a8a8a8]">Non-followers</span><b className="ml-auto font-semibold">99%</b></div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Stripe dashboard look: white, purple line, light grid, y axis on the right, dates under it. */
// One value a day, Nov 26 to Dec 26, up to 582 active users (founder 2026-12-05).
const SUBS = [0, 3, 8, 15, 23, 33, 44, 57, 70, 85, 100, 117, 134, 153, 172, 192, 213, 235, 257, 280, 304, 329, 354, 380, 407, 435, 463, 492, 521, 551, 582];
const subDay = (i: number) => new Date(2026, 10, 26 + i).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/* Like Stripe's card: the chart fills the card under the number, 5 grid lines, y labels on the right; hover, tap or
   arrow keys show a day's date and count. */
export function StripeCard() {
  const [at, setAt] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const max = 600, last = SUBS.length - 1;
  const x = (i: number) => (i / last) * 100, y = (v: number) => 100 - (v / max) * 100;
  const path = "M" + SUBS.map((v, i) => `${x(i)} ${y(v)}`).join(" L");
  const pick = (clientX: number) => {
    const r = plot.current!.getBoundingClientRect();
    setAt(Math.round((Math.min(Math.max(clientX - r.left, 0), r.width) / r.width) * last));
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, (at ?? last) + (e.key === "ArrowRight" ? 1 : -1))));
  };
  return (
    <div className="flex min-h-0 min-w-0 flex-col bg-white px-3 pb-2.5 pt-3 font-[system-ui,-apple-system,'Segoe_UI',Roboto,sans-serif] text-[#30313d] sm:px-4 sm:pt-3.5">
      <div className="text-[11.5px] font-semibold sm:text-[13px]">Active users</div>
      <div className="mt-0.5 text-[20px] font-bold leading-none sm:text-[24px]">{SUBS[last]}</div>
      <div className="mt-2 flex min-h-[60px] flex-1 gap-1.5">
        <div ref={plot} className="relative flex-1 cursor-crosshair outline-none" tabIndex={0} role="group" aria-label="Active users per day; use the arrow keys for each day"
          onMouseMove={(e) => pick(e.clientX)} onTouchStart={(e) => pick(e.touches[0].clientX)} onMouseLeave={() => setAt(null)} onFocus={() => setAt(at ?? last)} onBlur={() => setAt(null)} onKeyDown={key}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {[0, 25, 50, 75, 100].map((g) => <line key={g} x1="0" x2="100" y1={g} y2={g} stroke={g === 100 ? "#c0c8d2" : "#ebeef1"} vectorEffect="non-scaling-stroke" />)}
            <path d={path} fill="none" stroke="#9966ff" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {at !== null && (
            <>
              <i className="absolute inset-y-0 w-px bg-[#c0c8d2]" style={{ left: `${x(at)}%` }} />
              <i className="absolute h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#9966ff] bg-white" style={{ left: `${x(at)}%`, top: `${y(SUBS[at])}%` }} />
              <span role="status" className={`pointer-events-none absolute top-0 z-10 whitespace-nowrap border border-[#e3e8ee] bg-white px-2 py-1 shadow-[0_6px_16px_-6px_rgba(48,49,61,0.35)] ${at > last / 2 ? "-translate-x-[calc(100%+8px)]" : "translate-x-2"}`} style={{ left: `${x(at)}%` }}>
                <span className="block text-[10px] text-[#6a7383] sm:text-[11px]">{subDay(at)}</span>
                <b className="block text-[12px] sm:text-[13px]">{SUBS[at]}</b>
              </span>
            </>
          )}
        </div>
        <div className="flex flex-col justify-between text-[9.5px] leading-none text-[#6a7383] sm:text-[10.5px]">{[600, 450, 300, 150, 0].map((n) => <span key={n} className="-my-[0.5em]">{n}</span>)}</div>
      </div>
      <div className="mt-1.5 flex justify-between pr-5 text-[9.5px] text-[#6a7383] sm:text-[10.5px]"><span>{subDay(0)}</span><span>{subDay(last)}</span></div>
    </div>
  );
}

/* Instagram's views ring: pink for non-followers, purple for followers, round caps, a small gap between them. */
function Ring({ nonFollowers }: { nonFollowers: number }) {
  const r = 15.9, c = 2 * Math.PI * r, gap = 1.6;
  const a = c * nonFollowers - gap, b = Math.max(0.01, c * (1 - nonFollowers) - gap); // tiny slices still show as a dot (round caps)
  return (
    <svg viewBox="0 0 36 36" className="h-[66px] w-[66px] shrink-0 -rotate-90 sm:h-[84px] sm:w-[84px]" aria-hidden>
      <circle cx="18" cy="18" r={r} fill="none" stroke="#e1306c" strokeWidth="3.4" strokeLinecap="round" strokeDasharray={`${a} ${c - a}`} />
      <circle cx="18" cy="18" r={r} fill="none" stroke="#7638fa" strokeWidth="3.4" strokeLinecap="round" strokeDasharray={`${b} ${c - b}`} strokeDashoffset={-(a + gap)} />
    </svg>
  );
}
