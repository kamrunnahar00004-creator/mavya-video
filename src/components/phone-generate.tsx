"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Download, Loader2, Pause, Play, RotateCcw, Sparkles, Volume2, VolumeX } from "lucide-react";
import { useHandoff } from "@/components/phone-next";
import { Sheet } from "@/components/phone-hook-step";
import { Phone } from "@/components/phone-frame";
import { WelcomeNote } from "@/components/welcome-note";
import { WELCOME_COPY } from "@/lib/welcome";
import { fmtViews } from "@/lib/types";

/**
 * Phone step 4 "Make my hook" (phone plan 2027-01-01, founder-approved generate-step mockup): Confirm (the hook playing
 * in a phone, starring their face, ticks, one button), Making (each step shows while it is made), Done (the hook full
 * screen, the app demo as the next step, Redo with a reason). No hook counts anywhere (AGENTS.md rule 6).
 */

export const MAKING_STEPS = ["Reading the viral hook", "Putting {who} in the scene", "Matching the reaction", "Adding your hook text"];

/** The step shown while making: fills fast, then slows, and never finishes on its own (the last step waits). */
export function makingStage(elapsed: number, estimate: number): number {
  const progress = Math.min(0.96, 1 - Math.exp((-2.4 * Math.max(0, elapsed)) / Math.max(1, estimate)));
  return Math.min(MAKING_STEPS.length - 1, Math.floor(progress * MAKING_STEPS.length));
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Only what a new try can fix (the words on screen are not part of the video; Codex).
export const REDO_REASONS = ["The face looks off", "Moves look weird", "Looks fake", "Just try again"];
/** What goes to the next try ("Fix this from the last try: ..."); "Just try again" sends nothing. */
export function redoNote(reason: string | null): string | undefined {
  return reason && reason !== "Just try again" ? reason : undefined;
}

const BIG = "btn-primary flex min-h-14 w-full items-center justify-center gap-2 text-[17px] font-bold";
const ON_DARK = "[border-color:#fff] [box-shadow:3px_3px_0_#fff]";

/** 4a: ready to make. Same look as /start's "Ready to make your hook". */
export function Confirm({ top, who, app, facePhoto, clip, poster, hookText, views, error, onMake }: {
  top: React.ReactNode; who: string; app: string | null; facePhoto: string | null; clip: string | null; poster: string | null;
  hookText: string; views: number | null; error: string | null; onMake: () => void;
}) {
  const [sent, setSent] = useState(false);
  // One tap makes one hook (a second tap before the making screen shows does nothing). When nothing starts (the
  // out-of-hooks popup opened instead), the button works again after a moment, never stuck on a spinner.
  const make = () => { if (sent) return; setSent(true); onMake(); setTimeout(() => setSent(false), 2500); };
  // A failed start (an error comes back) lets them tap again.
  const [errorSeen, setErrorSeen] = useState(error);
  if (error !== errorSeen) { setErrorSeen(error); if (error) setSent(false); }
  const ticks = ["Hook", "AI face", ...(app ? ["App"] : [])];
  return (
    <div className="flex h-full flex-col bg-bg">
      {top}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-5">
        <h2 className="pt-1 text-[28px] font-semibold leading-[1.15] tracking-[-0.02em]">Ready to make your hook</h2>
        <p className="mt-2 text-[16px] leading-[1.5] text-muted">{who} remakes this hook{app ? ` for ${app}` : ""}.</p>
        <div className="flex min-h-0 flex-1 items-start justify-center py-4">
          <Phone className="w-[min(220px,calc((100dvh-380px)*9/19.5))] min-w-[120px]">
            <div className="relative aspect-[9/16] w-full overflow-hidden bg-black">
              {clip
                ? <video src={clip} poster={poster ?? undefined} muted loop playsInline autoPlay preload="auto" className="absolute inset-0 h-full w-full scale-[1.01] object-cover" />
                : poster
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  : <p className="absolute inset-0 flex items-center justify-center p-[8cqw] text-center text-[6cqw] font-bold text-white">{hookText}</p>}
              {views != null && views > 0 && <span className="absolute left-[3cqw] top-[3cqw] whitespace-nowrap bg-black/65 px-[2cqw] py-[0.6cqw] text-[4cqw] font-bold text-white">Went viral, {fmtViews(views)} views</span>}
              <div className="absolute inset-x-0 -bottom-px flex items-center gap-[3cqw] bg-gradient-to-t from-black/85 via-black/45 to-transparent px-[4cqw] pb-[4cqw] pt-[14cqw]">
                {facePhoto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={facePhoto} alt="" className="keep-round h-[13cqw] w-[13cqw] shrink-0 rounded-full border-2 border-white object-cover object-top" />
                )}
                <p className="min-w-0 truncate text-[5cqw] font-semibold text-white">Starring {who}</p>
              </div>
            </div>
          </Phone>
        </div>
      </div>
      <div className="shrink-0 border-t border-line bg-bg px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <div className="mb-3 flex items-center justify-center gap-5 text-[15px] font-semibold">
          {ticks.map((t) => (
            <span key={t} className="flex items-center gap-1.5">
              <span className="keep-round flex h-5 w-5 items-center justify-center rounded-full bg-done text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>{t}
            </span>
          ))}
        </div>
        {error && <p role="alert" className="mb-2 text-[13px] font-semibold text-red-600">{error}</p>}
        <button type="button" disabled={sent} onClick={make} className={BIG}>
          {sent ? <Loader2 className="h-5 w-5 animate-spin" /> : <><Sparkles className="h-5 w-5" />Make my hook</>}
        </button>
        <p className="mt-2 text-center text-[13.5px] text-muted">Takes about a minute.</p>
      </div>
    </div>
  );
}

