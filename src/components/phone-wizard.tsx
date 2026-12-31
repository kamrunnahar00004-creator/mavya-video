"use client";

import { cloneElement, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clapperboard, Copy, Download, Laptop, Loader2, Lock, Mail, Music, Pause, Play, Scissors, Sparkles, Type } from "lucide-react";
import Link from "@/components/pending-link";
import { useHandoff } from "@/components/phone-next";
// Small on purpose (founder 2026-12-21): the making screen shows at once, without waiting for the big editor file.
import { GenerateProgress } from "@/components/generate-progress";
import { WelcomeNote } from "@/components/welcome-note";
import { WELCOME_COPY } from "@/lib/welcome";
import { PRODUCT_FORM } from "@/components/product-step";
import { MavyaMark } from "@/components/marketing-chrome";

/**
 * Phones (founder 2026-12-01): a video is made one full screen at a time, like an app. 1 Your app (optional),
 * 2 Pick a hook (viral hooks, upload or describe), 3 Pick your character (characters, upload a photo or describe),
 * 4 Making your hook, 5 Your hook is ready (Save to phone), 6 The rest is on your computer. The pieces inside each
 * screen are the computer's own steps (passed in), so saving, generating and hooks left work exactly the same.
 */

export type HookTab = "library" | "upload" | "describe";

// The step screens look like /start (founder 2026-12-21): same title, words and big button.
const TITLE = "pt-1 text-[28px] leading-[1.15] font-semibold tracking-[-0.02em]";
const SUB = "mt-2 text-[16px] leading-[1.5] text-muted";
const BIG_BUTTON = "flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[17px] font-semibold text-white transition-colors hover:bg-accent-hover disabled:bg-line disabled:text-muted";

type Props = {
  runId: string;
  title: string;
  /** Steps done: [product, hook, character, generated]. */
  done: boolean[];
  /** Step 1 passed (analyzed, skipped or sent): the hook screen comes first next time. Reading is not passed yet, so
   *  Analyze stays on this screen until the app is read (Codex 2026-12-01). */
  productPassed: boolean;
  /** Goes up on each Send in step 1. */
  sent?: number;
  onProductDone: () => void;
  productStep: React.ReactElement<{ big?: boolean; onContinue?: () => void; onFilled?: (filled: boolean) => void }>;
  hookTab: HookTab;
  onHookTab: (tab: HookTab) => void;
  // Upload and Describe: what the big bottom button does there (null on Viral hooks, where tapping a hook picks it).
  hookAction?: { ready: boolean; busy: boolean; run: () => void } | null;
  /** Face Describe: typed words not used yet; the bottom button uses them before Make my hook shows. */
  facePending?: boolean;
  /** Face Upload: a photo still uploading; Make my hook waits for it (never the old face; Codex 2026-12-21). */
  faceBusy?: boolean;
  onUseFace?: () => void;
  hookLibrary: React.ReactNode;
  uploadPanel: React.ReactNode;
  describePanel: React.ReactNode;
  /** The hook picked so far (thumbnail and words), shown above the choices and on the character screen. */
  picked: { thumb: string | null; text: string } | null;
  onClearHook: () => void;
  character: React.ReactNode;
  /** A hook and a character are in: Make my hook can start. */
  ready: boolean;
  gen: { busy: boolean; error: string | null; startedAt: number };
  onGenerate: () => void;
  facePhoto: string | null;
  who: string;
  estimate: number;
  generated: { src: string } | undefined;
  /** Redo can make it again (a hook, a character, and not deleted from the timeline). */
  canRedo: boolean;
  onRedo: () => void;
  /** Straight from a fresh trial checkout: the making screen says "You're in!" (src/lib/welcome.ts). */
  welcome?: boolean;
};

const SCREENS = 4;
// The step buttons' names, like each screen's title (StepBar).
const STEP_NAMES = ["Your app", "Viral hook", "AI face", "Your video"];

