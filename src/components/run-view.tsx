"use client";
import { flushSync } from "react-dom";
import { RouteSkeleton } from "@/components/route-skeleton";
import { MediaVideo } from "@/components/media-video";
import { ThumbImg } from "@/components/thumb-img";

import { Suspense, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "@/components/pending-link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronDown, Film, FolderOpen, Loader2, PenLine, RefreshCw, Replace, SlidersHorizontal, Sparkles, ThumbsDown, ThumbsUp, Trash2, Upload, X , Smartphone } from "lucide-react";


import { analyzeVideo } from "@/lib/analyze";
import { CHARACTERS, characterById } from "@/lib/characters";
import { hookCode, hookVideoUrl } from "@/lib/library-hooks";
import { PhoneFaceStep } from "@/components/phone-face-step";
import { DEFAULT_TEXT_STYLE, NEW_TEXT_FONT, NEW_TEXT_SIZE } from "@/lib/studio-data";
import { type Adjust, speedOf } from "@/lib/adjust";
import { reconcileGeneration } from "@/lib/generation-edit";
import { shiftSounds, soundPieces } from "@/lib/sound";
import { deleteSelection, insertClipsChange, partsChange } from "@/lib/edit-ops";

import { type Seg, clipGroup, clipSrc, cutOutTexts, exampleShots, containTexts, demoClips, hookIn, hookSegment, moveClipPiece, removeDemoClip, roomForHook, videoLength, remapLayers, remapTexts, retimeTexts, needsProductKind, runSteps, shotList, snapTexts, timeline } from "@/lib/edit";
import { moveClipBefore } from "@/lib/phone-editor";

import { loadFiles } from "@/lib/files-client";
import { AVATAR_TONES, STALE_RUN_EVENT, abandonCopy, adoptGeneratedVersion, hookTextItem, generationFollows, refusedByGeneration, setEditVersion, takeRefusedSections, unsavedSections, TEXT_Y, clipFromAsset, clipFromFile, saveStateOf, saveErrorOf, subscribeSaves, flushRunSaves, waitRunSaves, patchRun, remixHook, round1, runTexts, uid, uploadFile } from "@/lib/client";
import { STALE_MESSAGE } from "@/lib/edit-version";
import { pageLoad, peekLoad, startCreate, videoExists } from "@/lib/pending-runs";
import { fmtTime, type DemoClip, type Frame, type Part, type Reference, type Run, type TextLayer, type TextPos } from "@/lib/types";
import { type ClipLayer, type Place, MAX_LAYERS } from "@/lib/layers";
import { layerFromMedia } from "@/components/clip-layers";
import { AvatarPlaceholder } from "@/components/frames";
import { ExportButton } from "@/components/export-button";
import { pollDelay, waitForPoll } from "@/lib/polling";
import dynamic from "next/dynamic";
import { SourcePicker, UploadDrop, Thumb } from "@/components/source-picker";
import { libraryMore, loadLibrary } from "@/lib/library-cache";
import { fetchPage } from "@/lib/list-client";
const loadHistoryPanel = () => import("@/components/history-panel");
const HistoryPanel = dynamic(() => loadHistoryPanel().then(m => m.HistoryPanel));
/** Hovering My files fetches its code and its list, so the click opens it at once (founder 2026-11-09). */
const warmFiles = () => { void loadHistoryPanel(); void loadFiles().catch(() => undefined); };
import { ProductStep, newHookLines, readProduct, writeScript } from "@/components/product-step";
import { PhoneAppStep } from "@/components/phone-app-step";
import { PhoneHookStep, useSheetHistory } from "@/components/phone-hook-step";
import { markUploads } from "@/lib/phone-uploads";
import type { SellerApp } from "@/lib/apps";
import { RunPreview, claimPlayback } from "@/components/run-preview";
import { LowHooksBar, OutOfHooksDialog } from "@/components/out-of-hooks";
import type { HookAccount } from "@/lib/out-of-hooks";
import { PhoneHookReady, PhoneLaterSteps } from "@/components/phone-next";
import { PhoneWizard } from "@/components/phone-wizard";
import { WelcomeNote } from "@/components/welcome-note";
import { hasWelcome, withoutWelcome } from "@/lib/welcome";
import { usePhoneDevice } from "@/lib/use-phone";
import { useNewDesktop } from "@/lib/desk-flag";

const ClipEditor = dynamic(() => import("@/components/editor-tools").then(m => m.ClipEditor));
const SoundStep = dynamic(() => import("@/components/editor-tools").then(m => m.SoundStep));
const VideoEditor = dynamic(() => import("@/components/editor-tools").then(m => m.VideoEditor), { loading: () => <div role="dialog" aria-label="Opening editor" className="fixed inset-0 z-50 bg-panel p-6"><RouteSkeleton path="/studio/loading/edit" /></div> });
const DemoStep = dynamic(() => import("@/components/editor-tools").then(m => m.DemoStep));
// The phone editor: its own small chunk, loaded when "Add your app demo" opens it (never the computer editor's file).
const PhoneEditor = dynamic(() => import("@/components/phone-editor").then(m => m.PhoneEditor), { loading: () => <div aria-busy className="h-full bg-[#0d1117]" /> });
import { GenerateProgress } from "@/components/generate-progress";
const PRODUCT_KEY = "mavya-product-v1";
type ProductInfo = { name: string; audience: string };
type Hook = Run["hook"];

function loadProduct(): ProductInfo {
  try {
    const raw = localStorage.getItem(PRODUCT_KEY);
    if (raw) return JSON.parse(raw) as ProductInfo;
  } catch {
    // Ignore unreadable storage.
  }
  return { name: "", audience: "" };
}


/** About how long one hook takes, in seconds, for the progress cover (Kling 4.0 swap: 65-117 s in tests, founder 2026-11-21). */
const HOOK_ESTIMATE = 100;
/** Steps 2 and 3 are hidden while step 1 is built on its own. */
const LATER_STEPS = false as boolean;

const FRAMES: { id: Frame; label: string }[] = [
  { id: "laptop", label: "Phone filming laptop" },
  { id: "none", label: "Full screen" },
  { id: "overlay", label: "Creator corner" },
];

/** Phones: the app step was passed (Next or Skip) for this video, kept on this device. */
function appStepPassed(id: string): boolean {
  try { return localStorage.getItem(`mavya-app-step:${id}`) === "1"; } catch { return false; }
}
function passAppStep(id: string) {
  try { localStorage.setItem(`mavya-app-step:${id}`, "1"); } catch {}
}

export function RunView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  // A phone stays a phone when turned sideways (usePhoneDevice), or it left the editor.
  const phoneWidth = usePhoneDevice();
  // Desktop plan D2: the new computer flow (?newdesk=1 until D6) walks the same steps as a phone; only the layout
  // differs (phoneWidth). Live computer users keep the old tabs meanwhile.
  const newDesk = useNewDesktop();
  const newFlow = phoneWidth || newDesk;
  /** A finished step: phones move on to the next screen; a computer stays on the step (founder 2026-12-07). */
  const stayOnComputer = (p: number[] | undefined) => (newFlow ? undefined : p);
  const [run, setRun] = useState<Run | null>(null);
  // "You're in!" once, straight from a fresh trial checkout (src/lib/welcome.ts): read from the address, then taken off
  // it, so a refresh or a copied link never shows it again.
  const [welcome, setWelcome] = useState(false);
  const [welcomeAt, setWelcomeAt] = useState(0);
  useEffect(() => {
    if (!hasWelcome(window.location.search)) return;
    window.history.replaceState(window.history.state, "", withoutWelcome(window.location.href));
    const at = Date.now();
    queueMicrotask(() => { setWelcome(true); setWelcomeAt(at); });
  }, []);
  const [refCursor, setRefCursor] = useState<string | null>(null);
  const [refs, setRefs] = useState<Reference[] | null>(null);
  /** Phone uploads already placed in this video (Upload from phone), so a note is never placed twice. */
  const placedPhone = useRef(new Set<string>());
  /** The slot the phone's videos go into first (a slot's Phone button). */
  // A new object each time Phone is pressed, so a placement still running never clears a newer press for the same clip.
  const phoneTarget = useRef<{ id: string } | null>(null);
  /** Phone notes being placed and not saved yet: another check (a QR panel shown again meanwhile) never clears them. */
  const placingPhone = useRef(new Set<string>());
  /** Phone notes placed but whose save failed: cleared only once a later save goes through (Codex 2026-12-13). */
  const unsavedPhone = useRef(new Set<string>());
  const [missing, setMissing] = useState<string | null>(null);
  /** A video New video opened before the server finished creating it, and the create failed: offer to retry. */
  const [createFailed, setCreateFailed] = useState<{ id: string; sourceRefId?: string } | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  /** Why Get viral script cannot start yet (step 1 or step 2 missing), shown in Add your demo. */
  const [viralNotice, setViralNotice] = useState<string | null>(null);
  /** The demo slot a pick from My files goes into first (a slot's From My files). */
  const filesTarget = useRef<string | null>(null);
  /** The My files tab to open on ("Check library": step 4 opens Generated, step 5 Demos). */
  const [libraryTab, setLibraryTab] = useState<"generated" | "demos" | "uploads" | "music" | undefined>(undefined);
  // My files opened from a clip's camera menu: what is picked goes on top of that clip (founder 2026-11-29). Cleared
  // whenever My files closes, so a later opening never sends a pick there (Codex 2026-11-29).
  const [layerPick, setLayerPick] = useState<string | null>(null);
  const openLayerFiles = (clipId: string) => { setLayerPick(clipId); filesTarget.current = null; setLibraryTab("uploads"); setLibraryOpen(true); };
  const closeLibrary = () => { setLayerPick(null); setShotFiles(false); setSoundFiles(false); setEditorFiles(false); setLibraryOpen(false); };
  // My files opened from the phone editor: it gets its own Back entry, so the phone's Back closes it, not the editor
  // (Codex 2027-01-01).
  const [editorFiles, setEditorFiles] = useState(false);
  const libraryBox = useRef<HTMLDivElement>(null);
  // My files opened for a phone editor shot: its Uploads (phones otherwise show only hooks and characters).
  const [shotFiles, setShotFiles] = useState(false);
  // The phone Sound sheet's From My files: only the Music tab (batch C).
  const [soundFiles, setSoundFiles] = useState(false);
  /** The phone editor's "take an undo step now", called right before a My files pick lands. */
  const phoneEditorSnap = useRef<(() => void) | null>(null);
  // The phone's QR code opened from a clip's camera menu: phone uploads go on top of that clip. Both QR panels read
  // one inbox, so whichever reads it, the latest one opened decides where they go (Codex 2026-11-29).
  // The clip whose layer QR code is open, if any: only one QR code is ever open (src/lib/phone-owner.ts).
  const layerPhoneOwner = useRef<string | null>(null);
  /** Goes up each time overlays land from My files or the phone (the full editor's Undo step for them). */
  const [layersAdded, setLayersAdded] = useState(0);
  /** Phone notes placed and saved (as layers): cleared from the inbox, by whichever QR panel reads it next. */
  const donePhone = useRef(new Set<string>());
  /** Phone notes taken for a layer: until saved (donePhone), the demo's QR never places or clears them (Codex 2026-11-29). */
  const layerPhone = useRef(new Set<string>());
  const [pickerOpen, setPickerOpen] = useState(false);
  /** Steps the user opened or closed by hand (undefined = follow progress: just the current step). */
  const [picked, setPicked] = useState<number[] | undefined>(undefined);
  /** The run whose step 1 the seller left (opened step 2). */
  const [productOk, setProductOk] = useState<string | null>(null);
  /** Counts Send presses in step 1: the phone screens move on after each one, also after going Back (Codex 2026-12-07). */
  const [productSent, setProductSent] = useState(0);
  /** The run whose link was analyzed in this visit. */
  const [analyzedHere, setAnalyzedHere] = useState<string | null>(null);
  /** Upload: the video is in, waiting for "Use this hook". */
  const [staged, setStaged] = useState<Reference | null>(null);
  const [reading, setReading] = useState(false);
  // Phone Upload/Describe drafts (Codex 2026-12-21): the words live in a ref, only "anything typed" is state, so typing
  // never re-renders the whole video page.
  const describeText = useRef("");
  const [describeHas, setDescribeHas] = useState(false);
  const faceText = useRef("");
  const [facePending, setFacePending] = useState(false);
  // Phone Describe: the words box is empty now (an erased description is never used; Codex 2027-01-01).
  const [faceEmpty, setFaceEmpty] = useState(false);
  // The last typed character, kept when the face screen closes and opens again (saved on leaving the box).
  const [faceDraft, setFaceDraft] = useState<string | null>(null);
  const [faceUploading, setFaceUploading] = useState(false);
  // Goes up when the seller picks another hook way: an upload still being read is then dropped (Codex 2026-12-21).
  const hookUploadSeq = useRef(0);
  // The newest "Use this hook" upload being read (only it ends the spinner).
  const readSeq = useRef(0);
  const [libraryKey, setLibraryKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  /** The full editor (Edit under the phone) is open. */
  const [editing, setEditing] = useState(false);
  const runRef = useRef<Run | null>(null);
  const deleting = useRef(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  /** Step 1 reads the site in the background: the link being read, or the one that failed (with its error). */
  const [productJob, setProductJob] = useState<{ runId: string; url: string; error?: string } | null>(null);
  // The read as it is now, for a script asked for after a wait (an upload being read; Codex 2026-12-21).
  const productJobRef = useRef(productJob);
  useEffect(() => { productJobRef.current = productJob; }, [productJob]);
  /** The demo plan (script) being written, started by the Generate click. */
  const [planning, setPlanning] = useState<string | null>(null);
  /** Generate was clicked: write the demo plan as soon as the product brief is in. */
  const wantPlan = useRef<string | null>(null);
  const liveId = useRef(id);

  useEffect(() => {
    runRef.current = run;
  }, [run]);
  useEffect(() => {
    liveId.current = id;
  }, [id]);
  // Steps 4 to 6 and the editor share one code chunk; fetch it while the seller is on the early steps, so opening
  // one never shows an empty step while it downloads.
  useEffect(() => {
    const timer = setTimeout(() => {
      void import("@/components/editor-tools").catch(() => undefined);
      // Character browser's "Recently used", ready before it opens.
      void loadRecentFaces();
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    // The video is usable independently of the full catalog. Library failures do not hide it.
    void loadLibrary().then(page => {
      if (!alive) return;
      setRefs(old => [...(old ?? []).filter(r => !r.partial), ...page.items.filter(r => !(old ?? []).some(x => !x.partial && x.id === r.id))]);
      setRefCursor(page.next);
    }).catch(() => { if (alive) { setRefs(old => old ?? []); setToast("Library is unavailable. Try again."); } });
    // Data this tab already asked for: a create in flight (New video opened the page at once; it answers with the
    // editor's own projection) or a card hover prefetch, so the video is not loaded again (src/lib/pending-runs.ts).
    // A video just created in another tab may not be saved yet: a missing video is asked for twice more, 1 s apart.
    const fresh = async (): Promise<{ run: Run; source: Reference | null }> => {
      for (let attempt = 0; ; attempt++) {
        const response = await fetch(`/api/runs/${id}?view=editor`, { cache: "no-store" });
        if (response.ok) return await response.json() as { run: Run; source: Reference | null };
        if (response.status !== 404 || attempt >= 2 || !alive) throw Error("missing");
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    };
    // pageLoad (src/lib/pending-runs.ts): a create this tab started, else a hover prefetch (at most 2 s), else fresh.
    // This page's own unsaved edits (left just before, or a save waiting to retry) land first, so the copy loaded below
    // includes them; whatever still fails is from the old copy and is cancelled when it loads (setEditVersion).
    const load = waitRunSaves(id).catch(() => false).then(() => pageLoad(id, fresh, () => alive)).then((page) => {
      if ("loaded" in page) return page.loaded;
      if ("pricing" in page) {
        window.dispatchEvent(new CustomEvent("mavya:navigate", { detail: "/pricing" }));
        router.replace("/pricing");
      } else setCreateFailed({ id, sourceRefId: page.createFailed.sourceRefId });
      throw Error("not created");
    });
    void load.then(loaded => {
      let data = loaded.run;
      if (!alive) return;
      // Saves from here on are based on this copy; one made from an older copy is refused (edit-version.ts).
      setEditVersion(id, data.editVersion);
      const full = loaded.source;
      if (full) setRefs(old => [full, ...(old ?? []).filter(r => r.id !== full.id)]);
      else setRefs(old => old ?? []);
      // Texts a hair off a clip's edge (older 0.1s rounding) snap onto it, so captions start and end with their clip.
      // ...and each text stays inside the clip it starts in (containTexts).
      const texts = runTexts(data);
      const segs = timeline(data, full);
      const fixed = containTexts(snapTexts(texts, segs), segs);
      if (fixed !== texts) {
        data = { ...data, texts: fixed };
        void patchRun(id, { texts: fixed, project: null });
      }
      if (alive) setRun(data);
    }).catch(() => alive && setMissing(id));
    return () => {
      alive = false;
    };
  }, [id, loadKey, router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const save = useCallback(
    (patch: Partial<Run>) => {
      // Saved texts stay inside the clip each starts in, on the timeline this save makes (containTexts).
      const cur = runRef.current;
      if (patch.texts && cur?.id === id) {
        const texts = containTexts(patch.texts, timeline({ ...cur, ...patch }, null));
        if (texts !== patch.texts) patch = { ...patch, texts };
      }
      setRun((r) => (r?.id === id ? { ...r, ...patch, project: null } : r));
      void patchRun(id, { ...patch, project: null });
    },
    [id]
  );
  /** The product brief and the script are written on the server (Gemini); take only those two sections back. */
  const takeAI = useCallback((u: Pick<Run, "product" | "script">) => setRun((r) => (r?.id === id ? { ...r, product: u.product ?? null, script: u.script ?? null } : r)), [id]);

  /**
   * The script (hook + demo, modelled on the stolen clip), written once the product brief and the clip are both in.
   * It is the one source for everything after: "Plan it shot by shot" turns its shots into demo clips, and its hook
   * line replaces the stolen caption in the hook text (text the seller typed stays).
   */
  const planBusy = useRef(false);
  /** "Plan it shot by shot" was clicked while the script was still being written: build the clips when it lands. */
  const copyPending = useRef<string | null>(null);
  const [copyWaiting, setCopyWaiting] = useState(false);
  const refsRef = useRef(refs);
  useEffect(() => { refsRef.current = refs; }, [refs]);
  const writePlan = useCallback(async () => {
    // One at a time; a request that arrives meanwhile (another clip picked) runs right after, on the latest state.
    if (planBusy.current) { wantPlan.current = id; return; }
    planBusy.current = true;
    try {
      do {
        wantPlan.current = null;
        setPlanning(id);
        const saved = await waitRunSaves(id);
        const { run: r, error } = saved ? await writeScript(id) : { run: undefined, error: "Couldn't save your changes. Try again." };
        if (liveId.current !== id) return;
        setPlanning(null);
        if (!r?.script) {
          setToast(error ?? "Couldn't write the script. Try again.");
          // Get viral script was waiting for it: stop waiting, so the button works again.
          if (copyPending.current === id) { copyPending.current = null; setCopyWaiting(false); }
          continue;
        }
        takeAI(r);
        const cur = runRef.current;
        const source = refsRef.current?.find((x) => x.id === cur?.sourceRefId);
        // Never the seller's words: the default, the stolen clip's caption and title, and the previous script's lines.
        const placeholders = ["", DEFAULT_HOOK_TEXT, source?.recipe?.onScreenText?.[0]?.text, source?.title, ...(cur?.script ? [cur.script.hookText, ...cur.script.hookAlternatives] : [])];
        const line = cur ? runTexts(cur).find((x) => x.id === "hook") : undefined;
        const next = r.script.hookText;
        if (cur && line && next && placeholders.includes(line.text)) {
          save({ hook: { ...cur.hook, text: next }, texts: runTexts(cur).map((x) => (x.id === "hook" ? { ...x, text: next } : x)) });
        } else if (cur && !line && next && placeholders.includes(cur.hook.text)) {
          // No hook in the video yet: its words wait on the hook until it is made (founder 2026-12-03).
          save({ hook: { ...cur.hook, text: next } });
        }
        if (copyPending.current === id && cur && r.script.shots.length && !demoClips(cur).some((c) => clipSrc(c))) {
          copyPending.current = null;
          setCopyWaiting(false);
          save({ demo: { ...cur.demo, mode: "clips", clips: r.script.shots.map((s) => ({ id: uid(), label: s.label, hint: s.hint, target: s.seconds, camera: s.camera, steps: s.steps, text: s.text, ...(s.example ? { example: s.example } : {}) })) } });
        }
      } while (wantPlan.current === id);
      // No script came (failed): copy the stolen video's own shots rather than leave the click hanging.
      const cur = runRef.current;
      if (copyPending.current === id && cur && !demoClips(cur).some((c) => clipSrc(c))) {
        copyPending.current = null;
        setCopyWaiting(false);
        const source = refsRef.current?.find((x) => x.id === cur.sourceRefId) ?? null;
        save({ demo: { ...cur.demo, mode: "clips", clips: shotList(source, cur).map((x) => ({ ...x, id: uid() })) } });
      }
    } finally {
      planBusy.current = false;
    }
  }, [id, takeAI, save]);

  /** Analyze: the site is read in the background; step 1 stays open for the optional context until Send or step 2. */
  // Phone step 1 "Which app is this reel for?": the seller's apps from past reels (one small read, no AI), loaded with
  // the page so the step never waits on it.
  // Phone step 2: the reel being picked (it loads for a moment) and a failed pick's words.
  const [phonePicking, setPhonePicking] = useState<string | null>(null);
  const [phonePickError, setPhonePickError] = useState<string | null>(null);
  const [apps, setApps] = useState<SellerApp[] | null>(null);
  // Loaded again after this reel's app changes, so the list never points at an app that moved (Codex).
  const [appsKey, setAppsKey] = useState(0);
  useEffect(() => {
    if (!newFlow) return;
    let live = true;
    fetch("/api/apps", { signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? r.json() : { apps: [] }))
      .then((d: { apps?: unknown }) => { if (live) setApps(Array.isArray(d.apps) ? (d.apps as SellerApp[]) : []); })
      .catch(() => { if (live) setApps([]); });
    return () => { live = false; };
  }, [newFlow, appsKey]);
  /** Takes the app fields of a run the server sent back (copy or clear), keeping every other unsaved edit. */
  const takeApp = useCallback((u: Run) => {
    setRun((r) => {
      if (r?.id !== u.id) return r;
      const next = { ...r, product: u.product ?? null, productNotes: u.productNotes ?? "", productScreens: u.productScreens ?? [], script: u.script ?? null };
      runRef.current = next;
      return next;
    });
  }, []);

  const analyzeProduct = useCallback((url: string) => {
    setProductJob({ runId: id, url });
    setAnalyzedHere(id);
    setProductOk(null);
    setPicked(stayOnComputer);
    void readProduct(id, url).then(({ run: r, error }) => {
      if (liveId.current !== id) return;
      // A read the seller moved away from (a new app picked on the phone) never comes back on screen (Codex).
      if (productJobRef.current?.url !== url) return;
      if (r?.product) {
        takeAI(r);
        setAppsKey((k) => k + 1);
        setProductJob((job) => (job?.url === url ? null : job));
        // The clip may already be picked: write the script now. Otherwise picking it does.
        const cur = runRef.current;
        if (wantPlan.current === id || cur?.sourceRefId || (cur?.hook.source === "describe" && cur.hook.describeReady)) void writePlan();
      } else {
        setProductJob((job) => (job?.url === url ? { runId: id, url, error: error ?? "Couldn't read that site. Try again." } : job));
        setPicked([1]);
      }
    });
  }, [id, takeAI, writePlan]);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const adjustTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Sections refused while a hook was generating, kept to save again once the generated hook arrives. */
  const awaitingGeneration = useRef<Set<string> | null>(null);
  const onGenerated = useCallback((updated: Run) => {
    // Edits not confirmed by the server yet count as unsaved too, not only those waiting for their debounce (a caption
    // typed just before the hook landed must stay; Codex 2026-11-08).
    const unsaved = unsavedSections(updated.id);
    // Edits refused while this generation was finishing (the server had already moved the version on): saved again here.
    // ...and everything dropped with them, also saves dropped after the refusal was reported (Codex 2026-11-08).
    for (const k of awaitingGeneration.current ? [...awaitingGeneration.current, ...takeRefusedSections(updated.id)] : []) unsaved.add(k);
    awaitingGeneration.current = null;
    const dirty = { texts: Boolean(saveTimer.current) || unsaved.has("texts"), adjust: Boolean(adjustTimer.current) || unsaved.has("hook") };
    // Complete the merge before a debounce callback can snapshot the run, including at the same timer boundary.
    flushSync(() => setRun((r) => {
      if (r?.id !== updated.id) return r;
      const next = reconcileGeneration(r, updated, dirty);
      runRef.current = next;
      return next;
    }));
    // The server moved the video's version on with the new hook: this page's saves are based on it from now on, and the
    // edits it had not saved yet are saved again from the merged state (adoptGeneratedVersion cancelled the old copies).
    const cur = runRef.current;
    if (updated.editVersion && cur?.id === updated.id && !generationFollows(updated.id, updated)) {
      // Another tab saved while this hook was generating: this page's edits are from before it, so load the latest
      // instead of saving them over the other tab's (Codex 2026-11-08).
      abandonCopy(updated.id);
      if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
      if (adjustTimer.current) { clearTimeout(adjustTimer.current); adjustTimer.current = null; }
      setToast(STALE_MESSAGE);
      setLoadKey((k) => k + 1);
      return;
    }
    if (updated.editVersion && cur?.id === updated.id) {
      adoptGeneratedVersion(updated.id, updated.editVersion);
      const again = Object.fromEntries([...unsaved].map((k) => [k, k === "texts" ? runTexts(cur) : cur[k as keyof Run]]));
      if (Object.keys(again).length) void patchRun(updated.id, { ...again, project: null });
    }
  }, []);
  const onGenerateFailed = useCallback(() => {
    setPicked([4]);
    // A refusal was waiting for this generation's result, which will not come: load the latest version instead.
    if (awaitingGeneration.current) { awaitingGeneration.current = null; setLoadKey((k) => k + 1); }
  }, []);
  const gen = useHookGeneration(id, onGenerated, onGenerateFailed);
  // The "running low" popup, and a counter that makes the low-hooks bar read usage again after a plan change.
  const [lowOpen, setLowOpen] = useState<HookAccount | null>(null);
  const [hooksSeen, setHooksSeen] = useState(0);
  const generating = useRef(false);
  useEffect(() => { generating.current = gen.busy; }, [gen.busy]);
  // The video changed in another tab or window: this copy is out of date, so load the latest instead of saving over it.
  useEffect(() => {
    const onStale = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) return;
      // A hook is generating: its result moved the version on a moment before this save (Codex 2026-11-08). Not another
      // copy, so nothing is reloaded: the edits are saved again on the generation's version when it arrives.
      // Only when the server says the newer version is that generation's alone (another tab's edits are never saved over).
      if (generating.current && refusedByGeneration(id)) {
        // The refused sections are collected when the hook arrives (takeRefusedSections), including later drops.
        const waiting = new Set(awaitingGeneration.current ?? []);
        if (saveTimer.current || adjustTimer.current) ["hook", "demo", "texts"].forEach((k) => waiting.add(k));
        awaitingGeneration.current = waiting;
        return;
      }
      // Edits waiting to be saved are from the old copy: dropped, so none is sent once the latest version is in.
      if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
      if (adjustTimer.current) { clearTimeout(adjustTimer.current); adjustTimer.current = null; }
      setToast(STALE_MESSAGE);
      setLoadKey((k) => k + 1);
    };
    window.addEventListener(STALE_RUN_EVENT, onStale);
    return () => window.removeEventListener(STALE_RUN_EVENT, onStale);
  }, [id]);

  /** Text edits from the preview: applied live, saved shortly after (coalesced). */
  const liveTexts = useCallback((fn: (t: TextLayer[]) => TextLayer[]) => setRun((r) => {
    if (!r) return r;
    const texts = fn(runTexts(r));
    const h = texts.find((x) => x.id === "hook");
    return { ...r, texts, hook: h ? { ...r.hook, text: h.text } : r.hook };
  }), []);
  const commitTexts = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      const cur = runRef.current;
      if (!cur) return;
      // A text dragged past its clip's end ends at the clip's end (containTexts).
      const texts = containTexts(runTexts(cur), timeline(cur, null));
      if (texts !== runTexts(cur)) setRun((r) => (r?.id === cur.id ? { ...r, texts } : r));
      const h = texts.find((x) => x.id === "hook");
      void patchRun(id, { texts, hook: h ? { ...cur.hook, text: h.text } : cur.hook, project: null });
    }, 250);
  }, [id]);

  /** Advanced settings of one clip ("hook" or a demo clip id): applied live, saved shortly after. Speed re-times the texts. */
  const liveAdjust = useCallback(
    (clipId: string, adjust: Partial<Adjust>) => {
      setRun((r) => {
        if (!r) return r;
        const seg = timeline(r, null).find((x) => x.id === clipId);
        if (!seg) return r;
        const before = speedOf(seg.adjust);
        const after = speedOf(adjust);
        const texts = before === after ? runTexts(r) : remapTexts(runTexts(r), seg.offset, { parts: seg.parts, speed: before }, { parts: seg.parts, speed: after });
        // Photos and videos on top follow the same frames at the new speed, like the texts.
        const moveLayers = (own?: ClipLayer[]) => (before === after ? own : remapLayers(own, { parts: seg.parts, speed: before }, { parts: seg.parts, speed: after }));
        const next = clipId === "hook" ? { ...r, hook: { ...r.hook, adjust, layers: moveLayers(r.hook.layers) } } : { ...r, demo: { ...r.demo, clips: demoClips(r).map((c) => (c.id === clipId ? { ...c, adjust, layers: moveLayers(c.layers) } : c)) } };
        return { ...next, texts: containTexts(texts, timeline(next, null)) };
      });
      if (adjustTimer.current) clearTimeout(adjustTimer.current);
      adjustTimer.current = setTimeout(() => {
        adjustTimer.current = null;
        const cur = runRef.current;
        if (cur) void patchRun(id, { hook: cur.hook, demo: cur.demo, texts: runTexts(cur), project: null });
      }, 250);
    },
    [id]
  );

  /** One piece of a Cut clip gets its own settings (Speed stays the clip's, so nothing moves): applied live, saved shortly after. */
  const livePieceAdjust = useCallback(
    (clipId: string, partId: string, adjust: Partial<Adjust>) => {
      setRun((r) => {
        if (!r) return r;
        const set = (parts?: Part[]) => parts?.map((p) => (p.id === partId ? { ...p, adjust } : p));
        const next = clipId === "hook"
          ? { ...r, hook: { ...r.hook, parts: set(r.hook.parts) } }
          : { ...r, demo: { ...r.demo, clips: demoClips(r).map((c) => (c.id === clipId ? { ...c, parts: set(c.parts) } : c)) } };
        runRef.current = next;
        return next;
      });
      if (adjustTimer.current) clearTimeout(adjustTimer.current);
      adjustTimer.current = setTimeout(() => {
        adjustTimer.current = null;
        const cur = runRef.current;
        if (cur) void patchRun(id, { hook: cur.hook, demo: cur.demo, texts: runTexts(cur), project: null });
      }, 250);
    },
    [id]
  );

  /** A clip's photos and videos on top changed (src/lib/layers.ts): applied live, saved shortly after (drags are many). */
  /** Applies a clip's new layer list to the run and saves it shortly after. */
  const applyLayers = useCallback(
    (clipId: string, layers: ClipLayer[] | ((current: ClipLayer[]) => ClipLayer[])) => {
      setRun((r) => {
        if (!r) return r;
        // A function: applied to the run's latest list (an upload that finishes later, maybe after the clip's editor
        // was closed and opened again; Codex 2026-11-29).
        const current = (clipId === "hook" ? r.hook.layers : demoClips(r).find((c) => c.id === clipId)?.layers) ?? [];
        const list = typeof layers === "function" ? layers(current) : layers;
        if (list === current) return r;
        const own = list.length ? list : undefined;
        const next = clipId === "hook"
          ? { ...r, hook: { ...r.hook, layers: own } }
          : { ...r, demo: { ...r.demo, clips: demoClips(r).map((c) => (c.id === clipId ? { ...c, layers: own } : c)) } };
        runRef.current = next;
        return next;
      });
      if (adjustTimer.current) clearTimeout(adjustTimer.current);
      adjustTimer.current = setTimeout(() => {
        adjustTimer.current = null;
        const cur = runRef.current;
        if (cur) void patchRun(id, { hook: cur.hook, demo: cur.demo, texts: runTexts(cur), project: null });
      }, 250);
    },
    [id]
  );
  // A drag on a layer's bar or a pan sends a list per pointer move: the page redraws at most once per screen frame
  // (founder 2026-11-29: "smooth af"), with the latest list of each clip.
  const layerFrame = useRef<{ raf: number; lists: Map<string, ClipLayer[]> }>({ raf: 0, lists: new Map() });
  /** Forgets layer lists still waiting for their frame (an Undo replaces them). */
  const dropQueuedLayers = () => {
    const q = layerFrame.current;
    if (q.raf) cancelAnimationFrame(q.raf);
    q.raf = 0;
    q.lists.clear();
  };
  /** Applies what is waiting; true when something was. */
  const flushLayers = useCallback((): boolean => {
    const q = layerFrame.current;
    if (q.raf) cancelAnimationFrame(q.raf);
    q.raf = 0;
    const lists = [...q.lists];
    q.lists.clear();
    for (const [clip, list] of lists) applyLayers(clip, list);
    return lists.length > 0;
  }, [applyLayers]);
  const liveLayers = useCallback(
    (clipId: string, layers: ClipLayer[] | ((current: ClipLayer[]) => ClipLayer[])) => {
      // A function (an add from My files or the phone) goes after anything waiting, at once.
      if (typeof layers === "function") { flushLayers(); applyLayers(clipId, layers); return; }
      const q = layerFrame.current;
      q.lists.set(clipId, layers);
      if (!q.raf) q.raf = requestAnimationFrame(() => { flushLayers(); });
    },
    [applyLayers, flushLayers]
  );

  /** A clip's own place on the frame (undefined = Full): applied live, saved shortly after (drags are many). */
  const livePlace = useCallback(
    (clipId: string, place: Place | undefined) => {
      setRun((r) => {
        if (!r) return r;
        const next = clipId === "hook" ? { ...r, hook: { ...r.hook, place } } : { ...r, demo: { ...r.demo, clips: demoClips(r).map((c) => (c.id === clipId ? { ...c, place } : c)) } };
        runRef.current = next;
        return next;
      });
      if (adjustTimer.current) clearTimeout(adjustTimer.current);
      adjustTimer.current = setTimeout(() => {
        adjustTimer.current = null;
        const cur = runRef.current;
        if (cur) void patchRun(id, { hook: cur.hook, demo: cur.demo, texts: runTexts(cur), project: null });
      }, 250);
    },
    [id]
  );

  /** Regenerate on the hook text: the next unused line written for this product (free), else three new ones (one AI call). */
  const seenHookText = useRef<Set<string>>(new Set());
  const regenerateHookText = useCallback(async (textId: string) => {
    const cur = runRef.current;
    if (!cur || cur.id !== id) return;
    if (!cur.product?.brief && !cur.productNotes?.trim()) return setToast("Add your website or a description in step 1.");
    const seen = seenHookText.current;
    const now = runTexts(cur).find((x) => x.id === textId)?.text;
    if (now) seen.add(now);
    const fits = cur.script && cur.script.refId === (cur.sourceRefId ?? null);
    let next = fits ? [cur.script!.hookText, ...cur.script!.hookAlternatives].find((x) => x && !seen.has(x)) : undefined;
    if (!next) {
      if (!(await waitRunSaves(id))) return setToast("Couldn't save your changes. Try again.");
      const { run: r, error } = await newHookLines(id, [...seen]);
      if (liveId.current !== id) return;
      if (!r?.script?.hookText) return setToast(error ?? "Couldn't write a new line. Try again.");
      takeAI(r);
      next = r.script.hookText;
    }
    seen.add(next);
    liveTexts((t) => t.map((x) => (x.id === textId ? { ...x, text: next! } : x)));
    commitTexts();
  }, [id, takeAI, liveTexts, commitTexts]);

  const beforeExport = useCallback(async () => {
    // A layer change still waiting for its frame is applied first (and drawn, so the copy saved below has it).
    if (flushLayers()) await new Promise((r) => setTimeout(r, 50));
    const dirty=saveTimer.current||adjustTimer.current;
    if(saveTimer.current)clearTimeout(saveTimer.current);
    if(adjustTimer.current)clearTimeout(adjustTimer.current);
    saveTimer.current=adjustTimer.current=null;
    const cur=runRef.current;
    if(dirty&&cur?.id===id){
      const saved=await patchRun(id,{hook:cur.hook,demo:cur.demo,texts:runTexts(cur),project:null});
      if(!saved)throw Error("Couldn't save your changes. Try again.");
    }
  },[id, flushLayers]);

  useEffect(() => {
    const flush = () => {
      // Layer lists still waiting for their frame go into the copy saved now (Codex 2026-11-29: a drop just before
      // leaving the page was lost).
      const q = layerFrame.current;
      let queued = false;
      if (q.lists.size && runRef.current) {
        if (q.raf) cancelAnimationFrame(q.raf);
        q.raf = 0;
        let r = runRef.current;
        for (const [clipId, list] of q.lists) {
          const own = list.length ? list : undefined;
          r = clipId === "hook" ? { ...r, hook: { ...r.hook, layers: own } } : { ...r, demo: { ...r.demo, clips: demoClips(r).map((c) => (c.id === clipId ? { ...c, layers: own } : c)) } };
        }
        q.lists.clear();
        runRef.current = r;
        queued = true;
      }
      const dirty = queued || saveTimer.current || adjustTimer.current;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (adjustTimer.current) clearTimeout(adjustTimer.current);
      saveTimer.current = adjustTimer.current = null;
      const cur = runRef.current;
      if (dirty && cur?.id === id) void patchRun(id, { hook: cur.hook, demo: cur.demo, texts: runTexts(cur), project: null });
      flushRunSaves();
    };
    // Back from the browser's back/forward cache: the page shows what was saved when it was left (Codex 2026-11-29).
    const back = (e: PageTransitionEvent) => { if (e.persisted && runRef.current) setRun(runRef.current); };
    window.addEventListener("pagehide", flush);
    window.addEventListener("pageshow", back);
    return () => { window.removeEventListener("pagehide", flush); window.removeEventListener("pageshow", back); flush(); };
  }, [id]);

  if (missing === id && createFailed?.id === id) {
    return (
      <div className="card flex h-full flex-col items-center justify-center gap-3 text-muted">
        Couldn&apos;t create the video.
        <button
          type="button"
          className="btn-primary px-4 py-2 text-[14px]"
          onClick={() => {
            // The same id: the server create is an idempotent upsert, so a retry never makes a second video.
            void startCreate(id, createFailed.sourceRefId);
            setCreateFailed(null);
            setMissing(null);
            setLoadKey((k) => k + 1);
          }}
        >
          Try again
        </button>
        <Link href="/studio" className="font-semibold text-accent">
          Back to videos
        </Link>
      </div>
    );
  }
  if (missing === id) {
    return (
      <div className="card flex h-full flex-col items-center justify-center gap-3 text-muted">
        Couldn&apos;t load this video. Try again.
        <Link href="/studio" className="font-semibold text-accent">
          Back to runs
        </Link>
      </div>
    );
  }
  if (!run || run.id !== id || !refs) {
    return (
      <RouteSkeleton path={`/studio/${id}`} />
    );
  }

  const source = refs.find((r) => r.id === run.sourceRefId) ?? null;
  const hook = run.hook;
  const hookNow = hook;
  // Anything to play exports (founder 2026-12-03): the hook alone, the demo alone, or both.
  const ready = hookIn(run) || demoClips(run).some((c) => clipSrc(c));
  const texts = runTexts(run);
  // `latest`: the hook as saved now, for a pick that lands after a wait (an upload being read), so changes made meanwhile
  // (the face) are kept (Codex 2026-12-21).
  const pickHook = async (ref: Reference, from: HookSource = "library", latest?: Hook) => {
    // Every pick is the newest: an older one still loading (a library hook, an upload being read) is then dropped.
    const seq = ++hookUploadSeq.current;
    let hook = latest ?? hookNow;
    const titleNow = () => (runRef.current?.id === run.id ? runRef.current.title : run.title);
    if (ref.partial) {
      const response = await fetch(`/api/references/${ref.id}`, { cache: "no-store" });
      if (!response.ok) throw Error("Couldn't load the hook. Try again.");
      const full = await response.json() as Reference;
      ref = { ...full, coverUrl: ref.coverUrl, partial: false };
      setRefs(old => [ref, ...(old ?? []).filter(r => r.id !== full.id)]);
      if (seq !== hookUploadSeq.current) return;
      hook = (runRef.current?.id === run.id ? runRef.current.hook : null) ?? hook;
    }
    const seg = ref.analysis?.segments.find((s) => s.role === "hook");
    // Prefill the hook text with the stolen hook's on-screen text, unless the user already wrote their own.
    const base = texts.find((x) => x.id === "hook");
    const stolen = ref.recipe?.onScreenText?.[0]?.text ?? (from === "library" ? ref.title : "");
    // The seller's own words: on the hook text, or (no hook in the video yet) on the hook. The default and the previous
    // hook's caption and title were never theirs.
    const own = base?.text ?? hook.text;
    const keep = Boolean(own) && ![DEFAULT_HOOK_TEXT, source?.recipe?.onScreenText?.[0]?.text, source?.title].includes(own);
    const named = base && !keep && stolen ? texts.map((x) => (x.id === "hook" ? { ...x, text: stolen } : x)) : texts;
    // A made hook in the video keeps its own trim (start/end); the new reel's moment waits in refStart/refEnd for the next
    // generation (2026-12-07: overwriting the trim could run past the made clip, and the save was refused).
    const moment = { start: seg?.start ?? 0, end: seg?.end ?? 3 };
    const nextHook = { ...hook, source: from, ...(hook.generated ? { refStart: moment.start, refEnd: moment.end } : { ...moment, refStart: undefined, refEnd: undefined }), clip: hook.face ? null : hook.clip, text: keep || !stolen ? hook.text : stolen };
    // The hook's length changes with the clip: its text still covers the whole hook, later texts move with the demo.
    // Only a hook in the video has a length on the timeline (founder 2026-12-03).
    const oldHook = timeline(run, source).find((s) => s.id === "hook");
    const newHook = timeline({ ...run, sourceRefId: ref.id, hook: nextHook }, ref).find((s) => s.id === "hook");
    const nextTexts = oldHook && newHook && Math.abs(oldHook.len - newHook.len) > 0.0005 ? retimeTexts(named, 0, { start: 0, end: oldHook.len, speed: 1 }, { start: 0, end: newHook.len, speed: 1 }) : named;
    save({
      sourceRefId: ref.id,
      // The title as it is now: a rename made while an upload was read stays (Codex 2026-12-21).
      title: titleNow() === "Untitled run" || titleNow() === "Untitled video" ? (ref.author ? `Hook from @${ref.author}` : "Untitled video") : titleNow(),
      hook: nextHook,
      texts: nextTexts,
    });
    setPickerOpen(false);
    setPicked(stayOnComputer);
    requestScript();
  };
  /** A clip was chosen (an explicit click): write the script now, or as soon as the site has been read. */
  // `notes`: the description just sent, not yet in this render's run (Codex 2026-12-07).
  const requestScript = (notes?: string) => {
    // Now, not when the click happened: after an upload is read the site may have finished meanwhile (Codex 2026-12-21).
    const cur = runRef.current?.id === run.id ? runRef.current : run;
    const j = productJobRef.current;
    if (j && j.runId === cur.id && !j.error) wantPlan.current = cur.id;
    else if (cur.product?.brief || (notes ?? cur.productNotes)?.trim()) void writePlan();
  };
  /** An uploaded reference video: read its cuts in the browser, then use it as the hook source. */
  const takeUpload = async (ref: Reference, seq?: number) => {
    let r = ref;
    try {
      const analysis = await analyzeVideo(`/api/media/${ref.mediaId}`);
      await fetch(`/api/references/${ref.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ analysis }) });
      r = { ...ref, analysis };
    } catch {
      // Still usable without cut detection (default 3s hook).
    }
    setRefs((cur) => [r, ...(cur ?? [])]);
    // Another hook was picked while this one was read: drop it (Codex 2026-12-21).
    if (seq !== undefined && seq !== hookUploadSeq.current) return;
    await pickHook(r, "upload", runRef.current?.hook ?? undefined);
  };
  const segs = timeline(run, source);
  // The hook as a clip, also while it is not in the video (not made yet, or deleted): step 4 still shows and edits it.
  const hookSeg = segs.find((s) => s.id === "hook") ?? hookSegment(run, source);
  const videoLen = videoLength(segs);
  const hasDemo = demoClips(run).some((c) => clipSrc(c));
  const job = productJob?.runId === run.id ? productJob : null;
  const productReading = Boolean(job && !job.error);
  const planningHere = planning === run.id;
  // Started work counts as done (the next step opens at once); the check spins until the result is in.
  const stepDone = runSteps(run);
  if (productReading) stepDone[0] = true;
  // A failed link read undoes step 1, unless the seller described the app themselves (Codex 2026-12-07).
  if (job?.error && !run.productNotes?.trim()) stepDone[0] = false;
  // Straight from checkout the server has already started the first hook (src/app/checkout/return/route.ts): the making
  // screen shows at once, not only after the first generation check answers (founder 2026-12-21: ~11 s of a dark or
  // wrong screen right after paying). The check takes over as soon as it answers.
  const arriving = welcome && !gen.checked && !gen.busy && !hook.generated;
  const making = gen.busy || arriving;
  // One clock for the whole welcome hook (Codex 2026-12-21): the bar never jumps back when the first check answers.
  const makingSince = welcome && welcomeAt ? welcomeAt : gen.startedAt;
  if (making) stepDone[3] = true;
  const stepPending = [productReading, false, false, making, false, false];
  // Step 1 stays open (for the optional context) until the seller opens step 2, unless a hook is already in.
  // After an Analyze click it stays open even when a hook is already in: the seller may still type context.
  // A description typed without a link (founder 2026-12-07) also holds step 1 open until Send or another tab: it is
  // saved on blur, which must not jump away while the seller is still adding to it.
  const holdProduct = ((!stepDone[1] || analyzedHere === run.id) && productOk !== run.id && !job?.error && Boolean(run.product?.brief || productReading))
    || (!run.product?.brief && !productReading && Boolean(run.productNotes?.trim()) && productOk !== run.id && !appStepPassed(run.id));
  const current = holdProduct ? 1 : stepDone.findIndex((d) => !d) + 1 || stepDone.length; // 1-based; all done = last step
  /** Generate: the hook clip and the demo plan start together; step 5 opens while both run. */
  const startGenerate = (note?: string) => {
    // The welcome is for the first hook only: a hook they make again (Redo, Generate) never repeats it (Codex 2026-12-21).
    setWelcome(false);
    if (gen.busy) return;
    setPicked([5]);
    void gen.generate(note);
    // A link still being read replaces the script when it lands, so the plan is written after it.
    if (!productReading && run.script?.shots.length && run.script.refId === (run.sourceRefId ?? null)) return;
    wantPlan.current = run.id;
    if ((run.product?.brief || run.productNotes?.trim()) && !productReading && !planningHere) void writePlan();
  };
  const host = (() => {
    try { return job ? new URL(/^https?:\/\//i.test(job.url) ? job.url : `https://${job.url}`).hostname.replace(/^www\./, "") : undefined; } catch { return job?.url; }
  })();
  const ch = hook.face?.kind === "character" ? characterById(hook.face.id) : null;
  const facePhoto = ch ? ch.view : hook.face?.kind === "photo" ? `/api/media/${hook.face.mediaId}` : null;
  // The open step: the user's choice, else the first unfinished one. Finishing a step clears the choice (moves on).
  // Phones: steps 5 and 6 are on the computer, so step 4 (the hook, Save to phone) stays the open one instead
  // (Codex 2026-12-01: Generate opened step 5, hiding the hook as it was made).
  const openSteps = (() => {
    const want = picked ?? [current];
    return newFlow && want.some((n) => n >= 5) ? [...new Set([...want.filter((n) => n < 5), 4])] : want;
  })();
  // Computer (founder 2026-12-07, like hooked.so): the steps are tabs, one open at a time, in any order; each step's
  // contents and buttons stay as they were. The step asked for last wins; with none, the first unfinished one, so
  // finishing a step still moves on by itself.
  const tabStep = openSteps[openSteps.length - 1] ?? current;
  // Computer (founder 2026-12-07): finishing a step stays on that step; only making the hook moves on (to Demo). So the
  // tab first shown is pinned, and the "step done, move on" calls below keep the pick on a computer (stayOnComputer).
  if (!newFlow && !picked) setPicked([tabStep]);
  const pickTab = (n: number) => {
    // Opening any other step moves on from step 1 (it no longer holds itself open for the optional context), so
    // finishing that step later never jumps back to step 1.
    if (n !== 1 && holdProduct) setProductOk(run.id);
    setPicked([n]);
  };
  const faceName = hook.face?.kind === "character" ? characterById(hook.face.id)?.name : hook.face?.kind === "photo" ? "Your photo" : hook.face?.kind === "described" ? hook.face.text : undefined;
  const stepSummary = [
    productReading ? host : run.product?.brief.name ?? run.productNotes?.trim().split("\n")[0]?.slice(0, 60),
    (source ? (source.author ? `Hook from @${source.author}` : source.title) : undefined) ?? (hook.source === "describe" && hook.describeReady ? hook.describe : undefined),
    faceName,
    hook.generated ? "Hook ready" : undefined,
    hasDemo ? (run.demo.mode === "clips" ? `${demoClips(run).filter((c) => clipSrc(c)).length} ${demoClips(run).filter((c) => clipSrc(c)).length === 1 ? "clip" : "clips"}` : "Demo added") : undefined,
    soundPieces(run, videoLen).length > 1 ? `${soundPieces(run, videoLen).length} sounds` : soundPieces(run, videoLen)[0]?.name,
  ];

  /* ----- Clip editing, shared by the hook and every demo clip ----- */
  const patchText = (tid: string, patch: Partial<TextLayer>) => {
    liveTexts((t) => t.map((x) => (x.id === tid ? { ...x, ...patch } : x)));
    commitTexts();
  };
  const addText = (afterId: string | null, [ws, we]: [number, number], text = "", template?: TextLayer, look?: Partial<TextLayer>) => {
    liveTexts((t) => {
      const i = afterId ? t.findIndex((x) => x.id === afterId) : -1;
      // Same look and spot as the subtitle it follows (the row's own "+", else the one before it in the video).
      const base = template ?? t[i] ?? lookBefore(t, ws);
      // Only nudge it down when it would sit on top of that subtitle at the same time.
      const overlaps = base && base.start < we - 0.01 && base.end > ws + 0.01;
      const item: TextLayer = base
        ? { ...base, id: uid(), text, start: ws, end: we, y: overlaps && !template ? Math.min(90, base.y + 12) : base.y }
        : { id: uid(), text, start: ws, end: we, x: 50, y: TEXT_Y.top, size: NEW_TEXT_SIZE, font: NEW_TEXT_FONT, color: "#ffffff", style: DEFAULT_TEXT_STYLE };
      // A look picked before the text existed (the phone's Add text sheet, founder 2027-01-02).
      const made = look ? { ...item, ...look } : item;
      return i >= 0 ? [...t.slice(0, i + 1), made, ...t.slice(i + 1)] : [...t, made];
    });
    commitTexts();
  };
  /** "Apply to all": every subtitle takes this one's look and position (font, colours, style, size, x, y). */
  const applyTextToAll = (tid: string) => {
    liveTexts((t) => {
      const src = t.find((x) => x.id === tid);
      if (!src) return t;
      return t.map((x) => (x.id === tid ? x : { ...x, font: src.font, color: src.color, style: src.style, second: src.second, size: src.size, x: src.x, y: src.y }));
    });
    commitTexts();
  };
  const removeText = (tid: string) => {
    liveTexts((t) => t.filter((x) => x.id !== tid));
    commitTexts();
  };
  const setParts = (clipId: string, parts: Part[], hold = false) => {
    const change = partsChange(run, source, clipId, parts, hold);
    if (!change) return;
    if (clipId === "hook") save(change);
    else save({ demo: change.demo, texts: change.texts });
  };
  /** Several selected things deleted at once (edit-ops deleteSelection): one save, one Undo. */
  const deleteMany = (textIds: string[], pieces: { seg: string; part: string }[], hold = false) => save(deleteSelection(run, source, textIds, pieces, hold));
  /** A generated hook goes in (new, or picked from My files with `extra` = the hook and character it was made from).
   *  The hook's length changes: texts follow (a text over the whole hook keeps covering it). The old one is kept in versions. */
  const applyGenerated = (generated: NonNullable<Run["hook"]["generated"]>, text: string, extra: Partial<Run["hook"]> = {}, sourceRefId?: string | null, blankText = false) => {
    // A newer hook choice: an upload still being read is dropped (Codex 2026-12-21).
    hookUploadSeq.current++;
    const sp = speedOf(hook.adjust);
    const nextSpeed = "adjust" in extra ? speedOf(extra.adjust) : sp;
    const end = ms(generated.seconds / nextSpeed);
    // No hook in the video (none yet, or deleted): the new one goes in front, everything moves later by its length.
    const out = !hookIn(run);
    const room = out ? roomForHook(run, end, texts) : null;
    const moved = room
      ? (room.texts ?? texts)
      : retimeTexts(texts, 0, { start: 0, end: hookSeg.len * sp, speed: sp }, { start: 0, end: generated.seconds, speed: nextSpeed });
    const base = out ? undefined : moved.find((x) => x.id === "hook");
    // No hook text on the timeline yet: the seller's own words saved on the hook win over the suggested line (Codex
    // 2026-12-03); the default and the picked hook's caption and title were never theirs.
    const own = hook.text && ![DEFAULT_HOOK_TEXT, source?.recipe?.onScreenText?.[0]?.text, source?.title].includes(hook.text) ? hook.text : "";
    const item: TextLayer = base
      ? { ...base, text: blankText ? "" : base.text && base.text !== DEFAULT_HOOK_TEXT ? base.text : text }
      : hookTextItem(hook, blankText ? "" : own || text, end);
    const versions = hook.generated && (hook.generated.src !== generated.src || hook.generated.at !== generated.at) ? [...(hook.versions ?? []), hook.generated].slice(-50) : hook.versions;
    save({
      ...(sourceRefId !== undefined ? { sourceRefId } : {}),
      // A new hook video may have another shape: its place starts again at Full (Codex 2026-11-29).
      hook: { ...hook, ...extra, generated, versions, start: 0, end: generated.seconds, // The reel's moment: the one given (My files brings its own video's), else kept, else this hook's times when it is the first.
      refStart: "refStart" in extra ? extra.refStart : hook.refStart ?? (hook.generated ? undefined : hook.start), refEnd: "refEnd" in extra ? extra.refEnd : hook.refEnd ?? (hook.generated ? undefined : hook.end), parts: undefined, text: item.text, removed: undefined, place: undefined },
      ...(room ? { demo: room.demo } : {}),
      texts: [item, ...moved.filter((x) => x.id !== "hook")],
    });
  };
  /**
   * Files already uploaded (My files, the phone) go on top of clip `clipId`, over the whole clip, as many as fit. Applied
   * to the latest run and saved at once (no shared timer), so the caller knows they are saved. `added` is how many went
   * on; null when nothing could be added or the save failed (then nothing stays).
   */
  const addLayersFrom = async (clipId: string, media: { mediaId: string; kind: "video" | "image"; name: string }[]): Promise<{ added: number; placed: string[] } | null> => {
    const len0 = timeline(runRef.current ?? run, source).find((x) => x.id === clipId)?.len;
    if (len0 === undefined) return null;
    let made: ClipLayer[];
    try { made = await Promise.all(media.map((m) => layerFromMedia(m, len0))); } catch { setToast("Couldn't add it. Try again."); return null; }
    const cur = runRef.current;
    const seg = cur && timeline(cur, source).find((x) => x.id === clipId);
    if (!cur || !seg) return null;
    const list = (clipId === "hook" ? cur.hook.layers : demoClips(cur).find((c) => c.id === clipId)?.layers) ?? [];
    // Over the whole clip: stored longer, so a clip made longer later is still covered (fitLayers cuts it).
    const take = made.slice(0, Math.max(0, MAX_LAYERS - list.length)).map((l) => (l.end >= seg.len - 0.001 ? { ...l, end: l.kind === "video" && l.seconds ? l.seconds : 600 } : l));
    const left = media.length - take.length;
    if (take.length) {
      const put = (r: Run, layers: ClipLayer[] | undefined): Run => (clipId === "hook" ? { ...r, hook: { ...r.hook, layers } } : { ...r, demo: { ...r.demo, clips: demoClips(r).map((c) => (c.id === clipId ? { ...c, layers } : c)) } });
      const next = put(cur, [...list, ...take]);
      runRef.current = next;
      setRun((r) => (r ? put(r, [...((clipId === "hook" ? r.hook.layers : demoClips(r).find((c) => c.id === clipId)?.layers) ?? []), ...take].slice(0, MAX_LAYERS)) : r));
      // The full editor, if open, makes this its own Undo step.
      setLayersAdded((n) => n + 1);
      const saved = await patchRun(id, { hook: next.hook, demo: next.demo, texts: runTexts(next), project: null });
      // Not saved yet: it stays (the save is retried in the background, Codex 2026-11-29: taking it off could be undone
      // by that retry); the phone note is kept until a later check finds it saved.
      if (!saved) return null;
    }
    // Says exactly how many went on (Codex 2026-11-29).
    setToast(left > 0 ? `${take.length ? `${take.length} added. ` : ""}A clip holds up to ${MAX_LAYERS} photos and videos.` : take.length > 1 ? `${take.length} added on top` : "Added on top");
    return { added: take.length, placed: take.map((l) => l.mediaId) };
  };
  /** The phone's videos for clip `clipId`: on top of it. Each note placed once; cleared only once saved. Returns how
   *  many went on (the QR panel's count). */
  const placeLayerPhone = async (clipId: string, list: { key: string; mediaId: string; seconds: number | null }[]): Promise<number> => {
    const clear = async (keys: string[]) => {
      if (!keys.length) return;
      const res = await fetch(`/api/runs/${id}/phone-inbox`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ keys }) }).catch(() => null);
      if (res?.ok) keys.forEach((k) => donePhone.current.delete(k));
    };
    // A note whose save failed at first and went through on a background retry: done now (Codex 2026-11-29).
    const cur1 = runRef.current ?? run;
    const onTop = new Set([...(cur1.hook.layers ?? []), ...demoClips(cur1).flatMap((c) => c.layers ?? [])].map((l) => l.mediaId));
    const retried = list.filter((x) => layerPhone.current.has(x.key) && !donePhone.current.has(x.key) && onTop.has(x.mediaId));
    if (retried.length && (await waitRunSaves(id))) retried.forEach((x) => donePhone.current.add(x.key));
    // A note being placed right now (the other QR panel's check) is neither placed again nor cleared (Codex 2026-11-29).
    const fresh = list.filter((x) => !placedPhone.current.has(x.key) && !layerPhone.current.has(x.key));
    if (!fresh.length) { await clear(list.filter((x) => donePhone.current.has(x.key)).map((x) => x.key)); return 0; }
    fresh.forEach((x) => layerPhone.current.add(x.key));
    // A video already in the video (on top of a clip, or a clip) is not added twice.
    const cur = runRef.current ?? run;
    const inVideo = new Set([...(cur.hook.layers ?? []), ...demoClips(cur).flatMap((c) => c.layers ?? [])].map((l) => l.mediaId).concat(demoClips(cur).map((c) => c.mediaId ?? "")));
    const place = fresh.filter((x) => !inVideo.has(x.mediaId));
    setLibraryKey((k) => k + 1);
    const done = place.length ? await addLayersFrom(clipId, place.map((x) => ({ mediaId: x.mediaId, kind: "video" as const, name: "Phone video" }))) : { added: 0, placed: [] as string[] };
    // Not saved yet: kept as placed (not placed twice), not cleared; after a reload it is found in the video and cleared.
    if (!done) return 0;
    // Done: the ones on top now and the ones already in the video. One that did not fit stays in the inbox (it comes
    // back after a reload, when there may be room; Codex 2026-11-29).
    fresh.filter((x) => inVideo.has(x.mediaId) || done.placed.includes(x.mediaId)).forEach((x) => donePhone.current.add(x.key));
    await clear(list.filter((x) => donePhone.current.has(x.key)).map((x) => x.key));
    return done.added;
  };
  /** A layer QR panel opened or closed. */
  const layerPhoneShown = (clipId: string, on: boolean) => {
    if (on) layerPhoneOwner.current = clipId;
    else if (layerPhoneOwner.current === clipId) layerPhoneOwner.current = null;
  };

  const clipEditor = (seg: Seg, onWide?: (open: boolean) => void) => (
    <ClipEditor
      key={seg.id}
      onWide={onWide}
      seg={seg}
      texts={texts}
      onParts={(parts) => setParts(seg.id, parts)}
      onAdjust={(a) => liveAdjust(seg.id, a)}
      onPieceAdjust={(partId, a) => livePieceAdjust(seg.id, partId, a)}
      onLayers={(layers) => liveLayers(seg.id, layers)}
      onPlace={(p) => livePlace(seg.id, p)}
      onAddLayer={(l) => liveLayers(seg.id, (cur) => (cur.length >= MAX_LAYERS ? cur : [...cur, l]))}
      onLayerFiles={() => openLayerFiles(seg.id)}
      layerPhone={<PhonePanel runId={run.id} onClips={placePhoneClips} onShown={(on) => layerPhoneShown(seg.id, on)} />}
      onPatch={patchText}
      onAdd={addText}
      onRemove={removeText}
      onApplyAll={applyTextToAll}
    />
  );

  /* ----- Step 4: demo clips ----- */
  /** A text over one clip in the same look and spot as the subtitle before it in the video, so the video keeps one text style. */
  /** Puts an uploaded video into a demo clip. Texts after it move later by its length (or by the change, when replacing). */
  // Uploading into one shot (clip by clip) brings that shot's caption; the bulk Upload never does (founder 2026-11-23:
  // "we do that when selected clip by clip, not when i clicked upload").
  const fillClip = async (clipId: string, file: File, startClips?: DemoClip[], mode?: "single" | "clips") => placeClip(clipId, await clipFromFile(file), startClips, mode, true);
  const placeClip = (clipId: string, c: Awaited<ReturnType<typeof clipFromFile>>, startClips?: DemoClip[], mode?: "single" | "clips", withCaptions = false) => {
    setLibraryKey((k) => k + 1);
    const cur = runRef.current ?? run;
    if (cur.id !== id) return;
    const seconds = clipSeconds(c.length);
    const list = startClips ?? demoClips(cur);
    const clips = list.map((x) => (x.id === clipId ? { ...x, src: undefined, mediaId: c.mediaId ?? undefined, name: c.name, seconds, start: 0, end: seconds, parts: undefined, adjust: undefined, place: undefined } : x));
    const before = timeline(cur, null);
    const old = before.find((x) => x.id === clipId);
    const nextRun: Run = { ...cur, demo: { ...cur.demo, mode: mode ?? cur.demo.mode ?? "single", clips } };
    const now = timeline(nextRun, null).find((x) => x.id === clipId);
    let nextTexts = runTexts(cur);
    if (now && old) {
      nextTexts = retimeTexts(nextTexts, old.offset, { start: 0, end: old.len, speed: 1 }, { start: 0, end: now.len, speed: 1 });
    } else if (now) {
      const by = now.len - (old?.len ?? 0);
      nextTexts = nextTexts.map((t) => (t.start >= now.offset - 0.05 ? { ...t, start: ms(t.start + by), end: ms(t.end + by) } : t.end > now.offset + 0.05 && !old ? { ...t, end: ms(t.end + by) } : t));
    }
    // First video for a copied shot: its captions go on screen over it (editable like any text), one after another
    // ("1. ... / 2. ..." = two captions, each its share of the clip). Always the demo look (founder 2026-10-29):
    // the new-text look (TikTok Classic, white, thin black outline, 2026-12-23); only the position follows the viral video. To the millisecond: the first
    // starts on the clip's first frame, the last ends on its last, no gap between them.
    const suggested = list.find((x) => x.id === clipId)?.text;
    if (withCaptions && now && !old && suggested) {
      const captions = suggested.split(/\s+\/\s+/).map((t) => t.trim()).filter(Boolean);
      const each = now.len / captions.length;
      const edge = (k: number) => (k === captions.length ? ms(now.offset + now.len) : ms(now.offset + k * each));
      nextTexts = [...nextTexts, ...captions.map((t, k): TextLayer => ({
        id: uid(), text: t, start: edge(k), end: edge(k + 1),
        x: 50, y: viralCaptionY(), size: NEW_TEXT_SIZE, font: NEW_TEXT_FONT, color: "#ffffff", style: DEFAULT_TEXT_STYLE, second: "#000000",
      }))];
    }
    save({ demo: nextRun.demo, texts: nextTexts });
    // Now, not after the next render: clips landing right behind this one build on it.
    runRef.current = { ...cur, demo: nextRun.demo, texts: nextTexts };
  };
  /** Where the stolen video puts its demo captions (top, center or bottom), from its analysis; center when unknown. */
  const viralCaptionY = (): number => {
    const position = (((source?.recipe?.onScreenText ?? []) as { position?: string }[]).slice(1).find((x) => x.position)?.position ?? "").toLowerCase();
    return position.includes("bottom") ? TEXT_Y.bottom : position.includes("top") ? TEXT_Y.top : TEXT_Y.center;
  };
  /** "Upload your demo" with one or more videos: one = a single demo, several = clips 1..N in file-name order (IMG_001, IMG_002...).
   *  `at` = insert before this demo clip (the editor's + Clips at the playhead); default at the end. Texts from there on move later. */
  const addVideos = async (files: File[], at?: number) => {
    const sorted = [...files].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }));
    const ups = await Promise.all(sorted.map((f) => clipFromFile(f)));
    setLibraryKey((k) => k + 1);
    const count = demoClips(runRef.current ?? run).length;
    const added: DemoClip[] = ups.map((c, i) => {
      const seconds = clipSeconds(c.length);
      return { id: uid(), label: `Clip ${count + i + 1}`, mediaId: c.mediaId ?? undefined, name: c.name, seconds, start: 0, end: seconds };
    });
    insertClips(added, at);
  };
  /**
   * Several videos at once: the shots still to film take them first (from shot `from`, then wrapping round), extras
   * become new clips. Up to 3 upload together; each lands as soon as those before it have, so the order holds and
   * the seller sees them arrive. `landed(i)`: file i is in.
   */
  const fillShots = async (files: File[], from?: string, landed?: (i: number) => void, signal?: AbortSignal) => {
    const empty = demoClips(runRef.current ?? run).filter((c) => !clipSrc(c));
    const at = Math.max(0, empty.findIndex((c) => c.id === from));
    const slots = [...empty.slice(at), ...empty.slice(0, at)];
    let active = 0;
    const waiting: (() => void)[] = [];
    const uploads = files.map((f) => new Promise<Awaited<ReturnType<typeof clipFromFile>>>((resolve, reject) => {
      const go = () => {
        if (signal?.aborted) return reject(signal.reason);
        active++;
        clipFromFile(f, signal).then(resolve, reject).finally(() => { active--; waiting.shift()?.(); });
      };
      if (active < 3) go(); else waiting.push(go);
    }));
    // A failure surfaces when its turn comes; the ones after it must not count as unhandled meanwhile.
    uploads.forEach((u) => u.catch(() => undefined));
    for (let i = 0; i < files.length; i++) {
      const c = await uploads[i];
      // Start over or Cancel: a clip that finished anyway does not land.
      if (signal?.aborted) return;
      if (i < slots.length) placeClip(slots[i].id, c);
      else {
        setLibraryKey((k) => k + 1);
        const seconds = clipSeconds(c.length);
        const count = demoClips(runRef.current ?? run).length;
        insertClips([{ id: uid(), label: `Clip ${count + 1}`, mediaId: c.mediaId ?? undefined, name: c.name, seconds, start: 0, end: seconds }]);
      }
      landed?.(i);
    }
  };
  /**
   * Videos sent from the phone (Upload from phone): placed like several videos from the computer, in the order the
   * phone picked them: the shots still to film first, then new clips. Each note is placed once.
   */
  /**
   * Clips placed in the shots still empty, starting at slot `from` (then wrapping round); more clips than empty slots
   * become new clips at the end, with no instruction (founder 2026-11-27).
   */
  const placeInSlots = (got: Awaited<ReturnType<typeof clipFromFile>>[], from?: string | null) => {
    const all = demoClips(runRef.current ?? run);
    const empty = all.filter((c) => !clipSrc(c));
    const start = from ? all.findIndex((c) => c.id === from) : -1;
    // The chosen slot itself first, even if it already has a clip (replaced), then the empty ones after it.
    const target = start >= 0 ? all[start] : null;
    const rest = target ? [...empty.filter((c) => all.indexOf(c) > start), ...empty.filter((c) => all.indexOf(c) < start)].filter((c) => c.id !== target.id) : empty;
    const slots = target ? [target, ...rest] : rest;
    got.forEach((c, i) => {
      if (i < slots.length) placeClip(slots[i].id, c);
      else {
        const seconds = clipSeconds(c.length);
        const count = demoClips(runRef.current ?? run).length;
        insertClips([{ id: uid(), label: `Clip ${count + 1}`, mediaId: c.mediaId ?? undefined, name: c.name, seconds, start: 0, end: seconds }]);
      }
    });
  };
  /** Clips into these shots, in order (the phone editor picks them when the upload starts, skipping shots already
   *  uploading). A shot that was filled or removed meanwhile, and any extra clip, goes in at the end (never lost). */
  const placeInto = (got: Awaited<ReturnType<typeof clipFromFile>>[], slots: string[]): string[] => {
    const free = (sid: string) => demoClips(runRef.current ?? run).some((c) => c.id === sid && !clipSrc(c));
    const placed: string[] = [];
    got.forEach((c, i) => {
      if (i < slots.length && free(slots[i])) { placeClip(slots[i], c); placed.push(slots[i]); }
      else {
        const seconds = clipSeconds(c.length);
        const count = demoClips(runRef.current ?? run).length;
        insertClips([{ id: uid(), label: `Clip ${count + 1}`, mediaId: c.mediaId ?? undefined, name: c.name, seconds, start: 0, end: seconds }]);
      }
    });
    return placed;
  };
  const placePhoneClips = async (list: { key: string; mediaId: string; seconds: number | null }[]): Promise<number | void> => {
    if (layerPhoneOwner.current) return placeLayerPhone(layerPhoneOwner.current, list);
    // One placement at a time: a check while another is still placing (a QR panel shown again) leaves the notes for the
    // next check, so two never fill the same clip (Codex 2026-12-13).
    if (placingPhone.current.size) return 0;
    // Already in the video (placed before a reload, or a note sent twice; also a video on top of a clip): only cleared,
    // never placed again (Codex).
    // The slot chosen when this upload came in, even if another slot's QR opens while it loads (Codex 2026-11-29).
    const target = phoneTarget.current;
    const slot = target?.id ?? null;
    const cur0 = runRef.current ?? run;
    const inVideo = new Set([...demoClips(cur0).map((c) => c.mediaId), ...[...(cur0.hook.layers ?? []), ...demoClips(cur0).flatMap((c) => c.layers ?? [])].map((l) => l.mediaId)].filter(Boolean));
    // A note taken for a layer and not saved yet (or one that did not fit) is the layer's: never placed or cleared here.
    const mine = list.filter((x) => !layerPhone.current.has(x.key) || donePhone.current.has(x.key));
    const fresh = mine.filter((x) => !placedPhone.current.has(x.key) && !inVideo.has(x.mediaId));
    const clear = async (keys: string[]) => {
      if (!keys.length) return;
      const res = await fetch(`/api/runs/${id}/phone-inbox`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ keys }) }).catch(() => null);
      // Not cleared: these notes come back on the next check and are cleared then (they are in the video already).
      if (!res?.ok) keys.forEach((k) => placedPhone.current.delete(k));
    };
    if (!fresh.length) {
      // A failed save that went through since: counted now. One the page dropped meanwhile (reloaded without it, another
      // tab saved first): placed again on the next check, never cleared unplaced (Codex 2026-12-13).
      const waiting = mine.filter((x) => unsavedPhone.current.has(x.key));
      let saved = 0;
      if (waiting.length && (await waitRunSaves(id))) {
        const now = runRef.current ?? run;
        const has = new Set(demoClips(now).map((c) => c.mediaId).filter(Boolean));
        waiting.forEach((x) => { if (!unsavedPhone.current.delete(x.key)) return; if (has.has(x.mediaId)) saved++; else placedPhone.current.delete(x.key); });
      }
      const gone = new Set(waiting.filter((x) => !placedPhone.current.has(x.key)).map((x) => x.key));
      await clear(mine.filter((x) => !placingPhone.current.has(x.key) && !unsavedPhone.current.has(x.key) && !gone.has(x.key)).map((x) => x.key));
      return saved;
    }
    fresh.forEach((x) => { placedPhone.current.add(x.key); placingPhone.current.add(x.key); });
    // The chosen clip is taken now, before any wait: a check running at the same time (a QR panel shown again) puts its
    // video in a new clip, and a video that comes in later is a new clip, never a replace of this one (founder 2026-12-13:
    // two videos picked together landed 15 s apart and the second replaced the first).
    if (target && phoneTarget.current === target) phoneTarget.current = null;
    try {
      const got = await Promise.all(fresh.map((x) => (x.seconds ? Promise.resolve({ mediaId: x.mediaId, name: "Phone video", kind: "video" as const, offset: 0, length: x.seconds }) : clipFromAsset({ mediaId: x.mediaId, name: "Phone video", kind: "video" }))));
      setPicked((p) => Array.from(new Set([...(p ?? openSteps), 5])));
      setLibraryKey((k) => k + 1);
      placeInSlots(got, slot);
      // Cleared only once the clips are saved; a failed save keeps the notes until a later save goes through (Codex).
      if (!(await waitRunSaves(id))) { fresh.forEach((x) => unsavedPhone.current.add(x.key)); return 0; }
      await clear(mine.filter((x) => fresh.includes(x) || (!placingPhone.current.has(x.key) && !unsavedPhone.current.has(x.key))).map((x) => x.key));
      return fresh.length;
    } catch (e) {
      // Not placed (its video could not be read): the next check tries it again, into the clip it was meant for.
      fresh.forEach((x) => placedPhone.current.delete(x.key));
      if (target && !phoneTarget.current) phoneTarget.current = target;
      throw e;
    } finally {
      fresh.forEach((x) => placingPhone.current.delete(x.key));
    }
  };
  /** Puts demo clips in before demo clip `at` (default: the end). Texts from there on move later by their length. */
  const insertClips = (added: DemoClip[], at?: number) => {
    const cur = runRef.current ?? run;
    if (cur.id !== id) return;
    // Texts and sounds from the insert point on move with what comes after (edit-ops insertClipsChange).
    const change = insertClipsChange(cur, added, at);
    save(change);
    runRef.current = { ...cur, ...change };
  };
  /** Move a demo clip to position `to`. Texts that sit on that clip (or any moved clip) go with it; texts across several clips keep their time. */
  const moveClip = (clipId: string, to: number) => {
    const clips = demoClips(run);
    const from = clips.findIndex((c) => c.id === clipId);
    if (from < 0 || to < 0 || to >= clips.length || to === from) return;
    const next = [...clips];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    reorderClips(next);
  };
  /** A tile dropped on another: it takes that clip's place and that clip and the ones after it move one to the right
   *  (founder 2026-11-03, was a swap). Texts go with their clips. */
  const swapClips = (a: string, b: string) => {
    const clips = demoClips(run);
    // A cut clip's halves move together, and go in front of the whole tile they were dropped on.
    const moving = clipGroup(clips, a), target = clipGroup(clips, b)[0];
    if (!moving.length || !target || moving.includes(target)) return;
    const next = clips.filter((c) => !moving.includes(c));
    next.splice(next.indexOf(target), 0, ...moving);
    reorderClips(next);
  };
  /** Put the demo clips in this order. Texts that sit on one clip go with it; texts across several clips keep their time. */
  const reorderClips = (next: DemoClip[]) => {
    const before = timeline(run, null);
    const after = timeline({ ...run, demo: { ...run.demo, clips: next } }, null);
    const nextTexts = texts.map((x) => {
      const home = before.find((g) => g.id !== "hook" && x.start >= g.offset - 0.01 && x.end <= g.offset + g.len + 0.01);
      const now = home && after.find((g) => g.id === home.id);
      if (!home || !now) return x;
      const d = now.offset - home.offset;
      return d ? { ...x, start: Math.round((x.start + d) * 1000) / 1000, end: Math.round((x.end + d) * 1000) / 1000 } : x;
    });
    save({ demo: { ...run.demo, mode: run.demo.mode ?? "clips", clips: next }, texts: nextTexts });
  };
  /** Editor drag: a clip goes just before clip `beforeId` (null = the end). A piece of a Cut clip becomes its own clip there. */
  const moveClipTo = (segId: string, partId: string, beforeId: string | null) => {
    const patch = moveClipPiece(run, texts, segId, partId, beforeId, uid());
    if (patch) save(patch);
  };
  const deleteClip = (clipId: string, hold = false) => save(removeDemoClip(run, clipId, texts, hold));
  /** Magnet off: put a demo clip at timeline time `to`, between its neighbours (the clip after it stays). Texts only on it move with it. */
  const shiftClip = (clipId: string, to: number) => {
    const i = segs.findIndex((x) => x.id === clipId);
    const seg = segs[i];
    if (!seg || seg.id === "hook") return;
    // The first clip (hook deleted) moves from the video's start.
    const prevEnd = i > 0 ? segs[i - 1].offset + segs[i - 1].len : 0;
    const next = segs[i + 1];
    const at = Math.max(prevEnd, next ? Math.min(to, next.offset - seg.len) : to);
    const d = at - seg.offset;
    if (Math.abs(d) < 0.01) return;
    const r = (x: number) => Math.round(x * 1000) / 1000;
    const clips = demoClips(run).map((c) => (c.id === clipId ? { ...c, gap: r(at - prevEnd) } : next && c.id === next.id ? { ...c, gap: r(next.offset - (at + seg.len)) } : c));
    save({ demo: { ...run.demo, clips }, texts: texts.map((x) => (x.id !== "hook" && x.start >= seg.offset - 0.05 && x.end <= seg.offset + seg.len + 0.05 ? { ...x, start: r(x.start + d), end: r(x.end + d) } : x)) });
  };
  /** Magnet back on: every empty space closes; texts after it move up with the clips. */
  const closeGaps = () => {
    const r = (x: number) => Math.round(x * 1000) / 1000;
    let next = texts;
    for (const g of [...segs].reverse()) {
      if (!g.gap) continue;
      const from = g.offset - g.gap;
      const m = (v: number) => (v >= g.offset - 0.05 ? v - g.gap : v > from ? from : v);
      next = next.map((x) => {
        const start = r(m(x.start));
        return { ...x, start, end: r(Math.max(start + 0.3, m(x.end))) };
      });
    }
    save({ demo: { ...run.demo, clips: demoClips(run).map((c) => (c.gap ? { ...c, gap: undefined } : c)) }, texts: next });
  };
  const resetDemo = () => {
    if (hasDemo && !confirm("Remove your demo clips?")) return;
    // A deleted hook comes back: with no demo it is the only thing left to play (texts move after it).
    if (hook.removed) save({ hook: { ...hook, removed: undefined }, demo: { ...run.demo, clip: null, mode: undefined, clips: [] }, texts: texts.map((x) => ({ ...x, start: ms(x.start + hookSeg.len), end: ms(x.end + hookSeg.len) })) });
    else save({ demo: { ...run.demo, clip: null, mode: undefined, clips: [] }, texts });
  };
  /** Puts a hook deleted in the editor back in front; everything after it moves later by its length. */
  const restoreHook = () => save({ hook: { ...hook, removed: undefined }, ...roomForHook(run, hookSeg.len, texts) });
  const resetHook = () => { hookUploadSeq.current++; save({ sourceRefId: null, hook: { ...hook, source: undefined } }); };
  /** Applies a change to the hook text item (if the user kept it). */
  const withHookText = (p: Partial<TextLayer>) => texts.map((x) => (x.id === "hook" ? { ...x, ...p } : x));

  // Shared by the computer's steps and the phone's screens (founder 2026-12-01: same logic, one screen per step on a phone).
  const productStep = (
              <ProductStep
                key={job?.error ? `failed:${job.url}` : "product"}
                product={run.product ?? null}
                reading={productReading}
                host={host}
                error={job?.error ?? null}
                failedUrl={job?.error ? job.url : undefined}
                onAnalyze={analyzeProduct}
                notes={run.productNotes ?? ""}
                files={run.productScreens ?? []}
                writing={planningHere}
                onAddFiles={async (files) => {
                  const ups = await Promise.all(files.map((f) => uploadFile(f, false)));
                  const cur = runRef.current ?? run;
                  save({ productScreens: [...(cur.productScreens ?? []), ...ups.map((u) => u.mediaId)].slice(0, 5) });
                }}
                onRemoveFile={(mediaId) => save({ productScreens: ((runRef.current ?? run).productScreens ?? []).filter((x) => x !== mediaId) })}
                onSend={(notes) => {
                  if (notes !== (run.productNotes ?? "")) save({ productNotes: notes });
                  // Send is the explicit click: with a clip picked, the script is rewritten with the new context.
                  if (run.sourceRefId || (hook.source === "describe" && hook.describeReady)) requestScript(notes);
                  setProductSent((n) => n + 1);
                  // Sent = done with this step: it closes and the next unfinished one opens (remembered on phones too).
                  passAppStep(run.id);
                  setProductOk(run.id);
                  setPicked(stayOnComputer);
                }}
                onSave={(notes) => {
                  if (notes !== ((runRef.current ?? run).productNotes ?? "")) save({ productNotes: notes });
                }}
              />
  );
  // Phone step 1 (phone plan 2027-01-01, founder-approved app-step mockup).
  const appStep = (
    <PhoneAppStep
      product={run.product ?? null}
      reading={productReading}
      host={host}
      error={job?.error ?? null}
      apps={apps}
      onRead={analyzeProduct}
      words={Boolean(run.productNotes?.trim() || run.productScreens?.length)}
      onUseApp={async (app) => {
        // Queued edits land first, so an older save can never bring the last app's words back; a save that failed (it
        // would retry later) stops the switch (Codex).
        if (!(await waitRunSaves(run.id))) return false;
        const res = await fetch(`/api/runs/${run.id}/product`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fromRun: app.runId, url: app.url }) }).catch(() => null);
        const u = res?.ok ? ((await res.json().catch(() => null)) as Run | null) : null;
        setAppsKey((k) => k + 1);
        if (!u?.product) return false;
        takeApp(u);
        // A site read still running belongs to the app before: forgotten, so its late answer never replaces this one
        // (Codex 2027-01-01, same as New app).
        productJobRef.current = null;
        setProductJob(null);
        // The hook may already be picked: the script is written again for this app.
        const cur = runRef.current;
        if (cur?.sourceRefId || (cur?.hook.source === "describe" && cur.hook.describeReady)) void writePlan();
        return true;
      }}
      onNewApp={async () => {
        if (!(await waitRunSaves(run.id))) return false;
        const res = await fetch(`/api/runs/${run.id}/product`, { method: "DELETE" }).catch(() => null);
        const u = res?.ok ? ((await res.json().catch(() => null)) as Run | null) : null;
        if (!u) return false;
        takeApp(u);
        // A site read still running belongs to the old app: forgotten now, not on the next render (Codex).
        productJobRef.current = null;
        setProductJob(null);
        setAppsKey((k) => k + 1);
        return true;
      }}
      onWords={(words) => {
        // The latest copy: a new app was just cleared, so the old words are already gone (Codex rule: no mixing).
        if (words !== ((runRef.current ?? run).productNotes ?? "")) save({ productNotes: words });
        const cur = runRef.current ?? run;
        if (cur.sourceRefId || (cur.hook.source === "describe" && cur.hook.describeReady)) requestScript(words);
        setProductSent((n) => n + 1);
      }}
    />
  );
  const sendDescribe = (describe: string) => {
    hookUploadSeq.current++;
    save({ hook: { ...hook, source: "describe", describe, describeReady: true } });
    // Done with the hook: phones move on; a computer stays on Hook (founder 2026-12-07).
    setPicked(stayOnComputer);
    requestScript();
  };
  const sendUpload = async () => {
    if (!staged) return;
    const mine = staged;
    const read = ++readSeq.current;
    setReading(true);
    await takeUpload(mine, ++hookUploadSeq.current);
    // Only the newest read ends "reading", and only this video is cleared (a newer one stays; Codex 2026-12-21).
    if (read === readSeq.current) setReading(false);
    setStaged((cur) => (cur?.id === mine.id ? null : cur));
  };
  const uploadPanel = (
                    <div className="space-y-3 border-t border-line p-4">
                      {staged ? (
                        <div className="flex items-center gap-3 rounded-xl border border-line p-2.5">
                          <MediaVideo src={`/api/media/${staged.mediaId}#t=0.5`} muted preload="metadata" className="h-[72px] w-[42px] rounded-md bg-ink object-cover" />
                          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{staged.title}</span>
                          <button type="button" onClick={() => { hookUploadSeq.current++; setStaged(null); }} className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-accent hover:bg-accent-tint">
                            Replace
                          </button>
                        </div>
                      ) : (
                        <UploadDrop onAdded={setStaged} />
                      )}
                      <NoteField
                        label="Additional context (optional)"
                        placeholder="What to keep or change, e.g. keep the shocked face, make it about my budgeting app"
                        value={hook.note ?? ""}
                        onSave={(note) => save({ hook: { ...hook, note } })}
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={!staged || reading}
                          onClick={() => void sendUpload()}
                          className="btn-primary px-4 py-2.5 text-[14px] disabled:opacity-50"
                        >
                          {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Use this hook"}
                        </button>
                      </div>
                    </div>
  );
  // Phones (founder 2026-12-21): Upload and Describe look like step 1 of /start, and the big bottom button uses the hook.
  const phoneUploadPanel = (
    <div className="space-y-5">
      {staged ? (
        <div className="flex items-center gap-3 rounded-xl border-2 border-accent bg-panel p-2.5">
          <MediaVideo src={`/api/media/${staged.mediaId}#t=0.5`} muted preload="metadata" className="h-16 w-11 rounded-lg bg-ink object-cover" />
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{staged.title}</span>
          {/* Not while it is read: the old upload could land after its replacement (Codex 2026-12-21). */}
          {!reading && <button type="button" onClick={() => setStaged(null)} className="px-2 py-1.5 text-[14px] font-bold text-accent">Replace</button>}
        </div>
      ) : (
        <UploadDrop big onAdded={setStaged} />
      )}
      <NoteField
        big
        label="What to keep or change (optional)"
        placeholder="e.g. keep the shocked face, make it about my app"
        value={hook.note ?? ""}
        rows={3}
        onSave={(note) => save({ hook: { ...hook, note } })}
      />
    </div>
  );
  const phoneDescribePanel = (
    <NoteField
      big
      label="Describe your hook"
      placeholder="e.g. I spit out my coffee at my laptop, then point at the screen"
      value={hook.describe ?? ""}
      rows={3}
      onText={(t) => { describeText.current = t; setDescribeHas(Boolean(t.trim())); }}
      onSave={(describe) => save({ hook: { ...hook, describe } })}
      chips={["Spit-take at the laptop, then point at the screen", "Jaw drop, cover mouth, look back at the laptop", "Slow turn to camera with a smug smile"]}
    />
  );
  const describePanel = (
                    <div className="border-t border-line p-4">
                      <NoteField
                        label="Describe your hook"
                        placeholder="e.g. I spit out my coffee looking at my laptop, then point at the screen"
                        value={hook.describe ?? ""}
                        rows={3}
                        onSave={(describe) => save({ hook: { ...hook, describe } })}
                        chips={["Spit-take at the laptop, then point at the screen", "Jaw drop, cover mouth, look back at the laptop", "Slow turn to camera with a smug smile"]}
                        submitLabel="Use this hook"
                        onSubmit={sendDescribe}
                      />
                    </div>
  );

  return (
    // Phones: fixed over the whole screen (bug 2026-12-31, QA demo account on a slowed Android: opening a video from
    // Videos, the app's top bar and tabs left ~7 s late and the whole step screen jumped up 66 px).
    <div className={phoneWidth ? "fixed inset-0 z-30 flex flex-col overflow-hidden bg-bg" : `card flex h-full flex-col overflow-hidden ${newDesk ? "bg-bg" : ""}`}>
      {/* Phones (founder 2026-12-01): one full screen per step, like an app; the same pieces as the computer's steps. */}
      {newFlow ? (
        <PhoneWizard
          wide={!phoneWidth}
          runId={run.id}
          title={run.title === "Untitled run" || run.title === "Untitled video" ? "" : run.title}
          done={stepDone}
          // Passed only by Next or Skip (a finished Analyze stays to show the result; Codex 2026-12-01), and remembered
          // on this device, so a reopened video does not ask again.
          productPassed={productOk === run.id || appStepPassed(run.id)}
          sent={productSent}
          onProductDone={() => { passAppStep(run.id); setProductOk(run.id); setPicked(undefined); }}
          appStep={appStep}
          hookTab={hook.source === "upload" || hook.source === "describe" ? hook.source : "library"}
          onHookTab={(t) => { hookUploadSeq.current++; save({ hook: { ...hook, source: t === "library" ? undefined : t } }); }}
          hookLibrary={<PhoneHookStep refs={refs} busyId={phonePicking} error={phonePickError} onOpenReel={() => setPhonePickError(null)}
            onMore={refCursor ? async () => { const p = await libraryMore(refCursor); setRefs(old => [...new Map([...p.items, ...(old ?? [])].map(r => [r.id,r])).values()]); setRefCursor(p.next); } : undefined}
            app={run.product?.brief ? { name: run.product.brief.name, text: [run.product.brief.oneLiner, ...(run.product.brief.features ?? [])].join(". ") } : null}
            onPick={(r) => {
              if (phonePicking) return;
              setPhonePicking(r.id); setPhonePickError(null);
              void pickHook(r).catch((e) => setPhonePickError(e instanceof Error ? e.message : "Couldn't load the hook. Try again.")).finally(() => setPhonePicking(null));
            }}
            onOwn={(kind) => { hookUploadSeq.current++; save({ hook: { ...hook, source: kind } }); }} />}
          uploadPanel={phoneUploadPanel}
          describePanel={phoneDescribePanel}
          // The bottom button on Upload and Describe: it uses the uploaded video or the typed words.
          hookAction={hook.source === "upload"
            ? { ready: Boolean(staged) && !reading, busy: reading, run: () => void sendUpload() }
            : hook.source === "describe"
              ? { ready: describeHas, busy: false, run: () => { if (describeText.current.trim()) sendDescribe(describeText.current.trim()); } }
              : null}
          picked={source ? { thumb: source.analysis?.segments[0]?.thumb ?? source.thumbUrl ?? null, text: source.recipe?.onScreenText?.[0]?.text?.trim() || source.title } : hook.source === "describe" && hook.describeReady && hook.describe?.trim() ? { thumb: null, text: hook.describe } : null}
          // Change clears the description too, so an old one never comes back on Describe (Codex 2026-12-01).
          onClearHook={() => { hookUploadSeq.current++; save({ sourceRefId: null, hook: { ...hook, source: undefined, describeReady: false } }); }}
          character={<CharacterStep inline face={hook.face ?? null} mode={hook.faceMode} onMode={(faceMode) => { setFaceEmpty(false); save({ hook: { ...hook, faceMode } }); }} onEmpty={setFaceEmpty}
            // The latest saved hook: a photo that lands after an upload keeps other changes (Codex 2026-12-21).
            onFace={(face) => save({ hook: { ...(runRef.current?.hook ?? hook), face } })}
            draft={faceDraft} onDraft={setFaceDraft} onBusy={setFaceUploading}
            onPending={(t) => { faceText.current = t ?? ""; setFacePending(Boolean(t)); }} />}
          // Phone: typed words not used yet, or a photo still uploading: never a hook with the old face (Codex 2026-12-21).
          facePending={hook.faceMode === "describe" && facePending}
          faceBusy={hook.faceMode === "upload" && faceUploading}
          onUseFace={() => { const text = faceText.current.trim(); if (text) { save({ hook: { ...hook, face: { kind: "described", text } } }); setFacePending(false); setFaceDraft(null); } }}
          // Upload or Describe open: only that kind of face counts, never the grid face from before (Make my hook would
          // make it with someone the seller just moved away from).
          ready={stepDone[1] && Boolean(hook.face) && (hook.faceMode !== "upload" || hook.face?.kind === "photo") && (hook.faceMode !== "describe" || (hook.face?.kind === "described" && !faceEmpty))}
          faceMode={hook.faceMode}
          gen={{ busy: making, error: gen.error, startedAt: makingSince }}
          onGenerate={() => startGenerate()}
          facePhoto={facePhoto}
          who={ch ? ch.name : "your character"}
          estimate={HOOK_ESTIMATE}
          // Removed from the timeline only (a demo-only video): the hook itself still exists, so it is still ready here.
          generated={hook.generated}
          // Not for a hook deleted from the timeline: making it again would put it back (Codex 2026-12-01).
          canRedo={stepDone[1] && Boolean(hook.face) && !hook.removed}
          // The note says what was wrong (goes into the next try). Never for a hook deleted from the timeline (Codex).
          onRedo={(note) => { if (stepDone[1] && hook.face && !hook.removed) startGenerate(note); }}
          useFace={ch ? `Use ${ch.name}` : hook.face?.kind === "photo" ? "Use your photo" : "Use this person"}
          pickedClip={source ? (source.mediaId ? `/api/media/${source.mediaId}` : hookCode(source) ? hookVideoUrl(source) : null) : null}
          pickedViews={source?.views ?? null}
          appName={run.product?.brief?.name ?? null}
          welcome={welcome}
          editor={(nav) => (
            <PhoneEditor key={loadKey} run={run} source={source} segs={segs} texts={texts} videoLen={videoLen}
              hookThumb={source?.analysis?.segments[0]?.thumb ?? source?.thumbUrl ?? null}
              nav={nav}
              views={source?.views ?? null}
              beforeExport={beforeExport}
              // Saved on the server already; only the page's copy needs it (My files).
              onExported={(x) => setRun((r) => (r?.id === run.id ? { ...r, exports: [...(r.exports ?? []), x] } : r))}
              snapRef={phoneEditorSnap}
              currentRun={() => runRef.current ?? run}
              onShotFiles={(cid) => { filesTarget.current = cid; setLayerPick(null); setShotFiles(true); setEditorFiles(true); setLibraryTab("uploads"); setLibraryOpen(true); }}
              onParts={(cid, parts) => setParts(cid, parts)}
              onSoundFiles={() => { setLayerPick(null); setSoundFiles(true); setEditorFiles(true); setLibraryTab("music"); setLibraryOpen(true); }}
              onHookFiles={() => { setLayerPick(null); setEditorFiles(true); setLibraryTab("generated"); setLibraryOpen(true); }}
              onOwnHook={(c) => {
                // The filmed video goes in first, then the AI hook leaves the timeline (kept in the run: Undo or a new
                // hook brings it back). In that order, so the video is never left empty.
                const cur = runRef.current ?? run;
                const seconds = clipSeconds(c.length);
                const change = insertClipsChange(cur, [{ id: uid(), label: "Your hook", mediaId: c.mediaId ?? undefined, name: c.name, seconds, start: 0, end: seconds }], 0);
                const mid: Run = { ...cur, ...change };
                const hookLen = hookIn(mid) ? timeline(mid, null).find((x) => x.id === "hook")?.len ?? 0 : 0;
                const gone = hookLen ? removeDemoClip(mid, "hook", runTexts(mid)) : { hook: mid.hook, demo: mid.demo, texts: runTexts(mid) };
                // Sounds after the hook moved later by the new video on insert; with the hook gone they move back by its
                // length, so they stay on the same clips as before (Codex 2027-01-01).
                const sounds = change.sounds && hookLen ? shiftSounds(change.sounds, hookLen, -hookLen) : change.sounds;
                save({ ...change, ...(sounds ? { sounds } : {}), hook: gone.hook, demo: gone.demo, texts: gone.texts });
              }}
              onRestore={(x) => { dropQueuedLayers(); save({ hook: x.hook, demo: x.demo, texts: x.texts, sounds: x.sounds, sound: null, ...(x.sourceRefId !== undefined ? { sourceRefId: x.sourceRefId } : {}) }); }}
              save={save}
              onAdjust={liveAdjust}
              // A shot removed meanwhile (Undo during the upload): the clip goes in at the end, never lost.
              onPlace={(cid, c) => (demoClips(runRef.current ?? run).some((x) => x.id === cid) ? placeClip(cid, c, undefined, undefined, true) : placeInto([c], []))}
              onPlaceMany={(cs, slots) => placeInto(cs, slots)}
              onPatchText={patchText}
              onAddText={addText}
              onRemoveText={removeText}
              onPieces={(sounds) => save({ sounds, sound: null })}
              // A sound that finished uploading joins the latest reel (the editor may have been left and opened again
              // meanwhile, its copy stale; Codex 2027-01-02).
              onAddSound={(piece) => {
                const cur = runRef.current ?? run;
                const len = videoLength(timeline(cur, source));
                const now = soundPieces(cur, len);
                save({ sounds: [...now, { ...piece, at: 0, end: len, row: now.length ? Math.max(...now.map((x) => x.row ?? 0)) + 1 : 0 }], sound: null });
              }}
              onFit={livePlace}
              onPieceAdjust={livePieceAdjust}
              onMoveClip={(cid, before) => reorderClips(moveClipBefore(demoClips(run), cid, before))}
              onDeleteClip={deleteClip}
              needsKind={needsProductKind(run, source)}
              onStartShots={(kind) => {
                const cur = runRef.current ?? run;
                if (demoClips(cur).length) return;
                // The answer to "What are you showing?" is saved with the shots it shaped (general steps in its words).
                const next = kind ? { ...cur, productKind: kind } : cur;
                save({ ...(kind ? { productKind: kind } : {}), demo: { ...cur.demo, mode: "clips", clips: shotList(source, next).map((x) => ({ ...x, id: uid() })) } });
              }} />
          )}
        />
      ) : (
      <>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <Link href="/studio" className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-muted hover:bg-raised hover:text-text">
          <ArrowLeft className="h-4 w-4" />
          Videos
        </Link>
        <TitleInput value={run.title === "Untitled run" ? "Untitled video" : run.title} onSave={(title) => save({ title })} />
        <SaveStatus id={run.id} />
        {/* Phones: My files is the bottom tab (its Use here could change the demo or sound, which is computer work). */}
        <button type="button" onPointerEnter={warmFiles} onFocus={warmFiles} onClick={() => { setLayerPick(null); setLibraryTab(undefined); setLibraryOpen(true); }} className="max-md:hidden flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-muted hover:bg-raised hover:text-text">
          <FolderOpen className="h-4 w-4" />
          My files
        </button>
        <button
          type="button"
          onClick={async () => {
            if (deleting.current || !confirm("Delete this run?")) return;
            deleting.current = true; setDeleteBusy(true);
            const response = await fetch(`/api/runs/${run.id}`, { method: "DELETE" }).catch(() => null);
            deleting.current = false; setDeleteBusy(false);
            if (!response?.ok) return setToast("Couldn't delete the video. Try again.");
            window.dispatchEvent(new CustomEvent("mavya:navigate", { detail: "/studio" }));
            router.push("/studio");
          }}
          className="rounded-lg p-2 text-soft hover:bg-raised hover:text-text"
          disabled={deleteBusy}
          aria-label="Delete video"
          title="Delete video"
        >
          {deleteBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </button>
        {/* Phones: export happens on a computer (founder 2026-12-01); the hook saves from step 4. */}
        <div className="max-md:hidden">
        <ExportButton
          run={run}
          beforeExport={beforeExport}
          ready={ready}
          onToast={setToast}
          // Saved on the server already; only the page's copy needs it (My files).
          onDone={(x) => setRun((r) => (r?.id === run.id ? { ...r, exports: [...(r.exports ?? []), x] } : r))}
        />
        </div>
      </header>

      {pickerOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-2 md:p-6" onClick={() => setPickerOpen(false)}>
          <div className="fade-in flex h-full max-h-[880px] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_24px_64px_rgba(15,23,42,0.25)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 pt-4 md:px-6 md:pt-5">
              <h2 className="text-[18px] font-extrabold tracking-tight">Choose a hook</h2>
              <button type="button" onClick={() => setPickerOpen(false)} className="rounded-lg p-1.5 text-soft hover:bg-raised hover:text-text" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            {/* Phones: less padding, so the hooks sit two side by side (Codex 2026-12-01). */}
            <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-3 md:px-6 md:pb-6">
              <SourcePicker onLoadMore={refCursor ? async () => { const p = await libraryMore(refCursor); setRefs(old => [...new Map([...p.items, ...(old ?? [])].map(r => [r.id,r])).values()]); setRefCursor(p.next); } : undefined} refs={refs} source={null} onRefsChange={setRefs} onPick={pickHook} onClear={() => undefined} />
            </div>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto xl:grid xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_400px] xl:overflow-hidden">
        <div className="shrink-0 xl:min-h-0 xl:overflow-y-auto">
          {/* Founder 2026-12-07: with one step on screen there is room, so the whole step column is 15% bigger (text,
              buttons, pictures alike). CSS zoom keeps clicks and drags on target (checked in Chrome). */}
          <div className="mx-auto max-w-[760px] px-8 [zoom:var(--step-zoom)]">
            {welcome && <WelcomeNote />}
            <StepTabs active={tabStep} done={stepDone} pending={stepPending} onPick={pickTab} />
            <Block n={1} title="Your product" done={stepDone[0]} pending={stepPending[0]} open={tabStep === 1} summary={stepSummary[0]} tab>
              {productStep}
            </Block>

            <Block n={2} title="Pick a hook that already works" done={stepDone[1]} open={tabStep === 2} summary={stepSummary[1]} tab>
              {!source && hook.source === "describe" && hook.describeReady && hook.describe?.trim() ? (
                <div className="flex items-center gap-4 rounded-2xl border border-line bg-panel p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-tint text-[22px] font-black leading-none text-accent">&ldquo;</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-soft">Your hook</div>
                    <div className="text-[14.5px] font-semibold">{hook.describe}</div>
                  </div>
                  <button type="button" onClick={() => save({ hook: { ...hook, describeReady: false } })} className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-accent hover:bg-accent-tint">
                    Change
                  </button>
                </div>
              ) : source ? (
                <>
                  <SourcePicker onLoadMore={refCursor ? async () => { const p = await libraryMore(refCursor); setRefs(old => [...new Map([...p.items, ...(old ?? [])].map(r => [r.id,r])).values()]); setRefCursor(p.next); } : undefined} refs={refs} source={source} onRefsChange={setRefs} onPick={pickHook} onClear={resetHook} />
                  {hook.source === "upload" && (
                    <NoteField
                      label="Additional context (optional)"
                      placeholder="What to keep or change, e.g. keep the shocked face, make it about my budgeting app"
                      value={hook.note ?? ""}
                      onSave={(note) => save({ hook: { ...hook, note } })}
                    />
                  )}
                </>
              ) : (
                // One box: the library is the main path; upload and describe open right below, on the same page.
                <div className="rounded-2xl border border-line bg-panel">
                  <div className="flex flex-wrap items-center gap-2.5 p-4">
                    <button type="button" onClick={() => setPickerOpen(true)} className="btn-primary px-4 py-2.5 text-[14px]">
                      Browse hooks
                    </button>
                    {(["upload", "describe"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={hook.source === m}
                        onClick={() => { hookUploadSeq.current++; save({ hook: { ...hook, source: hook.source === m ? undefined : m } }); }}
                        className={optionBtn(hook.source === m)}
                      >
                        {m === "upload" ? <Upload className="h-4 w-4" /> : <PenLine className="h-4 w-4" />}
                        {m === "upload" ? "Upload a video" : "Describe your own"}
                      </button>
                    ))}
                  </div>
                  {hook.source === "upload" && uploadPanel}
                  {hook.source === "describe" && describePanel}
                </div>
              )}
              {source?.analysis && (hook.generated
                ? <HookTiming duration={source.analysis.duration} start={hook.refStart ?? 0} end={hook.refEnd ?? 3} onChange={(refStart, refEnd) => save({ hook: { ...hook, refStart, refEnd } })} />
                : <HookTiming duration={source.analysis.duration} start={hook.start ?? 0} end={hook.end ?? 3} onChange={(start, end) => save({ hook: { ...hook, start, end } })} />)}
            </Block>

            <Block n={3} title="Choose your character" done={stepDone[2]} open={tabStep === 3} summary={stepSummary[2]} tab>
              <CharacterStep
                face={hook.face ?? null}
                mode={hook.faceMode}
                onMode={(faceMode) => save({ hook: { ...hook, faceMode } })}
                onFace={(face) => {
                  save({ hook: { ...hook, face } });
                  setPicked(stayOnComputer);
                }}
              />
            </Block>

            <Block n={4} title="Generate your hook" done={stepDone[3]} pending={stepPending[3]} open={tabStep === 4} summary={stepSummary[3]} tab>
              {hook.removed ? (
                <div className="space-y-3 text-[13px]">
                  <p className="text-muted">You deleted the hook in the editor, so the video starts on your demo.</p>
                  <button type="button" onClick={restoreHook} className="btn-primary px-4 py-2 text-[13px]">Put the hook back</button>
                </div>
              ) : (
              <>
              <LowHooksBar refresh={`${hook.generated?.at ?? ""}:${hooksSeen}`} onOpen={setLowOpen} />
              <GenerateStep
                run={run}
                source={source}
                seg={hookSeg}
                texts={texts}
                gen={{ ...gen, busy: making, startedAt: makingSince }}
                onGenerate={startGenerate}
                onUploadHook={async (f) => {
                  const c = await clipFromFile(f);
                  setLibraryKey((k) => k + 1);
                  if (!c.mediaId) throw Error("upload");
                  const cur = runRef.current ?? run;
                  if (cur.id !== id) return;
                  applyGenerated({ src: `/api/media/${c.mediaId}`, seconds: clipSeconds(c.length), at: new Date().toISOString() }, cur.script?.hookText || cur.hook.text);
                  // An uploaded hook counts as making it: on to Demo, like Generate, unless another tab was picked while it
                  // uploaded (founder and Codex 2026-12-07). Phones move on as before.
                  setPicked((p) => (p && p[p.length - 1] !== 4 ? p : newFlow ? undefined : [5]));
                }}
                onCheckLibrary={() => { setLayerPick(null); setLibraryTab("generated"); setLibraryOpen(true); }}
                onReplace={() => {
                  // Back to the start of this step (Generate hook, Upload, Check library). The hook stays in My files.
                  if (!hook.generated) return;
                  // The hook leaves the video (founder 2026-12-03: no empty hook slot): its texts go with it, later texts
                  // move up. The hook text's words and look stay on the hook for the next one.
                  const line = texts.find((x) => x.id === "hook");
                  const look = line ? { text: line.text, textX: line.x, textY: line.y, textSize: line.size, font: line.font as Run["hook"]["font"], color: line.color, textStyle: line.style } : {};
                  // No made hook any more: the reel's moment goes back on start/end, where Hook timing and generation read it.
                  const next = { ...hook, ...look, generated: undefined, versions: [...(hook.versions ?? []), hook.generated].slice(-50), start: hook.refStart, end: hook.refEnd, refStart: undefined, refEnd: undefined, parts: undefined, removed: undefined };
                  const rest = texts.filter((x) => x.id !== "hook");
                  save({ hook: next, texts: hookIn(run) ? cutOutTexts(rest, 0, hookSeg.len) : rest });
                }}
                onRegenerateText={run.product?.brief || run.productNotes?.trim() ? regenerateHookText : undefined}
                onPatch={patchText}
                onAdd={addText}
                onAdjust={(a) => liveAdjust("hook", a)}
                onPieceAdjust={(partId, a) => livePieceAdjust("hook", partId, a)}
                onLayers={(layers) => liveLayers("hook", layers)}
                onPlace={(p) => livePlace("hook", p)}
                onAddLayer={(l) => liveLayers("hook", (cur) => (cur.length >= MAX_LAYERS ? cur : [...cur, l]))}
                onLayerFiles={() => openLayerFiles("hook")}
                layerPhone={<PhonePanel runId={run.id} onClips={placePhoneClips} onShown={(on) => layerPhoneShown("hook", on)} />}
                onParts={(parts) => setParts("hook", parts)}
                onApplyAll={applyTextToAll}
                onRemove={removeText}
              />
              </>
              )}
            </Block>

            {/* Before step 5, not last: hidden on desktop, it must not move the list's last divider (Codex 2026-12-01). */}
            <PhoneLaterSteps />
            <Block n={5} title="Add your demo" phoneHidden done={stepDone[4]} open={tabStep === 5} summary={stepSummary[4]} tab>
              <DemoStep
                run={run}
                segs={segs}
                renderEditor={clipEditor}
                onFiles={async (files, from, landed, signal) => {
                  setPicked((p) => Array.from(new Set([...(p ?? openSteps), 5])));
                  await fillShots(files, from, landed, signal);
                }}
                copying={copyWaiting}
                onCheckLibrary={() => { setLayerPick(null); setLibraryTab("demos"); setLibraryOpen(true); }}
                notice={viralNotice}
                onOwn={() => { setViralNotice(null); save({ demo: { ...run.demo, mode: "clips", clips: [{ id: uid(), label: "Clip 1" }] } }); }}
                onClips={() => {
                  // Get viral script (founder 2026-11-27): always a real script for this app and this hook, never
                  // placeholder shots. It needs step 1 (website or description) and a hook.
                  if (!run.product?.brief && !run.productNotes?.trim()) return setViralNotice("Add your website or a description in step 1.");
                  if (!run.sourceRefId && !(run.hook.source === "describe" && run.hook.describe?.trim())) return setViralNotice("Pick a hook first (step 2).");
                  setViralNotice(null);
                  if (run.script?.shots.length && run.script.refId === (run.sourceRefId ?? null)) {
                    save({ demo: { ...run.demo, mode: "clips", clips: shotList(source, run).map((x) => ({ ...x, id: uid() })) } });
                    return;
                  }
                  // Written now (or already being written): the clips come in as soon as it lands.
                  copyPending.current = run.id;
                  setCopyWaiting(true);
                  if (!(planningHere || (productReading && wantPlan.current === run.id))) requestScript();
                }}
                onUpload={async (cid, f) => {
                  setPicked((p) => Array.from(new Set([...(p ?? openSteps), 5])));
                  await fillClip(cid, f);
                }}
                onRename={(cid, label) => save({ demo: { ...run.demo, clips: demoClips(run).map((c) => (c.id === cid ? { ...c, label } : c)) } })}
                onDelete={deleteClip}
                onMove={moveClip}
                onSwap={swapClips}
                onReset={resetDemo}
                phonePanel={<PhonePanel runId={run.id} onClips={placePhoneClips} remember />}
                onPhoneFor={(target) => { phoneTarget.current = target ? { id: target } : null; phoneAdded.set(run.id, { press: (phoneAdded.get(run.id)?.press ?? 0) + 1, n: 0 }); }}
                fallbackExamples={exampleShots(source)}
                onAddSlot={(nid) => insertClips([{ id: nid, label: `Clip ${demoClips(runRef.current ?? run).length + 1}` }])}
                onFilesFor={(target) => { setLayerPick(null); filesTarget.current = target; setLibraryTab(undefined); setLibraryOpen(true); }}
              />
            </Block>

            <Block n={6} title="Add sound" phoneHidden done={stepDone[5]} open={tabStep === 6} summary={stepSummary[5]} tab>
              <SoundStep run={run} source={source} segs={segs} texts={texts} videoLen={videoLen} onPieces={(sounds) => save({ sounds, sound: null })} />
            </Block>

            {LATER_STEPS && (
              <>
            <Block n={2} title="Make it about your product" done={Boolean(hook.face || hook.clip) && Boolean(hook.text)}>
              <FacePicker
                face={hook.face ?? null}
                hasOwnClip={Boolean(hook.clip)}
                onFace={(face) => save({ hook: { ...hook, face, clip: null } })}
                onOwnClip={async (f) => {
                  const clip = await clipFromFile(f);
                  setLibraryKey((k) => k + 1);
                  save({ hook: { ...hook, clip, face: null } });
                }}
              />
              <HookText
                run={run}
                onChange={(patch) => {
                  const p: Partial<TextLayer> = {};
                  if (patch.text !== undefined) p.text = patch.text;
                  if (patch.textPos) Object.assign(p, { x: 50, y: TEXT_Y[patch.textPos] });
                  let next = Object.keys(p).length ? withHookText(p) : texts;
                  // A hook text typed after the hook item was deleted brings it back.
                  if (patch.text && !next.some((x) => x.id === "hook")) next = [...next, ...runTexts({ ...run, texts: undefined, hook: { ...hook, ...patch } })];
                  save({ hook: { ...hook, ...patch }, texts: next });
                }}
              />
            </Block>

            <Block n={3} title="Show what it does" done={Boolean(run.demo.clip)}>
              <DemoPicker
                run={run}
                onClip={async (f) => {
                  const clip = await clipFromFile(f);
                  setLibraryKey((k) => k + 1);
                  save({ demo: { ...run.demo, clip } });
                }}
                onClear={() => save({ demo: { ...run.demo, clip: null } })}
                onFrame={(frame) => save({ demo: { ...run.demo, frame } })}
              />
            </Block>
              </>
            )}
          </div>
        </div>

        {/* Phones: no full-video preview or Edit video (founder 2026-12-01: editing happens on a computer); the hook shows in step 4. */}
        <aside className="flex shrink-0 flex-col items-center justify-center border-l border-line bg-raised p-6 max-md:hidden xl:min-h-0 xl:overflow-y-auto">
          <RunPreview run={run} source={source} texts={texts} hookCover={making && !hook.generated ? <Suspense fallback={<span className="absolute inset-0 bg-ink" />}><GenerateProgress photo={facePhoto} who={ch ? ch.name : "your character"} startedAt={makingSince} estimate={HOOK_ESTIMATE} /></Suspense> : undefined} />
          <button
            type="button"
            onClick={() => {
              claimPlayback("editor");
              setEditing(true);
            }}
            className={`${optionBtn(false)} mt-4`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Edit video
          </button>
        </aside>
      </div>
      </>
      )}
      {gen.outOfHooks && (
        <OutOfHooksDialog mode="out" onClose={() => { gen.closeOutOfHooks(); /* Closed without a new plan: back to Generate, not an empty Demo (Codex 2026-12-07). */ setPicked([4]); }} onDone={() => { const note = gen.outOfHooks?.note; gen.closeOutOfHooks(); setHooksSeen((k) => k + 1); startGenerate(note); }} />
      )}
      {lowOpen && <OutOfHooksDialog mode="low" initial={lowOpen} onClose={() => setLowOpen(null)} onDone={() => { setLowOpen(null); setHooksSeen((k) => k + 1); }} />}

      {libraryOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[45] bg-black/20" onClick={() => closeLibrary()}>
          {editorFiles && <BackEntry onClose={closeLibrary} box={libraryBox} />}
          <div ref={libraryBox} className="absolute bottom-3 right-3 top-3" onClick={(e) => e.stopPropagation()}>
            <Suspense fallback={<div className="shimmer h-full w-[420px] max-w-[calc(100vw-24px)] rounded-2xl" />}>
            <HistoryPanel
              run={run}
              refs={refs}
              refreshKey={libraryKey}
              // Phones: only what steps 2 to 4 use (hooks, characters, generated hooks); demo and sound are computer work.
              phoneTabs={newFlow && !shotFiles && !soundFiles}
              only={soundFiles ? "music" : undefined}
              initialTab={libraryTab}
              reuse={Boolean(layerPick) || shotFiles}
              onClose={() => closeLibrary()}
              onUseHook={(r) => {
                phoneEditorSnap.current?.();
                void pickHook(r, r.owner === "user" ? "upload" : "library").catch(() => setToast("Could not load the hook. Try again."));
                closeLibrary();
                setToast("Hook replaced");
              }}
              onUseFace={(face) => {
                phoneEditorSnap.current?.();
                save({ hook: { ...hook, face, faceMode: undefined } });
                closeLibrary();
                setToast("Character replaced");
              }}
              onUseGenerated={(g, from) => {
                phoneEditorSnap.current?.();
                // Steps 1 to 3 fill from the video it was made in: its viral hook, its character, and this generated hook.
                // The words do not come along: the hook text box is left empty (same look and spot) and step 3 opens to type them.
                applyGenerated(g, "", { refStart: from.hook.refStart ?? from.hook.start, refEnd: from.hook.refEnd ?? from.hook.end, face: from.hook.face ?? hook.face, source: from.hook.source, describe: from.hook.describe, describeReady: from.hook.describeReady, adjust: from.hook.adjust }, from.sourceRefId, true);
                // A computer stays on the tab it was on (founder 2026-12-07); phones show the hook text step.
                setPicked((p) => (newFlow ? [3] : p));
                closeLibrary();
                setToast("Hook replaced");
              }}
              onUseUpload={(assets) => {
                closeLibrary();
                // From a clip's camera menu: on top of that clip, not new clips.
                const onTop = layerPick;
                if (onTop) {
                  void addLayersFrom(onTop, assets.map((a) => ({ mediaId: a.mediaId, kind: a.kind === "image" ? "image" as const : "video" as const, name: a.name })));
                  return;
                }
                // One or several uploads (My files' multi-select): added at the end, in the order they were listed.
                // From a slot's From My files: that slot first, then the next empty ones; the rest at the end. Read now,
                // before the clips load, so a second pick meanwhile can't send these to its shot (Codex 2027-01-01).
                const target = filesTarget.current;
                filesTarget.current = null;
                // Still loading counts as uploading, so the phone editor's Save waits for these clips (Codex 2027-01-01).
                const loading = `files:${uid()}`;
                markUploads(id, [loading], true);
                void Promise.all(assets.map((asset) => clipFromAsset({ ...asset, kind: asset.kind === "image" ? "image" : "video" }))).then((cs) => {
                  phoneEditorSnap.current?.();
                  placeInSlots(cs, target);
                  // A computer stays on the tab it was on (founder 2026-12-07).
                  setPicked((p) => (newFlow ? [5] : p));
                  setToast(cs.length > 1 ? `${cs.length} clips added` : "Clip added");
                }).catch(() => setToast(assets.length > 1 ? "Couldn't add the clips. Try again." : "Couldn't add the clip. Try again.")).finally(() => markUploads(id, [loading], false));
              }}
              onUseDemo={(demo) => {
                // The demo becomes that one finished clip (its texts are in the picture), replacing every demo clip, so
                // one demo can go under many hooks. The old demo's texts go; the hook's stay.
                const mediaId = demo.src.split("/").pop();
                const seconds = clipSeconds(demo.seconds);
                const clip = { id: uid(), label: "Demo", mediaId, name: "Demo", seconds, start: 0, end: seconds };
                const demoStart = hookIn(run) ? hookSeg.len : 0;
                save({ demo: { ...run.demo, clip: null, mode: "single", clips: [clip] }, texts: texts.filter((x) => x.id === "hook" || x.start < demoStart - 0.05) });
                closeLibrary();
                setToast("Demo replaced");
              }}
              onUseSound={(p) => {
                phoneEditorSnap.current?.();
                // The sound is replaced by this one, under the whole video.
                save({ sounds: [{ ...p, id: uid(), at: 0, end: videoLen, row: 0 }], sound: null });
                closeLibrary();
                setToast("Sound replaced");
              }}
            />
            </Suspense>
          </div>
        </div>
      )}

      {editing && (
        <VideoEditor
          // A refused save loads the latest version (loadKey): a fresh editor, so Undo cannot bring back the old copy.
          key={loadKey}
          run={run}
          source={source}
          segs={segs}
          texts={texts}
          videoLen={videoLen}
          onClose={() => setEditing(false)}
          // Undo / Redo: a layer change still waiting for its frame must not come back over it (Codex 2026-11-29).
          onRestore={(x) => { dropQueuedLayers(); save({ hook: x.hook, demo: x.demo, texts: x.texts, sounds: x.sounds, sound: null }); }}
          onParts={setParts}
          onPieceAdjust={livePieceAdjust}
          onDeleteClip={deleteClip}
          onDeleteMany={deleteMany}
          onAddVideos={addVideos}
          onInsertClip={(clip, at) => insertClips([clip], at)}
          onMoveClip={moveClipTo}
          onShiftClip={shiftClip}
          onCloseGaps={closeGaps}
          onAdjust={liveAdjust}
          onPatchText={patchText}
          onAddText={addText}
          onRemoveText={removeText}
          onApplyAll={applyTextToAll}
          onPieces={(sounds) => save({ sounds, sound: null })}
          onLayers={liveLayers}
          onAddLayer={(clipId, l) => liveLayers(clipId, (cur) => (cur.length >= MAX_LAYERS ? cur : [...cur, l]))}
          onPlace={livePlace}
          onLayerFiles={openLayerFiles}
          layerPhone={(clipId) => <PhonePanel runId={run.id} onClips={placePhoneClips} onShown={(on) => layerPhoneShown(clipId, on)} />}
          added={layersAdded}
        />
      )}

      {toast && <div className="fade-in fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-text px-4 py-2.5 text-[13.5px] font-semibold text-bg shadow-lg">{toast}</div>}
    </div>
  );
}

/* ---------------- Layout pieces ---------------- */

/** "Saving..." / "Saved" next to the title; red while a save failed (it is retried). */
function SaveStatus({ id }: { id: string }) {
  const state = useSyncExternalStore(subscribeSaves, () => saveStateOf(id), () => "idle" as const);
  const error = useSyncExternalStore(subscribeSaves, () => saveErrorOf(id), () => null);
  if (state === "idle") return null;
  if (state === "error") return <span role="alert" className="text-[12.5px] font-semibold text-red-600">{error ?? "Couldn't save, retrying"}</span>;
  return (
    <span className="flex items-center gap-1 text-[12.5px] font-semibold text-soft">
      {state === "saved" && <Check className="h-3.5 w-3.5" />}
      {state === "saving" ? "Saving..." : "Saved"}
    </span>
  );
}

function TitleInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setDraft(value);
  }
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft.trim() && draft !== value && onSave(draft.trim())}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="min-w-0 flex-1 truncate rounded-lg px-2 py-1 text-[16px] font-bold outline-none hover:bg-raised focus:bg-raised"
      aria-label="Run title"
    />
  );
}

