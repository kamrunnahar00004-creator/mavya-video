"use client";

import { cloneElement, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clapperboard, Copy, Loader2, Mail, Music, Scissors, Type } from "lucide-react";
import Link from "@/components/pending-link";
import { useHandoff } from "@/components/phone-next";
import { MavyaMark } from "@/components/marketing-chrome";
import { WideCtx } from "@/components/wide-context";
import { CONFIRM, EDIT, screenForPop, stepEntries, stepFix } from "@/lib/phone-steps";
// Small on purpose (founder 2026-12-21): the making screen shows at once, without waiting for the big editor file.
import { Confirm, Done, Making as MakingScreen } from "@/components/phone-generate";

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
  /** Step 1 (src/components/phone-app-step.tsx): the wizard adds onDone, which moves on to step 2. */
  appStep: React.ReactElement<{ onDone?: () => void }>;
  hookTab: HookTab;
  onHookTab: (tab: HookTab) => void;
  // Upload and Describe: what the big bottom button does there (null on Viral hooks, where tapping a hook picks it).
  hookAction?: { ready: boolean; busy: boolean; run: () => void } | null;
  /** Face Describe: typed words not used yet; the bottom button uses them before Make my hook shows. */
  facePending?: boolean;
  /** Face Upload: a photo still uploading; Make my hook waits for it (never the old face; Codex 2026-12-21). */
  faceBusy?: boolean;
  /** The seller opened "A photo of you" or "Describe a person": the face shown in the grid before is not used. */
  faceMode?: "upload" | "describe";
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
  /** note: what was wrong with the last try (goes into the next one). */
  onRedo: (note?: string) => void;
  /** The face step's button: "Use Mei", "Use your photo", "Use this person". */
  useFace: string;
  /** The picked hook's video (plays in the phone on the Confirm screen) and its views. */
  pickedClip?: string | null;
  pickedViews?: number | null;
  /** The seller's app name, when known. */
  appName?: string | null;
  /** The phone editor (its own chunk, loaded when opened), given the wizard's moves: back to Ready, a step (2 hook,
   *  3 face: a new hook is made from there, confirmed first), and Redo. */
  editor?: (nav: { back: () => void; step: (n: 2 | 3) => void; redo?: (note?: string) => void; who: string; error?: string | null }) => React.ReactNode;
  /** Straight from a fresh trial checkout: the making screen says "You're in!" (src/lib/welcome.ts). */
  welcome?: boolean;
  /** The new computer flow (desktop plan D2): same screens, laid out for a wide window. */
  wide?: boolean;
};

const SCREENS = 4;

/** Desktop plan D2 (`wide`, the new computer flow): the same step screens, centered in the page's card, at most 960
 *  px wide; the pieces inside read WideCtx for more columns and centered dialogs. Phones: exactly as before. */
export function PhoneWizard(p: Props) {
  // Always the same tree (Codex): a flagged window crossing 768 px only changes the value, never remounts the steps.
  return <WideCtx.Provider value={Boolean(p.wide)}><Wizard {...p} /></WideCtx.Provider>;
}

