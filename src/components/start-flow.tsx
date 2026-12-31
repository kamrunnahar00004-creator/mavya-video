"use client";

/* /start (founder 2026-12-12): before the free trial. Pick your app, a viral hook and a face; the picks are
   saved on the account; then the trial. Founder 2026-12-13: signed-out visitors start here too and sign in at the
   Generate hook tap (or at Use your own photo, which needs an account); their picks wait on this device meanwhile. Nothing is made and no AI runs here: once the trial starts, the hook is made
   from these picks (src/lib/server/onboarding.ts) and they land in it. Phone first (94% of ad visitors are on
   phones); laptop gets a two column layout. Copy rules: plain words, no dashes, never claims a hook exists before it
   is made. Design: the approved mockup (docs/onboarding-phone-final-2026-12-12). */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, Bell, CalendarClock, Camera, Check, Flame, Link2, Loader2, LockOpen, MousePointerClick, ShieldCheck, Sparkles, Signal, Wifi, BatteryFull } from "lucide-react";
import { hand } from "@/lib/hand-font";
import { warmAppFont } from "@/lib/warm-app-font";
import { MavyaMark } from "@/components/marketing-chrome";
import { PLANS, TRIAL } from "@/lib/plans";
import { START_HOOKS_URL, type StartHook } from "@/lib/library-hooks";
import { fmtViews } from "@/lib/types";
import { MARK_COOKIE, PENDING, pendingNext, takePending, type Pending } from "@/lib/start-pending";
import { startCheckout } from "@/lib/checkout-client";
import { appName, safeSite } from "@/lib/site-name";
import { fanReels } from "@/lib/card-fan";
import { isAuthCookie } from "@/lib/auth-cookie";
import { signedOutNow } from "@/components/auth-modal";
// Its code is fetched only when the row comes near the screen (founder 2026-12-27: this screen cannot get slower).

const STARTER = PLANS.find((p) => p.id === "starter")!;
const FACES = ["olivia", "aiko", "amara", "ananya", "andre", "arjun", "ava", "ayo", "bella", "chloe", "clara", "diya", "ella", "emma", "ethan", "eva", "freya", "grace", "hana", "hannah", "harper", "imani", "isha", "isla", "jada", "jake", "jiwoo", "jordan", "josie", "jun", "kate", "kayla", "kenji", "kim", "leah", "liam", "lily", "linh", "maddie", "malik", "marcus", "max", "meera", "mei", "mia", "mina", "minho", "molly", "nala", "nia", "noah", "nora", "owen", "piper", "priya", "quinn", "riya", "ruby", "ryan", "sienna", "simone", "sophie", "sora", "summer", "tala", "tess", "tiana", "xiao", "yuna", "zoe", "zuri"] as const;
const STEPS = ["app", "analyze", "hook", "face", "generate", "setup", "trial"] as const;
type Step = (typeof STEPS)[number];
type Face = { kind: "character"; id: string } | { kind: "photo"; mediaId: string };
type Saved = { ref: string; face: Face; site: string; runId?: string };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A hook's picture and video: links anyone can load (src/app/api/start/hooks/route.ts). */
const coverOf = (r: StartHook) => r.coverUrl;
const videoOf = (r: StartHook) => r.clip;
/** The hooks, from the edge-cached list (the page preloads it with the HTML). */
let hooksOnce: Promise<StartHook[]> | null = null;
let hooksAt = 0;
/** One request per 20 minutes (a remount, e.g. after the sign-in popup, reuses it); the signed links last 30 minutes or
    more, so a tab left open gets fresh ones. A failure can be retried. */
function loadHooks(): Promise<StartHook[]> {
  if (Date.now() - hooksAt > 20 * 60_000) { hooksOnce = null; hooksAt = Date.now(); }
  hooksOnce ??= fetch(START_HOOKS_URL).then(async (r) => {
    const j = r.ok ? ((await r.json()) as unknown) : null;
    if (!Array.isArray(j)) throw new Error("hooks");
    return j as StartHook[];
  }).catch((e) => { hooksOnce = null; throw e; });
  return hooksOnce;
}

/** Picks made before sign-in, from this page's own link (src/lib/start-pending.ts). `mine`: this browser started that
    sign-in (its one-time mark matches), so Generate may run by itself; the mark is used up here. */
function readPending(): { p: Pending; mine: boolean } | null {
  try {
    const p = takePending(new URLSearchParams(window.location.search).get(PENDING), FACES);
    if (!p) return null;
    const mark = document.cookie.split("; ").find((c) => c.startsWith(`${MARK_COOKIE}=`))?.slice(MARK_COOKIE.length + 1) ?? "";
    const mine = Boolean(p.n) && mark === p.n;
    // Only this sign-in's own mark is used up: another tab's sign-in keeps its own (Codex 2026-12-28).
    if (mine) document.cookie = `${MARK_COOKIE}=; path=/; max-age=0; samesite=lax`;
    return { p, mine };
  } catch { return null; }
}
/** Saved on the account: the picks leave the link, so Back or a reload never applies them again. */
function clearPending() {
  try { if (new URLSearchParams(window.location.search).has(PENDING)) window.history.replaceState(null, "", "/start"); } catch {}
}
/** Hooks put on the screen at a time; more join as they scroll (the whole library is there). */
const HOOK_BATCH = 30;
/** Bottom bar: solid so nothing shows through it, with room for the iPhone home bar. */
const FOOTER = "sticky bottom-0 z-10 -mx-5 mt-auto border-t border-line bg-bg px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]";