/** Step 2, same pattern as step 1: browse the cast (overlay), or upload a photo / describe a character (inline). */
function CharacterStep({ face, mode, onMode, onFace, inline = false, onPending, onEmpty, draft, onDraft, onBusy }: { face: Hook["face"] | null; mode?: "upload" | "describe"; onMode: (m: "upload" | "describe" | undefined) => void; onFace: (f: Hook["face"]) => void; /** The phone's character screen (founder 2026-12-01): three tabs like the hook screen, the characters right there. */ inline?: boolean;
  /** Phone Describe: typed words not used yet (null when none), so the big bottom button uses them first and a hook is
   *  never made with the old character (Codex 2026-12-21). */
  onPending?: (text: string | null) => void;
  /** Phone Describe: the box is empty (the seller erased the words; the old described person must not be used; Codex). */
  onEmpty?: (empty: boolean) => void;
  /** Phone Describe: the words typed last (kept when the screen closes), and a photo upload in progress. */
  draft?: string | null; onDraft?: (text: string) => void; onBusy?: (busy: boolean) => void }) {
  const [browsing, setBrowsing] = useState(false);
  const [staged, setStaged] = useState<string | null>(null); // uploaded photo, waiting for "Use this character"
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  // A photo upload still running is dropped when another face is picked or the tab changes (Codex 2026-12-21).
  const photoSeq = useRef(0);
  // Leaving the screen drops an upload still running too (Codex 2026-12-21).
  useEffect(() => () => { photoSeq.current++; }, []);
  useEffect(() => { if (inline) onBusy?.(busy); }, [inline, busy, onBusy]);

  async function upload(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type)) return setError("Use a JPG or PNG photo");
    setBusy(true);
    setError(null);
    const seq = ++photoSeq.current;
    try {
      const mediaId = (await uploadFile(f, true)).mediaId;
      if (seq !== photoSeq.current) return;
      // Phone: an uploaded photo is the pick at once, no extra "Use this photo" tap (founder 2026-12-21).
      if (inline) onFace({ kind: "photo", mediaId });
      else setStaged(mediaId);
    } catch {
      if (seq === photoSeq.current) setError("Could not upload this photo");
    } finally {
      // Only the newest upload says it is done (an older one finishing never unlocks Make my hook; Codex 2026-12-21).
      if (seq === photoSeq.current) setBusy(false);
    }
  }

  const pick = (f: Hook["face"]) => {
    photoSeq.current++;
    // The dropped upload will not say it is done, so stop "uploading" here (Codex 2026-12-21).
    setBusy(false);
    onFace(f);
    setBrowsing(false);
    setStaged(null);
    setChanging(false);
  };

  // Phone: Characters | Upload | Describe, the same three as the computer's buttons; the pick shows as a tick. Upload and
  // Describe look like the hook screen's (founder 2026-12-21): big boxes, and the big bottom button is the only button.
  if (inline) {
    const tab = mode ?? "characters";
    const photo = face?.kind === "photo" ? face.mediaId : null;
    return (
      <div className="space-y-5">
        {tab === "characters" && <PhoneFaceStep current={face ?? null} initial={recentFaces ?? []} loadRecent={() => loadRecentFaces(true, true)} onPick={pick} onOwn={(m) => { photoSeq.current++; setBusy(false); onMode(m); }} />}
        {tab === "upload" && (
          <div>
            {photo && !busy ? (
              <div className="flex items-center gap-3 rounded-xl border-2 border-accent bg-panel p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/media/${photo}`} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover object-top" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-bold text-accent">Your face</span>
                  <span className="block text-[15px] font-semibold">Your photo</span>
                </span>
                <label className="cursor-pointer px-2 py-1.5 text-[14px] font-bold text-accent">
                  Replace
                  <input type="file" accept="image/jpeg,image/png" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
                </label>
              </div>
            ) : (
              <label className={`flex h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line-strong bg-panel ${busy ? "pointer-events-none" : ""}`}>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-tint text-accent">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}</span>
                <span className="text-[17px] font-semibold">{busy ? "Uploading" : "Tap to upload your photo"}</span>
                {!busy && <span className="text-[14px] text-soft">A clear photo of your face</span>}
                <input type="file" accept="image/jpeg,image/png" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
              </label>
            )}
            {error && <p className="mt-2 text-[13px] text-red-500">{error}</p>}
          </div>
        )}
        {tab === "describe" && (
          <NoteField
            big
            label="Describe the person"
            placeholder="e.g. a woman in her late 20s with curly red hair, in a cozy home office"
            value={draft ?? (face?.kind === "described" ? face.text : "")}
            rows={3}
            onSave={(t) => onDraft?.(t)}
            onText={(t) => { onPending?.(t.trim() && !(face?.kind === "described" && face.text === t.trim()) ? t.trim() : null); onEmpty?.(!t.trim()); }}
            chips={["A woman in her 20s with long dark hair and a hoodie", "A guy in his 30s with a beard and glasses", "A student in a dorm room with headphones"]}
          />
        )}
        {tab !== "characters" && <button type="button" onClick={() => { photoSeq.current++; setBusy(false); onMode(undefined); }} className="min-h-11 text-[15px] font-semibold text-accent">Back to faces</button>}
      </div>
    );
  }

  // Chosen: compact row with Change.
  if (face && !changing) {
    const c = face.kind === "character" ? characterById(face.id) : null;
    return (
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-panel p-3">
        {face.kind === "described" ? (
          <span className="flex h-[72px] w-[54px] shrink-0 items-center justify-center rounded-lg bg-accent-tint text-[22px] font-black text-accent">&ldquo;</span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c ? c.thumb : face.kind === "photo" ? `/api/media/${face.mediaId}` : ""} alt="" className="h-[72px] w-[54px] shrink-0 rounded-lg object-cover object-top" />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-semibold text-soft">{c ? "Character" : face.kind === "photo" ? "Your photo" : "Your character"}</div>
          <div className="truncate text-[15px] font-bold">{c ? c.name : face.kind === "described" ? face.text : "Uploaded photo"}</div>
        </div>
        <button type="button" onClick={() => setChanging(true)} className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-accent hover:bg-accent-tint">
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-2.5 p-4">
        <button type="button" onClick={() => setBrowsing(true)} className="btn-primary px-4 py-2.5 text-[14px]">
          Browse characters
        </button>
        {(["upload", "describe"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => onMode(mode === m ? undefined : m)} className={optionBtn(mode === m)}>
            {m === "upload" ? <Upload className="h-4 w-4" /> : <PenLine className="h-4 w-4" />}
            {m === "upload" ? "Upload a photo" : "Describe your character"}
          </button>
        ))}
      </div>

      {mode === "upload" && (
        <div className="space-y-3 border-t border-line p-4">
          {staged ? (
            <div className="flex items-center gap-3 rounded-xl border border-line p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/media/${staged}`} alt="" className="h-[72px] w-[54px] rounded-md object-cover" />
              <span className="flex-1 text-[14px] font-semibold">Your photo</span>
              <button type="button" onClick={() => setStaged(null)} className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-accent hover:bg-accent-tint">
                Replace
              </button>
            </div>
          ) : (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                void upload(e.dataTransfer.files[0]);
              }}
              className={`flex h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed transition-colors ${drag ? "border-accent bg-accent-tint" : "border-line-strong hover:border-accent hover:bg-accent-tint/40"} ${busy ? "pointer-events-none" : ""}`}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-none bg-accent-tint text-accent">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}</span>
              <span className="text-[15px] font-bold">{busy ? "Uploading" : "Drop a photo or click to upload"}</span>
              {!busy && <span className="text-[12.5px] text-soft">A clear photo of the face, JPG or PNG</span>}
              <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
            </label>
          )}
          {error && <p className="text-[13px] text-red-500">{error}</p>}
          <div className="flex justify-end">
            <button type="button" disabled={!staged} onClick={() => staged && pick({ kind: "photo", mediaId: staged })} className="btn-primary px-4 py-2.5 text-[14px] disabled:opacity-50">
              Use this character
            </button>
          </div>
        </div>
      )}

      {mode === "describe" && (
        <div className="border-t border-line p-4">
          <NoteField
            label="Describe your character"
            placeholder="e.g. a woman in her late 20s with curly red hair, a green sweater, in a cozy home office"
            value={face?.kind === "described" ? face.text : ""}
            rows={3}
            onSave={() => undefined}
            chips={["A woman in her 20s with long dark hair and a hoodie", "A guy in his 30s with a beard and glasses", "A student in a dorm room with headphones"]}
            submitLabel="Use this character"
            onSubmit={(text) => pick({ kind: "described", text })}
          />
        </div>
      )}

      {browsing && <CharacterBrowser current={face} onPick={(id) => pick({ kind: "character", id })} onPickFace={pick} onClose={() => setBrowsing(false)} />}
    </div>
  );
}