export function PhoneWizard(p: Props) {
  // The screen the seller moved to; otherwise the first one that still needs something.
  const [moved, setMoved] = useState<number | null>(null);
  // Upload/Describe used: move on to the face screen once the hook is in (no second "Use this hook" tap; Codex 2026-12-21).
  const [toFace, setToFace] = useState(false);
  // Send in step 1 moves on, also after the seller went Back to it (Codex 2026-12-07).
  const [sentSeen, setSentSeen] = useState(p.sent ?? 0);
  if ((p.sent ?? 0) !== sentSeen) {
    setSentSeen(p.sent ?? 0);
    if (moved === 1) setMoved(null);
  }
  const auto = p.gen.busy ? 4 : p.generated ? 5 : !p.done[1] ? (p.productPassed ? 2 : 1) : 3;
  // Making the hook always shows its screen; a finished hook never shows the "making" screen.
  const screen = p.gen.busy ? 4 : moved === 4 || (moved !== null && moved >= 5 && !p.generated) ? auto : moved ?? auto;
  // Moving anywhere cancels a pending "move on to the face screen" (Codex 2026-12-21).
  const go = (n: number | null) => { setMoved(n); setToFace(false); };
  // Step 1 Continue: the form reads a typed link and keeps typed words, then moves on; with the form gone (the app
  // already read and shown as a card) it moves on straight away.
  const [appFilled, setAppFilled] = useState(false);
  const nextFromApp = () => { p.onProductDone(); go(2); };
  // Each step opens at its top (Codex 2026-12-21: it kept the last screen's scroll, hiding the title and tabs).
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo(0, 0); }, [screen]);
  if (toFace && p.done[1]) {
    setToFace(false);
    if (screen === 2) setMoved(3);
  }
  // A hook picked on this screen moves on to the face screen (bug 2026-12-31, QA demo account: the preview's "Use this
  // hook" only picked it, then a second identical "Use this hook" at the bottom was needed; one tap left people stuck).
  // Only when it changes from not picked to picked: coming back to a hook already picked stays on this screen. Only for
  // Viral hooks (a pick is instant there); Upload and Describe keep their own move-on (toFace), which leaving the screen
  // cancels, so a late upload never moves anyone by itself (Codex 2026-12-31).
  const [hookWas, setHookWas] = useState(p.done[1]);
  if (p.done[1] !== hookWas) {
    setHookWas(p.done[1]);
    if (p.done[1] && screen === 2 && p.hookTab === "library") setMoved(3);
  }
  const continueApp = () => {
    const form = document.getElementById(PRODUCT_FORM) as HTMLFormElement | null;
    if (form) form.requestSubmit(); else nextFromApp();
  };

  if (screen === 4) return <Making {...p} />;
  if (screen === 5 && p.generated) return <Ready {...p} src={p.generated.src} onComputer={() => go(6)} onStep={(n) => go(n === 4 ? 5 : n)} />;
  if (screen === 6 && p.generated) return <Computer {...p} src={p.generated.src} onBack={() => go(5)} />;

  const step = screen;
  const jump = (n: number) => {
    const to = n === 4 ? 5 : n;
    // Leaving step 1 by the step bar still reads a typed link and keeps typed words (Codex 2026-12-21): the form's submit
    // runs at once (requestSubmit), then the tapped step wins over its "go to the hook screen".
    if (step === 1 && n !== 1 && appFilled) continueApp();
    go(to);
  };
  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="flex shrink-0 items-center gap-1.5 px-1.5 pt-1">
        {/* The Mavya logo goes back to the videos list (founder 2026-12-21: no "New hook" title, no step-back arrow); the
            step buttons below move between steps. */}
        <HomeLogo />
        <span className="flex-1" />
        <span className="pr-3 text-[13px] font-bold text-soft">{step} of {SCREENS}</span>
      </div>
      <StepBar step={step} done={p.done} made={Boolean(p.generated)} onJump={jump} />

      <div ref={scroller} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-4 pt-5">
        {step === 1 && (
          <>
            {/* Same look and words as the first screen of /start (founder 2026-12-21). */}
            <h2 className={TITLE}>What&apos;s your app?</h2>
            <p className={SUB}>We&apos;ll write a viral hook and demo script for your app.</p>
            <div className="mt-6">{cloneElement(p.productStep, { big: true, onContinue: nextFromApp, onFilled: setAppFilled })}</div>
          </>
        )}
        {step === 2 && (
          <>
            <h2 className={TITLE}>Pick a viral hook</h2>
            {!p.picked && p.hookTab === "library" && <p className={SUB}>These already went viral. Pick one and we&apos;ll remake it for your app.</p>}
            {p.picked && (
              <div className="mt-5 flex items-center gap-3 rounded-xl border-2 border-accent bg-panel p-2.5">
                {p.picked.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.picked.thumb} alt="" className="h-16 w-11 shrink-0 rounded-lg bg-raised object-cover" />
                ) : <span className="flex h-16 w-11 shrink-0 items-center justify-center bg-accent-tint text-[22px] font-black text-accent">&ldquo;</span>}
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold text-accent">Your hook</p>
                  <p className="line-clamp-2 text-[14px] font-semibold leading-snug">{p.picked.text}</p>
                </div>
                <button type="button" onClick={p.onClearHook} className="px-2 py-1.5 text-[13px] font-bold text-accent">Change</button>
              </div>
            )}
            {!p.picked && (
              <>
                <div role="group" aria-label="Where the hook comes from" className="mt-5 grid grid-cols-3 gap-1 rounded-xl bg-raised p-1">
                  {([["library", "Viral hooks"], ["upload", "Upload"], ["describe", "Describe"]] as const).map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={p.hookTab === id} onClick={() => { if (p.hookTab !== id) p.onHookTab(id); }}
                      className={`h-10 rounded-lg text-[15px] font-semibold transition-colors ${p.hookTab === id ? "bg-panel text-text shadow-[0_1px_3px_rgba(28,38,51,0.14)]" : "text-muted"}`}>{label}</button>
                  ))}
                </div>
                <div className="mt-4">
                  {p.hookTab === "library" ? p.hookLibrary : p.hookTab === "upload" ? p.uploadPanel : p.describePanel}
                </div>
              </>
            )}
          </>
        )}
        {step === 3 && (
          <>
            <h2 className={TITLE}>Pick your AI face</h2>
            <p className={SUB}>No filming. Pick who does your hook.</p>
            <div className="mt-5">{p.character}</div>
          </>
        )}
      </div>

      <div className="shrink-0 space-y-1.5 border-t border-line bg-bg px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        {step === 1 && (
          <>
            {/* Like /start: one big Continue (live once something is typed, or the app is read) and a quiet Skip under it.
                Continue reads a typed link itself, so a typed link is never dropped (Codex 2026-12-01 rule kept). */}
            <button type="button" disabled={!p.done[0] && !appFilled} onClick={continueApp} className={BIG_BUTTON}>
              Continue<ArrowRight className="h-5 w-5" />
            </button>
            {/* Always there, like /start (founder 2026-12-21: this step is never a must). */}
            <button type="button" onClick={() => { p.onProductDone(); go(2); }} className="h-11 w-full text-[16px] font-semibold text-muted">Skip for now</button>
          </>
        )}
        {step === 2 && (p.picked || !p.hookAction ? (
          <button type="button" disabled={!p.done[1]} onClick={() => go(3)} className={BIG_BUTTON}>
            {p.done[1] ? <>Use this hook<ArrowRight className="h-5 w-5" /></> : "Pick a hook first"}
          </button>
        ) : (
          <button type="button" disabled={!p.hookAction.ready} onClick={() => { setToFace(true); p.hookAction?.run(); }} className={BIG_BUTTON}>
            {p.hookAction.busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Use this hook<ArrowRight className="h-5 w-5" /></>}
          </button>
        ))}
        {step === 3 && (
          <>
            {p.picked && (
              <div className="flex items-center gap-2.5 pb-1">
                {p.picked.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.picked.thumb} alt="" className="h-11 w-[30px] shrink-0 rounded-md bg-raised object-cover" />
                )}
                <p className="min-w-0 flex-1 truncate text-[13px] text-muted"><b className="text-text">Hook:</b> {p.picked.text}</p>
              </div>
            )}
            {p.gen.error && <p role="alert" className="text-[13px] font-semibold text-red-600">{p.gen.error}</p>}
            {p.facePending ? (
              <button type="button" onClick={p.onUseFace} className={BIG_BUTTON}>Use this character<ArrowRight className="h-5 w-5" /></button>
            ) : (
              <button type="button" disabled={!p.ready || p.faceBusy} onClick={() => { go(null); p.onGenerate(); }} className={BIG_BUTTON}>
                {p.faceBusy ? <><Loader2 className="h-5 w-5 animate-spin" />Uploading your photo</> : <><Sparkles className="h-5 w-5" />{p.ready ? "Make my hook" : !p.done[1] ? "Pick a hook first" : "Pick a character first"}</>}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** The step buttons (founder 2026-12-21): real buttons that jump to a step, named like each screen's title. A tick means
 *  the step is really done (not just passed), the open one is blue, and the video is locked until the hook is made.
 *  dark: on the finished hook's video. */
function StepBar({ step, done, made, onJump, dark = false }: { step: number; done: boolean[]; made: boolean; onJump: (n: number) => void; dark?: boolean }) {
  return (
    <nav aria-label="Steps" className="grid shrink-0 grid-cols-4 gap-1.5 px-4 pt-2 max-[359px]:gap-1 max-[359px]:px-3">
      {STEP_NAMES.map((name, i) => {
        const n = i + 1;
        const open = n < 4 || made;
        const here = n === step;
        const ok = done[i];
        const look = here ? "border-accent bg-accent text-white"
          : dark ? (open ? "border-white/30 bg-black/45 text-white backdrop-blur-sm active:bg-black/60" : "border-transparent bg-black/30 text-white/50")
          : open ? "border-line-strong bg-panel text-text active:bg-raised" : "border-transparent bg-raised text-soft";
        return (
          <button key={name} type="button" disabled={!open} onClick={() => onJump(n)} aria-current={here ? "step" : undefined}
            aria-label={`${name}${ok ? ", done" : ""}${open ? "" : ", made after your hook"}`}
            className={`flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-0.5 text-[12px] tracking-[-0.01em] font-semibold transition-colors ${look}`}>
            {/* Below 360px wide the tick and lock go, so the names fit (the button's name still says it; Codex 2026-12-21). */}
            {ok && !here ? <Check aria-hidden className={`h-3.5 w-3.5 shrink-0 max-[359px]:hidden ${dark ? "text-white" : "text-accent"}`} strokeWidth={3} /> : !open ? <Lock aria-hidden className="h-3 w-3 shrink-0 max-[359px]:hidden" /> : null}
            {name}
          </button>
        );
      })}
    </nav>
  );
}

/** The Mavya logo: back to the videos list (founder 2026-12-21: no "New hook" title, no step-back arrow). */
function HomeLogo({ dark = false }: { dark?: boolean }) {
  return (
    <Link href="/studio" aria-label="Mavya: back to videos" className={`flex h-11 items-center gap-2 px-2.5 ${dark ? "text-white" : ""}`}>
      <MavyaMark className="h-7 w-7" />
      <span className="text-[17px] font-bold tracking-tight">Mavya</span>
    </Link>
  );
}

/** 4: making the hook, full screen. Safe to leave: it finishes on the server and waits in Videos. */
function Making(p: Props) {
  return (
    <div className="relative flex h-full flex-col bg-ink text-white">
      <GenerateProgress photo={p.facePhoto} who={p.who} startedAt={p.gen.startedAt} estimate={p.estimate} />
      <div className="relative z-10 flex items-center px-1.5 pt-1">
        {/* Same as the step screens: the Mavya logo goes back to the videos list (founder 2026-12-21). */}
        <HomeLogo dark />
        <span className="flex-1" />
        <span className="pr-3 text-[13px] font-bold text-white/70">4 of {SCREENS}</span>
      </div>
      {p.welcome ? (
        // Above the progress card, on a shade so the words read over any face photo.
        <div className="relative z-10 mb-28 mt-auto bg-[linear-gradient(transparent,rgba(13,17,23,0.88)_35%)] px-5 pb-4 pt-16">
          <WelcomeNote phone />
        </div>
      ) : (
        <div className="relative z-10 mt-auto px-5 pb-32">
          <h2 className="text-[28px] font-black tracking-[-0.03em]">Making your hook</h2>
          <p className="mt-1.5 text-[15px] leading-snug text-white/80">You can close the app. Your hook keeps going and waits in Videos.</p>
        </div>
      )}
    </div>
  );
}

/** 5: the hook, full screen like a reel, with Save to phone and the way to the computer. */
function Ready(p: Props & { src: string; onComputer: () => void; onStep: (n: number) => void }) {
  const h = useHandoff(p.runId, p.src, p.title);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [copied, setCopied] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  // Inside the tap itself: iPhone refuses sound started later. Refused with sound, it plays muted and says so.
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (!v.paused) { v.pause(); setPlaying(false); return; }
    v.muted = false;
    void v.play().then(() => { setPlaying(true); setMuted(false); }, () => { v.muted = true; void v.play().then(() => { setPlaying(true); setMuted(true); }, () => undefined); });
  };
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-ink text-white">
      {/* The tap itself plays with sound (iPhone refuses sound started later). */}
      <video ref={video} src={p.src} playsInline loop preload="metadata" className="absolute inset-0 h-full w-full object-cover" onClick={toggle} />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.5)_0%,transparent_22%,transparent_42%,rgba(13,17,23,0.95)_68%)]" />
      {/* Same top as the step screens (founder 2026-12-21): the logo goes to the videos list, the step buttons go back to
          change the hook or the face. */}
      <div className="relative z-10 flex items-center justify-between px-1.5 pt-1">
        <HomeLogo dark />
        {p.canRedo && <button type="button" onClick={p.onRedo} className="px-3 py-2 text-[13.5px] font-bold">Redo</button>}
      </div>
      <div className="relative z-10"><StepBar dark step={4} done={p.done} made onJump={p.onStep} /></div>
      <div className="pointer-events-none relative z-10 mt-auto space-y-3 px-4 pb-[max(20px,env(safe-area-inset-bottom))]">
        {p.gen.error && <p role="alert" className="pointer-events-auto bg-red-600/90 px-3 py-2 text-[13px] font-semibold">{p.gen.error}</p>}
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="pointer-events-auto flex h-11 w-11 items-center justify-center bg-white/15">{playing ? <Pause className="h-[18px] w-[18px]" fill="currentColor" /> : <Play className="ml-0.5 h-[18px] w-[18px]" fill="currentColor" />}</button>
          <div>
            {/* The hook was done before the page opened: the welcome shows here instead (Codex 2026-12-21). */}
            {p.welcome && <p role="status" className="text-[13.5px] font-bold text-[#9fe3c9]">{WELCOME_COPY.title} {WELCOME_COPY.line}</p>}
            <p className="text-[20px] font-black tracking-[-0.02em]">Your hook is ready</p>
            <p className="text-[13.5px] text-white/75">{playing ? (muted ? "Playing without sound" : "Tap to pause") : "Tap to play"}</p>
          </div>
        </div>
        <button type="button" onClick={h.save} className="btn-primary pointer-events-auto w-full py-3 text-[15px] [border-color:#fff] [box-shadow:3px_3px_0_#fff]">
          {h.saved || h.downloaded ? <Check className="h-[18px] w-[18px]" /> : <Download className="h-[18px] w-[18px]" />}{h.label}
        </button>
        <button type="button" onClick={p.onComputer} className="pointer-events-auto flex w-full items-start gap-3 border border-white/25 bg-white/10 p-3 text-left">
          <Laptop className="mt-0.5 h-5 w-5 shrink-0 text-[#8cc2ea]" />
          <span className="text-[13.5px] leading-snug">
            <b className="block text-[14.5px]">Next: add your demo on your computer</b>
            <span className="text-white/75">{h.mail.state === "sent" ? `We sent the link to ${h.mail.to ?? "your email"}` : h.mail.state === "sending" ? "Sending you the link..." : "See what's next"}</span>
          </span>
        </button>
        <div className="pointer-events-auto flex justify-between px-0.5 text-[14px] font-bold text-[#8cc2ea]">
          <button type="button" onClick={() => void navigator.clipboard?.writeText(h.link).then(() => setCopied(true), () => undefined)}>{copied ? "Link copied" : "Copy link"}</button>
          <Link href="/studio">Make another hook</Link>
        </div>
      </div>
    </div>
  );
}

