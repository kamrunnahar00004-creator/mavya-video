"use client";

import { useRef, useState } from "react";
import { ArrowLeft, Check, Clapperboard, Copy, Download, Laptop, Loader2, Mail, Music, Pause, Play, Scissors, Sparkles, Type } from "lucide-react";
import Link from "@/components/pending-link";
import { useHandoff } from "@/components/phone-next";
// Small on purpose (founder 2026-12-21): the making screen shows at once, without waiting for the big editor file.
import { GenerateProgress } from "@/components/generate-progress";
import { WelcomeNote } from "@/components/welcome-note";
import { WELCOME_COPY } from "@/lib/welcome";

/**
 * Phones (founder 2026-12-01): a video is made one full screen at a time, like an app. 1 Your app (optional),
 * 2 Pick a hook (viral hooks, upload or describe), 3 Pick your character (characters, upload a photo or describe),
 * 4 Making your hook, 5 Your hook is ready (Save to phone), 6 The rest is on your computer. The pieces inside each
 * screen are the computer's own steps (passed in), so saving, generating and hooks left work exactly the same.
 */

export type HookTab = "library" | "upload" | "describe";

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
  productStep: React.ReactNode;
  hookTab: HookTab;
  onHookTab: (tab: HookTab) => void;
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

export function PhoneWizard(p: Props) {
  // The screen the seller moved to; otherwise the first one that still needs something.
  const [moved, setMoved] = useState<number | null>(null);
  // Send in step 1 moves on, also after the seller went Back to it (Codex 2026-12-07).
  const [sentSeen, setSentSeen] = useState(p.sent ?? 0);
  if ((p.sent ?? 0) !== sentSeen) {
    setSentSeen(p.sent ?? 0);
    if (moved === 1) setMoved(null);
  }
  const auto = p.gen.busy ? 4 : p.generated ? 5 : !p.done[1] ? (p.productPassed ? 2 : 1) : 3;
  // Making the hook always shows its screen; a finished hook never shows the "making" screen.
  const screen = p.gen.busy ? 4 : moved === 4 || (moved !== null && moved >= 5 && !p.generated) ? auto : moved ?? auto;
  const go = (n: number | null) => setMoved(n);

  if (screen === 4) return <Making {...p} />;
  if (screen === 5 && p.generated) return <Ready {...p} src={p.generated.src} onComputer={() => go(6)} />;
  if (screen === 6 && p.generated) return <Computer {...p} src={p.generated.src} onBack={() => go(5)} />;

  const step = screen;
  const back = step === 1 ? null : () => go(step - 1);
  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="flex shrink-0 items-center gap-1.5 px-1.5 pt-1">
        {back ? (
          <button type="button" onClick={back} aria-label="Back" className="flex h-10 w-10 items-center justify-center text-text"><ArrowLeft className="h-5 w-5" /></button>
        ) : (
          <Link href="/studio" aria-label="Back to videos" className="flex h-10 w-10 items-center justify-center text-text"><ArrowLeft className="h-5 w-5" /></Link>
        )}
        <span className="flex-1 truncate text-[15px] font-bold">{p.title || "New hook"}</span>
        <span className="pr-3 text-[13px] font-bold text-soft">{step} of {SCREENS}</span>
      </div>
      <div className="grid shrink-0 grid-cols-4 gap-1 px-4 pt-2" aria-hidden>
        {Array.from({ length: SCREENS }, (_, i) => <i key={i} className={`h-1 ${i < step ? "bg-accent" : "bg-line"}`} />)}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-5">
        {step === 1 && (
          <>
            <h2 className="text-[26px] font-black leading-[1.1] tracking-[-0.03em]">What&apos;s your app?</h2>
            <p className="mt-2 text-[15px] leading-snug text-muted">Paste your website. We read it and write the hook for your app.</p>
            <div className="mt-5">{p.productStep}</div>
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="text-[26px] font-black leading-[1.1] tracking-[-0.03em]">Pick a hook that went viral</h2>
            {p.picked && (
              <div className="mt-4 flex items-center gap-3 border border-accent bg-panel p-2.5">
                {p.picked.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.picked.thumb} alt="" className="h-16 w-11 shrink-0 bg-raised object-cover" />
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
                <div role="group" aria-label="Where the hook comes from" className="mt-4 grid grid-cols-3 gap-0.5 border border-line bg-panel p-[3px]">
                  {([["library", "Viral hooks"], ["upload", "Upload"], ["describe", "Describe"]] as const).map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={p.hookTab === id} onClick={() => p.onHookTab(id)}
                      className={`py-2 text-[13.5px] font-bold ${p.hookTab === id ? "bg-ink text-white" : "text-muted"}`}>{label}</button>
                  ))}
                </div>
                <div className="mt-3">
                  {p.hookTab === "library" ? p.hookLibrary : p.hookTab === "upload" ? p.uploadPanel : p.describePanel}
                </div>
              </>
            )}
          </>
        )}
        {step === 3 && (
          <>
            <h2 className="text-[26px] font-black leading-[1.1] tracking-[-0.03em]">Who&apos;s in your video?</h2>
            <div className="mt-4">{p.character}</div>
          </>
        )}
      </div>

      <div className="shrink-0 space-y-1.5 border-t border-line bg-bg px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        {step === 1 && (
          <>
            {/* Next once the app is read (or being read); before that only Skip, so a typed link is never dropped by a
                Next that looks like it used it (Codex 2026-12-01). */}
            {p.done[0] ? (
              <button type="button" onClick={() => { p.onProductDone(); go(2); }} className="btn-primary w-full py-3 text-[15px]">Next</button>
            ) : (
              <button type="button" onClick={() => { p.onProductDone(); go(2); }} className="w-full border border-line-strong bg-panel py-3 text-[15px] font-bold text-muted">Skip for now</button>
            )}
          </>
        )}
        {step === 2 && (
          <button type="button" disabled={!p.done[1]} onClick={() => go(3)} className="btn-primary w-full py-3 text-[15px]">
            {p.done[1] ? "Next" : "Pick a hook first"}
          </button>
        )}
        {step === 3 && (
          <>
            {p.picked && (
              <div className="flex items-center gap-2.5 pb-1">
                {p.picked.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.picked.thumb} alt="" className="h-11 w-[30px] shrink-0 bg-raised object-cover" />
                )}
                <p className="min-w-0 flex-1 truncate text-[13px] text-muted"><b className="text-text">Hook:</b> {p.picked.text}</p>
              </div>
            )}
            {p.gen.error && <p role="alert" className="text-[13px] font-semibold text-red-600">{p.gen.error}</p>}
            <button type="button" disabled={!p.ready} onClick={() => { go(null); p.onGenerate(); }} className="btn-primary w-full py-3 text-[15px]">
              <Sparkles className="h-[18px] w-[18px]" />{p.ready ? "Make my hook" : "Pick a character first"}
            </button>
            <p className="text-center text-[12.5px] text-soft">Uses 1 hook from your plan</p>
          </>
        )}
      </div>
    </div>
  );
}