/** The sharp picture over its thumb: invisible until decoded, then a short fade. */
function SharpImage({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} decoding="async" ref={(el) => { if (el?.complete && el.naturalWidth && !loaded) setLoaded(true); }} onLoad={() => setLoaded(true)} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${loaded ? "opacity-100" : "opacity-0"}`} />
  );
}

type Face = NonNullable<Hook["face"]>;
const faceKeyOf = (f: Face) => (f.kind === "photo" ? `photo:${f.mediaId}` : f.kind === "ai" ? `ai:${f.index}` : f.kind === "character" ? `character:${f.id}` : `described:${f.text}`);
type Recent = { face: Face; still: string | null };

/**
 * The faces from the seller's videos, newest first, kept in memory: fetched in the background when a video opens,
 * so "Recently used" is there the moment the character browser opens. `fresh` refetches (after a pick elsewhere).
 */
let recentFaces: Recent[] | null = null;
let recentLoad: Promise<Recent[]> | null = null;
function loadRecentFaces(fresh = false, strict = false): Promise<Recent[]> {
  if (recentLoad && !fresh) return recentLoad;
  const load = fetchPage<Run>("/api/runs?view=faces").then((page) => {
    const seen = new Set<string>();
    const list: Recent[] = [];
    for (const r of [...page.items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      const f = r.hook.face;
      if (!f || f.kind === "ai" || seen.has(faceKeyOf(f))) continue;
      seen.add(faceKeyOf(f));
      list.push({ face: f, still: r.hook.generated?.src ?? null });
    }
    recentFaces = list.slice(0, 12);
    return recentFaces;
  });
  recentLoad = load.catch(() => { recentLoad = null; return recentFaces ?? []; });
  // strict: a failed refresh fails (the phone face step never picks a face from an old list; Codex 2027-01-01).
  return strict ? load : recentLoad;
}

/**
 * Overlay with the whole cast; click a face for the large view, then "Use <name>". Above it, "Recently used": the
 * characters, photos and described characters from the seller's videos (newest first), one click to use again.
 */
function CharacterBrowser({ current, onPick, onPickFace, onClose, inline = false }: { current: Hook["face"] | null; onPick: (id: string) => void; onPickFace: (f: Face) => void; onClose: () => void; /** On the phone's character screen: the grid itself, no popup; a tap picks. */ inline?: boolean }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const shown = viewing === null ? null : CHARACTERS[viewing];
  // A described character has no photo: the hook generated with it stands in for one. From memory at once
  // (prefetched when the video opened), then refreshed in the background; this video's own face is always first.
  const [loaded, setLoaded] = useState<Recent[]>(recentFaces ?? []);
  useEffect(() => {
    let alive = true;
    void loadRecentFaces(true).then((list) => { if (alive) setLoaded(list); });
    return () => { alive = false; };
  }, []);
  const recent = current && current.kind !== "ai" && !loaded.some((x) => faceKeyOf(x.face) === faceKeyOf(current))
    ? [{ face: current, still: null }, ...loaded]
    : loaded;

  useEffect(() => {
    if (inline) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (viewing === null) onClose();
        else setViewing(null);
      }
      if (viewing === null) return;
      if (e.key === "ArrowRight") setViewing((viewing + 1) % CHARACTERS.length);
      if (e.key === "ArrowLeft") setViewing((viewing - 1 + CHARACTERS.length) % CHARACTERS.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewing, onClose, inline]);

  const grid = (
    <>

          {recent.length > 0 && (
            <>
              <h3 className="mb-3 text-[14px] font-bold">Recently used</h3>
              <div className={`mb-6 grid gap-3 ${inline ? "grid-cols-3 gap-2.5" : "grid-cols-[repeat(auto-fill,minmax(128px,1fr))]"}`}>
                {recent.map(({ face: f, still }) => {
                  const on = current ? faceKeyOf(current) === faceKeyOf(f) : false;
                  const c = f.kind === "character" ? characterById(f.id) : null;
                  const name = c ? c.name : f.kind === "photo" ? "Your photo" : f.kind === "described" ? f.text : "";
                  return (
                    <button
                      key={faceKeyOf(f)}
                      type="button"
                      onClick={() => onPickFace(f)}
                      title={name}
                      className={`group relative aspect-[3/4] overflow-hidden rounded-xl border-2 bg-raised transition-[border-color,box-shadow] ${on ? "border-accent" : "border-transparent hover:border-line-strong"}`}
                    >
                      {c || f.kind === "photo" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c ? c.thumb : f.kind === "photo" ? `/api/media/${f.mediaId}` : ""} alt={name} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
                      ) : still ? (
                        <ThumbImg src={still} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-[28px] font-black text-accent">&ldquo;</span>
                      )}
                      <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/70 to-transparent px-2 pb-1.5 pt-6 text-left text-[12.5px] font-bold leading-tight text-white">{name}</span>
                      {on && (
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <h3 className="mb-3 text-[14px] font-bold">Browse characters</h3>
            </>
          )}
          <div className={`grid gap-3 ${inline ? "grid-cols-3 gap-2.5" : "grid-cols-[repeat(auto-fill,minmax(128px,1fr))]"}`}>
            {CHARACTERS.map((c, i) => {
              const on = current?.kind === "character" && current.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => (inline ? onPick(c.id) : setViewing(i))}
                  onPointerEnter={() => { new Image().src = c.view; }}
                  className={`group relative aspect-[3/4] overflow-hidden rounded-xl border-2 transition-[border-color,box-shadow] ${on ? "border-accent" : "border-transparent hover:border-line-strong"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.thumb} alt={c.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pb-1.5 pt-6 text-left text-[12.5px] font-bold text-white">{c.name}</span>
                  {on && (
                    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
    </>
  );
  if (inline) return <div>{grid}</div>;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-6" onClick={onClose}>
      <div className="fade-in flex h-full max-h-[880px] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_24px_64px_rgba(15,23,42,0.25)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5">
          <h2 className="text-[18px] font-extrabold tracking-tight">Choose your character</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-soft hover:bg-raised hover:text-text" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-4">
          {grid}
        </div>
      </div>

      {shown && viewing !== null && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-6" onClick={(e) => { e.stopPropagation(); setViewing(null); }}>
          <button type="button" aria-label="Previous" onClick={(e) => { e.stopPropagation(); setViewing((viewing - 1 + CHARACTERS.length) % CHARACTERS.length); }} className="absolute left-6 top-1/2 -translate-y-1/2 rounded-none bg-white/90 p-3 text-ink hover:bg-white">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="fade-in flex max-h-full flex-col items-center gap-4" onClick={(e) => e.stopPropagation()}>
            {/* Fixed frame: the already-loaded thumb shows at once, the sharp picture fades in over it, nothing moves. */}
            <div className="relative aspect-[768/1376] h-[calc(100vh-160px)] max-w-[calc(100vw-160px)] overflow-hidden rounded-2xl bg-ink shadow-[0_24px_64px_rgba(0,0,0,0.35)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shown.thumb} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <SharpImage key={shown.id} src={shown.view} alt={shown.name} />
            </div>
            {[-1, 1].map((d) => {
              const next = CHARACTERS[(viewing + d + CHARACTERS.length) % CHARACTERS.length];
              // eslint-disable-next-line @next/next/no-img-element
              return <img key={next.id} src={next.view} alt="" aria-hidden className="hidden" />;
            })}
            <div className="flex items-center gap-3">
              <span className="text-[18px] font-extrabold text-white">{shown.name}</span>
              <button type="button" onClick={() => onPick(shown.id)} className="btn-primary px-5 py-2.5 text-[14px]">
                Use {shown.name}
              </button>
            </div>
          </div>
          <button type="button" aria-label="Next" onClick={(e) => { e.stopPropagation(); setViewing((viewing + 1) % CHARACTERS.length); }} className="absolute right-6 top-1/2 -translate-y-1/2 rounded-none bg-white/90 p-3 text-ink hover:bg-white">
            <ArrowLeft className="h-5 w-5 rotate-180" />
          </button>
          <button type="button" aria-label="Close" onClick={(e) => { e.stopPropagation(); setViewing(null); }} className="absolute right-6 top-6 rounded-none bg-white/90 p-2 text-ink hover:bg-white">
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}

/** The run's starting hook text (see store.createRun); replaced by the stolen hook's text on generate. */
const DEFAULT_HOOK_TEXT = "How is this tool even legal?";
/** A clip's real length, to the millisecond and never past its end: rounding up would ask for frames that do not
 *  exist and freeze or blank the join to the next clip. */
/** Timeline times to the millisecond, like clip offsets (0.1s rounding put captions a few frames off their clip). */
const ms = (n: number) => Math.round(n * 1000) / 1000;
const clipSeconds = (length: number | null | undefined) => (length && length > 0 ? Math.floor(length * 1000) / 1000 : 3);

/**
 * A sticky magnet for timeline drags: an edge snaps to the nearest point within `tol`, and once it has snapped
 * it holds there until pulled clearly away (2.2 x tol), so it "stops for a while" like a real magnet.
 */


/** The subtitle that starts last at or before time `at` (the one a new subtitle copies its look from); else the first. */
function lookBefore(texts: TextLayer[], at: number): TextLayer | undefined {
  const before = texts.filter((x) => x.start <= at + 0.01).sort((a, b) => b.start - a.start);
  return before[0] ?? texts[0];
}

/** The outlined button next to a step's main button (the other ways to do the step); accent blue when its panel is open. */
const optionBtn = (on: boolean) =>
  `flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-[14px] font-semibold ${on ? "border-accent bg-accent-tint text-accent" : "border-line-strong bg-panel text-text hover:border-accent hover:text-accent"}`;

type Generation = ReturnType<typeof useHookGeneration>;

/** The hook generation job, owned by the page so it keeps running (and polling) while step 4 is closed.
 * Generate runs the Kling 4.0 character swap (fal.ai) on the server, as a background job: POST /api/runs/[id]/generate, then poll until the clip is saved. */
function useHookGeneration(runId: string, onGenerated: (updated: Run) => void, onFailed: () => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [jobId, setJobId] = useState<string | null>(null);
  // The first look at this video's generation has answered (busy or not): until then the page cannot know.
  const [checked, setChecked] = useState(false);
  // Out of hooks (founder 2026-12-01): the upgrade popup opens; the note is kept so it can start the same generation.
  const [outOfHooks, setOutOfHooks] = useState<{ note?: string } | null>(null);
  const submitting = useRef(false);
  const requestKey = useRef<string | null>(null);
  const callbacks = useRef({ onGenerated, onFailed });
  useEffect(() => { callbacks.current = { onGenerated, onFailed }; }, [onGenerated, onFailed]);
  // Resume only a previously reserved explicit request. Provider task IDs never enter browser state.
  useEffect(() => {
    const abort = new AbortController();
    // A stuck first look must not hold the making screen forever (Codex 2026-12-21): after 15 s treat it as answered.
    const giveUp = setTimeout(() => setChecked(true), 15_000);
    // A video this tab is still creating (Make a new reel opens it at once) is asked about once it exists: asked
    // earlier, the server answered 404 on every new reel (live test 2027-01-01).
    const pending = peekLoad(runId);
    // A create that failed or went to pricing made no video, so there is nothing to ask about (Codex 2027-01-01).
    void videoExists(pending).then((ok) => (ok ? fetch(`/api/runs/${runId}/generate`, { signal: abort.signal, cache: "no-store" }).then((r) => r.json()) : null))
      .then((reply) => {
        if (abort.signal.aborted || submitting.current || !reply?.job) return;
        setStartedAt(Date.now());
        setBusy(true);
        setJobId(reply.job);
      }).catch(() => undefined).finally(() => { clearTimeout(giveUp); if (!abort.signal.aborted) setChecked(true); });
    return () => { clearTimeout(giveUp); abort.abort(); };
  }, [runId]);

  useEffect(() => {
    if (!jobId) return;
    const abort = new AbortController();
    const storageKey = `mavya-generation:${runId}`;
    void (async () => {
      let failures = 0;
      for (let i = 0; i < 400 && !abort.signal.aborted; i++) {
        const response = await fetch(`/api/runs/${runId}/generate?job=${jobId}`, { signal: abort.signal, cache: "no-store" }).catch(() => null);
        const check = await response?.json().catch(() => null) as { state?: string; error?: string; run?: Run } | null;
        if (abort.signal.aborted) return;
        if (check?.state === "done" || check?.state === "failed" || response?.status === 404) {
          if (check?.state === "done" && check.run) callbacks.current.onGenerated(check.run);
          else {
            setGenError(check?.error ?? "The generation failed. Try again.");
            callbacks.current.onFailed();
          }
          setBusy(false);
          setJobId(null);
          requestKey.current = null;
          try { sessionStorage.removeItem(storageKey); } catch { /* Storage can be unavailable. */ }
          return;
        }
        failures = response?.ok ? 0 : failures + 1;
        await waitForPoll(pollDelay(4000, failures, document.hidden), abort.signal);
      }
      if (!abort.signal.aborted) {
        setBusy(false);
        setJobId(null);
        setGenError("This is taking too long. Try again.");
        callbacks.current.onFailed();
      }
    })();
    return () => abort.abort();
  }, [jobId, runId]);

  async function generate(note?: string) {
    if (busy || submitting.current) return;
    submitting.current = true;
    setGenError(null);
    setBusy(true);
    setStartedAt(Date.now());
    const storageKey = `mavya-generation:${runId}`;
    if (!requestKey.current) {
      try { requestKey.current = sessionStorage.getItem(storageKey); } catch { /* Storage can be unavailable. */ }
      requestKey.current ??= crypto.randomUUID();
      try { sessionStorage.setItem(storageKey, requestKey.current); } catch { /* Storage can be unavailable. */ }
    }
    try {
      if (!(await waitRunSaves(runId))) throw new Error("Couldn't save your changes. Try again.");
      const response = await fetch(`/api/runs/${runId}/generate`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: requestKey.current, note }),
      });
      const started = await response.json().catch(() => null) as { job?: string; error?: string; needsPlan?: boolean; reason?: string } | null;
      if (response.status === 402 && started?.needsPlan) {
        setBusy(false);
        requestKey.current = null;
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage can be unavailable. */ }
        if (started.reason === "limit" || started.reason === "trial") {
          setOutOfHooks({ note });
          return;
        }
        window.dispatchEvent(new CustomEvent("mavya:navigate", { detail: "/settings/plans" }));
        router.push("/settings/plans");
        return;
      }
      if (!response.ok || !started?.job) throw new Error(started?.error ?? "Couldn't start the generation. Try again.");
      setJobId(started.job);
    } catch (error) {
      setGenError(error instanceof Error ? error.message : "Couldn't start the generation. Try again.");
      setBusy(false);
      callbacks.current.onFailed();
    } finally {
      submitting.current = false;
    }
  }

  const closeOutOfHooks = useCallback(() => setOutOfHooks(null), []);
  return { busy, checked, error: genError, startedAt, generate, outOfHooks, closeOutOfHooks };
}