function Wizard(p: Props) {
  // The step screens in a centered column on a computer; the editor keeps the whole card.
  // Grids (steps 2 and 3) up to 960 px, the short screens (1, Confirm) 600 px, a full video (making, ready) phone-shaped.
  const frame = (el: React.ReactNode) => {
    if (!p.wide) return el;
    const video = screen === 4 || screen === 5;
    return <div className={`mx-auto flex h-full flex-col ${video ? "aspect-[9/16] max-w-full overflow-hidden" : screen === 1 || screen === CONFIRM ? "w-full max-w-[600px]" : "w-full max-w-[960px]"}`}>{el}</div>;
  };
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
  // Confirm only while a hook and a face are in (a face removed there goes back to the face step).
  // A photo still uploading or typed words not used yet: never Confirm (Forward could bring it back; Codex).
  const screen = p.gen.busy ? 4 : moved === CONFIRM ? (p.ready && !p.faceBusy && !p.facePending ? CONFIRM : auto) : moved === 4 || (moved !== null && moved >= 5 && !p.generated) ? auto : moved ?? auto;
  // Made from Confirm: a hook that lands opens Ready; a failed start stays on Confirm with its error (going back to the
  // face step left two face entries in history; Codex 2027-01-01).
  // Only a new hook counts: Redo stopped by the out-of-hooks popup keeps the old one and no error (Codex).
  const [busySeen, setBusySeen] = useState(p.gen.busy);
  const [madeFrom, setMadeFrom] = useState<string | null>(null);
  if (p.gen.busy !== busySeen) {
    setBusySeen(p.gen.busy);
    if (!p.gen.busy && moved === CONFIRM && p.generated && p.generated.src !== madeFrom && !p.gen.error) setMoved(5);
  }
  // Moving anywhere cancels a pending "move on to the face screen" (Codex 2026-12-21).
  const go = (n: number | null) => { setMoved(n); setToFace(false); };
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
  // The phone's own back (Android button, iPhone swipe) goes one step back too (phone plan 2027-01-01): each step
  // forward adds one history entry marked with its step; going back pops it. Next 16 keeps its router state in these
  // entries, so the page never reloads.
  // A video opened straight at step 3 gets entries for 2 and 3, so back walks 3, 2, 1 like the arrow (Codex). The
  // making screen gets none (it always shows while making); Ready and the computer screen get theirs.
  // The editor's "Pick another viral hook" / "Change the face": a new entry on top of the editor's, so Back comes back
  // to the editor (replacing it left Done behind, and Back jumped forward to it; Codex 2027-01-01).
  const shown = useRef<number | null>(null);
  useEffect(() => {
    const from = shown.current;
    shown.current = screen;
    if (from === EDIT && (screen === 2 || screen === 3)) { window.history.pushState({ mavyaStep: screen }, ""); return; }
    const at = (window.history.state as { mavyaStep?: number } | null)?.mavyaStep ?? 1;
    const fix = stepFix((window.history.state as { mavyaStep?: number } | null)?.mavyaStep, screen);
    if (fix !== null) window.history.replaceState({ mavyaStep: fix }, "");
    else for (const n of stepEntries(at, screen)) window.history.pushState({ mavyaStep: n }, "");
  }, [screen]);
  // Back while making: the hook keeps making and its screen stays; when it lands the wizard shows Ready, never an
  // older step left behind the making screen (Codex).
  const busy = useRef(p.gen.busy);
  useEffect(() => { busy.current = p.gen.busy; }, [p.gen.busy]);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const s = (e.state as { mavyaStep?: number } | null)?.mavyaStep;
      setMoved(screenForPop(s, busy.current));
      setToFace(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // The back arrow uses the same history entry when there is one, so the arrow and the phone's back never drift apart.
  const stepBack = (to: number) => {
    if ((window.history.state as { mavyaStep?: number } | null)?.mavyaStep === screen) window.history.back();
    else go(to);
  };

  // Who stars in it, in words: "Mei", "you" (their photo), "your AI person" (described).
  const star = p.who === "your character" ? (p.facePhoto ? "you" : "your AI person") : p.who;
  if (screen === 4) return frame(<MakingScreen top={<TopBar step={4} onBack="home" dark />} who={p.who} facePhoto={p.facePhoto} thumb={p.picked?.thumb ?? null} startedAt={p.gen.startedAt} estimate={p.estimate} welcome={p.welcome} />);
  if (screen === CONFIRM) return frame(
    <Confirm top={<TopBar step={4} onBack={() => stepBack(3)} />} who={star} app={p.appName ?? null} facePhoto={p.facePhoto} clip={p.pickedClip ?? null}
      poster={p.picked?.thumb ?? null} hookText={p.picked?.text ?? ""} views={p.pickedViews ?? null} error={p.gen.error} onMake={() => { setToFace(false); setMadeFrom(p.generated?.src ?? null); p.onGenerate(); }} />
  );
  // "Add your app demo" opens the phone editor (phone plan Phase 7); without one, the computer screen.
  if (screen === 5 && p.generated) return frame(
    <Done top={<TopBar step={4} onBack={() => stepBack(3)} dark />} runId={p.runId} title={p.title} src={p.generated.src} who={star === p.who ? p.who : "your character"}
      canRedo={p.canRedo} error={p.gen.error} welcome={p.welcome} onRedo={p.onRedo} onDemo={() => go(p.editor ? EDIT : 6)} />
  );
  if (screen === EDIT && p.generated && p.editor) return <>{p.editor({ back: () => stepBack(5), step: (n) => go(n), redo: p.canRedo ? p.onRedo : undefined, who: star === p.who ? p.who : "your character", error: p.gen.error })}</>;
  if (screen === 6 && p.generated) return frame(<Computer {...p} src={p.generated.src} onBack={() => stepBack(5)} />);

  const step = screen;
  // Back goes one step back (phone plan 2027-01-01, founder-approved mockups); step 1 goes to the videos list.
  const back = () => stepBack(step - 1);
  if (step === 1) return frame(
    <div className="flex h-full flex-col bg-bg">
      <TopBar step={1} onBack="home" />
      {cloneElement(p.appStep, { onDone: nextFromApp })}
    </div>
  );
  return frame(
    <div className="flex h-full flex-col bg-bg">
      <TopBar step={step} onBack={back} />

      <div ref={scroller} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-4 pt-5">
        {step === 2 && (
          <>
            <h2 className={TITLE}>Pick a viral hook</h2>
            {!p.picked && p.hookTab === "library" && <p className={SUB}>We&apos;ll remake it for your app.</p>}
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
                <button type="button" onClick={p.onClearHook} className="min-h-11 px-2 text-[13px] font-bold text-accent">Change</button>
              </div>
            )}
            {/* The grid with "Use your own" as its first tile (founder-approved hook-step mockup); upload or describe
                open in its place, with a way back. */}
            {!p.picked && (p.hookTab === "library" ? p.hookLibrary : (
              <div className="mt-4">
                {p.hookTab === "upload" ? p.uploadPanel : p.describePanel}
                <button type="button" onClick={() => p.onHookTab("library")} className="mt-3 min-h-11 text-[15px] font-semibold text-accent">Back to viral hooks</button>
              </div>
            ))}
          </>
        )}
        {step === 3 && (
          <>
            <h2 className={TITLE}>Pick your AI face</h2>
            <p className={SUB}>No filming. They do the hook for you.</p>
            <div className="mt-5">{p.character}</div>
          </>
        )}
      </div>

      {/* The grid has no bottom button: a reel's own preview has "Use this hook". */}
      {!(step === 2 && !p.picked && p.hookTab === "library") && <div className={`shrink-0 space-y-1.5 border-t border-line bg-bg px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 ${p.wide ? "[&>*]:mx-auto [&>*]:max-w-md" : ""}`}>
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
              <button type="button" onClick={p.onUseFace} className={BIG_BUTTON}>Use this person<ArrowRight className="h-5 w-5" /></button>
            ) : (
              <button type="button" disabled={!p.ready || p.faceBusy} onClick={() => go(CONFIRM)} className={BIG_BUTTON}>
                {p.faceBusy ? <><Loader2 className="h-5 w-5 animate-spin" />Uploading your photo</> : <>{p.ready ? <>{p.useFace}<ArrowRight className="h-5 w-5" /></> : !p.done[1] ? "Pick a hook first" : p.faceMode === "upload" ? "Upload your photo first" : p.faceMode === "describe" ? "Describe the person first" : "Pick a face first"}</>}
              </button>
            )}
            {/* Came back from a made hook: a free way back to it, so nothing is made again by accident (Codex). */}
            {p.generated && !p.facePending && <button type="button" onClick={() => go(5)} className="h-11 w-full text-[16px] font-semibold text-muted">Back to my hook</button>}
          </>
        )}
      </div>}
    </div>
  );
}