/** A media query, false on the server and during hydration (so nothing mismatches), live after. */
function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (on) => { const m = window.matchMedia(query); m.addEventListener("change", on); return () => m.removeEventListener("change", on); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
/** Looping previews play unless the device asks for less motion (then their still picture shows). */
const useMotion = () => !useMedia("(prefers-reduced-motion: reduce)");

/** A Clarity tag and event per step, so recordings show where people stop. Never throws; queues until Clarity loads. */
function track(step: string) {
  try {
    const w = window as unknown as { clarity?: ((...a: unknown[]) => void) & { q?: unknown[][] } };
    if (!w.clarity) { const stub = Object.assign((...a: unknown[]) => { (stub.q ??= []).push(a); }, { q: undefined as unknown[][] | undefined }); w.clarity = stub; }
    w.clarity("set", "start_step", step);
    w.clarity("event", `start_${step}`);
  } catch {}
}

/** The photo as a JPEG of at most 1600 px: small and quick to upload from a phone, and one type for the server. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("photo"))), "image/jpeg", 0.9));
}

async function uploadPhoto(file: File): Promise<string> {
  const blob = await shrink(file);
  const post = (body: unknown) => fetch("/api/onboarding/photo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const start = await post({ step: "start", size: blob.size });
  const s = (await start.json().catch(() => ({}))) as { mediaId?: string; url?: string; error?: string };
  if (!start.ok || !s.mediaId || !s.url) throw new Error(s.error ?? "That photo didn't upload. Try again.");
  const put = await fetch(s.url, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: blob }).catch(() => null);
  if (!put?.ok) throw new Error("That photo didn't upload. Check your connection and try again.");
  const done = await post({ step: "finish", mediaId: s.mediaId });
  const d = (await done.json().catch(() => ({}))) as { mediaId?: string; error?: string };
  if (!done.ok || !d.mediaId) throw new Error(d.error ?? "That photo didn't upload. Try again.");
  return d.mediaId;
}

export function StartLoading() {
  return (
    <div className="landing-theme grid min-h-dvh place-items-center bg-bg" aria-busy>
      <Loader2 className="h-7 w-7 animate-spin text-accent" aria-label="Loading" />
    </div>
  );
}

/** Signed in (a Supabase sign-in cookie) or back from Stripe / sign-in (?resume, ?picks): the saved picks decide the
    screen, so the spinner shows until they load, never step 1 for a moment (founder 2026-12-13, 12-28). */
function startWaits() {
  return /[?&](resume|picks)(=|&|$)/.test(window.location.search) || document.cookie.split("; ").some((c) => isAuthCookie(c.split("=")[0]));
}

export function StartFlow({ resume = false }: { resume?: boolean }) {
  // ?resume=1 (back from Stripe): wait for the saved picks instead of showing the first screen for a moment.
  const [step, setStep] = useState<Step | null>(resume ? null : "app");
  // The page is static (step 1 in the HTML, speed 2026-12-29): decided here on the device, before the first paint.
  // The inline check in the page hid step 1 until now; this takes over and lifts it.
  // The first "app" render is never reported to Clarity when it is hidden here (Codex 2026-12-29).
  const hiddenApp = useRef(false);
  useLayoutEffect(() => {
    if (startWaits()) { hiddenApp.current = true; setStep((s) => (s === "app" ? null : s)); }
    document.documentElement.classList.remove("start-wait");
  }, []);
  const [link, setLink] = useState("");
  /** The hook's library id. */
  const [hook, setHook] = useState<string | null>(null);
  /** The whole hook library, as in the app (founder 2026-12-12), most viewed first; null while it loads. */
  const [lib, setLib] = useState<StartHook[] | null>(null);
  const [libErr, setLibErr] = useState(false);
  const [libKey, setLibKey] = useState(0);
  /** An AI face's id, or "you" for their own photo. */
  const [face, setFace] = useState<string | null>(null);
  // Their own photo: shown from this device at once, uploaded in the background; the uploaded copy is what is saved.
  const [own, setOwn] = useState<string | null>(null);
  const [ownId, setOwnId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [upErr, setUpErr] = useState("");
  /** Free trial still open: null until known ("error": could not tell; the trial screen offers Try again). */
  const [trial, setTrial] = useState<boolean | null | "error">(null);
  const [loadKey, setLoadKey] = useState(0);
  /** The save started by the Generate button (the setup screen shows it). */
  const [saving, setSaving] = useState<Promise<boolean> | null>(null);
  const motion = useMotion();
  const laptop = useMedia("(min-width: 1024px)");
  const [saveErr, setSaveErr] = useState("");
  /** Signed out: they pick first, and sign in at Generate hook (or Use your own photo). */
  const [anon, setAnon] = useState(false);
  /** Back from sign-in with picks waiting: Generate hook runs once by itself (the ref guards it; the state keeps the
      Ready screen from flashing before the ticks). */
  const autoGen = useRef(false);
  const [autoing, setAutoing] = useState(false);
  /** The saved picks' revision (their save time): the checkout must carry exactly these. */
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const typed = useRef(false);
  /** Another tab saved other picks: the next load shows them, whatever this page had. */
  const reload = useRef(false);
  const go = useCallback((s: Step) => { setStep(s); window.scrollTo({ top: 0 }); }, []);

  // The saved picks and the trial, after the page shows. Saved picks (they came back): straight to the last screen.
  useEffect(() => {
    let alive = true;
    // Picks in the link (back from sign-in) are never lost, even when the account check says signed out or fails
    // (founder 2026-12-28: with another tab open the popup closed and the flow fell back to step 1). Nothing runs by
    // itself here: they tap Generate again. True when picks were put back.
    const keepPicks = (): boolean => {
      const back = loadKey === 0 ? readPending() : null;
      if (!back) return false;
      typed.current = true;
      setLink(back.p.site);
      setHook(back.p.hook);
      setFace(back.p.face);
      setStep((s) => s ?? back.p.step);
      return true;
    };
    const load = async (tries = 0): Promise<void> => {
      // A stalled request times out and retries, so the loading screen never waits forever (Codex 2026-12-13).
      const r = await fetch("/api/onboarding", { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
      if (!alive) return;
      // Signed out: the flow works without an account until Generate hook. Never an automatic sign-in (no loop).
      if (r?.status === 401) { signedOutNow(); setAnon(true); keepPicks(); setStep((s) => s ?? "app"); return; }
      const j = r?.ok ? ((await r.json().catch(() => null)) as { picks: Saved | null; trial: boolean; pastDue: boolean } | null) : null;
      if (!alive) return;
      if (!j) {
        if (tries < 2) { setTimeout(() => void load(tries + 1), 1500); return; }
        // Never guess the offer: unknown stays unknown, and the trial screen asks to try again (Codex 2026-12-12).
        setTrial("error");
        keepPicks();
        setStep((s) => s ?? "app");
        return;
      }
      if (j.pastDue) { window.location.assign("/settings/billing"); return; }
      setTrial(j.trial);
      setAnon(false);
      // Back from sign-in: the picks made before it win over any saved earlier, and the flow goes on where it stopped.
      const back = loadKey === 0 ? readPending() : null;
      if (back) {
        const { p } = back;
        typed.current = true;
        setLink(p.site);
        setHook(p.hook);
        setFace(p.face);
        // Only the browser that started this sign-in goes on by itself; any other link waits for the Generate tap.
        if (p.step === "generate" && back.mine) { autoGen.current = true; setAutoing(true); }
        track("signed_in");
        setStep(p.step);
        return;
      }
      if (j.picks && ((!typed.current && loadKey === 0) || reload.current)) {
        reload.current = false;
        const p = j.picks;
        setSavedAt((p as Saved & { at?: string }).at ?? null);
        setLink(p.site);
        setHook(p.ref);
        if (p.face.kind === "photo") { setOwn(`/api/media/${p.face.mediaId}`); setOwnId(p.face.mediaId); setFace("you"); }
        else setFace(p.face.id);
        setStep((s) => (s === null || s === "app" ? "trial" : s));
      } else setStep((s) => s ?? "app");
    };
    void load();
    return () => { alive = false; };
  }, [loadKey]);
  useEffect(() => {
    if (step === "app" && hiddenApp.current) { hiddenApp.current = false; return; }
    if (step) track(step);
  }, [step]);
  // The hook library: the same cached list the app's library reads (the page preloads it with the HTML).
  useEffect(() => {
    let alive = true;
    loadHooks().then((hooks) => { if (alive) setLib(hooks); }).catch(() => { if (alive) setLibErr(true); });
    return () => { alive = false; };
  }, [libKey]);
  const retryLib = () => { setLibErr(false); setLibKey((k) => k + 1); };

  const pickPhoto = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 40 * 1024 * 1024) { setUpErr("That file didn't work. Try a JPG or PNG photo."); return; }
    setUpErr("");
    if (own?.startsWith("blob:")) URL.revokeObjectURL(own);
    setOwn(URL.createObjectURL(file));
    setOwnId(null);
    setFace("you");
    setUploading(true);
    try { setOwnId(await uploadPhoto(file)); }
    catch (e) { setUpErr(e instanceof Error && e.message !== "photo" ? e.message : "That file didn't work. Try a JPG or PNG photo."); setFace(null); setOwn(null); }
    finally { setUploading(false); }
  };
  const picked = (hook && lib?.find((r) => r.id === hook)) || null;
  const faceSrc = face === "you" ? own ?? "" : `/start/faces/${face}.webp`;
  const faceName = face === "you" ? "You" : cap(face ?? "");
  const i = step ? STEPS.indexOf(step) : 0;
  const back = step && i > 0 && step !== "analyze" && step !== "setup" ? () => go(step === "hook" ? "app" : step === "trial" ? "generate" : STEPS[i - 1]) : null;
  // A website shows as its domain; a typed name as typed; skipped: "your app".
  const site = safeSite(link) || "your app";
  const hookViews = picked ? fmtViews(picked.views ?? null) : "";
  // Saves the picks on the account (the setup screen). The trial screen only opens once they are saved.
  const save = useCallback(async (): Promise<boolean> => {
    const body = { ref: hook, site: link.trim(), face: face === "you" ? { kind: "photo", mediaId: ownId } : { kind: "character", id: face } };
    for (let k = 0; k < 2; k++) {
      const r = await fetch("/api/onboarding", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
      if (r?.ok) { const j = (await r.json().catch(() => ({}))) as { at?: string }; setSavedAt(j.at ?? null); clearPending(); return true; }
      // Signed out after all (the account check had failed, so the page did not know): the next Generate tap opens the
      // sign-in popup instead of failing again (Codex 2026-12-28).
      if (r?.status === 401) { signedOutNow(); setAnon(true); setSaveErr("Sign in to save your picks. Tap Generate hook again."); return false; }
      const j = r ? ((await r.json().catch(() => ({}))) as { error?: string }) : {};
      if (r && r.status < 500) { setSaveErr(j.error ?? "Couldn't save. Try again."); return false; }
    }
    setSaveErr("Couldn't save. Check your connection and try again.");
    return false;
  }, [hook, link, face, ownId]);
  // The sign-in popup (AuthModalHost on this page); sign-in comes back to /start with the picks in the link.
  const askSignIn = (p: Omit<Pending, "at" | "n">) => {
    track(`signin_${p.step}`);
    const n = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
    document.cookie = `${MARK_COOKIE}=${n}; path=/; max-age=3600; samesite=lax; secure`;
    // Only the link changes (no page request): the popup opens at once.
    window.history.replaceState(null, "", `/start?auth=signup&next=${encodeURIComponent(pendingNext({ ...p, site: safeSite(p.site), n }))}`);
  };
  // One save per tap of Generate hook, started by the tap itself (never by an effect that could run twice).
  // Signed out: the sign-in popup first; back here, the same Generate runs once by itself (autoGen).
  const generate = () => {
    // Their own photo needs an account (signed out after all, Codex 2026-12-28): sign in, then pick the face again.
    if (anon) { if (hook && face) askSignIn(face === "you" ? { step: "face", site: link.trim(), hook, face: null } : { step: "generate", site: link.trim(), hook, face }); return; }
    setSaveErr(""); setSaving(save()); go("setup");
  };
  useEffect(() => {
    if (!autoGen.current || step !== "generate" || anon || !hook || !face) return;
    autoGen.current = false;
    setSaveErr(""); setSaving(save()); go("setup"); setAutoing(false);
  }, [step, anon, hook, face, save, go]);

  if (!step || (autoing && step === "generate")) return <StartLoading />;

  return (
    <div className="landing-theme flex min-h-dvh justify-center bg-bg">
      <div className="flex w-full max-w-[440px] flex-col px-5 pb-8 lg:max-w-[1120px] lg:px-10">
        {/* Top: back, logo, progress */}
        <div className="sticky top-0 z-20 -mx-5 bg-bg/95 px-5 pt-4 pb-3 backdrop-blur lg:-mx-10 lg:bg-bg lg:px-10 lg:pt-6">
          <div className="flex h-9 items-center justify-between">
            <button type="button" onClick={back ?? undefined} aria-label="Back" className={`grid h-9 w-9 place-items-center ${back ? "hover:bg-line/60" : "invisible"}`}><ArrowLeft className="h-5 w-5" /></button>
            <MavyaMark />
            <span className="w-9" />
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${((i + 1) / STEPS.length) * 100}%` }} />
          </div>
        </div>

        <div className="flex flex-1 flex-col lg:flex-row lg:gap-16">
        <div className="flex min-w-0 flex-1 flex-col">
        {step === "app" && (
          <Screen narrow title="What's your app?" sub="We'll write a viral hook and demo script for your app.">
            <div>
              <label className="flex h-14 items-center gap-3 rounded-xl border-2 border-line-strong bg-panel px-4 focus-within:border-accent">
                <Link2 className="h-5 w-5 shrink-0 text-muted" />
                <input value={link} onChange={(e) => { typed.current = true; setLink(e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && link.trim()) { e.preventDefault(); go("analyze"); } }} enterKeyHint="go" data-clarity-mask="true" autoComplete="url" inputMode="url" aria-label="Your website or app name" placeholder="Paste your website or type its name" className="w-full bg-transparent text-[17px] outline-none" style={{ outline: "none", boxShadow: "none", border: 0 }} />
              </label>
              <p className="mt-2 text-[13.5px] text-muted">Optional. You can add it later.</p>
            </div>
            <Next inline onClick={() => go("analyze")} disabled={!link.trim()} skip={() => { typed.current = true; setLink(""); go("hook"); }}>Continue</Next>
          </Screen>
        )}

        {step === "analyze" && <Analyze site={site} isLink={/\.[a-z]{2,}/i.test(link)} onDone={() => go("hook")} />}

        {step === "hook" && (
          <Screen title="Pick a viral hook" sub={`These already went viral. Pick one and we'll remake it for ${site}.`}>
            {lib ? <HookGrid hooks={lib} hook={hook} motion={motion} onPick={setHook} /> : libErr ? (
              <button type="button" onClick={retryLib} className="h-12 self-start bg-accent px-5 text-[16px] font-semibold text-white">Couldn&apos;t load the hooks. Try again</button>
            ) : (
              <div aria-busy="true" aria-label="Loading hooks" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 lg:gap-3">
                {Array.from({ length: 12 }, (_, k) => <div key={k} className="aspect-[9/16] animate-pulse rounded-xl bg-raised" />)}
              </div>
            )}
            <Next onClick={() => go("face")} disabled={!hook} hint="Pick a hook first">Use this hook</Next>
          </Screen>
        )}

        {step === "face" && (
          <Screen title="Pick your AI face" sub="No filming. Pick who does your hook.">
            {upErr && <p role="alert" className="-mb-2 text-[14px] font-semibold text-red-700">{upErr}</p>}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-7 lg:gap-3">
              {anon ? (
                <button type="button" onClick={() => hook && askSignIn({ step: "face", site: link.trim(), hook, face: null })} className="relative flex aspect-[3/4] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border-2 border-dashed border-accent bg-accent-tint text-center">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-accent text-white"><Camera className="h-5 w-5" /></span>
                  <span className="px-2 text-[13.5px] leading-tight font-semibold text-accent">Use your own photo</span>
                </button>
              ) : <label className={`relative flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden focus-within:ring-[3px] focus-within:ring-accent rounded-xl border-2 border-dashed border-accent bg-accent-tint text-center ring-offset-2 ring-offset-bg ${face === "you" ? "ring-[3px] ring-accent" : ""}`}>
                <input type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
                {own ? <img src={own} alt="You" className="absolute inset-0 h-full w-full object-cover" /> : (
                  <>
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-accent text-white"><Camera className="h-5 w-5" /></span>
                    <span className="px-2 text-[13.5px] leading-tight font-semibold text-accent">Use your own photo</span>
                  </>
                )}
                {own && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pt-6 pb-1.5 text-left text-[13px] font-semibold text-white">You</span>}
                {uploading && <span className="absolute inset-0 grid place-items-center bg-black/40"><Loader2 className="h-6 w-6 animate-spin text-white" aria-label="Uploading your photo" /></span>}
                {face === "you" && <span className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-accent text-white"><Check className="h-4 w-4" /></span>}
              </label>}
              {FACES.map((f, k) => (
                <button key={f} type="button" aria-pressed={face === f} onClick={() => setFace(f)} className={`relative overflow-hidden rounded-xl ring-offset-2 ring-offset-bg ${face === f ? "ring-[3px] ring-accent" : ""}`}>
                  <img src={`/start/faces/${f}.webp`} alt="" width={300} height={400} loading={k < 8 ? "eager" : "lazy"} decoding="async" className="aspect-[3/4] w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pt-6 pb-1.5 text-left text-[13px] font-semibold text-white">{cap(f)}</span>
                  {face === f && <span className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-accent text-white"><Check className="h-4 w-4" /></span>}
                </button>
              ))}
            </div>
            <Next onClick={() => go("generate")} disabled={!face || uploading || (face === "you" && !ownId)} hint={uploading ? "Uploading your photo..." : "Pick a face first"}>Continue</Next>
          </Screen>
        )}

        {/* Back with saved picks: the library (for the picked hook's video) may still be loading. */}
        {(step === "generate" || step === "trial") && !picked && (
          <div className="grid flex-1 place-items-center py-20">
            {lib ? (
              // The saved hook left the library since: pick another (the server refuses it too).
              <button type="button" onClick={() => { setHook(null); go("hook"); }} className="h-12 bg-accent px-5 text-[16px] font-semibold text-white">That hook is gone. Pick another one</button>
            ) : libErr ? <button type="button" onClick={retryLib} className="h-12 bg-accent px-5 text-[16px] font-semibold text-white">Couldn&apos;t load your hook. Try again</button> : <Loader2 className="h-7 w-7 animate-spin text-accent" aria-label="Loading" />}
          </div>
        )}
        {step === "generate" && picked && face && (
          <Screen lgHideHead title="Ready to make your hook" sub={face === "you" ? `We remake this hook with your face, for ${site}.` : `${faceName} remakes this hook for ${site}.`}>
            <div className="flex flex-1 flex-col gap-5 lg:flex-row lg:items-center lg:justify-center lg:gap-16">
              {/* The hook, playing inside the realistic phone, with the AI face on it (phone and laptop). */}
              <Phone className="mx-auto w-[min(64vw,calc(52dvh*9/19.5))] lg:mx-0 lg:w-[clamp(260px,22vw,320px)]">
                {/* Clipped and overscaled 1% so no light seam shows at the video's edges (sub-pixel rounding). */}
                <div className="relative aspect-[9/16] w-full overflow-hidden bg-black">
                  <video src={motion ? videoOf(picked) : undefined} poster={coverOf(picked)} muted loop playsInline autoPlay={motion} className="absolute inset-0 h-full w-full scale-[1.01] object-cover" />
                  <span className="absolute top-[3cqw] left-[3cqw] bg-black/65 px-[2cqw] py-[0.6cqw] text-[4cqw] font-bold whitespace-nowrap text-white lg:hidden">Went viral, {hookViews} views</span>
                  <div className="absolute inset-x-0 -bottom-px flex items-center gap-[3cqw] bg-gradient-to-t from-black/85 via-black/45 to-transparent px-[4cqw] pt-[14cqw] pb-[4cqw]">
                    <img src={faceSrc} alt="" className="keep-round h-[13cqw] w-[13cqw] shrink-0 rounded-full border-2 border-white object-cover" />
                    <p className="min-w-0 truncate text-[5cqw] font-semibold text-white">{face === "you" ? "Starring you" : `Starring ${faceName}`}</p>
                  </div>
                </div>
              </Phone>
              {/* Laptop: title, then the recipe (viral hook + AI face + your app), then the button, all in one column. */}
              <div className="hidden max-w-[460px] flex-1 lg:block">
                <h1 className="text-[44px] leading-[1.05] font-semibold tracking-[-0.03em]">Ready to make your hook</h1>
                <p className="mt-3 text-[18px] leading-[1.5] text-muted">{face === "you" ? `We remake this hook with your face, for ${site}.` : `${faceName} remakes this hook for ${site}.`}</p>
                {/* The 3 picks, all ticked green: a light card, no way back, only forward. */}
                <div className="mt-8 border border-line bg-panel p-5 shadow-[0_10px_30px_-18px_rgba(15,23,42,0.35)]">
                  <span className="inline-flex items-center gap-1.5 bg-done/10 px-2.5 py-1 text-[12.5px] font-bold text-done"><span className="h-2 w-2 animate-pulse bg-done" />All set</span>
                  <div className="mt-4 flex flex-col divide-y divide-line [&>*]:py-3 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
                    <Pick title="Viral hook" sub={`Went viral, ${hookViews} views`}><img src={coverOf(picked)} alt="" className="h-14 w-10 object-cover" /></Pick>
                    <Pick title={face === "you" ? "Your face" : "Your AI face"} sub={faceName}><img src={faceSrc} alt="" className="keep-round h-12 w-12 rounded-full object-cover" /></Pick>
                    <Pick title="Made for" sub={site}><span className="grid h-12 w-12 place-items-center bg-accent-tint text-[20px] font-bold text-accent">{site === "your app" ? <Link2 className="h-5 w-5" /> : site.charAt(0).toUpperCase()}</span></Pick>
                  </div>
                </div>
                {saveErr && <p role="alert" className="mt-5 text-[14px] font-semibold text-red-700">{saveErr}</p>}
                <button type="button" onClick={generate} className="mt-7 flex h-14 w-full items-center justify-center gap-2 bg-accent text-[17px] font-semibold text-white shadow-[0_8px_24px_-8px_var(--accent)] hover:bg-accent-hover"><Sparkles className="h-5 w-5" /> Generate hook</button>
              </div>
            </div>
            <Next phoneOnly onClick={generate} above={
              /* Phone: the 3 picks as one slim line of green ticks (laptop shows the full card). */
              <>
              {saveErr && <p role="alert" className="mb-2 text-center text-[14px] font-semibold text-red-700">{saveErr}</p>}
              <p className="mb-2.5 flex items-center justify-center gap-4 text-[14px] font-semibold">
                {["Hook", face === "you" ? "Your face" : "AI face", "App"].map((t) => (
                  <span key={t} className="flex items-center gap-1.5"><span className="keep-round grid h-5 w-5 place-items-center rounded-full bg-done text-white"><Check className="h-3 w-3" strokeWidth={3} /></span>{t}</span>
                ))}
              </p>
              </>
            }><Sparkles className="h-5 w-5" /> Generate hook</Next>
          </Screen>
        )}

        {step === "setup" && saving && <Setup own={face === "you"} saving={saving} onDone={(ok) => go(ok ? "trial" : "generate")} />}

        {step === "trial" && picked && lib && face && <Trial hook={picked} lib={lib} faceSrc={faceSrc} faceName={faceName} site={site} trial={trial} savedAt={savedAt} motion={motion} onTrial={setTrial} retry={() => { setTrial(null); setLoadKey((k) => k + 1); }} onPicksChanged={() => { reload.current = true; setStep(null); setLoadKey((k) => k + 1); }} />}
        </div>
        {/* Laptop only: the form steps get a wall of viral hooks beside them, so the page never looks like a phone. */}
        {laptop && (step === "app" || step === "analyze" || step === "setup") && <ReelPanel motion={motion} />}
        </div>
      </div>
    </div>
  );
}

/** The whole library, most viewed first, put on screen 30 at a time as they scroll. Only the picked hook plays. */
function HookGrid({ hooks, hook, motion, onPick }: { hooks: StartHook[]; hook: string | null; motion: boolean; onPick: (id: string) => void }) {
  const [shown, setShown] = useState(HOOK_BATCH);
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = more.current;
    if (!el || shown >= hooks.length) return;
    // Starts loading the next batch a screen before they reach the end.
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setShown((n) => Math.min(n + HOOK_BATCH, hooks.length)); }, { rootMargin: "100% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, hooks.length]);
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 lg:gap-3">
        {hooks.slice(0, shown).map((r, k) => {
          const views = fmtViews(r.views ?? null);
          return (
            <button key={r.id} type="button" aria-label={views ? `Hook with ${views} views` : "Hook"} aria-pressed={hook === r.id} onClick={() => onPick(r.id)} className={`relative aspect-[9/16] overflow-hidden rounded-xl bg-raised ring-offset-2 ring-offset-bg ${hook === r.id ? "ring-[3px] ring-accent" : ""}`}>
              <img src={coverOf(r)} alt="" width={216} height={384} loading={k < 12 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              {hook === r.id && motion && <video src={videoOf(r)} poster={coverOf(r)} muted loop playsInline autoPlay preload="metadata" className="absolute inset-0 h-full w-full scale-[1.01] object-cover" />}
              {views && <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[11.5px] font-bold text-white">{views} views</span>}
              {hook === r.id && <span className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-accent text-white"><Check className="h-4 w-4" /></span>}
            </button>
          );
        })}
      </div>
      {shown < hooks.length && <div ref={more} aria-hidden className="h-px" />}
    </>
  );
}

function Screen({ title, sub, narrow, lgHideHead, children }: { title: string; sub: string; narrow?: boolean; lgHideHead?: boolean; children: React.ReactNode }) {
  return (
    <section className={`flex flex-1 flex-col pt-6 lg:pt-10 ${narrow ? "lg:w-full lg:max-w-[480px] lg:flex-none lg:pt-[16vh]" : ""}`}>
      <h1 className={`text-[28px] leading-[1.15] font-semibold tracking-[-0.02em] break-words lg:text-[38px] ${lgHideHead ? "lg:hidden" : ""}`}>{title}</h1>
      <p className={`mt-2 text-[16px] leading-[1.5] text-muted lg:text-[18px] ${lgHideHead ? "lg:hidden" : ""}`}>{sub}</p>
      <div className="mt-6 flex flex-1 flex-col gap-5 lg:mt-8">{children}</div>
    </section>
  );
}

function Next({ onClick, disabled, hint, skip, phoneOnly, inline, above, children }: { onClick: () => void; disabled?: boolean; hint?: string; skip?: () => void; phoneOnly?: boolean; inline?: boolean; above?: React.ReactNode; children: React.ReactNode }) {
  const off = disabled && hint;
  return (
    <div className={`${FOOTER} ${phoneOnly ? "lg:hidden" : ""} ${inline ? "lg:static lg:mx-0 lg:mt-2 lg:border-0 lg:bg-transparent lg:px-0 lg:pt-0" : "lg:-mx-10 lg:px-10 lg:pt-4"}`}>
      <div className={inline ? "" : "lg:mx-auto lg:max-w-[400px]"}>
        {above}
      <button type="button" onClick={onClick} disabled={disabled} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[17px] font-semibold text-white transition-colors hover:bg-accent-hover disabled:bg-line disabled:text-muted">
        {off ? hint : children}
        {!off && typeof children === "string" && <ArrowRight className="h-5 w-5" />}
      </button>
      {skip && <button type="button" onClick={skip} className="mt-2 h-11 w-full text-[16px] font-semibold text-muted hover:text-text">Skip for now</button>}
      </div>
    </div>
  );
}

/** A checklist that ticks off one line at a time, then calls onDone. */
function Ticks({ items, onDone, ms = 1300 }: { items: string[]; onDone: () => void; ms?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= items.length) { const t = setTimeout(onDone, 700); return () => clearTimeout(t); }
    const t = setTimeout(() => setN(n + 1), ms);
    return () => clearTimeout(t);
  }, [n, items.length, ms, onDone]);
  return (
    <ul className="flex flex-col gap-4">
      {items.map((t, k) => (
        <li key={t} className={`flex items-center gap-3 text-[16px] transition-opacity ${k <= n ? "opacity-100" : "opacity-35"}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${k < n ? "bg-accent text-white" : "border-2 border-line-strong"}`}>
            {k < n ? <Check className="h-4 w-4" /> : k === n ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : null}
          </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Honest: nothing reads the site here (no AI before the trial); the website is read once the trial starts. */
function Analyze({ site, isLink, onDone }: { site: string; isLink: boolean; onDone: () => void }) {
  return (
    <Screen narrow title={`Getting ready for ${site}`} sub="Lining up hooks that went viral.">
      <Ticks items={[isLink ? "Got your website" : "Got your app name", "Lining up hooks that went viral"]} onDone={onDone} ms={900} />
    </Screen>
  );
}

/** Honest: the picks really are saved here (on the account). Nothing is made until the free trial starts. */
function Setup({ own, saving, onDone }: { own: boolean; saving: Promise<boolean>; onDone: (ok: boolean) => void }) {
  // The ticks and the save run side by side; the trial screen opens when both are done (a failed save goes back).
  const done = useCallback(() => { void saving.then(onDone); }, [saving, onDone]);
  return (
    <Screen narrow title="Setting up your hook" sub="Almost there.">
      <Ticks items={["Saving your app", "Saving your hook", own ? "Saving your photo" : "Saving your AI face"]} onDone={done} ms={700} />
    </Screen>
  );
}

export function Trial({ hook, lib, faceSrc, faceName, site, trial, savedAt, motion, onTrial, retry, onPicksChanged }: { hook: StartHook; lib: readonly StartHook[]; faceSrc: string; faceName: string; site: string; trial: boolean | null | "error"; savedAt: string | null; motion: boolean; onTrial: (t: boolean) => void; retry: () => void; onPicksChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Starter, monthly: the free trial when the account can still start one (the server decides; Stripe shows the terms).
  const start = async () => {
    setBusy(true);
    setError("");
    track("checkout");
    // The offer on screen goes along; if the server sees another one, the screen switches to it and they look again.
    const r = await startCheckout(STARTER.id, "monthly", { from: "start", trial: trial === true, picks: savedAt ?? "" });
    if (r.busy) { setBusy(false); return; }
    // Another tab saved other picks: load them and show this screen again with them.
    if (r.picksChanged) { onPicksChanged(); return; }
    if (r.error) { if (typeof r.trial === "boolean") onTrial(r.trial); setError(r.error); setBusy(false); }
  };
  // Back from Stripe with the browser's back button: the page may come back as it was, busy. Free the button again.
  useEffect(() => {
    const show = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", show);
    return () => window.removeEventListener("pageshow", show);
  }, []);
  // The app's font, in the background once this screen has settled, so the app opens in it (src/lib/warm-app-font.ts).
  useEffect(() => {
    const t = window.setTimeout(() => warmAppFont(), 1500);
    return () => window.clearTimeout(t);
  }, []);
  // The offer shows only once it is known: no "$0 today" before the server says the trial is open.
  const free = trial === true;
  const known = trial === true || trial === false;
  // Stripe charges when the trial ends: today + TRIAL.days.
  const [payDay] = useState(() => new Date(Date.now() + TRIAL.days * 864e5).toLocaleDateString("en-US", { month: "short", day: "numeric" }));
  // The day the reminder email goes (src/lib/server/trial-reminder.ts: in the last 24 hours of the trial).
  // The calendar day before the plan day (not 2 x 24 hours: a daylight saving change would skip a date, Codex 2026-12-28).
  const [mailDay] = useState(() => {
    const end = new Date(Date.now() + TRIAL.days * 864e5);
    return new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  });
  // Founder 2026-12-29 (Cal AI pattern): one calm screen; 2026-12-31: the outcome with proof on it. Their saved hook in
  // the middle of a fan of viral library reels, "This reel got 11M views", "Make reels for <app> in the same viral
  // format", then how the trial works.
  const others = useMemo(() => fanReels(lib, hook.id), [lib, hook.id]);
  const views = hook.views ? fmtViews(hook.views) : "";
  const app = appName(site);
  const [big, setBig] = useState(false);
  const close = useCallback(() => setBig(false), []);
  // Only the copy for this screen size plays (one video, not a hidden second one: Codex 2026-12-29).
  const laptop = useMedia("(min-width: 1024px)");
  const fan = (play: boolean) => <CardFan hook={hook} others={others} views={views} faceSrc={faceSrc} faceName={faceName} play={motion && play && !big} onPlay={() => setBig(true)} />;
  return (
    <section className="flex flex-1 flex-col lg:flex-row lg:items-center lg:justify-center lg:gap-16 lg:pt-10">
      {/* Laptop: the same band, big, beside the plan. */}
      <div className="relative hidden h-[620px] w-[560px] shrink-0 flex-col justify-center overflow-hidden bg-ink px-10 text-white lg:flex">
        <img src={coverOf(hook)} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-2xl" />
        <div className="relative mx-auto mb-[100px] w-[390px] origin-top scale-[1.38]">{fan(laptop)}</div>
        <CardProof views={views} app={app} big />
      </div>

      <div className="flex min-w-0 flex-1 flex-col lg:max-w-[440px] lg:flex-none">
        {/* Phone: the dark band across the screen, the fan 15% smaller so the whole timeline shows above the button. */}
        <div className="relative -mx-5 overflow-hidden bg-ink px-5 pt-5 pb-5 text-white lg:hidden">
          <img src={coverOf(hook)} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-2xl" />
          <div className="relative -mb-[38px] origin-top scale-[0.85]">{fan(!laptop)}</div>
          <CardProof views={views} app={app} />
        </div>

        {/* Only once the server says which offer it is: never promise a free trial before that (Codex 2026-12-29). */}
        {known && <h1 className="mt-6 text-[19px] leading-[1.15] font-semibold tracking-[-0.01em] lg:mt-0 lg:text-[46px] lg:leading-[1.08] lg:tracking-[-0.02em]">{free ? "How your free trial works" : "How your plan works"}</h1>}
        {known && <ol className="mt-4 flex flex-col lg:mt-7">
          {(free ? [
            [LockOpen, "Today", `Free. Make your ${TRIAL.hooks} reels now.`, true],
            // Founder 2026-12-28: a reminder before the plan starts (proven paywall pattern), in place of "Anytime".
            [Bell, mailDay, "We email you before your plan starts.", false],
            [CalendarClock, payDay, `$${STARTER.price}/mo starts. Cancel before and pay nothing.`, false],
          ] as const : [
            [LockOpen, "Today", `$${STARTER.price}/mo. Make ${STARTER.hooks} hooks a month.`, true],
            [MousePointerClick, "Anytime", "Cancel in 1 click in Billing.", false],
          ] as const).map(([Icon, d, t, on], k, all) => (
            <li key={d} className="flex gap-3.5">
              <span className="flex flex-col items-center">
                <span className={`keep-round grid h-9 w-9 shrink-0 place-items-center rounded-full ${on ? "bg-accent text-white" : "bg-line text-muted"}`}><Icon className="h-4 w-4" /></span>
                {k < all.length - 1 && <span className={`keep-round my-1 w-[3px] flex-1 rounded-full ${on ? "bg-gradient-to-b from-accent to-line" : "bg-line"}`} />}
              </span>
              <span className="pt-1 pb-4 text-[15.5px] leading-snug lg:pb-5 lg:text-[16px]"><b>{d}</b><br /><span className="text-muted">{t}</span></span>
            </li>
          ))}
        </ol>}

        {/* Phone: the button stays pinned at the bottom (same footer as every step); laptop: right under the timeline. */}
        <div className={`${FOOTER} mt-6 lg:static lg:mx-0 lg:mt-2 lg:border-0 lg:bg-transparent lg:px-0 lg:pb-0`}>
          {error && <p role="alert" className="mb-2 text-center text-[14px] font-semibold text-red-700 lg:text-left">{error}</p>}
          {known && free && <p className="mb-2.5 flex items-center justify-center gap-1.5 text-[14.5px] font-semibold text-done lg:justify-start"><ShieldCheck className="h-[18px] w-[18px]" />No payment due today</p>}
          {trial === "error" ? (
            <button type="button" onClick={retry} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[17px] font-semibold text-white hover:bg-accent-hover">Couldn&apos;t load. Try again</button>
          ) : <button type="button" disabled={busy || trial === null} onClick={() => void start()} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[17px] font-semibold text-white shadow-[0_8px_24px_-8px_var(--accent)] hover:bg-accent-hover disabled:opacity-70">
            {busy || trial === null ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Opening checkout" /> : <>{free ? "Start for $0 today" : `Start for $${STARTER.price}/mo`}<ArrowRight className="h-5 w-5" /></>}
          </button>}
          {known && <p className="mt-2 text-center text-[13px] text-muted lg:text-left">{free ? `${TRIAL.days} days free, then $${STARTER.price}/mo from ${payDay}.` : "Cancel anytime in Billing."}</p>}
        </div>
      </div>
      {big && <BigReel src={videoOf(hook)} poster={coverOf(hook)} onClose={close} />}
    </section>
  );
}

/** Their hook in the middle (playing, with their face), two viral reels fanned behind it on each side. 390 px wide; the
    phone and laptop bands scale it. */
function CardFan({ hook, others, views, faceSrc, faceName, play, onPlay }: { hook: StartHook; others: StartHook[]; views: string; faceSrc: string; faceName: string; play: boolean; onPlay: () => void }) {
  // Taking src away does not stop a video that is already playing (Codex 2026-12-31): pause it by hand.
  const vid = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = vid.current; if (!v) return; if (play) void v.play().catch(() => {}); else v.pause(); }, [play]);
  const at = [
    { x: -116, rot: -10, s: 0.72, back: true },
    { x: -64, rot: -5, s: 0.86, back: false },
    { x: 64, rot: 5, s: 0.86, back: false },
    { x: 116, rot: 10, s: 0.72, back: true },
  ];
  return (
    <div className="relative h-[250px] w-full">
      {others.slice(0, 4).map((r, k) => (
        <div key={r.id} aria-hidden className="absolute top-4 left-1/2 aspect-[9/16] w-[112px] overflow-hidden bg-black shadow-[0_14px_30px_-12px_rgba(0,0,0,0.8)]" style={{ transform: `translateX(calc(-50% + ${at[k].x}px)) rotate(${at[k].rot}deg) scale(${at[k].s})`, zIndex: at[k].back ? 1 : 2, opacity: at[k].back ? 0.5 : 0.78 }}>
          <img src={coverOf(r)} alt="" className="h-full w-full object-cover" />
          {r.views ? <span className="absolute bottom-1.5 left-1.5 bg-black/70 px-1.5 py-0.5 text-[11px] font-bold text-white">{fmtViews(r.views)}</span> : null}
        </div>
      ))}
      <button type="button" onClick={onPlay} aria-label="Play your hook" className="absolute top-0 left-1/2 z-10 aspect-[9/16] w-[134px] -translate-x-1/2 overflow-hidden bg-black ring-2 ring-white shadow-[0_24px_44px_-16px_rgba(0,0,0,0.9)]">
        <video ref={vid} src={play ? videoOf(hook) : undefined} poster={coverOf(hook)} muted loop playsInline autoPlay={play} className="h-full w-full scale-[1.01] object-cover" />
        {views && <span className="absolute top-1.5 left-1.5 flex items-center gap-1 bg-white px-1.5 py-0.5 text-[11.5px] font-bold text-ink"><Flame className="h-3 w-3 text-[#f97316]" />{views}</span>}
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/85 to-transparent px-2 pt-6 pb-2 text-left">
          {faceSrc && <img src={faceSrc} alt="" className="keep-round h-7 w-7 shrink-0 rounded-full border-2 border-white object-cover" />}
          <span className="truncate text-[12px] font-semibold text-white">{faceName}</span>
        </span>
      </button>
    </div>
  );
}

/** Saved + proof + their app. The check hangs left of the headline and a same-size space balances it on the right, so
    the words sit on the same center as the lines under them (founder 2026-12-31). */
function CardProof({ views, app, big = false }: { views: string; app: string; big?: boolean }) {
  return (
    <div className="relative mt-4 text-center">
      <p className={`flex items-center justify-center gap-2 leading-tight font-semibold tracking-[-0.02em] !text-white ${big ? "text-[30px]" : "text-[22px]"}`}>
        <span className={`keep-round grid shrink-0 place-items-center rounded-full bg-done-bright text-ink ${big ? "h-[30px] w-[30px]" : "h-6 w-6"}`}><Check className="h-3.5 w-3.5" strokeWidth={3.5} /></span>
        Your hook is saved
        <span aria-hidden className={`shrink-0 ${big ? "w-[30px]" : "w-6"}`} />
      </p>
      {views && <p className={`mt-3 leading-snug font-semibold text-white ${big ? "text-[19px]" : "text-[16px]"}`}>This reel got {views} views.</p>}
      <p className={`mt-1 leading-snug text-white/75 [overflow-wrap:anywhere] [text-wrap:balance] ${big ? "text-[18px]" : "text-[15px]"}`}>Make reels for {app} in the same viral format.</p>
    </div>
  );
}

/** Their hook full screen, with sound and controls. Esc, a tap outside, or Close shuts it. */
function BigReel({ src, poster, onClose }: { src: string; poster?: string; onClose: () => void }) {
  // The browser's own modal (Codex 2026-12-31): it keeps keyboard focus inside, video controls included, closes on Esc
  // and gives focus back to the hook that opened it.
  const box = useRef<HTMLDialogElement>(null);
  // What opened it, read on the first render (before the dialog takes focus, also when dev runs effects twice).
  const [before] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    const d = box.current;
    if (d && !d.open) d.showModal();
    // No close() here: it would fire onClose (React runs effects twice in dev). Unmounting removes the dialog anyway.
    return () => { before?.focus(); };
  }, [before]);
  return (
    <dialog ref={box} aria-label="Your hook" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} className="fixed inset-0 m-0 grid h-dvh max-h-none w-screen max-w-none place-items-center bg-black/90 p-0 backdrop:bg-transparent">
      <video src={src} poster={poster} autoPlay loop playsInline controls className="max-h-[86dvh] max-w-[92vw]" />
      <button type="button" autoFocus onClick={onClose} className="absolute top-4 right-4 bg-white/15 px-3 py-2 text-[14px] font-semibold text-white hover:bg-white/25">Close</button>
    </dialog>
  );
}

/** Laptop only: one finished reel (hook, then app demo) playing in a phone, floating on the page (no dark box). Shows the outcome
    without repeating the hook step, and stays quiet next to the form. */
function ReelPanel({ motion }: { motion: boolean }) {
  return (
    <aside aria-hidden className="relative mt-8 hidden h-[calc(100dvh-140px)] w-[44%] shrink-0 place-items-center lg:sticky lg:top-28 lg:grid">
      <div className="absolute inset-0 bg-[radial-gradient(45%_45%_at_50%_50%,rgba(28,116,180,0.16),transparent)]" />
      {/* A handwritten note with an arrow down to the phone, so the corner never looks empty. */}
      <div className="pointer-events-none absolute top-[20%] right-[-8%] z-10 xl:right-[-12%] flex w-[170px] flex-col items-start">
        {/* Founder 2026-12-28: a real 11M view reel from the library (the claim is "you can make one like this", not
            "we made this"), note in the same grey as the landing page's "see the result". */}
        <span className={`${hand.className} -rotate-6 text-[30px] leading-[0.95] text-soft`}>Make viral reels like this<br />11M+ views</span>
        <svg viewBox="0 0 150 110" className="mt-2 -ml-[44px] h-[90px] w-[125px] text-soft" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M100 6 C 114 46, 84 82, 8 92" />
          <path d="M8 92 L 25 79 M8 92 L 27 100" />
        </svg>
      </div>
      {/* A realistic phone: metal frame, side buttons, Dynamic Island, status bar, home bar, glass glare.
          The reel is 9:16 and the screen 9:19.5, so the whole reel shows between the status bar and the home bar. */}
      <Phone className="w-[clamp(240px,21vw,310px)] -translate-x-[30%]">
        <div className="aspect-[9/16] w-full overflow-hidden bg-black">
          <video src={motion ? "/landing/viral-11m-full.mp4" : undefined} poster="/landing/viral-11m.webp" muted loop playsInline autoPlay={motion} preload="metadata" className="h-full w-full scale-[1.01] object-cover" />
        </div>
      </Phone>
    </aside>
  );
}

function Pick({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <span className="grid w-12 shrink-0 place-items-center">{children}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-muted">{title}</span>
        <span className="block truncate text-[16px] font-semibold">{sub}</span>
      </span>
      <span className="keep-round grid h-7 w-7 shrink-0 place-items-center rounded-full bg-done text-white"><Check className="h-4 w-4" strokeWidth={3} /></span>
    </div>
  );
}

/** A realistic phone: metal frame, side buttons, Dynamic Island, status bar, home bar, glass glare. Every part is
    sized in container width units (cqw), so it keeps the same iPhone proportions at any size, phone or laptop.
    The screen is 9:19.5, so a 9:16 reel shows whole between the status bar and the home bar. */
function Phone({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`shrink-0 [container-type:inline-size] ${className}`}>
      <div className="keep-round relative aspect-[9/19.5] w-full rounded-[17.5cqw] bg-[linear-gradient(145deg,#4a4f57,#1b1e23_45%,#2e3239)] p-[3.5cqw] shadow-[0_40px_80px_-30px_rgba(15,23,42,0.55),inset_0_0_0_1.5px_rgba(255,255,255,0.14)]">
        <span className="keep-round absolute top-[22%] -left-[1cqw] h-[7%] w-[1cqw] rounded-l bg-[#2b2f35]" />
        <span className="keep-round absolute top-[31%] -left-[1cqw] h-[7%] w-[1cqw] rounded-l bg-[#2b2f35]" />
        <span className="keep-round absolute top-[27%] -right-[1cqw] h-[11%] w-[1cqw] rounded-r bg-[#2b2f35]" />
        <div className="keep-round relative flex h-full flex-col overflow-hidden rounded-[14.2cqw] bg-black">
          <div className="flex h-[14.8cqw] shrink-0 items-end justify-between px-[9cqw] pb-[0.6cqw] text-[4.2cqw] font-semibold text-white">
            <span>9:41</span>
            <span className="flex items-center gap-[1.2cqw]"><Signal className="h-[4.4cqw] w-[4.4cqw]" /><Wifi className="h-[4.4cqw] w-[4.4cqw]" /><BatteryFull className="h-[5.2cqw] w-[5.2cqw]" /></span>
          </div>
          <span className="keep-round absolute top-[3.2cqw] left-1/2 h-[8.4cqw] w-[31%] -translate-x-1/2 rounded-full bg-black ring-1 ring-white/5" />
          <div className="flex flex-1 items-center">{children}</div>
          <span className="keep-round absolute bottom-[2.6cqw] left-1/2 h-[1.3cqw] w-[36%] -translate-x-1/2 rounded-full bg-white/80" />
          <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.10),transparent_35%)]" />
        </div>
      </div>
    </div>
  );
}