/** Step 4: the hook clip, in the shared clip editor. Before generating, the video box shows the inputs and a Generate button.
 * The job itself lives on the page (`gen`), so this step can close as soon as Generate is clicked. */
function GenerateStep({ run, source, seg, texts, gen, onGenerate, onUploadHook, onCheckLibrary, onReplace, onRegenerateText, onPatch, onAdd, onRemove, onParts, onPieceAdjust, onAdjust, onApplyAll, onLayers, onAddLayer, onLayerFiles, layerPhone, onPlace }: {
  onLayers: (layers: ClipLayer[]) => void;
  onPlace: (place: Place | undefined) => void;
  onAddLayer: (layer: ClipLayer) => void;
  onLayerFiles: () => void;
  layerPhone: React.ReactNode;
  /** A hook video of their own goes in as the hook (no generation). */
  onUploadHook: (f: File) => Promise<void>;
  /** My files, on its Generated tab: reuse a hook made before. */
  onCheckLibrary: () => void;
  /** Remove the hook and show this step's options again. */
  onReplace: () => void;
  onRegenerateText?: (textId: string) => Promise<void>;
  run: Run;
  source: Reference | null;
  seg: Seg;
  texts: TextLayer[];
  gen: Generation;
  onGenerate: (note?: string) => void;
  onPatch: (id: string, patch: Partial<TextLayer>) => void;
  onAdd: (afterId: string | null, window: [number, number]) => void;
  onRemove: (id: string) => void;
  onParts: (parts: Part[]) => void;
  onPieceAdjust: (partId: string, a: Partial<Adjust>) => void;
  onAdjust: (a: Partial<Adjust>) => void;
  onApplyAll?: (id: string) => void;
}) {
  const hook = run.hook;
  const { busy, error: genError, startedAt } = gen;
  const described = hook.source === "describe" && hook.describeReady ? hook.describe : null;
  const face = hook.face ?? null;
  const ch = face?.kind === "character" ? characterById(face.id) : null;
  const ready = (Boolean(source) || Boolean(described)) && Boolean(face);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Regenerate: optional note on what went wrong, passed to the next generation.
  const [regen, setRegen] = useState(false);
  const [fix, setFix] = useState("");
  const generate = (note?: string) => {
    setRegen(false);
    setFix("");
    onGenerate(note);
  };

  const mini = "h-[42px] w-[26px] rounded-[5px] border-2 border-white bg-ink object-cover object-top shadow-sm";
  const facePhoto = ch ? ch.view : face?.kind === "photo" ? `/api/media/${face.mediaId}` : null;
  const who = ch ? ch.name : "your character";
  const cover = busy ? (
    <GenerateProgress photo={facePhoto} who={who} startedAt={startedAt} estimate={HOOK_ESTIMATE} />
  ) : !hook.generated ? (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4">
      {facePhoto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={facePhoto} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover object-top opacity-60 blur-md" />
      )}
      {facePhoto && <span className="absolute inset-0 bg-ink/35" />}
      <button type="button" disabled={!ready} title={ready ? undefined : "Pick a hook and a character first"} onClick={() => void generate()} className="btn-primary relative px-4 py-2.5 text-[14px] disabled:opacity-50">
        Generate hook
      </button>
      {genError && <p role="alert" className="relative rounded-md bg-ink/80 px-2.5 py-1.5 text-center text-[12.5px] font-semibold text-white">{genError}</p>}
    </div>
  ) : null;

  return (
    <ClipEditor
      seg={seg}
      version={hook.generated?.at}
      texts={hook.generated ? texts : []}
      noTexts={!hook.generated}
      cover={cover}
      phone={hook.generated && !busy ? <PhoneHookReady runId={run.id} src={hook.generated.src} title={run.title} /> : undefined}
      onParts={onParts}
      onAdjust={onAdjust}
      onPieceAdjust={onPieceAdjust}
      onLayers={onLayers}
      onPlace={onPlace}
      onAddLayer={onAddLayer}
      onLayerFiles={onLayerFiles}
      layerPhone={layerPhone}
      onPatch={onPatch}
      onAdd={onAdd}
      onRemove={onRemove}
      onApplyAll={onApplyAll}
      firstTextPlaceholder="Hook text"
      onRegenerateFirst={onRegenerateText}
      side={
        // Or a hook they already have: a video of their own, or one generated before (My files, Generated).
        !hook.generated && !busy ? (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <label className={`${optionBtn(false)} cursor-pointer ${uploading ? "pointer-events-none opacity-70" : ""}`}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Upload
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    if (!f.type.startsWith("video/")) return setUploadError("Please choose a video file.");
                    setUploadError(null);
                    setUploading(true);
                    try { await onUploadHook(f); } catch { setUploadError("Upload failed. Try again."); } finally { setUploading(false); }
                  }}
                />
              </label>
              <button type="button" onClick={onCheckLibrary} className={optionBtn(false)}>
                <FolderOpen className="h-4 w-4" />
                Check library
              </button>
            </div>
            {uploadError && <p role="alert" className="text-[13px] font-semibold text-red-600">{uploadError}</p>}
          </div>
        ) : undefined
      }
      overlay={
        <>
          {/* What goes in: the hook (step 1) and the character (step 2). */}
          <div className="absolute left-2 top-2 flex gap-1">
            {source ? <Thumb r={source} className={mini} /> : described ? <span className={`${mini} flex items-center justify-center bg-accent-tint text-[13px] font-black text-accent`}>&ldquo;</span> : null}
            {ch ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ch.thumb} alt="" className={mini} />
            ) : face?.kind === "photo" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/media/${face.mediaId}`} alt="" className={mini} />
            ) : null}
          </div>
          {hook.generated && !busy && genError && (
            <p role="alert" className="absolute inset-x-2 bottom-2 rounded-md bg-ink/80 px-2.5 py-1.5 text-center text-[12.5px] font-semibold text-white">{genError}</p>
          )}
          {hook.generated && !busy && (
            <div className="absolute right-2 top-2 flex gap-1">
              <button type="button" onClick={onReplace} className="flex items-center gap-1 rounded-lg bg-black/60 px-2 py-1 text-[12px] font-bold text-white hover:bg-black/75">
                <Replace className="h-3.5 w-3.5" />
                Replace
              </button>
              <button type="button" onClick={() => setRegen((o) => !o)} aria-expanded={regen} className="flex items-center gap-1 rounded-lg bg-black/60 px-2 py-1 text-[12px] font-bold text-white hover:bg-black/75">
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate
              </button>
            </div>
          )}
          {hook.generated && !busy && !regen && <HookRating key={hook.generated.src} runId={run.id} src={hook.generated.src} />}
          {regen && hook.generated && !busy && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void generate(fix);
              }}
              onKeyDown={(e) => e.key === "Escape" && setRegen(false)}
              className="fade-in absolute inset-x-2 top-11 z-30 rounded-xl border border-line bg-panel p-2 shadow-[0_12px_32px_rgba(0,0,0,0.18)]"
            >
              <textarea
                autoFocus
                value={fix}
                maxLength={300}
                rows={3}
                onChange={(e) => setFix(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void generate(fix);
                  }
                }}
                placeholder="What went wrong? (optional)"
                className="w-full resize-none rounded-lg border-[1.5px] border-line-strong bg-panel px-2.5 py-2 text-[13px] outline-none placeholder:text-soft focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              <div className="mt-1.5 flex justify-end gap-1.5">
                <button type="button" onClick={() => setRegen(false)} className="rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-muted hover:bg-raised">
                  Cancel
                </button>
                <button type="submit" className="btn-primary px-3 py-1.5 text-[12.5px]">
                  Regenerate
                </button>
              </div>
            </form>
          )}
        </>
      }
    />
  );
}

/**
 * The one editor every clip uses (the hook and each demo clip): the video with its texts, a player bar
 * (play, trim + Cut + Undo, text bars, zoom keyframes), Advanced settings, the text rows, and full screen.
 * Times on the player are on-screen seconds from the clip's start; texts are stored on the whole timeline.
 */
/** The computer's step tabs (founder 2026-12-07): short names, no numbers, a check once a step is done. */
const STEP_TABS = ["Your app", "Hook", "Character", "Generate", "Demo", "Sound"];
function StepTabs({ active, done, pending, onPick }: { active: number; done: boolean[]; pending: boolean[]; onPick: (n: number) => void }) {
  const pick = (n: number, from: HTMLElement) => {
    // A new tab starts at its top: the scrolling column(s) above the bar go back up (Codex 2026-12-07).
    // Only the nearest scrolling one, so the rest of the page stays put.
    for (let el = from.parentElement; el; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
        el.scrollTop = 0;
        break;
      }
    }
    onPick(n);
  };
  return (
    <div className="sticky top-0 z-10 -mx-8 bg-panel px-8 pb-1 pt-5">
      <div
        role="tablist"
        aria-label="Steps"
        onKeyDown={(e) => {
          // Arrow keys move between tabs (one Tab stop for the whole bar).
          const last = STEP_TABS.length;
          const to: Record<string, number> = { ArrowRight: (active % last) + 1, ArrowLeft: ((active + last - 2) % last) + 1, Home: 1, End: last };
          if (!(e.key in to)) return;
          e.preventDefault();
          const n = to[e.key];
          pick(n, e.currentTarget);
          e.currentTarget.querySelector<HTMLElement>(`#step-tab-${n}`)?.focus();
        }}
        className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-panel p-1"
      >
        {STEP_TABS.map((name, i) => {
          const on = active === i + 1;
          return (
            <button key={name} id={`step-tab-${i + 1}`} type="button" role="tab" aria-selected={on} aria-controls={`step-panel-${i + 1}`} tabIndex={on ? 0 : -1} aria-busy={pending[i] || undefined} onClick={(e) => pick(i + 1, e.currentTarget)} className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-[14px] font-semibold transition-colors ${on ? "bg-accent text-white shadow-[0_1px_2px_rgba(28,38,51,0.12),0_4px_10px_-4px_rgba(28,116,180,0.55)]" : "text-muted hover:bg-raised hover:text-text"}`}>
              {name}
              {done[i] && (
                <span className={`relative flex h-4 w-4 items-center justify-center rounded-full ${on ? "bg-white text-accent" : "bg-done text-white"}`}>
                  <Check className="h-2.5 w-2.5" strokeWidth={3} aria-label="done" />
                  {pending[i] && <span aria-hidden className={`absolute -inset-[3px] rounded-full border-2 motion-safe:animate-spin ${on ? "border-white/15 border-t-white" : "border-accent/20 border-t-accent"}`} />}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Block({ n, title, done, pending = false, children, open = true, summary, onToggle, phoneHidden = false, tab = false }: { n: number; title: string; done: boolean; /** Done from the seller's side, still finishing in the background: the check carries a spinning ring. */ pending?: boolean; children: React.ReactNode; open?: boolean; summary?: string; onToggle?: () => void; /** Not on phones (founder 2026-12-01: the demo and sound happen on a computer). */ phoneHidden?: boolean; /** A tab's page (computer): just the title and the step, shown only while its tab is picked. */ tab?: boolean }) {
  // Once opened, a step stays mounted and is only hidden: reopening is instant, its videos and state survive.
  const [seen, setSeen] = useState(open);
  if (open && !seen) setSeen(true);
  // A step hidden while something in it plays with sound (a video, a sound, a song) stops it: no sound from a step you
  // left (Codex 2026-12-07). Only one player plays at a time, so the claim stops just that one. Muted looping examples
  // ("Like this") do not count: claiming for them would pause the preview on the right.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    if (open || !el) return;
    const on = [...el.querySelectorAll<HTMLMediaElement>("video,audio")].some((m) => !m.paused && !m.ended && !m.muted && m.volume > 0) || Boolean(el.querySelector('button[aria-label="Pause"]'));
    if (on) claimPlayback(`hidden-step:${n}`);
  }, [open, n]);
  if (tab) {
    return (
      <section ref={box} hidden={!open} id={`step-panel-${n}`} role="tabpanel" aria-labelledby={`step-tab-${n}`} className={`space-y-4 pb-8 pt-5${phoneHidden ? " max-md:hidden" : ""}`}>
        <h2 className="text-[19px] font-extrabold tracking-tight">{title}</h2>
        {seen && <Suspense fallback={<div className="shimmer h-48 rounded-2xl" />}>{children}</Suspense>}
      </section>
    );
  }
  return (
    <section ref={box} className={`${open ? "space-y-4 py-6" : "py-4"}${phoneHidden ? " max-md:hidden" : ""}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-busy={pending || undefined} className="flex w-full items-center gap-3 text-left">
        <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${done ? "bg-accent text-white" : open ? "bg-accent-tint text-accent" : "bg-raised text-soft"}`}>
          {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
          {done && pending && <span aria-hidden className="absolute -inset-[3px] rounded-full border-2 border-accent/20 border-t-accent motion-safe:animate-spin" />}
        </span>
        <h2 className={`shrink-0 text-[17px] font-extrabold tracking-tight ${open || done ? "text-text" : "text-soft"}`}>{title}</h2>
        {!open && summary && <span className="min-w-0 truncate text-[13.5px] text-muted">{summary}</span>}
        <ChevronDown className={`ml-auto h-4 w-4 shrink-0 text-soft transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {/* Its own Suspense: a step's on-demand code (editor, demo, sound) must never fall back to the route's loading.tsx,
          which swaps the whole page for a skeleton. */}
      {seen && (
        <div hidden={!open} className="space-y-4">
          <Suspense fallback={<div className="shimmer h-48 rounded-2xl" />}>{children}</Suspense>
        </div>
      )}
    </section>
  );
}

function Label({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <span className="text-[12.5px] font-bold text-muted">{children}</span>
      {right}
    </div>
  );
}

/* ---------------- 1. Source: library, upload, or describe ---------------- */

type HookSource = "library" | "upload" | "describe";

/** Text box that saves on blur (and when a chip is picked). */
// big: the phone look (like step 1 of /start); the screen's bottom button sends, so no button here, and onText tells it
// what is typed (founder 2026-12-21).
function NoteField({ label, placeholder, value, onSave, rows = 2, chips, submitLabel, onSubmit, big, onText }: { label: string; placeholder: string; value: string; onSave: (v: string) => void; rows?: number; chips?: string[]; submitLabel?: string; onSubmit?: (v: string) => void; big?: boolean; onText?: (v: string) => void }) {
  const [text, setText] = useState(value);
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; });
  useEffect(() => { onTextRef.current?.(text); }, [text]);
  const submit = () => text.trim() && onSubmit?.(text.trim());
  const fieldId = useId();
  // A div, not a label around everything: the idea buttons are not part of the box's name (Codex 2026-12-21).
  return (
    <div className="block">
      {big ? (
        <label htmlFor={fieldId} className="mb-2 flex items-baseline justify-between text-[15px] font-semibold text-text">
          {label.replace(" (optional)", "")}{label.endsWith("(optional)") && <span className="text-[13.5px] font-normal text-soft">Optional</span>}
        </label>
      ) : <label htmlFor={fieldId} className="mb-1.5 block text-[13px] font-semibold text-muted">{label}</label>}
      <textarea
        id={fieldId}
        value={text}
        rows={rows}
        maxLength={400}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== value && onSave(text.trim())}
        onKeyDown={(e) => {
          if (onSubmit && e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        className={big
          ? "w-full resize-none rounded-xl border-2 border-line-strong bg-panel px-4 py-3.5 text-[17px] leading-relaxed outline-none placeholder:text-[16px] placeholder:italic placeholder:text-soft focus:border-accent"
          : "w-full resize-none rounded-xl border border-line bg-panel px-3.5 py-3 text-[14px] leading-relaxed outline-none placeholder:text-soft focus:border-accent"}
      />
      {chips && big && (
        <span className="mt-4 block">
          <span className="mb-2 block text-[13.5px] text-soft">Or tap an idea</span>
          <span className="flex flex-col gap-2">
            {chips.map((c) => (
              <button key={c} type="button" onClick={() => { setText(c); onSave(c); }}
                className={`rounded-xl border-2 px-4 py-3 text-left text-[15px] font-medium transition-colors ${text === c ? "border-accent bg-accent-tint text-text" : "border-line bg-panel text-muted"}`}>
                {c}
              </button>
            ))}
          </span>
        </span>
      )}
      {chips && !big && (
        <span className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setText(c);
                onSave(c);
              }}
              className="rounded-none border border-line px-3 py-1 text-[12.5px] font-medium text-muted hover:border-accent hover:text-accent"
            >
              {c}
            </button>
          ))}
        </span>
      )}
      {onSubmit && !big && (
        <span className="mt-3 flex justify-end">
          <button type="button" onClick={submit} disabled={!text.trim()} className="btn-primary px-4 py-2.5 text-[14px] disabled:opacity-50">
            {submitLabel}
          </button>
        </span>
      )}
    </div>
  );
}