/** 4b: the wait. Their face, each step ticking, and a way out (it keeps going on the server). */
export function Making({ top, who, facePhoto, thumb, startedAt, estimate, welcome }: {
  top: React.ReactNode; who: string; facePhoto: string | null; thumb: string | null; startedAt: number; estimate: number; welcome?: boolean;
}) {
  const [now, setNow] = useState(() => startedAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    queueMicrotask(() => setNow(Date.now()));
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  const at = makingStage(elapsed, estimate);
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-ink text-white">
      {facePhoto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={facePhoto} alt="" className="absolute inset-0 h-full w-full object-cover object-top opacity-40 saturate-50" />
      )}
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(rgba(13,17,23,0.3)_0%,rgba(13,17,23,0.55)_40%,rgba(13,17,23,0.97)_70%)]" />
      {top}
      <div className="relative z-10 mt-auto px-5 pb-[max(28px,env(safe-area-inset-bottom))]">
        {welcome && <div className="mb-5"><WelcomeNote phone /></div>}
        <div className="flex items-center gap-3">
          {thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt="" className="h-16 w-9 shrink-0 object-cover" />
          )}
          <div className="min-w-0">
            <h2 className="text-[26px] font-black leading-tight tracking-[-0.02em]" style={{ color: "#fff" }}>{who === "your character" ? "Making your hook" : `${who} is filming your hook`}</h2>
            <p className="text-[14.5px] text-white/75">About a minute. <span className="tabular-nums">{clock(elapsed)}</span> so far</p>
          </div>
        </div>
        <ul className="mt-5 space-y-2.5" aria-live="polite">
          {MAKING_STEPS.map((t, i) => {
            const label = t.replace("{who}", who);
            return (
              <li key={t} className={`flex items-center gap-2.5 text-[16px] ${i < at ? "text-white" : i === at ? "font-bold text-white" : "text-white/45"}`}>
                {i < at ? <span className="keep-round flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-done"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
                  : i === at ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#8cc2ea]" /> : <span className="keep-round h-5 w-5 shrink-0 rounded-full border-2 border-white/30" />}
                {label}
              </li>
            );
          })}
        </ul>
        <p className="mt-6 border-t border-white/15 pt-4 text-[14px] text-white/70">You can close the app. Your hook keeps going and waits in Videos.</p>
      </div>
    </div>
  );
}