/** 4: making the hook, full screen. Safe to leave: it finishes on the server and waits in Videos. */
function Making(p: Props) {
  return (
    <div className="relative flex h-full flex-col bg-ink text-white">
      <GenerateProgress photo={p.facePhoto} who={p.who} startedAt={p.gen.startedAt} estimate={p.estimate} />
      <div className="relative z-10 flex items-center px-1.5 pt-1">
        <Link href="/studio" aria-label="Back to videos" className="flex h-10 w-10 items-center justify-center text-white"><ArrowLeft className="h-5 w-5" /></Link>
        <span className="flex-1 text-[15px] font-bold">{p.title || "New hook"}</span>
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
function Ready(p: Props & { src: string; onComputer: () => void }) {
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
      <div className="relative z-10 flex items-center justify-between px-1.5 pt-1">
        <Link href="/studio" aria-label="Back to videos" className="flex h-10 w-10 items-center justify-center text-white"><ArrowLeft className="h-5 w-5" /></Link>
        <span className="bg-accent px-2.5 py-1 text-[13px] font-bold">Your hook</span>
        {p.canRedo ? <button type="button" onClick={p.onRedo} className="px-3 py-2 text-[13.5px] font-bold">Redo</button> : <span className="w-10" />}
      </div>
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
            <div key={label} className="flex items-center gap-2.5 border border-line bg-panel px-2.5 py-3 text-[13.5px] font-bold leading-tight">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center ${tone}`}><Icon className="h-[17px] w-[17px]" /></span>
              {label}
            </div>
          ))}
        </div>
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