function HookTiming({ duration, start, end, onChange }: { duration: number; start: number; end: number; onChange: (s: number, e: number) => void }) {
  const max = Math.min(duration, 8);
  const pct = (v: number) => `${(v / max) * 100}%`;
  return (
    <div className="rounded-2xl bg-raised/70 px-4 py-3.5">
      <Label right={<span className="text-[12.5px] font-bold text-accent">{round1(end - start)}s hook</span>}>Hook timing</Label>
      <div className="relative h-6">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-none bg-hover" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-none bg-accent" style={{ left: pct(start), width: pct(end - start) }} />
        {(["start", "end"] as const).map((k) => (
          <input
            key={k}
            type="range"
            min={0}
            max={max}
            step={0.1}
            value={k === "start" ? start : end}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (k === "start") onChange(Math.min(v, end - 0.5), end);
              else onChange(start, Math.max(v, start + 0.5));
            }}
            className="range-thumb pointer-events-none absolute inset-0 h-6 w-full appearance-none bg-transparent"
            aria-label={k === "start" ? "Hook start" : "Hook end"}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[12px] tabular-nums text-muted">
        <span>{fmtTime(start)}</span>
        <span>{fmtTime(end)}</span>
      </div>
    </div>
  );
}

/* ---------------- 2. Face + text ---------------- */

function FacePicker({ face, hasOwnClip, onFace, onOwnClip }: { face: Hook["face"] | null; hasOwnClip: boolean; onFace: (f: Hook["face"]) => void; onOwnClip: (f: File) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <Label right={<span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] font-bold text-soft">Face swap not connected</span>}>Face</Label>
      <div className="flex flex-wrap gap-2.5">
        <label className={`relative flex h-[76px] w-[60px] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-2 text-[10.5px] font-bold ${face?.kind === "photo" ? "border-accent" : "border-dashed border-line text-muted hover:border-accent-line"}`}>
          {face?.kind === "photo" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/media/${face.mediaId}`} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <>
              <Upload className="h-4 w-4" />
              My face
            </>
          )}
          <input
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              const { mediaId } = await uploadFile(f, true);
              onFace({ kind: "photo", mediaId });
            }}
          />
        </label>
        {AVATAR_TONES.map((tones, i) => {
          const on = face?.kind === "ai" && face.index === i;
          return (
            <button key={i} type="button" onClick={() => onFace({ kind: "ai", index: i })} className={`relative h-[76px] w-[60px] overflow-hidden rounded-xl ${on ? "ring-[3px] ring-accent" : "hover:opacity-90"}`}>
              <AvatarPlaceholder tones={tones} />
              {on && (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-accent-ink">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
        <label className={`flex h-[76px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 px-3 text-[10.5px] font-bold ${hasOwnClip ? "border-accent bg-accent-tint text-accent" : "border-dashed border-line text-muted hover:border-accent-line"} ${busy ? "pointer-events-none opacity-50" : ""}`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
          {hasOwnClip ? "Own clip added" : "Use my own clip"}
          <input
            type="file"
            accept="video/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setBusy(true);
              await onOwnClip(f).finally(() => setBusy(false));
            }}
          />
        </label>
      </div>
    </div>
  );
}

function HookText({ run, onChange }: { run: Run; onChange: (p: Partial<Hook>) => void }) {
  const hook = run.hook;
  const [product, setProduct] = useState<ProductInfo>(loadProduct);
  const [options, setOptions] = useState<string[]>([]);
  const [remixing, setRemixing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  function setProductField(patch: Partial<ProductInfo>) {
    const next = { ...product, ...patch };
    setProduct(next);
    try {
      localStorage.setItem(PRODUCT_KEY, JSON.stringify(next));
    } catch {
      // Not critical.
    }
  }

  const input = "w-full rounded-xl border border-line px-3 py-2.5 text-[14px] outline-none placeholder:text-soft focus:border-accent";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Your product</Label>
          <input value={product.name} onChange={(e) => setProductField({ name: e.target.value })} placeholder="Mavya" className={input} />
        </div>
        <div>
          <Label>For who</Label>
          <input value={product.audience} onChange={(e) => setProductField({ audience: e.target.value })} placeholder="SaaS founders" className={input} />
        </div>
      </div>

      <div>
        <Label>Text on the source</Label>
        <input value={hook.original ?? ""} onChange={(e) => onChange({ original: e.target.value })} placeholder="6 yrs paycheck to paycheck and NOT ONE person told me??" className={input} />
      </div>

      <div>
        <Label
          right={
            <button
              type="button"
              onClick={() => {
                setRemixing(true);
                timer.current = setTimeout(() => {
                  setOptions(remixHook(hook.original ?? "", product.name, product.audience));
                  setRemixing(false);
                }, 700);
              }}
              className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12.5px] font-semibold text-accent-ink hover:opacity-90"
            >
              {remixing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : options.length ? <RefreshCw className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
              Remix for my product
            </button>
          }
        >
          Your hook
        </Label>
        <textarea value={hook.text} onChange={(e) => onChange({ text: e.target.value })} rows={2} className="w-full resize-none rounded-xl border border-line px-3 py-2.5 text-[15px] font-semibold outline-none focus:border-accent" />
        {options.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {options.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => onChange({ text: o })}
                className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-[13px] font-medium ${hook.text === o ? "border-accent-line bg-accent-tint text-accent" : "border-line hover:border-accent-line"}`}
              >
                {hook.text === o ? <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} /> : <span className="h-3.5 w-3.5 shrink-0" />}
                {o}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="text-[12.5px] font-bold text-muted">Text position</span>
        <div className="flex gap-1 rounded-xl bg-raised p-1">
          {(["top", "center", "bottom"] as TextPos[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange({ textPos: p, textX: undefined, textY: undefined })}
              className={`rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold capitalize ${(hook.textPos ?? "top") === p && hook.textY === undefined ? "bg-hover text-text shadow-sm" : "text-muted hover:text-text"}`}
            >
              {p}
            </button>
          ))}
        </div>
        <span className="text-[12px] text-soft">or drag it on the preview</span>
      </div>
    </div>
  );
}