/** 4c: the hook, full screen like a reel. Next is the app demo; Redo asks why first. */
export function Done({ top, runId, title, src, who, canRedo, error, welcome, onRedo, onDemo }: {
  top: React.ReactNode; runId: string; title: string; src: string; who: string; canRedo: boolean; error: string | null; welcome?: boolean;
  onRedo: (note?: string) => void; onDemo: () => void;
}) {
  const h = useHandoff(runId, src, title);
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [redo, setRedo] = useState(false);
  // Inside the tap itself: iPhone refuses sound started later.
  const sound = () => {
    const v = video.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (v.paused) void v.play().catch(() => undefined);
  };
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined); else v.pause();
  };
  // The Redo sheet pauses the hook; closing it plays again if it was playing.
  const wasPlaying = useRef(false);
  const openRedo = () => { const v = video.current; wasPlaying.current = Boolean(v && !v.paused); v?.pause(); setRedo(true); };
  const closeRedo = () => { setRedo(false); if (wasPlaying.current) void video.current?.play().catch(() => undefined); };
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-ink text-white">
      <video ref={video} src={src} muted autoPlay loop playsInline preload="auto" onClick={toggle} onPlay={() => setPaused(false)} onPause={() => setPaused(true)} className="absolute inset-0 h-full w-full object-cover" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.45)_0%,transparent_20%,transparent_50%,rgba(13,17,23,0.95)_75%)]" />
      {top}
      <div className="relative z-10 flex justify-end gap-2 px-3 pt-2">
        {canRedo && <button type="button" onClick={openRedo} className="flex min-h-11 items-center gap-1.5 bg-black/45 px-3 text-[14px] font-bold"><RotateCcw className="h-4 w-4" />Redo</button>}
        <button type="button" onClick={toggle} aria-label={paused ? "Play" : "Pause"} className="flex h-11 w-11 items-center justify-center bg-black/45">{paused ? <Play className="ml-0.5 h-5 w-5" fill="currentColor" /> : <Pause className="h-5 w-5" fill="currentColor" />}</button>
        <button type="button" onClick={sound} aria-label={muted ? "Sound on" : "Sound off"} className="flex h-11 w-11 items-center justify-center bg-black/45">{muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</button>
      </div>
      <div className="pointer-events-none relative z-10 mt-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))]">
        {error && <p role="alert" className="pointer-events-auto mb-3 bg-red-600/90 px-3 py-2 text-[13px] font-semibold">{error}</p>}
        {welcome && <p role="status" className="text-[13.5px] font-bold text-[#9fe3c9]">{WELCOME_COPY.title} {WELCOME_COPY.line}</p>}
        <h2 className="text-[28px] font-black leading-tight tracking-[-0.02em]" style={{ color: "#fff" }}>Your hook is ready</h2>
        <p className="mt-1 text-[15px] text-white/80">Now show people your app. That&apos;s what turns views into users.</p>
        <button type="button" onClick={onDemo} className={`${BIG} ${ON_DARK} pointer-events-auto mt-4`}>Add your app demo<ArrowRight className="h-5 w-5" /></button>
        <button type="button" onClick={h.save} className="pointer-events-auto mt-1 flex min-h-12 w-full items-center justify-center gap-2 text-[15.5px] font-bold text-[#8cc2ea]">
          {h.saved || h.downloaded ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}{h.saved ? "Saved to your phone" : h.downloaded ? "Downloading the hook" : "Save just the hook to phone"}
        </button>
      </div>
      {redo && <RedoSheet who={who} onClose={closeRedo} onRedo={(note) => { setRedo(false); onRedo(note); }} />}
    </div>
  );
}

/** Redo makes a new hook, so one tap never does it: the sheet says what happens; the reason goes into the next try. */
export function RedoSheet({ who, onClose, onRedo }: { who: string; onClose: () => void; onRedo: (note?: string) => void }) {
  const [why, setWhy] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  return (
    <Sheet title="Redo this hook?" onClose={onClose}>
      <p className="-mt-1 text-[15.5px] text-muted">{who === "your character" ? "We make it again" : `${who} makes it again`}. About a minute.</p>
      <p className="mt-5 text-[15px] font-bold">What was wrong?</p>
      <div role="group" aria-label="What was wrong?" className="mt-2.5 flex flex-wrap gap-2">
        {REDO_REASONS.map((r) => (
          <button key={r} type="button" aria-pressed={why === r} onClick={() => setWhy(why === r ? null : r)}
            className={`min-h-11 border-2 px-4 text-[15px] font-bold ${why === r ? "border-ink bg-ink text-white" : "border-line-strong bg-panel text-text"}`}>{r}</button>
        ))}
      </div>
      <button type="button" disabled={sent} onClick={() => { if (sent) return; setSent(true); onRedo(redoNote(why)); }} className={`${BIG} mt-6`}><RotateCcw className="h-5 w-5" />Redo</button>
      <button type="button" onClick={() => window.history.back()} className="mt-1 min-h-12 w-full text-[16px] font-bold text-muted">Cancel</button>
    </Sheet>
  );
}