/** The top of every step screen (phone plan 2027-01-01, founder-approved mockups; replaces the 2026-12-21 step buttons):
 *  back one step, the Mavya logo to the videos list, "N of 4", and a thin progress bar. dark: over a video. */
function TopBar({ step, onBack, dark = false }: { step: number; onBack: (() => void) | "home"; dark?: boolean }) {
  const btn = "flex h-11 w-11 items-center justify-center";
  return (
    <div className={`relative z-10 shrink-0 px-2 pt-[max(4px,env(safe-area-inset-top))] ${dark ? "text-white" : "text-text"}`}>
      <div className="flex h-11 items-center justify-between">
        {onBack === "home"
          ? <Link href="/studio" aria-label="Back to videos" className={btn}><ArrowLeft className="h-6 w-6" /></Link>
          : <button type="button" onClick={onBack} aria-label="Back" className={btn}><ArrowLeft className="h-6 w-6" /></button>}
        <Link href="/studio" aria-label="Mavya: back to videos" className={btn}><MavyaMark className="h-8 w-8" /></Link>
        <span className={`min-w-11 whitespace-nowrap pr-1 text-right text-[13px] font-bold ${dark ? "text-white/70" : "text-soft"}`}>{step} of {SCREENS}</span>
      </div>
      <div role="progressbar" aria-label={`Step ${step} of ${SCREENS}`} aria-valuemin={0} aria-valuemax={SCREENS} aria-valuenow={step} className={`mx-2 mt-1.5 h-1.5 ${dark ? "bg-white/20" : "bg-line"}`}>
        <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${(step / SCREENS) * 100}%` }} />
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
            <button type="button" onClick={h.resend} className="min-h-11 font-bold text-accent">Email me the link</button>
          )}
        </div>
        <button type="button" onClick={() => void navigator.clipboard?.writeText(h.link).then(() => setCopied(true), () => undefined)} className="flex w-full items-center justify-center gap-2 border border-line-strong bg-panel py-3 text-[14.5px] font-bold">
          {copied ? <Check className="h-[18px] w-[18px] text-emerald-600" /> : <Copy className="h-[18px] w-[18px]" />}{copied ? "Link copied" : "Copy link"}
        </button>
        <Link href="/studio" className="flex min-h-11 w-full items-center justify-center text-[14.5px] font-bold text-muted">Done</Link>
      </div>
    </div>
  );
}