/** 6: what the computer is for, as a picture and four tiles (founder 2026-12-01: no paragraphs). */
function Computer(p: Props & { src: string; onBack: () => void }) {
  const h = useHandoff(p.runId, p.src, p.title);
  const [copied, setCopied] = useState(false);
  /** The tile tapped last: the tiles looked like buttons and did nothing (edw*, 2026-12-31: "Add your app demo" tapped
   *  10 times), so a tap now says where that part is done. Temporary until the phone gets its own demo step. */
  const [tapped, setTapped] = useState<string | null>(null);
  const note = useRef<HTMLParagraphElement>(null);
  const tiles = [
    { icon: Clapperboard, label: "Add your app demo", tone: "bg-accent-tint text-accent" },
    { icon: Type, label: "Text on screen", tone: "bg-texttrack-tint text-texttrack" },
    { icon: Music, label: "Sound and music", tone: "bg-soundtrack-tint text-soundtrack" },
    { icon: Scissors, label: "Trim, layout, export", tone: "bg-accent-tint text-accent" },
  ];
  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="flex shrink-0 items-center px-1.5 pt-1">
        <button type="button" onClick={p.onBack} aria-label="Back" className="flex h-10 w-10 items-center justify-center text-text"><ArrowLeft className="h-5 w-5" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
        <svg viewBox="0 0 320 190" className="h-auto w-full" aria-hidden>
          <rect x="40" y="8" width="240" height="150" fill="#fff" stroke="#1c2633" strokeWidth="3" />
          <rect x="54" y="22" width="56" height="96" fill="#c9d2dc" />
          <rect x="124" y="24" width="140" height="12" fill="#e4ecf4" />
          <rect x="124" y="44" width="100" height="12" fill="#dff2ee" />
          <rect x="54" y="128" width="44" height="16" fill="#1c74b4" />
          <rect x="100" y="128" width="70" height="16" fill="#1c74b466" />
          <rect x="172" y="128" width="92" height="16" fill="#1c74b466" />
          <rect x="140" y="124" width="3" height="24" fill="#1c2633" />
          <path d="M18 162h284l-16 16H34z" fill="#1c2633" />
        </svg>
        <h2 className="mt-3 text-[26px] font-black leading-[1.1] tracking-[-0.03em]">The rest is on your computer</h2>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {tiles.map(({ icon: Icon, label, tone }) => (
            <button key={label} type="button" onClick={() => { setTapped(label); requestAnimationFrame(() => note.current?.scrollIntoView({ block: "nearest" })); }} aria-pressed={tapped === label} className={`flex items-center gap-2.5 border bg-panel px-2.5 py-3 text-left text-[13.5px] font-bold leading-tight ${tapped === label ? "border-accent" : "border-line"}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center ${tone}`}><Icon className="h-[17px] w-[17px]" /></span>
              {label}
            </button>
          ))}
        </div>
        {/* Always mounted, so screen readers hear the first tap too (Codex 2026-12-31). */}
        <p ref={note} role="status" className={tapped ? "mt-3 border-l-[3px] border-accent bg-accent-tint px-3 py-2.5 text-[14px] font-semibold leading-snug text-text" : "sr-only"}>
          {tapped ? `${tapped} works on your computer, not on the phone yet. ${h.mail.state === "sent" ? "Open the link we emailed you on your computer." : h.mail.state === "sending" ? "We're emailing you the link now. Open it on your computer." : "Email yourself the link below, then open it on your computer."}` : ""}
        </p>
      </div>
      <div className="shrink-0 space-y-2 border-t border-line px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <div role="status" className={`flex items-center gap-2.5 px-3 py-2.5 text-[13.5px] font-bold ${h.mail.state === "sent" ? "bg-soundtrack-tint text-soundtrack" : "bg-raised text-muted"}`}>
          {h.mail.state === "sent" ? <Check className="h-[18px] w-[18px]" /> : h.mail.state === "sending" ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Mail className="h-[18px] w-[18px]" />}
          {h.mail.state === "sent" ? `Link sent to ${h.mail.to ?? "your email"}` : h.mail.state === "sending" ? "Sending you the link..." : (
            <button type="button" onClick={h.resend} className="font-bold text-accent">Email me the link</button>
          )}
        </div>
        <button type="button" onClick={() => void navigator.clipboard?.writeText(h.link).then(() => setCopied(true), () => undefined)} className="flex w-full items-center justify-center gap-2 border border-line-strong bg-panel py-3 text-[14.5px] font-bold">
          {copied ? <Check className="h-[18px] w-[18px] text-emerald-600" /> : <Copy className="h-[18px] w-[18px]" />}{copied ? "Link copied" : "Copy link"}
        </button>
        <Link href="/studio" className="block w-full py-2 text-center text-[14.5px] font-bold text-muted">Done</Link>
      </div>
    </div>
  );
}