/* ---------------- 3. Demo ---------------- */

function DemoPicker({ run, onClip, onClear, onFrame }: { run: Run; onClip: (f: File) => Promise<void>; onClear: () => void; onFrame: (f: Frame) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clip = run.demo.clip;
  async function take(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    await onClip(f).catch((err: unknown) => setError(err instanceof Error ? err.message : "Upload failed"));
    setBusy(false);
  }
  return (
    <div className="space-y-4">
      {clip ? (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-3">
          <Film className="h-5 w-5 text-accent" />
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{clip.name}</span>
          {clip.length !== null && <span className="text-[12.5px] text-muted">{fmtTime(clip.length)}</span>}
          <button type="button" onClick={onClear} className="rounded-lg p-1 text-soft hover:bg-raised hover:text-text" aria-label="Remove demo">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void take(e.dataTransfer.files?.[0]);
          }}
          className={`flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-[14px] font-semibold text-muted hover:border-accent-line hover:bg-accent-tint/40 hover:text-accent ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
          Drop your screen recording
          <input
            type="file"
            accept="video/*,image/png,image/jpeg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              void take(f);
            }}
          />
        </label>
      )}
      {error && <p className="text-[12.5px] text-red-500">{error}</p>}
      <div className="flex gap-1 rounded-xl bg-raised p-1">
        {FRAMES.map((f) => (
          <button key={f.id} type="button" onClick={() => onFrame(f.id)} className={`flex-1 rounded-lg py-2 text-[12.5px] font-semibold ${run.demo.frame === f.id ? "bg-hover text-text shadow-sm" : "text-muted hover:text-text"}`}>
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Thumbs up or down on a generated hook (founder 2026-11-26): every account sees it. A thumbs up on a clip that passed
 * the background eval puts it on the founder's shortlist for the instant first-Generate cache (src/lib/hook-cache.ts).
 */
function HookRating({ runId, src }: { runId: string; src: string }) {
  const [rating, setRating] = useState<1 | -1 | 0>(0);
  const [saving, setSaving] = useState(false);
  // The saved vote shows again after a reload (Codex 2026-11-26).
  useEffect(() => {
    let alive = true;
    void fetch(`/api/runs/${runId}/hook-rating?src=${encodeURIComponent(src)}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ rating?: number }>) : null))
      .then((o) => { if (alive && (o?.rating === 1 || o?.rating === -1)) setRating(o.rating); }, () => undefined);
    return () => { alive = false; };
  }, [runId, src]);
  // One write at a time, so the saved vote always matches the one shown.
  const rate = (next: 1 | -1) => {
    if (saving) return;
    const value = rating === next ? 0 : next;
    const before = rating;
    setRating(value);
    setSaving(true);
    void fetch(`/api/runs/${runId}/hook-rating`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ src, rating: value }) })
      .then((r) => { if (!r.ok) setRating(before); }, () => setRating(before))
      .finally(() => setSaving(false));
  };
  const button = (value: 1 | -1, label: string, Icon: typeof ThumbsUp) => (
    <button type="button" aria-label={label} aria-pressed={rating === value} disabled={saving} onClick={() => rate(value)}
      className={`flex h-7 w-7 items-center justify-center rounded-lg ${rating === value ? "bg-white text-ink" : "bg-black/60 text-white hover:bg-black/75"}`}>
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
  return (
    <div className="absolute bottom-2 right-2 flex gap-1">
      {button(1, "Good hook", ThumbsUp)}
      {button(-1, "Bad hook", ThumbsDown)}
    </div>
  );
}


/**
 * Upload from phone (founder 2026-11-27): a QR code for this video (src/lib/server/phone-link.ts). The phone picks its
 * videos; while this is open, the page checks every few seconds and places what arrived. The link is renewed before
 * its hour is up.
 */
/** Videos the demo step's QR panel added since its Phone button was last pressed, by video: the panel shows them again
 *  after it was hidden and back (another clip picked, then this one; founder 2026-12-13: it said "Waiting for your phone"
 *  with the video already in). */
const phoneAdded = new Map<string, { press: number; n: number }>();
function PhonePanel({ runId, onClips, onShown, remember = false }: { runId: string; /** Returns how many went in (else all are counted). */ onClips: (list: { key: string; mediaId: string; seconds: number | null }[]) => Promise<void | number>; /** Told when it opens and closes. */ onShown?: (on: boolean) => void; /** Keeps its count while hidden (the demo step's panel). */ remember?: boolean }) {
  const shown = useRef(onShown);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { shown.current = onShown; });
  useEffect(() => { shown.current?.(true); return () => shown.current?.(false); }, []);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [got, setGot] = useState(() => (remember ? phoneAdded.get(runId)?.n ?? 0 : 0));
  const keep = useRef(remember);
  // The Phone press this panel belongs to: a check that ends after a newer press counts for nothing (Codex 2026-12-13).
  const press = useRef(phoneAdded.get(runId)?.press ?? 0);
  const take = useRef(onClips);
  useEffect(() => { take.current = onClips; });
  useEffect(() => {
    let alive = true;
    let renew: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const res = await fetch(`/api/runs/${runId}/phone-link`, { method: "POST" });
        const json = (await res.json().catch(() => ({}))) as { url?: string; expiresAt?: number; error?: string };
        if (!res.ok || !json.url) throw new Error(json.error || "Couldn't make the QR code. Try again.");
        const QR = (await import("qrcode")).default;
        const code = await QR.toString(json.url, { type: "svg", margin: 1, width: 176 });
        if (!alive) return;
        setSvg(code);
        setError(null);
        renew = setTimeout(() => void load(), Math.max(60_000, (json.expiresAt ?? 0) - Date.now() - 5 * 60_000));
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Couldn't make the QR code. Try again.");
      }
    };
    void load();
    let checking = false;
    const poll = setInterval(async () => {
      // Hidden (its step collapsed) it takes nothing: an upload goes only where a QR code is on screen (Codex 2026-11-29).
      if (checking || !root.current?.offsetParent) return;
      // A check by this panel before it was hidden and shown again may have ended since: show what it added.
      if (keep.current) { const e = phoneAdded.get(runId); if (e && e.press === press.current) setGot(e.n); }
      checking = true;
      try {
        const res = await fetch(`/api/runs/${runId}/phone-inbox`, { cache: "no-store" });
        const json = (await res.json().catch(() => ({}))) as { clips?: { key: string; mediaId: string; seconds: number | null }[] };
        // Closed or hidden while it was asking: the answer is left for the next QR code on screen.
        if (!alive || !root.current?.offsetParent) return;
        if (res.ok && json.clips?.length) {
          const went = await take.current(json.clips);
          const n = typeof went === "number" ? went : json.clips!.length;
          const now = phoneAdded.get(runId);
          if (keep.current && n && (now?.press ?? 0) === press.current) phoneAdded.set(runId, { press: press.current, n: (now?.n ?? 0) + n });
          if (alive) setGot((c) => c + n);
        }
      } catch { /* the next check tries again */ }
      finally { checking = false; }
    }, 3000);
    return () => { alive = false; if (renew) clearTimeout(renew); clearInterval(poll); };
  }, [runId]);
  return (
    // Wraps in a narrow settings column (the Demo step's clip editor): the code shrinks to fit and the words go under it.
    <div ref={root} className="flex flex-wrap items-center gap-5 rounded-2xl border border-line bg-panel p-4">
      <span className="flex aspect-square w-[184px] max-w-full shrink-0 items-center justify-center bg-white p-1">
        {svg ? <span aria-label="QR code" className="block h-full w-full [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} /> : !error && <Loader2 className="h-6 w-6 animate-spin text-soft" />}
      </span>
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[16px] font-bold"><Smartphone className="h-4 w-4" /> Upload from phone</p>
        <p className="mt-1 text-[14px] text-muted">Scan with your phone camera and choose your demo videos. They show up here.</p>
        {error ? <p role="alert" className="mt-2 text-[13px] font-semibold text-red-600">{error}</p> : (
          <p className="mt-2 text-[13px] font-semibold text-soft">{got ? `${got} ${got === 1 ? "video" : "videos"} added` : "Waiting for your phone"}</p>
        )}
      </div>
    </div>
  );
}

/** A Back entry for a panel opened over the phone editor (useSheetHistory): Back and Escape close it. */
function BackEntry({ onClose, box }: { onClose: () => void; box: React.RefObject<HTMLElement | null> }) {
  useSheetHistory(onClose, box);
  return null;
}
