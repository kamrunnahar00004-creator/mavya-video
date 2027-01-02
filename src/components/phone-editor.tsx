"use client";
/**
 * The phone editor (phone plan 2027-01-01, Phase 7; founder-approved editor mockup 2027-01-01): the hub after the hook
 * is made. A player, a play row with undo, a simple timeline (hook, then the script's shots; empty shots wait as
 * dashed slots; texts and sound below), and tools that change with what is picked. It edits the same Run as the
 * computer through run-view's own handlers, so saving, texts moving with clips and the export all stay the same.
 * Loaded only when opened (its own chunk), so the wizard stays small.
 */
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AArrowDown, AArrowUp, Share2, ArrowLeft, Check, Download, Camera, ChevronRight, Clapperboard, FolderOpen, Gauge, Sparkles, Upload, UserRound, Pencil, Volume2, VolumeX, Image as ImageIcon, Images, Laptop, Lightbulb, Package, Smartphone, Loader2, Music, Pause, Play, Plus, Redo2, RotateCcw, SlidersHorizontal, SplitSquareHorizontal, Trash2, Type, Undo2, X } from "lucide-react";
import { ClipLayers } from "@/components/clip-layers";
import { SegmentVideos, SyncedAudio, TextOverlay, claimPlayback, soundAt, usePlaybackClaims, usePreviewClock } from "@/components/run-preview";
import { Sheet, useSheetHistory } from "@/components/phone-hook-step";
import { RedoSheet } from "@/components/phone-generate";
import { ScreenshotsPage, type ShotPick } from "@/components/phone-screenshots";
import dynamic from "next/dynamic";
// Edit's panel loads the first time it opens (its own chunk; speed budget).
const EditPanel = dynamic(() => import("@/components/phone-edit-panel").then((m) => m.EditPanel), { loading: () => <div aria-busy className="h-[156px]" /> });
import { bakeScreenshot, canBake, shotLen } from "@/lib/screenshot-shot";
import { useExport } from "@/components/export-button";
import Link from "@/components/pending-link";
import { canSaveToPhone, download, prepare, preparedBlob, saveToPhone } from "@/lib/save-to-phone";
import { downloadHref } from "@/lib/export-name";
import { ThumbImg } from "@/components/thumb-img";
import { type Adjust, fullAdjust, isAdjusted, type PieceVisit, pieceStep, rotOf, speedOf, turnedRatio } from "@/lib/adjust";
import { type Place, customPlace, placeFit } from "@/lib/layers";
import { previewOf } from "@/lib/media-preview";
import { type Seg, clipSrc, demoClips, fileAt, pieceAdjust, segAt, showsAt, splitDemoClip, timeline } from "@/lib/edit";
import { PX, dragText, dragTrim, moveClipBefore, reorderDrop, reorderStep, type Pick, type Snap, SPEEDS, nextSize, textWindow, samePick, seekForPick, canSplitAt, clockTenths, emptyShots, hasDemo, pickAlive, pushSnap, shotNumber, shotsToCheck, swapShots, moveTexts, textRows, timeFor, toolsFor } from "@/lib/phone-editor";
import { audioLength, pieceEnd, refSoundSrc, soundName, soundPieces } from "@/lib/sound";
import { clipFromFile, uid, uploadFile } from "@/lib/client";
import { markUploads, subscribeUploads, uploadsFor } from "@/lib/phone-uploads";
import { thumbOf } from "@/lib/thumb";
import { PHONE_COLORS, PHONE_FONTS, PHONE_LOOKS, autoSecond, colorPatch, lookOf, lookPatch, textLook } from "@/lib/text-styles";
import { NEW_TEXT_FONT, fontCss } from "@/lib/studio-data";
import { type Clip, type DemoClip, type Part, type ProductKind, type Reference, type Run, type SoundPiece, type TextLayer, fmtViews } from "@/lib/types";

const INK = "#0d1117";
const BAR = "#161b22";
const LINK = "#8cc2ea";
/** A shot slot on the timeline (2 seconds at PX). */
const SLOT = 100;
const GAP = 3;
/** Drag-to-trim handle width (batch A), px. */
const HANDLE = 20;

export type PhoneEditorProps = {
  run: Run;
  source: Reference | null;
  segs: Seg[];
  texts: TextLayer[];
  videoLen: number;
  /** The hook's still (the picked reel's first frame), for its tile. */
  hookThumb: string | null;
  /** Undo / Redo put this back (run-view saves hook, demo, texts and sounds at once). */
  onRestore: (s: Snap) => void;
  /** A plain change to the run (split, speed), saved like any other. */
  save: (patch: Partial<Run>) => void;
  onAdjust: (clipId: string, adjust: Partial<Adjust>) => void;
  /** An uploaded video into one shot (its suggested text comes with it). Called once the upload is done. */
  onPlace: (clipId: string, clip: Clip) => void;
  /** Several uploaded videos into these shots, in order (chosen when the upload started, so a shot uploading
   *  elsewhere is never taken); extras, or a shot gone meanwhile, go at the end. */
  /** Returns the shots the clips really went in (the rest went in at the end). */
  onPlaceMany: (clips: Clip[], slots: string[]) => string[];
  onDeleteClip: (clipId: string) => void;
  /** Edit on a piece cut on the computer with its own look (live, saved shortly after). */
  onPieceAdjust: (clipId: string, partId: string, adjust: Partial<Adjust>) => void;
  /** Edit > Fit: the clip's place on the frame (undefined = Fill, it covers the frame). */
  onFit: (clipId: string, place: Place | undefined) => void;
  /** Hold and drag: clip goes just before clip `before` (null = the end). Its texts go with it. */
  onMoveClip: (clipId: string, before: string | null) => void;
  /** No shots yet: put the script's shots in as empty slots (free; never writes a new script). */
  onStartShots: (kind?: ProductKind) => void;
  /** Step 1 gave nothing: ask "What are you showing?" before the shots go in (needsProductKind). */
  needsKind?: boolean;
  onPatchText: (id: string, patch: Partial<TextLayer>) => void;
  onAddText: (afterId: string | null, window: [number, number], text?: string, template?: TextLayer, look?: Partial<TextLayer>) => void;
  onRemoveText: (id: string) => void;
  /** The sound line, saved whole. */
  onPieces: (sounds: SoundPiece[]) => void;
  /** A new sound under the whole video, on its own row, added to run-view's latest reel. */
  onAddSound: (piece: Omit<SoundPiece, "at" | "end" | "row">) => void;
  /** Trim: a clip's (or the hook's) pieces. */
  onParts: (clipId: string, parts: Part[]) => void;
  /** A filmed video becomes the hook (the AI hook leaves the timeline; Undo brings it back). */
  onOwnHook: (clip: Clip) => void;
  /** My files, Generated hooks: a hook made before (free). */
  onHookFiles: () => void;
  /** My files (Uploads) for one shot: the picked clips go in there first, then the next empty shots. */
  onShotFiles: (clipId: string) => void;
  /** My files, Music tab: a sound used or uploaded before (batch C). */
  onSoundFiles: () => void;
  /** run-view calls this right before a My files pick lands, so it is one Undo step here too. */
  snapRef: React.RefObject<(() => void) | null>;
  /** The video as it is now (run-view's latest), also after this editor was left. */
  currentRun: () => Run;
  /** Saves pending edits before the export reads the run (run-view's beforeExport). */
  beforeExport: () => Promise<void>;
  /** A finished export (kept in My files). */
  onExported: (x: { src: string; seconds: number; at: string }) => void;
  /** The viral reel's views, for "This reel got N views" on What to film. */
  views: number | null;
  /** Wizard moves: back to Ready, a step (2 = pick a hook, 3 = pick a face), Redo the hook (asks first). */
  nav: { back: () => void; step: (n: 2 | 3) => void; redo?: (note?: string) => void; who: string; error?: string | null };
};

type SheetKind = { kind: "slot"; id: string } | { kind: "speed"; id: string } | { kind: "edit"; id: string } | { kind: "text"; id: string | null } | { kind: "sound" } | { kind: "hook" } | { kind: "redo" } | null;

export function PhoneEditor(p: PhoneEditorProps) {
  const { run, segs, texts, videoLen: total } = p;
  const clips = demoClips(run);
  const empty = emptyShots(run);

  // No shots yet: the script's shots go in once, as slots to fill.
  // Step 1 gave nothing: the shots wait for "What are you showing?" (founder 2027-01-02; Codex: ask before they go in).
  // Asked only when the editor opens with no shots: deleting the last clip later never brings it back over the
  // editor (Codex 2027-01-02: it blocked Undo).
  const started = useRef(false);
  const [askAtOpen] = useState(() => Boolean(p.needsKind) && !clips.length);
  const askKind = askAtOpen && !clips.length;
  useEffect(() => {
    if (started.current || clips.length || askKind) return;
    started.current = true;
    p.onStartShots();
  }, [clips.length, askKind, p]);
  const answerKind = (kind: ProductKind) => {
    if (started.current) return;
    started.current = true;
    p.onStartShots(kind);
  };

  const [playing, setPlaying] = useState(false);
  usePlaybackClaims("phone-editor", setPlaying);
  const { t, setT, masterRef } = usePreviewClock(total, playing, setPlaying);
  const time = total > 0 ? Math.min(t, total - 0.001) : 0;
  const togglePlay = () => {
    if (!total) return;
    if (!playing) claimPlayback("phone-editor");
    setPlaying(!playing);
  };

  const [pickRaw, setPick] = useState<Pick>(null);
  const pick = pickAlive(pickRaw, segs, texts);
  // The shots, texts, white line and pick as last drawn, for the stable timeline tap handler (pickOn).
  const here = useRef({ segs, texts, time, pick });
  useEffect(() => { here.current = { segs, texts, time, pick }; });
  const [sheet, setSheet] = useState<SheetKind>(null);
  // "What to film": a full-screen page with its own history entry (never under a sheet).
  const [page, setPage] = useState(false);
  // "Check your shots" after several clips went into shots at once: their ids (founder-approved editor mockup 0d).
  const [check, setCheck] = useState<string[]>([]);
  // Read from the latest render: an upload that lands later records the video as it is then, not as it was when
  // the upload started (Codex 2027-01-01).
  const latest = useRef({ run, texts, total });
  useEffect(() => { latest.current = { run, texts, total }; });
  // Shots uploading (their ids), "hook" for a filmed hook, "up:<n>" for clips going in at the end.
  const busy = useSyncExternalStore(subscribeUploads, () => uploadsFor(run.id), () => uploadsFor(""));
  const setBusy = (keys: string[], on: boolean) => markUploads(run.id, keys, on);
  // Off while a clip or the hook is still uploading: a reel saved then would miss it (Codex 2027-01-01).
  const canSave = segs.some((x) => x.src) && busy.length === 0;
  // Read live in handlers (an upload that landed a moment ago is already gone from it).
  const busyRef = { get current() { return uploadsFor(run.id); } };
  // Save: the export lives here (not in its screen), so "Keep editing" never stops a reel being saved.
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const exp = useExport({ run, beforeExport: p.beforeExport, onToast: setSaveError, onDone: p.onExported });
  // Save tapped while clips were still being prepared (a ref: the screen already says "Getting your clips ready").
  const wantSave = useRef(false);
  // A save waiting its turn (edits made while the last one was still saving): the screen shows it saving, never the
  // last reel as this one (Codex 2027-01-01).
  const [queued, setQueued] = useState(false);
  // What the running save is of, to tell whether Save tapped again has anything new.
  const savedOf = useRef<string | null>(null);
  const launch = () => { savedOf.current = contentKey(latest.current.run); void exp.start(); };

  const startSave = () => {
    setSaveError(null);
    if (exp.busy) {
      if (contentKey(latest.current.run) !== savedOf.current) { wantSave.current = true; setQueued(true); }
      return;
    }
    // A reel saved before these edits never shows as the result of this save.
    exp.setDone(null);
    if (exp.preparing || busyRef.current.length) { wantSave.current = true; return; }
    launch();
  };
  // Clips still being prepared when Save was tapped: it starts by itself once they are ready. In an effect, never while
  // rendering: starting saves the run first, which updates the page around the editor.
  const startRef = useRef(() => {});
  useEffect(() => { startRef.current = () => { setQueued(false); setSaveError(null); exp.setDone(null); launch(); }; });
  // The export found clips still being prepared after it started (useExport "still being prepared"): it waits again and
  // starts by itself once they are ready, instead of spinning forever (Codex 2027-01-01).
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !exp.busy && exp.preparing && !exp.done) wantSave.current = true;
    wasBusy.current = exp.busy;
  }, [exp.busy, exp.preparing, exp.done]);
  // Never while a clip is still uploading, or the reel would miss it (Codex 2027-01-01).
  const ready = !exp.preparing && !exp.busy && busy.length === 0;
  useEffect(() => {
    if (!ready || !wantSave.current) return;
    wantSave.current = false;
    void startRef.current();
  }, [ready]);
  // The screen stays on while saving (a phone that sleeps stops the export).
  useEffect(() => {
    if (!exp.busy || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    let stop = false;
    void (navigator as Navigator & { wakeLock: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock.request("screen").then((l) => { if (stop) void l.release(); else lock = l; }).catch(() => undefined);
    return () => { stop = true; void lock?.release().catch(() => undefined); };
  }, [exp.busy]);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  // Undo / Redo: each edit keeps what was there before it.
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const snap = useCallback((): Snap => {
    const { run: r, texts: x, total: len } = latest.current;
    return { hook: r.hook, demo: r.demo, texts: x, sounds: soundPieces(r, len), sourceRefId: r.sourceRefId ?? null };
  }, []);
  useEffect(() => {
    const ref = p.snapRef;
    ref.current = () => { setPast((st) => pushSnap(st, snap())); setFuture([]); };
    return () => { ref.current = null; };
  }, [p.snapRef, snap]);
  const act = (fn: () => void) => {
    setPast((s) => pushSnap(s, snap()));
    setFuture([]);
    fn();
  };
  // Edit (batch B) visit state: one undo step per visit, changes merged (see openEdit).
  const editSnap = useRef(false);
  const editLive = useRef<Record<string, Partial<Adjust>>>({});
  // Per styled piece, this visit: its look and the clip's when the visit's first change came, and every change since, so
  // a slider pushed past a piece's limit and back gives the piece its old value again (Codex 2027-01-02).
  const editBase = useRef<Record<string, PieceVisit>>({});
  // A new visit, Undo, Redo, Reset or Done: a Fit still reading its video's shape is dropped (Codex).
  const editGen = useRef(0);
  const freshEdit = (to?: Snap) => {
    editSnap.current = false; editLive.current = {}; editBase.current = {}; editGen.current++;
    // Undo or Redo to a reel without the clip being edited: Edit closes, so it never follows the next tap or pops open
    // again when the clip comes back (verification + Codex 2027-01-02).
    if (to && sheet?.kind === "edit" && sheet.id !== "hook" && !to.demo.clips?.some((c) => c.id === sheet.id)) setSheet(null);
  };
  // Sounds removed since the last Undo or Redo: a late volume save never brings them back (Codex 2027-01-01). Undo and
  // Redo clear it, so a sound brought back by Undo can change volume again.
  const removedSounds = useRef(new Set<string>());
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast(past.slice(0, -1));
    setFuture((f) => pushSnap(f, snap()));
    setPlaying(false);
    removedSounds.current.clear();
    // An Edit still open starts again from what Undo brought back.
    freshEdit(prev);
    p.onRestore(prev);
  };
  const redo = () => {
    const next = future[future.length - 1];
    if (!next) return;
    setFuture(future.slice(0, -1));
    setPast((s) => pushSnap(s, snap()));
    setPlaying(false);
    removedSounds.current.clear();
    freshEdit(next);
    p.onRestore(next);
  };

  // Files: one hidden picker for filming, one for the phone's videos. The slot they fill is kept while the picker is open.
  const filmInput = useRef<HTMLInputElement>(null);
  const pickInput = useRef<HTMLInputElement>(null);
  const pickOneInput = useRef<HTMLInputElement>(null);
  const target = useRef<{ id: string | null; many: boolean; hook?: boolean }>({ id: null, many: false });
  const openFiles = (id: string | null, how: "film" | "phone", many = false) => {
    target.current = { id, many };
    (how === "film" ? filmInput : pickInput).current?.click();
  };
  // Screenshots into shots (batch E): pick pictures, tap a spot on each, the editor makes the clips. No AI.
  const shotsInput = useRef<HTMLInputElement>(null);
  const [shotPics, setShotPics] = useState<{ files: File[]; id: string | null } | null>(null);
  const openShots = async (id: string | null) => {
    if (!(await canBake())) { setToast("This phone can't make clips from pictures. Record your screen instead."); return; }
    target.current = { id, many: true };
    shotsInput.current?.click();
  };
  const onPickedShots = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|heic)$/i.test(f.name)).slice(0, 12);
    if (!files.length) return;
    // Alone on screen: open sheets share one Back step, so What to film / the shot sheet close first (Codex).
    const id = target.current.id;
    closeThen(() => setShotPics({ files, id }));
  };
  // The shots they go in, in order, from the one tapped (their lengths set the clip lengths).
  // Same shots placeVideos fills (never one still uploading; Codex).
  const shotSlots = (id: string | null, up: readonly string[]) => [...(id ? [id] : []), ...empty.map((c) => c.id).filter((x) => x !== id && !up.includes(x))];
  // The last picture pushes in further (the payoff), unless it is one picture for an early shot.
  const shotPlan = (id: string | null, count: number, up: readonly string[]) => {
    const slots = shotSlots(id, up);
    return Array.from({ length: count }, (_, k) => {
      const payoff = k === count - 1 && (count >= 2 || slots[k] === clips[clips.length - 1]?.id);
      return { len: shotLen(clips.find((c) => c.id === slots[k])?.target, payoff), payoff };
    });
  };
  const makeShots = (picks: ShotPick[]) => {
    const id = shotPics?.id ?? null;
    setShotPics(null);
    const plan = shotPlan(id, picks.length, busyRef.current);
    const make = async (files: File[]) => {
      const out: File[] = [];
      for (let k = 0; k < files.length; k++) {
        const pick = picks[k];
        out.push(await bakeScreenshot(pick.file, { tap: pick.tap, look: pick.look, len: plan[k].len, payoff: plan[k].payoff, seed: k + 1, name: pick.file.name }));
      }
      return out;
    };
    // Like an upload, it keeps going if the editor is left (the shots fill from run-view's latest reel).
    void placeVideos(picks.map((x) => x.file), id, true, make);
  };
  const onFiles = async (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name));
    if (!files.length) return;
    const { id, many, hook } = target.current;
    if (hook) {
      // One filmed hook at a time (two could land in either order; Codex).
      if (busyRef.current.includes("hook")) return;
      closeSheet();
      setBusy(["hook"], true);
      // The hook it replaces: a new hook made or picked while this uploads is never taken off by it (Codex 2027-01-01).
      // From run-view, not this editor: it may have been left (and its copy gone stale) before the upload lands (Codex).
      const was = hookKey(p.currentRun());
      try {
        const [c] = await uploadInOrder(files.slice(0, 1));
        if (hookKey(p.currentRun()) !== was) setToast("The hook changed meanwhile. Your video is in My files.");
        else act(() => p.onOwnHook(c));
      } catch {
        setToast("Couldn't add your video. Try again.");
      } finally {
        setBusy(["hook"], false);
      }
      return;
    }
    await placeVideos(files, id, many);
  };
  // Videos into shots. `make` turns picked files into videos first (screenshots), inside the same "uploading" mark,
  // so Save waits for it and the shots show "Adding your clip" the whole time.
  const placeVideos = async (files: File[], id: string | null, many: boolean, make?: (files: File[]) => Promise<File[]>) => {
    // A shot already uploading takes nothing more until it lands (two uploads could land out of order; Codex).
    if (id && busyRef.current.includes(id)) return;
    closeSheet();
    // Replace and Film it: one video for that shot. From your phone / Add clip: all picked, in order.
    const one = Boolean(id) && (!many || files.length === 1);
    const wait = one && id ? [id] : [...(id ? [id] : []), ...empty.map((c) => c.id).filter((x) => x !== id && !busyRef.current.includes(x))];
    // Clips with no shot to go in still count as uploading, so Save waits for them too (Codex 2027-01-01).
    const mark = [...wait, `up:${uid()}`];
    setBusy(mark, true);
    try {
      const picked = one ? files.slice(0, 1) : files;
      const ups = await uploadInOrder(make ? await make(picked) : picked);
      // The undo step is taken when the videos land, so a failed upload leaves history alone.
      if (one && id) act(() => p.onPlace(id, ups[0]));
      else {
        // The shots they really went in (a shot filled meanwhile, by Undo, sends its clip to the end; Codex).
        let placed: string[] = [];
        act(() => { placed = p.onPlaceMany(ups, wait); });
        // Check your shots covers the player: it stops first (no sound behind it; Codex 2027-01-01).
        if (placed.length >= 2) setPlaying(false);
        setCheck(placed);
      }
    } catch {
      setToast("Couldn't add your clip. Try again.");
    } finally {
      setBusy(mark, false);
    }
  };


  // Edit open and another clip tapped: Edit moves to it (a fresh undo step); a text or the same clip closes it (Codex).
  const editPick = useRef<(x: Pick) => void>(() => {});
  useEffect(() => {
    editPick.current = (x) => {
      if (sheet?.kind !== "edit") return;
      const id = x?.kind === "hook" ? "hook" : x?.kind === "clip" ? x.id : null;
      if (id === sheet.id) return;
      if (id) { freshEdit(); setSheet({ kind: "edit", id }); return; }
      editGen.current++;
      window.history.back();
    };
  });
  // Stable, so the memoized timeline rows never redraw while playing.
  const scrub = useCallback((x: number) => { setPlaying(false); setT(x); }, [setT]);
  const pickOn = useCallback((x: Pick) => {
    const { segs: all, texts: words, time: now, pick: old } = here.current;
    setPick((cur) => (samePick(cur, x) ? null : x));
    editPick.current(samePick(old, x) ? null : x);
    // Live test 2027-01-01: a tapped shot or text shows in the player (only when picking it, never when unpicking).
    const to = seekForPick(x, old, all, words, now);
    if (to !== null) { setPlaying(false); setT(to); }
  }, [setT]);
  const openSlot = useCallback((id: string) => setSheet({ kind: "slot", id }), []);
  const addClip = useCallback(() => { target.current = { id: null, many: true }; pickInput.current?.click(); }, []);

  const closeSheet = () => {
    if (sheet) window.history.back();
  };
  // Leave the editor from a sheet only after the sheet's history entry is gone: moving first, its pop would land back
  // on the editor.
  const closeThen = (fn: () => void) => {
    if (!sheet && !page) return fn();
    window.addEventListener("popstate", () => setTimeout(fn, 0), { once: true });
    window.history.back();
  };

  const seg = pick?.kind === "clip" ? segs.find((s) => s.id === pick.id) : pick?.kind === "hook" ? segs.find((s) => s.id === "hook") : undefined;
  const split = () => {
    if (!seg || seg.id === "hook" || !canSplitAt(seg, time)) return setToast("Move the white line inside the clip to split it.");
    const { file } = fileAt(seg, time - seg.offset);
    const change = splitDemoClip(run, seg.id, file, uid(), uid());
    if (change) act(() => p.save(change));
  };
  const remove = () => {
    if (!seg || seg.id === "hook") return;
    const id = seg.id;
    act(() => p.onDeleteClip(id));
    setPick(null);
  };

  const setSpeed = (s: Seg, v: number) => {
    if (Math.abs(speedOf(s.adjust) - v) >= 0.01) act(() => p.onAdjust(s.id, { ...(s.adjust ?? {}), speed: v }));
    closeSheet();
  };
  const pickOne = () => pickOneInput.current?.click();
  const slotClip = sheet?.kind === "slot" ? clips.find((x) => x.id === sheet.id) ?? null : null;
  const speedSeg = sheet?.kind === "speed" ? segs.find((x) => x.id === sheet.id) ?? null : null;

  // Edit (batch B): light, colour, zoom, rotate, fit, flip. Live on the preview; one undo step per visit (taken at the
  // first change). Changes merge into what was just set (a fast slider can run ahead of the next draw).
  const editSeg = sheet?.kind === "edit" ? segs.find((x) => x.id === sheet.id) ?? null : null;
  const openEdit = (id: string) => { freshEdit(); setPlaying(false); setSheet({ kind: "edit", id }); };
  const once = (fn: () => void) => { if (editSnap.current) return fn(); editSnap.current = true; act(fn); };
  const adjustOf = (s: Seg) => editLive.current[s.id] ?? s.adjust ?? {};
  // A piece cut on the computer with its own look gets the same change, or it would hide it (Codex). Its own looks move
  // by as much as the clip's, so styled pieces keep their difference (pieceLook, shared with the computer).
  // Reset sets the values outright (`before` null): every piece goes back to none.
  const piecesTo = (s: Seg, patch: Partial<Adjust>, before: Partial<Adjust> | null) => {
    for (const part of s.parts) {
      if (!part.adjust) continue;
      const k = `${s.id}|${part.id}`;
      const cur = editLive.current[k] ?? part.adjust;
      let next: Partial<Adjust>;
      if (before) {
        const step = pieceStep(editBase.current[k], cur, patch, before);
        editBase.current[k] = step.visit;
        next = step.next;
      } else {
        next = { ...cur, ...patch };
        delete editBase.current[k];
      }
      editLive.current[k] = next;
      p.onPieceAdjust(s.id, part.id, next);
    }
  };
  const adjustNow = (s: Seg, patch: Partial<Adjust>, also?: () => void, outright = false) => {
    const before = adjustOf(s);
    const next = { ...before, ...patch };
    editLive.current[s.id] = next;
    once(() => { p.onAdjust(s.id, next); piecesTo(s, patch, outright ? null : before); also?.(); });
  };
  const srcOf = (s: Seg) => (s.src ? (s.id === "hook" ? s.src : previewOf(s.src)) : null);
  // Never waits (Codex: fast taps lost turns): a turn by 90 swaps the picture's sides, so a fitted box just takes the
  // other shape. A place made on the computer (a crop, or moved) becomes the whole picture, fitted.
  const rotateSeg = (s: Seg) => {
    const rotate = (rotOf(adjustOf(s)) + 90) % 360;
    const pl = s.place;
    adjustNow(s, { rotate }, pl ? () => p.onFit(s.id, placeFit(1 / pl.ratio)) : undefined);
    if (customPlace(pl)) setToast("Turned. The whole clip shows now.");
  };
  // Fit on a crop or move made on the computer shows the whole picture; Reset goes back to full screen. Both say so
  // (Undo brings it back).
  const fitSeg = async (s: Seg) => {
    const pl = s.place;
    if (pl && customPlace(pl)) {
      setToast("The whole clip shows now.");
      return once(() => p.onFit(s.id, placeFit(pl.ratio)));
    }
    if (pl) return once(() => p.onFit(s.id, undefined));
    const src = srcOf(s), gen = editGen.current;
    const r = src ? await videoRatio(src) : null;
    if (gen !== editGen.current) return;
    if (!r) return setToast("Could not read this video. Try again.");
    once(() => p.onFit(s.id, placeFit(turnedRatio(r, rotOf(adjustOf(s))))));
  };
  const resetSeg = (s: Seg) => {
    editGen.current++;
    const patch = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, zoom: 0, panX: 0, panY: 0, flip: false, rotate: 0 };
    adjustNow(s, patch, s.place ? () => p.onFit(s.id, undefined) : undefined, true);
    if (customPlace(s.place)) setToast("Reset. Back to full screen.");
  };

  // Texts: a drag on the player is one undo step (taken at its first move).
  const dragSnap = useRef(false);
  const moveText = (id: string, patch: { x?: number; y?: number; size?: number }) => {
    if (!dragSnap.current) {
      dragSnap.current = true;
      setPast((st) => pushSnap(st, snap()));
      setFuture([]);
      const end = () => { dragSnap.current = false; window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); };
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    }
    p.onPatchText(id, patch);
  };
  const saveText = (id: string | null, words: string, look?: Partial<TextLayer>, all = false) => {
    const text = words.trim();
    closeSheet();
    if (id) {
      const cur = texts.find((x) => x.id === id);
      if (!cur || cur.text === text) return;
      if (!text) { act(() => p.onRemoveText(id)); setPick(null); return; }
      act(() => p.onPatchText(id, { text }));
      return;
    }
    if (!text) return;
    const w = textWindow(segs, time);
    if (w) act(() => { p.onAddText(null, w, text, undefined, look); if (look && all) for (const x of texts) p.onPatchText(x.id, look); });
  };
  // A look, colour or font from the Edit text sheet: on the video at once, one undo step per tap; "All texts" gives
  // every text the same (founder 2027-01-02, like Instagram; "apply to all" like CapCut and Opus Clip).
  const styleText = (id: string, patch: Partial<TextLayer>, all: boolean) => {
    const targets = all ? texts : texts.filter((x) => x.id === id);
    if (targets.length) act(() => { for (const x of targets) p.onPatchText(x.id, patch); });
  };
  const pickedText = pick?.kind === "text" ? texts.find((x) => x.id === pick.id) ?? null : null;
  const sizeText = (dir: 1 | -1) => {
    if (!pickedText) return;
    const size = nextSize(pickedText.size, dir);
    if (size !== pickedText.size) act(() => p.onPatchText(pickedText.id, { size }));
  };
  const pieces = soundPieces(run, total);
  const viral = p.source ? refSoundSrc(p.source) : null;
  const setPieces = (next: SoundPiece[]) => act(() => p.onPieces(next));
  // A volume saved a moment after the slider stops uses the sound line as it is then, and never brings back a sound
  // removed in the meantime (Codex 2027-01-01).
  const setVolume = (id: string, v: number) => {
    if (removedSounds.current.has(id)) return;
    const now = soundPieces(latest.current.run, latest.current.total);
    if (!now.some((x) => x.id === id && x.volume !== v)) return;
    setPieces(now.map((x) => (x.id === id ? { ...x, volume: v } : x)));
  };

  // Sound (batch C, founder 2027-01-02): the viral reel's sound, one from the phone, or one from My files. A new sound
  // goes on its own row under the whole video, like the computer's. Save waits while it uploads.
  const soundInput = useRef<HTMLInputElement>(null);
  const newRow = (list: SoundPiece[]) => (list.length ? Math.max(...list.map((x) => x.row ?? 0)) + 1 : 0);
  const onSoundFile = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("audio/") && !f.type.startsWith("video/") && !/\.(mp3|m4a|aac|wav|ogg|mp4|mov)$/i.test(f.name)) { setToast("Pick a song or a video with sound."); return; }
    closeSheet();
    const mark = [`up:sound:${uid()}`];
    setBusy(mark, true);
    try {
      const { mediaId } = await uploadFile(f, true);
      const src = `/api/media/${mediaId}`;
      const length = await audioLength(src);
      if (length === null) { setToast("This file has no sound we can play."); return; }
      act(() => p.onAddSound({ id: uid(), kind: "upload", src, name: f.name.replace(/\.[^.]+$/, "").slice(0, 60) || "Your sound", start: 0, length: Math.round(length * 10) / 10, volume: 100 }));
      setToast("Sound added");
    } catch {
      setToast("Couldn't add your sound. Try again.");
    } finally {
      setBusy(mark, false);
    }
  };

  // Drag to trim (batch A): saved when the finger lifts, one undo step; the white line goes to the moved edge so the
  // player shows the new first (or last) frame.
  // Stable for the memoized timeline (it never redraws while playing); the handlers run with the latest props.
  const trimLive = useRef<{ trim: (id: string, parts: Part[], edge: "start" | "end") => void; text: (id: string, a: number, b: number) => void; move: (id: string, before: string | null) => void }>({ trim: () => {}, text: () => {}, move: () => {} });
  useEffect(() => {
    trimLive.current = {
      trim: (id, parts, edge) => {
        setPlaying(false);
        const before = timeline(latest.current.run, p.source).find((x) => x.id === id);
        act(() => p.onParts(id, parts));
        if (!before) return;
        // The new edge on screen: the start stays at the clip's place; the end moves by the kept length.
        const sp = before.editable ? speedOf(before.adjust) : 1;
        const len = parts.reduce((n, x) => n + (x.end - x.start), 0) / sp;
        setT(edge === "start" ? before.offset : Math.max(before.offset, before.offset + len - 0.05));
      },
      text: (id, start, end) => act(() => p.onPatchText(id, { start, end })),
      // Hold and drag (batch F): the white line goes to the moved clip's new start.
      move: (id, before) => {
        setPlaying(false);
        const cur = latest.current.run;
        const at = timeline({ ...cur, demo: { ...cur.demo, clips: moveClipBefore(demoClips(cur), id, before) } }, p.source).find((x) => x.id === id);
        act(() => p.onMoveClip(id, before));
        if (at) setT(at.offset);
      },
    };
  });
  const trimBy = useCallback((id: string, parts: Part[], edge: "start" | "end") => trimLive.current.trim(id, parts, edge), []);
  const timeText = useCallback((id: string, start: number, end: number) => trimLive.current.text(id, start, end), []);
  const moveBy = useCallback((id: string, before: string | null) => trimLive.current.move(id, before), []);

  // The example clips on What to film play with sound, so the editor stops first (Codex 2027-01-01).
  const openPage = () => { setPlaying(false); setPage(true); };
  const tools = toolsFor(pick);
  const firstEmpty = empty[0] ?? null;
  const showStart = !hasDemo(run) && !pick;

  if (askKind) return <KindPage onBack={p.nav.back} onPick={answerKind} />;

  return (
    <div className="relative flex h-full flex-col overflow-hidden text-white" style={{ background: INK }}>
      {/* A phone turned sideways: too little room to edit, so ask to turn it back, like CapCut and Instagram (live test
          2027-01-02). Nothing is lost underneath. */}
      <div role="alert" className="absolute inset-0 z-[60] hidden flex-col items-center justify-center gap-3 px-8 text-center [@media(orientation:landscape)_and_(pointer:coarse)_and_(max-height:500px)]:flex" style={{ background: INK }}>
        <p className="text-[20px] font-bold">Turn your phone upright</p>
        <p className="text-[15px] text-white/70">Editing works best standing up. Your edits are safe.</p>
      </div>
      <input ref={filmInput} type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
      <input ref={pickOneInput} type="file" accept="video/*" className="hidden" onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
      <input ref={pickInput} type="file" accept="video/*" multiple className="hidden" onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
      <input ref={soundInput} type="file" accept="audio/*,video/*" className="hidden" onChange={(e) => { void onSoundFile(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={shotsInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { onPickedShots(e.target.files); e.target.value = ""; }} />

      {/* Top: back to the hook, the title, (Save comes with the export step). */}
      <div className="flex shrink-0 items-center gap-2 px-2 pt-[max(4px,env(safe-area-inset-top))]" style={{ height: 52 }}>
        <button type="button" onClick={p.nav.back} aria-label="Back" className="flex h-11 w-11 items-center justify-center"><ArrowLeft className="h-6 w-6" /></button>
        <p className="min-w-0 flex-1 truncate text-center text-[16px] font-bold">Edit your reel</p>
        <button type="button" disabled={!canSave} onClick={() => { setPlaying(false); setSaveOpen(true); startSave(); }}
          className="btn-primary min-h-11 px-3.5 text-[15px] font-bold [border-color:#fff] [box-shadow:2px_2px_0_#fff] disabled:opacity-40">
          {exp.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Save
        </button>
      </div>

      {p.nav.error && <p role="alert" className="mx-3 mb-1 shrink-0 bg-red-600/20 px-3 py-2 text-[14px] font-semibold text-red-200">{p.nav.error}</p>}

      {/* Player: the real video (hook, clips, texts, sound) on one clock. Tap to play or pause. */}
      <div className="relative flex min-h-0 flex-1 justify-center px-3 pt-1">
        <div role="button" tabIndex={0} aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePlay(); } }}
          className="relative h-full max-w-full overflow-hidden bg-black [container-type:size]" style={{ aspectRatio: "9 / 16" }}>
          <Player segs={segs} texts={texts} time={time} playing={playing} masterRef={masterRef} moving={pickedText?.id ?? null} onMove={moveText} />
          {!playing && total > 0 && !showStart && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-14 w-14 items-center justify-center bg-black/45"><Play className="ml-1 h-6 w-6" fill="currentColor" /></span>
            </span>
          )}
          {showStart && (
            <div className="@container absolute inset-x-0 bottom-0 p-3" style={{ background: `linear-gradient(transparent, ${INK}f2 45%)` }} onClick={(e) => e.stopPropagation()}>
              {/* A small player (iPhone SE: about 180 px wide) gets smaller words, so the buttons stay one line (live test 2027-01-01). */}
              <p className="pt-6 text-[17px] font-black leading-tight @max-[240px]:text-[14px]">Your hook is in. Now the demo.</p>
              <p className="mt-0.5 text-[13.5px] text-white/75 @max-[240px]:text-[11.5px] @max-[240px]:leading-snug">{empty.length || 4} quick shots of your app. We show you how.</p>
              <button type="button" onClick={openPage}
                className="btn-primary mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 whitespace-nowrap text-[15.5px] font-bold [border-color:#fff] [box-shadow:2px_2px_0_#fff] @max-[240px]:min-h-11 @max-[240px]:gap-1 @max-[240px]:text-[12.5px]">
                <Lightbulb className="h-5 w-5 shrink-0 @max-[240px]:h-4 @max-[240px]:w-4" />Show me what to film
              </button>
              <button type="button" onClick={() => openFiles(firstEmpty?.id ?? null, "phone", true)} className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap text-[14px] font-bold @max-[240px]:gap-1 @max-[240px]:text-[12px]" style={{ color: LINK }}>
                <Plus className="h-4 w-4 shrink-0" />or add clips you have
              </button>
            </div>
          )}
        </div>
      </div>

      <Sounds run={run} total={total} time={time} playing={playing} />

      {/* Play row: time, play, undo / redo. */}
      <div className="flex shrink-0 items-center justify-between px-3 pt-1.5 text-[13px] font-semibold tabular-nums text-white/70">
        <span className="w-[112px]">{clockTenths(time)} / {clockTenths(total)}</span>
        <button type="button" onClick={togglePlay} disabled={!total} aria-label={playing ? "Pause" : "Play"} className="flex h-11 w-11 items-center justify-center disabled:opacity-30" style={{ color: INK }}>
          {/* The round white play of the approved mockup, inside a square tap area (buttons stay square). */}
          <span className="keep-round flex h-[38px] w-[38px] items-center justify-center rounded-full bg-white">
            {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
          </span>
        </button>
        <span className="flex w-[112px] justify-end">
          <button type="button" onClick={undo} disabled={!past.length} aria-label="Undo" className="flex h-11 w-11 items-center justify-center disabled:opacity-30"><Undo2 className="h-5 w-5" /></button>
          <button type="button" onClick={redo} disabled={!future.length} aria-label="Redo" className="flex h-11 w-11 items-center justify-center disabled:opacity-30"><Redo2 className="h-5 w-5" /></button>
        </span>
      </div>

      <Timeline total={total} time={time} onScrub={scrub}
        track={<Track run={run} segs={segs} texts={texts} total={total} pick={pick} busy={busy} hookThumb={p.hookThumb} onPick={pickOn} onSlot={openSlot} onAdd={addClip} onTrim={trimBy} onTextTime={timeText} onReorder={moveBy} />} />

      <div className="mt-auto shrink-0 border-t border-white/10 px-2 pb-[max(12px,env(safe-area-inset-bottom))] pt-1.5" style={{ background: BAR }}>
        {editSeg && (
          <EditPanel name={editSeg.id === "hook" ? "Hook" : `Shot ${shotNumber(clips, editSeg.id)}`} adjust={editSeg.adjust} fit={Boolean(editSeg.place) && !customPlace(editSeg.place)}
            // Volume for a shot only: hook parts are silent by design (generated with no sound).
            sound={editSeg.id === "hook" ? null : soundOf(editSeg)}
            // A piece cut on the computer counts too (Codex): its moving zoom, its own look to reset.
            moving={editSeg.parts.some((_, k) => fullAdjust(pieceAdjust(editSeg, k)).keys.length > 0)}
            changed={Boolean(editSeg.place) || editSeg.parts.some((_, k) => looksChanged(pieceAdjust(editSeg, k)))}
            onChange={(patch) => adjustNow(editSeg, patch)} onRotate={() => rotateSeg(editSeg)} onFit={() => void fitSeg(editSeg)}
            onFlip={() => adjustNow(editSeg, { flip: !fullAdjust(adjustOf(editSeg)).flip })} onReset={() => resetSeg(editSeg)} onDone={() => { editGen.current++; setSheet(null); }} />
        )}
        {!editSeg && tools === "main" && (
          <Tools items={[
            { icon: Lightbulb, label: "What to film", lead: Boolean(firstEmpty), on: openPage },
            { icon: Type, label: "Text", on: () => (textWindow(segs, time) ? setSheet({ kind: "text", id: null }) : setToast("Add a clip first.")) },
            { icon: Music, label: "Sound", on: () => setSheet({ kind: "sound" }) },
            { icon: Plus, label: "Add clip", on: () => openFiles(null, "phone") },
          ]} />
        )}
        {!editSeg && tools === "clip" && seg && (
          <Tools title={`Shot ${shotNumber(clips, seg.id)}${segs.filter((x) => x.id !== "hook").length > 1 ? " · Hold it to move it" : ""}`} items={[
            { icon: RotateCcw, label: "Replace", lead: true, on: () => openFiles(seg.id, "phone") },
            { icon: SlidersHorizontal, label: "Edit", on: () => openEdit(seg.id) },
            { icon: SplitSquareHorizontal, label: "Split", on: split },
            { icon: Gauge, label: "Speed", on: () => setSheet({ kind: "speed", id: seg.id }) },
            { icon: Trash2, label: "Delete", on: remove },
            // Live test 2027-01-01: a picked shot had no way back to Text / Sound (the hook and text rows have Close).
            { icon: X, label: "Close", on: () => setPick(null) },
          ]} />
        )}
        {!editSeg && tools === "hook" && (
          <Tools title="Hook" items={[
            // Redo lives in Replace now (batch B: one place to change the hook).
            { icon: RotateCcw, label: "Replace", lead: true, on: () => setSheet({ kind: "hook" }) },
            { icon: SlidersHorizontal, label: "Edit", on: () => openEdit("hook") },
            { icon: Gauge, label: "Speed", on: () => setSheet({ kind: "speed", id: "hook" }) },
            { icon: X, label: "Close", on: () => setPick(null) },
          ]} />
        )}
        {!editSeg && tools === "text" && pickedText && (
          <Tools title="Text: drag it on the video to move it" items={[
            { icon: Pencil, label: "Edit", lead: true, on: () => setSheet({ kind: "text", id: pickedText.id }) },
            { icon: AArrowUp, label: "Bigger", on: () => sizeText(1) },
            { icon: AArrowDown, label: "Smaller", on: () => sizeText(-1) },
            // A second or third text (founder 2027-01-02: "what if we wanted to add a second subtitle?").
            { icon: Plus, label: "Add text", on: () => (textWindow(segs, time) ? setSheet({ kind: "text", id: null }) : setToast("Add a clip first.")) },
            { icon: Trash2, label: "Delete", on: () => { const id = pickedText.id; act(() => p.onRemoveText(id)); setPick(null); } },
            { icon: X, label: "Close", on: () => setPick(null) },
          ]} />
        )}
      </div>

      {slotClip && <SlotSheet clip={slotClip} n={shotNumber(clips, slotClip.id)} onClose={() => setSheet(null)} onFilm={() => openFiles(slotClip.id, "film")} onPhone={() => openFiles(slotClip.id, "phone", true)} onFiles={() => { const id = slotClip.id; closeThen(() => p.onShotFiles(id)); }} onShots={() => void openShots(slotClip.id)} />}
      {saveOpen && (
        <SaveScreen title={run.title} exp={exp} error={saveError} queued={queued} onClose={() => setSaveOpen(false)} onRetry={startSave} />
      )}
      {shotsToCheck(clips, check).length > 0 && !page && !sheet && (
        <CheckShots ids={shotsToCheck(clips, check)} clips={clips} onClose={() => setCheck([])}
          onSwap={(a, b) => act(() => {
            const { run: r, texts: x } = latest.current;
            const demo = { ...r.demo, clips: swapShots(demoClips(r), a, b) };
            const moved = moveTexts(x, timeline(r, p.source), timeline({ ...r, demo }, p.source));
            p.save({ demo, ...(moved.some((t, i) => t !== x[i]) ? { texts: moved } : {}) });
          })} />
      )}
      {page && (
        <FilmPage clips={clips} views={p.views} busy={busy} onClose={() => setPage(false)}
          onFilm={(id) => openFiles(id, "film")} onPhone={(id, many) => openFiles(id, "phone", many)} onFiles={(id) => closeThen(() => p.onShotFiles(id))} onShots={(id) => void openShots(id)} />
      )}
      {shotPics && <ScreenshotsPage files={shotPics.files} plan={shotPlan(shotPics.id, shotPics.files.length, busy)} onClose={() => setShotPics(null)} onMake={makeShots} />}
      {speedSeg && (
        <Sheet x title="Speed" onClose={() => setSheet(null)}>
          <div className="mt-3 grid grid-cols-4 gap-2 pb-2">
            {SPEEDS.map((v) => {
              const on = Math.abs(speedOf(speedSeg.adjust) - v) < 0.01;
              return (
                <button key={v} type="button" aria-pressed={on} onClick={() => setSpeed(speedSeg, v)}
                  className={`min-h-12 border-2 text-[16px] font-bold ${on ? "border-accent bg-accent-tint text-accent" : "border-line-strong"}`}>{v}x</button>
              );
            })}
          </div>
        </Sheet>
      )}

      {sheet?.kind === "hook" && (
        <Sheet x title="Change the hook" onClose={() => setSheet(null)}>
          <div className="mt-2 divide-y divide-line pb-2">
            <HookRow icon={FolderOpen} name="Use a hook you made before" sub="Free. From My files" on={() => closeThen(() => p.onHookFiles())} />
            <HookRow icon={Upload} name="Upload your own" sub={busy.includes("hook") ? "Adding your video..." : "Free. A hook you filmed"} disabled={busy.includes("hook")} on={() => { target.current = { id: null, many: false, hook: true }; pickOne(); }} />
            <HookRow icon={Clapperboard} name="Pick another viral hook" sub="Makes a new hook. Your shots stay" on={() => closeThen(() => p.nav.step(2))} />
            <HookRow icon={UserRound} name="Change the face" sub="Makes a new hook. Same hook, someone else" on={() => closeThen(() => p.nav.step(3))} />
            {p.nav.redo && run.hook.generated && <HookRow icon={Sparkles} name="Make it again" sub="Same hook and face, made again" on={() => setSheet({ kind: "redo" })} />}
          </div>
        </Sheet>
      )}
      {sheet?.kind === "redo" && p.nav.redo && <RedoSheet who={p.nav.who} onClose={() => setSheet(null)} onRedo={(note) => p.nav.redo?.(note)} />}
      {sheet?.kind === "text" && (
        <TextSheet key={sheet.id ?? "new"} initial={sheet.id ? texts.find((x) => x.id === sheet.id)?.text ?? "" : ""} isNew={!sheet.id} onClose={() => setSheet(null)} onSave={(w, look, all) => saveText(sheet.id, w, look, all)}
          cur={sheet.id ? texts.find((x) => x.id === sheet.id) ?? null : null} base={lookBase(texts, time)} onStyle={(patch, all) => sheet.id && styleText(sheet.id, patch, all)}
          all={sheet.id ? [] : texts.filter((x) => x.text.trim())} onPickText={(x) => { closeSheet(); setPlaying(false); setT(Math.min(Math.max(0, total - 0.01), x.start)); setPick({ kind: "text", id: x.id }); }} />
      )}
      {sheet?.kind === "sound" && (
        <Sheet x title="Sound" onClose={() => setSheet(null)}>
          <div className="mt-2 divide-y divide-line pb-2">
            {pieces.map((s0) => (
              <div key={s0.id} className="py-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-soundtrack-tint text-soundtrack"><Music className="h-5 w-5" /></span>
                  <p className="min-w-0 flex-1 truncate text-[16px] font-semibold">{s0.kind === "hook" ? "Sound from the viral reel" : s0.name}</p>
                  <button type="button" onClick={() => { removedSounds.current.add(s0.id); setPieces(pieces.filter((x) => x.id !== s0.id)); }} className="min-h-11 px-2 text-[14px] font-bold text-red-600">Remove</button>
                </div>
<Volume value={s0.volume} onCommit={(v) => setVolume(s0.id, v)} />
              </div>
            ))}
            {!pieces.length && <p className="py-3 text-[15px] text-muted">No sound yet.</p>}
            {viral && p.source && !pieces.some((x) => x.kind === "hook") && (
              <button type="button" onClick={() => { const src = p.source; if (src) setPieces([...pieces, { id: uid(), kind: "hook", src: viral, name: soundName(src), refId: src.id, at: 0, end: total, start: 0, volume: 100, row: newRow(pieces) }]); closeSheet(); }}
                className="flex min-h-12 w-full items-center gap-3 py-3 text-left text-[16px] font-bold text-accent">
                <Plus className="h-5 w-5" />Use the sound from the viral reel
              </button>
            )}
            <button type="button" onClick={() => soundInput.current?.click()} className="flex min-h-12 w-full items-center gap-3 py-3 text-left text-[16px] font-bold text-accent">
              <Upload className="h-5 w-5" />Upload a sound
            </button>
            <button type="button" onClick={() => closeThen(() => p.onSoundFiles())} className="flex min-h-12 w-full items-center gap-3 py-3 text-left text-[16px] font-bold text-accent">
              <FolderOpen className="h-5 w-5" />From My files
            </button>
            <p className="flex gap-2 pt-3 text-[14px] leading-snug text-muted"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />Want a trending sound? Add it in Instagram when you post. Instagram lets you use those sounds only there.</p>
          </div>
        </Sheet>
      )}
      {toast && <div role="status" className="fixed bottom-28 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 bg-white px-4 py-2.5 text-center text-[14px] font-semibold" style={{ color: INK }}>{toast}</div>}
    </div>
  );
}

/** Uploads up to 3 videos at once and gives them back in the order picked (like the computer's fillShots). */
/** What a saved reel is made of: a save with the same key has nothing new to save. */
const contentKey = (r: Run) => JSON.stringify([r.hook, r.demo, r.texts, r.sounds, r.sound]);

/** Which hook video is in (made, picked or uploaded); trims, speed and texts do not change it. */
const hookKey = (r: Run) => `${r.hook.generated?.src ?? ""}|${r.hook.mode}|${r.hook.source ?? ""}|${r.sourceRefId ?? ""}`;

async function uploadInOrder(files: File[]): Promise<Clip[]> {
  const out: Clip[] = new Array(files.length);
  let next = 0;
  // A failed upload stops new ones, and the error comes only after every upload still running has ended, so "uploading"
  // never clears while one is still going (Codex 2027-01-01).
  let failed: { error: unknown } | null = null;
  const worker = async () => {
    while (next < files.length && !failed) {
      const i = next++;
      try { out[i] = await clipFromFile(files[i]); } catch (error) { failed ??= { error }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, files.length) }, worker));
  if (failed) throw (failed as { error: unknown }).error;
  return out;
}

/** What plays at the playhead: the clip's video (two players taking turns), its layers, the texts, and the sounds. */
function Player({ segs, texts, time, playing, masterRef, moving, onMove }: { segs: Seg[]; texts: TextLayer[]; time: number; playing: boolean; masterRef: ReturnType<typeof usePreviewClock>["masterRef"]; moving: string | null; onMove: (id: string, p: { x?: number; y?: number; size?: number }) => void }) {
  const seg = segAt(segs, time);
  const rel = seg ? time - seg.offset : 0;
  const { file: at, i: piece } = seg ? fileAt(seg, rel) : { file: 0, i: 0 };
  // Not under a turned clip (batch B): its picture is not turned.
  const still = seg && seg.id !== "hook" && !seg.place && !rotOf(seg.adjust) && seg.src && thumbOf(seg.src) ? seg.src : null;
  return (
    <>
      {seg?.src ? (
        <>
          {/* The clip's picture under its video: a tapped or scrubbed-to clip still loading shows it, not black
              (live test 2027-01-01). Hidden by the video once it draws. */}
          {still && <ThumbImg key={still} src={still} eager className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}
          <SegmentVideos segs={segs} seg={seg} at={at} piece={piece} playing={playing} masterRef={masterRef} />
          <ClipLayers layers={seg.layers} rel={rel} playing={playing} />
        </>
      ) : null}
      {/* The picked text can be dragged (the rest ignore taps, so a tap plays or pauses). */}
      {texts.filter((x) => x.text.trim() && showsAt(x, time)).map((x) => <TextOverlay key={x.id} x={x} onPatch={x.id === moving ? onMove : undefined} picked={x.id === moving} />)}
    </>
  );
}

/** Sounds under the whole video, on the editor's clock. */
function Sounds({ run, total, time, playing }: { run: Run; total: number; time: number; playing: boolean }) {
  const pieces = useMemo(() => soundPieces(run, total), [run, total]);
  return <>{pieces.map((s, i, all) => <SyncedAudio key={s.id} src={s.src} at={soundAt({ ...s, end: pieceEnd(all, i, total) }, time)} playing={playing} volume={s.volume / 100} />)}</>;
}

/**
 * The timeline (CapCut / Edits, simple): a ruler, one row of clips (hook, then the shots; empty shots wait as dashed
 * slots after the video), texts, then sound. The white line in the middle is the playhead: scrolling moves it.
 * Only the scroll follows the clock; the rows themselves (Track) redraw only when the video changes.
 */
function Timeline({ total, time, onScrub, track }: { total: number; time: number; onScrub: (t: number) => void; track: React.ReactElement<TrackProps> }) {
  const box = useRef<HTMLDivElement>(null);
  const [half, setHalf] = useState(180);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const set = () => setHalf(Math.round(el.clientWidth / 2));
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The playhead drives the scroll, except while the seller scrolls it (then the scroll drives the playhead).
  const fromScroll = useRef(false);
  const expect = useRef<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (fromScroll.current) { fromScroll.current = false; return; }
    const want = Math.round(time * PX);
    if (Math.abs(el.scrollLeft - want) > 1) { expect.current = want; el.scrollLeft = want; }
  }, [time, half]);
  // The video got longer or shorter under a scrolled line (a clip landed in the shot it sat on): the preview catches
  // up with the line instead of the line pointing at a time the preview is not showing (Codex 2027-01-01).
  const lastTotal = useRef(total);
  useEffect(() => {
    if (lastTotal.current === total) return;
    lastTotal.current = total;
    const el = box.current;
    if (!el) return;
    // The white line was just moved (a drag trim seeks to the new edge): keep that exact time, never the scroll's
    // pixel-rounded one (Codex 2027-01-02: 1.005 s became 1.000 s, the clip before).
    if (expect.current !== null) return;
    const t = timeFor(el.scrollLeft, total);
    if (Math.abs(t - time) < 1e-6) return;
    fromScroll.current = true;
    onScrub(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs only when the length changes; time is read as it is then
  }, [total, onScrub]);
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    if (expect.current !== null && Math.abs(el.scrollLeft - expect.current) <= 2) { expect.current = null; return; }
    expect.current = null;
    // Past the end (empty shots) the time stops changing: no scrub, so the flag never sticks and skips the next jump
    // (Codex 2027-01-02).
    const t = timeFor(el.scrollLeft, total);
    if (Math.abs(t - time) < 1e-6) return;
    fromScroll.current = true;
    onScrub(t);
  };
  // The white line goes anywhere, back and forth (founder 2027-01-02; CapCut / Edits swipe the clips under it, Final
  // Cut Pro for iPad also taps the ruler and drags the line): tap a time on the ruler to jump there, or drag the white
  // dot (the clips slide under it, so the same scroll rule moves the video).
  const grab = useRef<{ pointer: number; x0: number; s0: number } | null>(null);
  const onRulerTap = (e: React.MouseEvent) => {
    const el = box.current, inner = el?.firstElementChild;
    if (!el || !inner || !(e.target as Element).closest("[data-ruler]")) return;
    const x = e.clientX - inner.getBoundingClientRect().left - half;
    fromScroll.current = false;
    onScrub(Math.min(Math.max(x / PX, 0), Math.max(total - 0.001, 0)));
  };
  return (
    <div className="relative mt-2 shrink-0">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[2px] -translate-x-1/2 bg-white" style={{ boxShadow: "0 0 0 1px rgba(0,0,0,0.35)" }}>
        <span className="keep-round absolute -left-[4px] -top-px h-[10px] w-[10px] rounded-full bg-white" />
      </div>
      {/* The white dot: drag it to move the line (a finger-sized grab area around the small dot). */}
      <div role="slider" tabIndex={0} aria-label="Drag to move the white line" aria-valuemin={0} aria-valuemax={Math.round(total * 10) / 10} aria-valuenow={Math.round(time * 10) / 10}
        className="absolute left-1/2 top-[-10px] z-20 h-[32px] w-[32px] -translate-x-1/2 cursor-ew-resize" style={{ touchAction: "none" }}
        onPointerDown={(e) => { const el = box.current; if (!el) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { pointer: e.pointerId, x0: e.clientX, s0: el.scrollLeft }; }}
        onPointerMove={(e) => { const g = grab.current, el = box.current; if (!g || !el || g.pointer !== e.pointerId) return; el.scrollLeft = g.s0 + (e.clientX - g.x0); }}
        onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
        onKeyDown={(e) => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); fromScroll.current = false; onScrub(Math.min(Math.max(time + (e.key === "ArrowRight" ? 0.1 : -0.1), 0), Math.max(total - 0.001, 0))); }} />
      <div ref={box} data-timeline onScroll={onScroll} onClick={onRulerTap} className="overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ touchAction: "pan-x" }}>
        <div style={{ paddingLeft: half, paddingRight: half, width: "max-content" }}>{track}</div>
      </div>
    </div>
  );
}

type TrackProps = { run: Run; segs: Seg[]; texts: TextLayer[]; total: number; pick: Pick; busy: readonly string[]; hookThumb: string | null; onPick: (p: Pick) => void; onSlot: (id: string) => void; onAdd: () => void; onTrim: (id: string, parts: Part[], edge: Edge) => void; onTextTime: (id: string, start: number, end: number) => void; onReorder: (id: string, before: string | null) => void };
type Edge = "start" | "end";
type Drag = { kind: "clip" | "text"; id: string; edge: Edge; x0: number; dx: number; pointer: number } | null;
/** Hold and drag to move a clip: x0 / x are track px (the timeline may scroll under the finger). */
type Hold = { id: string; pointer: number; x0: number; x: number } | null;
/** How long a finger stays on a clip before it lifts up to move (CapCut / Edits feel). */
export const HOLD_MS = 350;
/** Moving this far first is a scroll, never a hold. */
const HOLD_SLOP = 8;
/** The timeline scrolls by itself when the finger is this near its edge. */
const EDGE_PX = 44;

/** The timeline's rows. Memoized: playing redraws only the scroll, never every tile and picture. */
const Track = memo(function Track({ run, segs, texts, total, pick, busy, hookThumb, onPick, onSlot, onAdd, onTrim, onTextTime, onReorder }: TrackProps) {
  // Hold and drag to move a clip (batch F). The hold starts after HOLD_MS without moving; then the tile follows the
  // finger, a white line shows where it lands, and it moves when the finger lifts (one undo step).
  const root = useRef<HTMLDivElement>(null);
  const [hold, setHold] = useState<Hold>(null);
  const holdLive = useRef<Hold>(null);
  const press = useRef<{ id: string; pointer: number; cx: number; cy: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const stopHold = useRef<(() => void) | null>(null);
  // A lift after a hold must not also count as a tap on the clip.
  const noTap = useRef(false);
  const latest = useRef({ segs, clips: demoClips(run), onReorder });
  useEffect(() => { latest.current = { segs, clips: demoClips(run), onReorder }; });
  useEffect(() => () => { if (press.current) clearTimeout(press.current.timer); stopHold.current?.(); }, []);
  // Stop the timeline scrolling while a clip moves. On the track from the start, never added mid-touch: the phone
  // decides to scroll on the first move, so a listener added later can lose to it (Codex).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const noScroll = (e: TouchEvent) => { if (holdLive.current && e.cancelable) e.preventDefault(); };
    el.addEventListener("touchmove", noScroll, { passive: false });
    return () => el.removeEventListener("touchmove", noScroll);
  }, []);
  const cancelPress = () => { if (press.current) clearTimeout(press.current.timer); press.current = null; };
  const setHoldTo = (h: Hold) => { holdLive.current = h; setHold(h); };
  const startHold = () => {
    const pr = press.current, el = root.current;
    press.current = null;
    if (!pr || !el || live.current) return;
    const box = el.closest<HTMLElement>("[data-timeline]");
    const trackX = (cx: number) => cx - el.getBoundingClientRect().left;
    let cx = pr.cx, raf = 0;
    noTap.current = true;
    setHoldTo({ id: pr.id, pointer: pr.pointer, x0: trackX(cx), x: trackX(cx) });
    // No pick here: a pick moves the white line, and the timeline would jump under the finger.
    try { navigator.vibrate?.(10); } catch { /* no vibration on this phone */ }
    // Still blocked on the window too: a finger that leaves the track keeps the page from scrolling.
    const noScroll = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    const noMenu = (e: Event) => e.preventDefault();
    const move = (e: PointerEvent) => { const h = holdLive.current; if (h && e.pointerId === h.pointer) { cx = e.clientX; setHoldTo({ ...h, x: trackX(cx) }); } };
    const tick = () => {
      const h = holdLive.current;
      if (!h) return;
      if (box) {
        const r = box.getBoundingClientRect();
        const v = cx < r.left + EDGE_PX ? -8 : cx > r.right - EDGE_PX ? 8 : 0;
        if (v) { box.scrollLeft += v; setHoldTo({ ...h, x: trackX(cx) }); }
      }
      raf = requestAnimationFrame(tick);
    };
    const end = (drop: boolean) => (e: PointerEvent) => {
      const h = holdLive.current;
      if (!h || e.pointerId !== h.pointer) return;
      done();
      if (!drop) return;
      const { segs: ss, clips: cs, onReorder: go } = latest.current;
      const d = reorderDrop(ss, cs, h.id, trackX(e.clientX));
      if (d) go(h.id, d.before);
    };
    const up = end(true), cancel = end(false);
    const done = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("touchmove", noScroll);
      window.removeEventListener("contextmenu", noMenu);
      stopHold.current = null;
      setHoldTo(null);
      // The tap that may follow the lift is skipped; the next finger down counts again (Codex: a timer ate real taps).
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("touchmove", noScroll, { passive: false });
    window.addEventListener("contextmenu", noMenu);
    stopHold.current = done;
    raf = requestAnimationFrame(tick);
  };
  const pressOn = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      // One finger: a second one never takes over or ends a hold (Codex).
      if (live.current || holdLive.current || e.button > 0 || !e.isPrimary) return;
      cancelPress();
      const pointer = e.pointerId;
      press.current = { id, pointer, cx: e.clientX, cy: e.clientY, timer: setTimeout(startHold, HOLD_MS) };
      // Let go anywhere (a mouse off the clip too) before the hold starts: no hold (Codex).
      const off = (ev: PointerEvent) => {
        if (ev.pointerId !== pointer) return;
        if (press.current?.pointer === pointer) cancelPress();
        window.removeEventListener("pointerup", off);
        window.removeEventListener("pointercancel", off);
      };
      window.addEventListener("pointerup", off);
      window.addEventListener("pointercancel", off);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const pr = press.current;
      if (pr && pr.pointer === e.pointerId && Math.hypot(e.clientX - pr.cx, e.clientY - pr.cy) > HOLD_SLOP) cancelPress();
    },
    onPointerUp: (e: React.PointerEvent) => { if (press.current?.pointer === e.pointerId) cancelPress(); },
    onPointerCancel: (e: React.PointerEvent) => { if (press.current?.pointer === e.pointerId) cancelPress(); },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      e.preventDefault();
      const st = reorderStep(segs, demoClips(run), id, e.key === "ArrowLeft" ? -1 : 1);
      if (st) onReorder(id, st.before);
    },
  });
  const drop = hold ? reorderDrop(segs, demoClips(run), hold.id, hold.x) : null;
  // Drag to trim (batch A): a picked clip or text shows a handle on each end. The bar follows the finger; the change is
  // saved when the finger lifts (one undo step), cancelled if the touch is taken away (Codex).
  const [drag, setDrag] = useState<Drag>(null);
  // The drag as it is now (a fast flick can end before React draws the first move).
  const live = useRef<Drag>(null);
  const moveTo = (d: Drag) => { live.current = d; setDrag(d); };
  const commit = (d: NonNullable<Drag>, dx: number) => {
    if (Math.abs(dx) < 1) return;
    if (d.kind === "clip") {
      const seg = segs.find((x) => x.id === d.id);
      if (!seg) return;
      const next = dragTrim(seg, d.edge, dx).parts;
      if (JSON.stringify(next) !== JSON.stringify(seg.parts)) onTrim(d.id, next, d.edge);
    } else {
      const t = texts.find((x) => x.id === d.id);
      if (!t) return;
      const next = dragText(t, segs, d.edge, dx);
      if (next.start !== t.start || next.end !== t.end) onTextTime(d.id, next.start, next.end);
    }
  };
  // One finger at a time: a second touch never takes over, moves or ends the drag (Codex).
  const mine = (d: Drag, id: string, edge: Edge, pointer: number): d is NonNullable<Drag> => Boolean(d && d.id === id && d.edge === edge && d.pointer === pointer);
  // Outside the bar's ends, like CapCut: on a very short clip or text the two never overlap or swap (Codex).
  const handle = (kind: "clip" | "text", id: string, edge: Edge, name: string, left: number, h: number, top: number, value: { now: number; min: number; max: number }) => (
    <span key={`${id}-${edge}`} role="slider" tabIndex={0} aria-label={`${edge === "start" ? "Start" : "End"} of ${name}: drag to trim`}
      aria-valuenow={value.now} aria-valuemin={value.min} aria-valuemax={value.max} aria-valuetext={`${value.now.toFixed(1)} seconds`}
      onPointerDown={(e) => { if (live.current) return; e.stopPropagation(); e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* an old pointer: the drag still follows moves on the handle */ } moveTo({ kind, id, edge, x0: e.clientX, dx: 0, pointer: e.pointerId }); }}
      onPointerMove={(e) => { const d = live.current; if (mine(d, id, edge, e.pointerId)) moveTo({ ...d, dx: e.clientX - d.x0 }); }}
      onPointerUp={(e) => { const d = live.current; if (mine(d, id, edge, e.pointerId)) { moveTo(null); commit(d, e.clientX - d.x0); } }}
      onPointerCancel={(e) => { if (mine(live.current, id, edge, e.pointerId)) moveTo(null); }}
      onKeyDown={(e) => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); commit({ kind, id, edge, x0: 0, dx: 0, pointer: -1 }, (e.key === "ArrowLeft" ? -1 : 1) * PX * 0.1); }}
      className="absolute z-20 flex cursor-ew-resize items-center justify-center bg-white" style={{ left, top, width: HANDLE, height: h, touchAction: "none" }}>
      <span className="h-1/2 w-[3px] rounded-full bg-black/50" />
    </span>
  );
  const clips = demoClips(run);
  const slots = clips.filter((c) => !clipSrc(c));
  const rows = textRows(texts);
  const pieces = soundPieces(run, total);
  const end = total * PX;
  const width = end + slots.length * (SLOT + GAP) + 48;
  const rowsShown = Math.min(2, Math.max(1, ...rows.map((r) => r.row + 1)));
  return (
    // Any new finger down on the timeline (the hook too) counts as a tap again (Codex).
    <div ref={root} onPointerDownCapture={() => { if (!holdLive.current) noTap.current = false; }} className="relative select-none" style={{ width, WebkitTouchCallout: "none" }}>
      {/* Ruler: a number every 2 seconds. */}
      {/* Tap a time to jump there (Timeline's onRulerTap); taller than the numbers so a finger hits it. */}
      <div data-ruler className="relative h-[22px] cursor-pointer" style={{ width: Math.max(end, 1) }}>
        {Array.from({ length: Math.ceil(total) + 1 }, (_, i) => i % 2 === 0 && (
          <span key={i} className="absolute top-0 text-[10px] font-semibold tabular-nums text-white/45" style={{ left: i * PX }}>{i}s</span>
        ))}
      </div>
      {/* Clips, then empty shots, then + */}
      <div className="relative mt-1 h-[62px]" style={{ width }}>
        {segs.map((s) => {
          const on = pick && ((pick.kind === "hook" && s.id === "hook") || (pick.kind === "clip" && pick.id === s.id));
          const name = s.id === "hook" ? "Hook" : `Shot ${shotNumber(clips, s.id)}`;
          const d = drag?.kind === "clip" && drag.id === s.id ? drag : null;
          const moved = d ? dragTrim(s, d.edge, d.dx).moved : 0;
          const left = (s.offset + (d?.edge === "start" ? moved : 0)) * PX;
          const w = Math.max(8, (s.len + (d?.edge === "start" ? -moved : moved)) * PX - GAP);
          const held = hold?.id === s.id;
          const movable = s.id !== "hook" && segs.filter((x) => x.id !== "hook").length > 1;
          return (
            <Fragment key={s.id}>
              <button type="button" aria-label={name} aria-pressed={Boolean(on)} aria-keyshortcuts={movable ? "Alt+ArrowLeft Alt+ArrowRight" : undefined}
                onClick={() => { if (noTap.current) { noTap.current = false; return; } onPick(s.id === "hook" ? { kind: "hook" } : { kind: "clip", id: s.id }); }}
                {...(movable ? pressOn(s.id) : {})}
                className="absolute top-0 h-full overflow-hidden bg-black" style={{ left, width: w, outline: on ? "3px solid #fff" : undefined, outlineOffset: -3, zIndex: held ? 30 : on ? 10 : undefined,
                  ...(held && hold ? { transform: `translateX(${hold.x - hold.x0}px) scale(1.06)`, opacity: 0.85, boxShadow: "0 8px 24px rgba(0,0,0,0.6)" } : {}) }}>
                <Strip src={s.src} still={s.id === "hook" && !(s.src && thumbOf(s.src)) ? hookThumb : null} w={s.len * PX} />
                <span className="absolute top-0 max-w-max overflow-hidden text-ellipsis whitespace-nowrap bg-black/65 px-1 text-[10.5px] font-bold" style={{ left: 0, right: 0 }}>{name}</span>
              </button>
              {on && s.src && !hold && handle("clip", s.id, "start", name, left - HANDLE, 62, 0, { now: s.parts[0]?.start ?? 0, min: 0, max: s.parts[s.parts.length - 1]?.end ?? s.seconds })}
              {on && s.src && !hold && handle("clip", s.id, "end", name, left + w, 62, 0, { now: s.parts[s.parts.length - 1]?.end ?? s.seconds, min: s.parts[0]?.start ?? 0, max: Math.max(s.seconds, s.parts[s.parts.length - 1]?.end ?? 0) })}
            </Fragment>
          );
        })}
        {drop && <span aria-hidden className="pointer-events-none absolute z-40 bg-white" style={{ left: drop.at - 2, top: -4, width: 4, height: 70 }} />}
        {slots.map((c, k) => (
          <button key={c.id} type="button" disabled={busy.includes(c.id)} onClick={() => onSlot(c.id)} aria-label={busy.includes(c.id) ? `Shot ${shotNumber(clips, c.id)}: adding your clip` : `Shot ${shotNumber(clips, c.id)}: add a clip`}
            className="absolute top-0 flex h-full flex-col items-center justify-center border-2 border-dashed border-white/30 text-center" style={{ left: end + k * (SLOT + GAP), width: SLOT }}>
            {busy.includes(c.id) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span className="text-[11px] font-bold">Shot {shotNumber(clips, c.id)}</span>
          </button>
        ))}
        <button type="button" onClick={onAdd} aria-label="Add a clip" className="absolute top-0 flex h-full items-center justify-center bg-white/10" style={{ left: end + slots.length * (SLOT + GAP), width: 44 }}>
          <Plus className="h-5 w-5" />
        </button>
      </div>
      {/* Texts */}
      <div className="relative mt-1.5" style={{ width, height: rowsShown * 35 - 3 }}>
        {rows.filter((r) => r.row < 2).map(({ t: x, row }) => {
          const on = pick?.kind === "text" && pick.id === x.id;
          const d = drag?.kind === "text" && drag.id === x.id ? drag : null;
          const span = d ? dragText(x, segs, d.edge, d.dx) : x;
          const left = span.start * PX, w = Math.max(16, (span.end - span.start) * PX - GAP);
          return (
            <Fragment key={x.id}>
            <button type="button" onClick={() => onPick({ kind: "text", id: x.id })} aria-label={`Text: ${x.text}`} aria-pressed={on}
              className="absolute flex h-8 items-center gap-1 overflow-hidden text-left" style={{ left, top: row * 35, width: w, paddingLeft: 6, background: "#24435c", color: "#dcebf7", outline: on ? "2px solid #fff" : undefined, outlineOffset: -2, zIndex: on ? 10 : undefined }}>
              <Type className="h-3 w-3 shrink-0 opacity-70" />
              <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px] font-medium" style={{ maskImage: "linear-gradient(90deg,#000 70%,transparent)", WebkitMaskImage: "linear-gradient(90deg,#000 70%,transparent)" }}>{x.text}</span>
            </button>
            {on && handle("text", x.id, "start", "the text", left - HANDLE, 32, row * 35, { now: x.start, min: 0, max: x.end })}
            {on && handle("text", x.id, "end", "the text", left + w, 32, row * 35, { now: x.end, min: x.start, max: total })}
            </Fragment>
          );
        })}
      </div>
      {/* Sound */}
      <div className="relative mt-1.5 h-6" style={{ width }}>
        {pieces.map((s, i, all) => (
          <span key={s.id} className="absolute flex h-6 items-center gap-1.5 overflow-hidden px-2 text-[12px] font-semibold" style={{ left: s.at * PX, width: Math.max(16, (pieceEnd(all, i, total) - s.at) * PX - GAP), background: "#1f4a3c", color: "#c8f1e1" }}>
            <Music className="h-3.5 w-3.5 shrink-0" /><span className="whitespace-nowrap">{s.kind === "hook" ? "Sound from the viral reel" : s.name}</span>
          </span>
        ))}
      </div>
    </div>
  );
});

/** A clip as a filmstrip: its still repeated (one small picture, never a video per frame: phones stay fast). */
function Strip({ src, still, w }: { src: string | null; still: string | null; w: number }) {
  const n = Math.max(1, Math.round(w / 42));
  if (still) return (
    <span className="flex h-full">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {Array.from({ length: n }, (_, i) => <img key={i} src={still} alt="" decoding="async" className="h-full min-w-0 flex-1 object-cover" />)}
    </span>
  );
  if (!src) return null;
  return <span className="flex h-full">{Array.from({ length: n }, (_, i) => <ThumbImg key={i} src={src} className="h-full min-w-0 flex-1 object-cover" />)}</span>;
}

/**
 * "What are you showing?" (founder 2027-01-02): step 1 gave no website or words, so the shots would otherwise copy
 * another product's steps. One tap picks the kind; Skip gives general steps. Asked once, before the shots go in.
 */
function KindPage({ onBack, onPick }: { onBack: () => void; onPick: (k: ProductKind) => void }) {
  const rows: { k: ProductKind; icon: React.ComponentType<{ className?: string }>; name: string; sub: string }[] = [
    { k: "app", icon: Smartphone, name: "Phone app", sub: "Something people use on their phone" },
    { k: "web", icon: Laptop, name: "Website", sub: "Something people use in a browser" },
    { k: "other", icon: Package, name: "Something else", sub: "A thing you can hold, or a service" },
  ];
  return (
    <div role="dialog" aria-modal="true" aria-label="What are you showing?" className="flex h-full flex-col overflow-hidden text-white" style={{ background: INK }}>
      <div className="flex shrink-0 items-center px-2 pt-[max(4px,env(safe-area-inset-top))]" style={{ height: 52 }}>
        <button type="button" onClick={onBack} aria-label="Back" className="flex h-11 w-11 items-center justify-center"><ArrowLeft className="h-6 w-6" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))]">
        <h2 style={{ color: "#fff" }} className="mt-2 text-[26px] font-black leading-tight tracking-[-0.02em]">What are you showing?</h2>
        <p className="mt-1.5 text-[15.5px] text-white/75">So we show you the right shots to film.</p>
        <div className="mt-5 space-y-2.5">
          {rows.map(({ k, icon: Icon, name, sub }) => (
            <button key={k} type="button" onClick={() => onPick(k)} className="flex min-h-[68px] w-full items-center gap-3.5 border-2 border-white/15 bg-white/[0.04] px-4 py-3 text-left active:bg-white/10">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-white/10"><Icon className="h-6 w-6" /></span>
              <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold">{name}</span><span className="block text-[14px] text-white/65">{sub}</span></span>
              <ChevronRight className="h-5 w-5 shrink-0 text-white/50" />
            </button>
          ))}
        </div>
        <button type="button" onClick={() => onPick("skip")} className="mt-4 flex min-h-11 w-full items-center justify-center text-[15px] font-bold" style={{ color: LINK }}>Skip for now</button>
      </div>
    </div>
  );
}

/** The clip's width / height, from its video's first bytes (cached; null if it cannot be read). */
const ratios = new Map<string, Promise<number | null>>();
function videoRatio(src: string): Promise<number | null> {
  const had = ratios.get(src);
  if (had) return had;
  const got = new Promise<number | null>((resolve) => {
    const v = document.createElement("video");
    let over = false;
    const done = (r: number | null) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      v.removeAttribute("src");
      v.load();
      resolve(r);
    };
    const timer = setTimeout(() => done(null), 8000);
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => done(v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : null);
    v.onerror = () => done(null);
    v.src = src;
  });
  ratios.set(src, got);
  void got.then((r) => { if (r === null) ratios.delete(src); });
  return got;
}

/** The level Edit's Volume row shows: what each piece plays at (a piece cut on the computer may have its own). */
const soundOf = (s: Seg) => {
  const vs = s.parts.map((_, k) => fullAdjust(pieceAdjust(s, k)).volume);
  return { id: s.id, v: vs.length ? Math.max(...vs) : fullAdjust(s.adjust).volume, mixed: new Set(vs).size > 1 };
};

/** Anything Edit's Reset puts back (light, colour, zoom, position, flip, turn). */
const looksChanged = (a?: Partial<Adjust>) => isAdjusted({ ...fullAdjust(a), speed: 1, volume: 100, keys: [] });

/** Bottom tools, always with words. */
function Tools({ title, items }: { title?: string; items: { icon: React.ComponentType<{ className?: string }>; label: string; lead?: boolean; on: () => void }[] }) {
  return (
    <div>
      {title && <p className="px-2 text-[12.5px] font-bold text-white/55">{title}</p>}
      <div className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ icon: Icon, label, lead, on }) => (
          <button key={label} type="button" onClick={on} className="flex min-h-[60px] flex-col items-center justify-center gap-1 text-[12.5px] font-bold" style={lead ? { color: LINK } : undefined}>
            <Icon className="h-6 w-6" />{label}
          </button>
        ))}
      </div>
    </div>
  );
}

function HookRow({ icon: Icon, name, sub, on, disabled = false }: { icon: React.ComponentType<{ className?: string }>; name: string; sub: string; on: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={on} disabled={disabled} className="flex min-h-[64px] w-full items-center gap-3 py-3 text-left disabled:opacity-50">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-accent-tint text-accent"><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1"><span className="block text-[16.5px] font-semibold">{name}</span><span className="block text-[13.5px] text-muted">{sub}</span></span>
      <ChevronRight className="h-5 w-5 shrink-0 text-soft" />
    </button>
  );
}

/** A volume slider: moves live, saved (one undo step) a moment after it stops, however it was moved (touch, keys,
 *  a screen reader), and when the sheet closes (Codex 2027-01-01: pointerup alone missed cancelled touches). */
function Volume({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [v, setV] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<number | null>(null);
  const commit = useRef(onCommit);
  useEffect(() => { commit.current = onCommit; }, [onCommit]);
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null && pending.current !== value) commit.current(pending.current);
    pending.current = null;
  };
  const flushRef = useRef(flush);
  useEffect(() => { flushRef.current = flush; });
  useEffect(() => () => flushRef.current(), []);
  return (
    <label className="mt-2 flex items-center gap-3 text-[14px] text-muted">
      {v ? <Volume2 className="h-5 w-5 shrink-0" /> : <VolumeX className="h-5 w-5 shrink-0" />}
      <input type="range" min={0} max={100} step={5} value={v} aria-label="Volume"
        onChange={(e) => {
          const next = Number(e.target.value);
          setV(next);
          pending.current = next;
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(flush, 400);
        }}
        className="h-11 min-w-0 flex-1 accent-[var(--color-accent)]" />
    </label>
  );
}

/** Type the words for a new text, or change one. Empty words on a text take it away. */
type LookNow = { style: string; color: string; second?: string; font: string };
/** The look a new text would start with: the text before the white line's (run-view addText copies it), else Classic. */
function lookBase(texts: TextLayer[], time: number): LookNow {
  const before = [...texts].filter((x) => x.start <= time).sort((a, b) => b.start - a.start)[0] ?? texts[0];
  return before ? { style: before.style, color: before.color, second: before.second, font: before.font } : { ...lookPatch(PHONE_LOOKS[0]), font: NEW_TEXT_FONT };
}

function TextSheet({ initial, isNew, onClose, onSave, all, onPickText, cur, base, onStyle }: { initial: string; isNew: boolean; onClose: () => void; onSave: (words: string, look?: Partial<TextLayer>, all?: boolean) => void; all: TextLayer[]; onPickText: (x: TextLayer) => void; cur: TextLayer | null; base: LookNow; onStyle: (patch: Partial<TextLayer>, all: boolean) => void }) {
  const [words, setWords] = useState(initial);
  // New text: the look is kept here until Add text, then the text gets the whole look shown (Codex 2027-01-02: only
  // the tapped parts left it, and "all texts", different from the preview). A text that exists changes at once.
  const [draft, setDraft] = useState<Partial<TextLayer> | null>(null);
  const [toAll, setToAll] = useState(false);
  const now: LookNow = cur ? { style: cur.style, color: cur.color, second: cur.second, font: cur.font } : { ...base, ...(draft ?? {}) } as LookNow;
  const pick = (patch: Partial<TextLayer>) => {
    if (cur) onStyle(patch, toAll);
    else setDraft((d) => ({ ...(d ?? {}), ...patch }));
  };
  const flipAll = () => {
    const on = !toAll;
    setToAll(on);
    // Turned on for a text that exists: every text takes its look now (Undo brings theirs back).
    if (on && cur) onStyle({ style: now.style, color: now.color, second: now.second, font: now.font }, true);
  };
  const lookId = lookOf(now);
  return (
    <Sheet x title={isNew ? "Add text" : "Edit text"} onClose={onClose}>
      <form className="mt-3 pb-2" onSubmit={(e) => { e.preventDefault(); onSave(words, { style: now.style, color: now.color, second: now.second, font: now.font }, toAll); }}>
        <label className="sr-only" htmlFor="phone-text">The words</label>
        <textarea id="phone-text" value={words} onChange={(e) => setWords(e.target.value)} rows={2} maxLength={120} placeholder="e.g. how is this free"
          className="w-full resize-none border-2 border-line-strong bg-bg p-3 text-[17px] text-text outline-none focus:border-accent" />
        <p className="mt-3 text-[13px] font-bold text-muted">Look</p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 pt-1.5 [scrollbar-width:none]">
          {PHONE_LOOKS.map((l) => {
            const lk = textLook(l.style, l.color, l.second);
            const on = lookId === l.id;
            return (
              <button key={l.id} type="button" onClick={() => pick(lookPatch(l))} aria-label={`${l.label} look`} aria-pressed={on}
                className={`flex h-14 w-14 shrink-0 items-center justify-center bg-[#2a2f37] ${on ? "outline outline-[3px] outline-accent outline-offset-2" : ""}`}>
                <span style={{ fontFamily: fontCss(now.font), fontWeight: 800, fontSize: 20, lineHeight: 1.1, ...lk.text, ...(lk.box ?? {}) }}>Aa</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[13px] font-bold text-muted">Color</p>
        <div className="grid grid-cols-8 pt-1">
          {PHONE_COLORS.map((c) => {
            const boxy = now.style.startsWith("box");
            // A box with no colour of its own is drawn in the automatic one (Codex 2027-01-02).
            const on = (boxy ? now.second ?? autoSecond(now.color) : now.color).toLowerCase() === c.id;
            return (
              <button key={c.id} type="button" onClick={() => pick(colorPatch(now.style, c.id, now.second))} aria-label={`${c.label} color`} aria-pressed={on}
                className="flex min-h-11 items-center justify-center">
                <span className={`h-8 w-8 rounded-full border-2 border-line-strong ${on ? "outline outline-[3px] outline-accent outline-offset-2" : ""}`} style={{ background: c.id }} />
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-[13px] font-bold text-muted">Font</p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 pt-1.5 [scrollbar-width:none]">
          {PHONE_FONTS.map((f) => {
            const on = now.font === f.id;
            return (
              <button key={f.id} type="button" onClick={() => pick({ font: f.id })} aria-pressed={on}
                className={`flex min-h-11 shrink-0 items-center border-2 px-3.5 text-[16px] ${on ? "border-accent bg-accent-tint text-accent" : "border-line-strong text-text"}`}
                style={{ fontFamily: fontCss(f.id), fontWeight: 800 }}>{f.label}</button>
            );
          })}
        </div>
        <label className="mt-3 flex min-h-11 items-center justify-between gap-3 text-[15px] font-bold">
          Same look for all texts
          <input type="checkbox" checked={toAll} onChange={flipAll} className="h-6 w-6 accent-[var(--color-accent)]" />
        </label>
        <button type="submit" disabled={isNew && !words.trim()} className="btn-primary mt-3 flex min-h-12 w-full items-center justify-center text-[16px] font-bold">{isNew ? "Add text" : "Save"}</button>
      </form>
      {/* Every text, also ones hidden under others on the timeline: tap one to change it. */}
      {all.length > 0 && (
        <div className="max-h-[30dvh] overflow-y-auto border-t border-line pb-2 pt-2">
          <p className="text-[13px] font-bold text-muted">Your texts</p>
          {[...all].sort((a, b) => a.start - b.start).map((x) => (
            <button key={x.id} type="button" onClick={() => onPickText(x)} className="flex min-h-11 w-full items-center gap-2 text-left text-[15px]">
              <Type className="h-4 w-4 shrink-0 text-muted" /><span className="min-w-0 flex-1 truncate">{x.text}</span><span className="shrink-0 text-[13px] tabular-nums text-muted">{clockTenths(x.start)}</span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/**
 * The last screen (founder-approved editor mockup, 9a / 9b): saving with its progress, then the reel playing with
 * "Saved in My files", Share (any app: Instagram, TikTok, Facebook...; founder 2027-01-01) and Save to phone (the phone's own share sheet; a website cannot put a video
 * in Photos by itself, so it never says "saved to Photos" before they do it), and Make another reel.
 */
function SaveScreen({ title, exp, error, queued, onClose, onRetry }: { title: string; exp: ReturnType<typeof useExport>; error: string | null; queued: boolean; onClose: () => void; onRetry: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useSheetHistory(onClose, box);
  const done = exp.done;
  const name = exp.name || (title || "Mavya reel").trim();
  const href = done ? downloadHref(done.src, name) : "";
  // The video loads ahead, so a tap can open the share sheet at once (iPhone needs it straight from the tap).
  // Kept with the reel it is of: a newer reel never shares the last one's file (Codex 2027-01-01).
  const [file, setFile] = useState<{ of: string; f: File } | null>(null);
  // iPhone: `prepare` fetches it for Save to phone, and Post shares that same copy (one download on a phone, Codex).
  // Elsewhere (Android: its share sheet lists Instagram) Post fetches its own.
  useEffect(() => {
    if (!done) return;
    if (canSaveToPhone()) { prepare(href); return; }
    let stop = false;
    void fetch(done.src).then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b && !stop) setFile({ of: done.src, f: new File([b], `${name}.mp4`, { type: b.type || "video/mp4" }) }); }).catch(() => undefined);
    return () => { stop = true; };
  }, [done, href, name]);
  const [note, setNote] = useState<string | null>(null);
  const post = async () => {
    if (!done) return;
    const blob = preparedBlob(href);
    const f = (file?.of === done.src ? file.f : null) ?? (blob ? new File([blob], `${name}.mp4`, { type: blob.type || "video/mp4" }) : null);
    if (f && typeof navigator.canShare === "function" && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f] }); return; } catch (e) {
        // Closed the sheet: nothing to do. Any other failure falls back to a download (Codex 2027-01-01).
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    download(href, `${name}.mp4`);
    setNote("Downloaded. Find it in your downloads, then share it.");
  };
  const save = async () => {
    if (!done) return;
    const r = await saveToPhone(href, `${name}.mp4`);
    if (r === "downloaded") setNote("Downloaded. It is in your Downloads.");
  };
  const pct = Math.round((exp.progress ?? 0) * 100);
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Save your reel" className="fixed inset-0 z-50 flex flex-col overflow-hidden text-white" style={{ background: INK }}>
      {done && !queued && <video src={done.src} muted loop playsInline autoPlay className="absolute inset-0 h-full w-full object-contain object-top" />}
      <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(rgba(0,0,0,0.45) 0%, transparent 16%, transparent 46%, rgba(13,17,23,0.96) 70%)" }} />
      <div className="relative z-10 flex shrink-0 items-center px-2 pt-[max(4px,env(safe-area-inset-top))]" style={{ height: 52 }}>
        <button type="button" onClick={close} className="flex min-h-11 items-center gap-1 pr-3 text-[15px] font-bold"><ArrowLeft className="h-6 w-6" />Keep editing</button>
      </div>
      <div className="relative z-10 mt-auto px-5 pb-[max(28px,env(safe-area-inset-bottom))]">
        {error && !exp.busy && !done && !queued ? (
          <>
            <h2 style={{ color: "#fff" }} className="text-[26px] font-black leading-tight">Couldn&apos;t save your reel</h2>
            <p role="alert" className="mt-1 text-[15px] text-white/80">{error}</p>
            <button type="button" onClick={onRetry} className="btn-primary mt-4 flex min-h-14 w-full items-center justify-center text-[17px] font-bold [border-color:#fff] [box-shadow:3px_3px_0_#fff]">Try again</button>
          </>
        ) : done && !exp.busy && !queued ? (
          <>
            {/* Made, but the copy for My files did not save: the reel is still here to post or save (useExport). */}
            {error ? <p role="alert" className="text-[14px] font-bold text-amber-200">{error}</p> : <p className="flex items-center gap-1.5 text-[14px] font-bold text-[#9fe3c9]"><Check className="h-4 w-4" strokeWidth={3} />Saved in My files</p>}
            <h2 style={{ color: "#fff" }} className="mt-1 text-[28px] font-black leading-tight tracking-[-0.02em]">Your reel is ready to post</h2>
            <button type="button" onClick={() => void post()} className="btn-primary mt-4 flex min-h-14 w-full items-center justify-center gap-2 text-[17px] font-bold [border-color:#fff] [box-shadow:3px_3px_0_#fff]"><Share2 className="h-5 w-5" />Share</button>
            <button type="button" onClick={() => void save()} className="mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 bg-white/10 text-[16px] font-bold"><Download className="h-5 w-5" />Save to phone</button>
            {note && <p role="status" className="mt-2 text-center text-[14px] text-white/80">{note}</p>}
            <Link href="/studio" className="mt-1 flex min-h-12 items-center justify-center text-[15.5px] font-bold" style={{ color: LINK }}>Make another reel</Link>
          </>
        ) : (
          <>
            <h2 style={{ color: "#fff" }} className="text-[28px] font-black leading-tight tracking-[-0.02em]">{exp.preparing && !exp.busy ? "Getting your clips ready" : "Saving your reel"}</h2>
            <p className="mt-1 text-[15px] text-white/75">Keep this screen open.{exp.preparing && !exp.busy ? " It starts by itself." : ""}</p>
            <div className="mt-4 h-2 bg-white/20" role="progressbar" aria-label="Saving" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${exp.busy ? Math.max(3, pct) : 0}%` }} />
            </div>
            <p className="mt-2 text-[13.5px] font-bold tabular-nums text-white/70">{exp.busy ? `${pct}%` : <Loader2 className="inline h-4 w-4 animate-spin" />}</p>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * "Check your shots" (founder-approved editor mockup 0d): after several clips went into shots at once, each shot's
 * "Like this" over the clip that went in. Tap two clips to swap them. Only the picked shot's example plays.
 */
function CheckShots({ ids, clips, onSwap, onClose }: { ids: string[]; clips: DemoClip[]; onSwap: (a: string, b: string) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useSheetHistory(onClose, box);
  const [sel, setSel] = useState<string | null>(null);
  const tap = (id: string) => {
    if (!sel) return setSel(id);
    if (sel !== id) onSwap(sel, id);
    setSel(null);
  };
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Check your shots" className="fixed inset-0 z-50 flex flex-col text-white" style={{ background: INK }}>
      <div className="flex shrink-0 items-center justify-between px-2 pt-[max(4px,env(safe-area-inset-top))]" style={{ height: 52 }}>
        <button type="button" onClick={close} aria-label="Back" className="flex h-11 w-11 items-center justify-center"><ArrowLeft className="h-6 w-6" /></button>
        <p className="text-[16px] font-bold">Check your shots</p>
        <span className="w-11" />
      </div>
      <p className="px-5 text-[15px] text-white/70">Each clip should match the one above it. Wrong place? Tap two to swap.</p>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mt-4 grid justify-center gap-2 px-4 pb-4" style={{ gridTemplateColumns: `repeat(${Math.min(4, ids.length)}, minmax(0, 150px))` }}>
          {ids.map((id) => {
            const c = clips.find((x) => x.id === id);
            if (!c) return null;
            const src = clipSrc(c);
            const on = sel === id;
            return (
              <div key={id} className="flex min-w-0 flex-col gap-1.5">
                <p className="text-[12px] font-bold">Shot {shotNumber(clips, id)}</p>
                {c.example ? <LikeThis ex={c.example} play={on} small className="aspect-[9/16] w-full" /> : (
                  <div className="flex aspect-[9/16] w-full items-center justify-center bg-white/10 px-1 text-center text-[10.5px] font-bold leading-tight text-white/60">{c.label}</div>
                )}
                <button type="button" onClick={() => tap(id)} aria-pressed={on} aria-label={`Shot ${shotNumber(clips, id)}: your clip${on ? ", picked. Tap another to swap" : ""}`}
                  className="relative aspect-[9/16] w-full overflow-hidden bg-black">
                  {/* A still, loaded when near the screen: no video per clip on a phone (Codex 2027-01-01). */}
                  {src && <ThumbImg src={src} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}
                  <span className="absolute left-0 top-0 bg-black/70 px-1 text-[10px] font-bold">Yours</span>
                  {/* Over the video: a ring under it would be hidden. */}
                  {on && <span aria-hidden className="pointer-events-none absolute inset-0 border-[3px] border-[#4da3ff]" />}
                  {on && <span className="absolute inset-x-0 bottom-1 flex justify-center"><span className="bg-[#4da3ff] px-1 text-[10.5px] font-bold text-black">Swap</span></span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <div className="shrink-0 px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-2">
        <button type="button" onClick={close} className="btn-primary flex min-h-14 w-full items-center justify-center text-[17px] font-bold [border-color:#fff] [box-shadow:2px_2px_0_#fff]">Looks right</button>
      </div>
    </div>
  );
}

/** The viral reel's moment for a shot. Playing only where it is the one to look at (phones: few videos at once);
 *  elsewhere its first frame. */
function LikeThis({ ex, play, className, small = false }: { ex: NonNullable<DemoClip["example"]>; play: boolean; className: string; small?: boolean }) {
  const src = `${ex.media ? `/api/media/${ex.media}` : `/api/examples/${ex.code}`}#t=${ex.start.toFixed(2)},${ex.end.toFixed(2)}`;
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    if (play) void el.play().catch(() => undefined);
    else el.pause();
  }, [play]);
  return (
    <div className={`relative shrink-0 overflow-hidden bg-black ${className}`}>
      {/* One player that pauses, never a new one: a new paused player showed black on phones (live test 2027-01-01,
          Shot 1 after a swap). */}
      <video ref={v} src={src} muted loop={play} autoPlay={play} playsInline preload={play ? "auto" : "metadata"} className="absolute inset-0 h-full w-full object-cover" />
      <span className={`absolute left-0 top-0 bg-black/70 px-1.5 py-0.5 font-bold text-white ${small ? "text-[10px]" : "text-[11px]"}`}>Like this</span>
    </div>
  );
}

/**
 * "What to film" (founder-approved editor mockup, screen 5): the viral reel's shots one by one, each with its moment,
 * how to film it and the ways to add a clip. The next shot to film is open; tap another to open it.
 */
function FilmPage({ clips, views, busy, onClose, onFilm, onPhone, onFiles, onShots }: { clips: DemoClip[]; views: number | null; busy: readonly string[]; onClose: () => void; onFilm: (id: string) => void; onPhone: (id: string, many: boolean) => void; onFiles: (id: string) => void; onShots: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useSheetHistory(onClose, box);
  // One card per shot (halves of a cut clip are one shot).
  const shots = clips.filter((c, i) => !c.group || clips.findIndex((x) => (x.group ?? x.id) === c.group) === i);
  const filled = (c: DemoClip) => clips.some((x) => (x.group ?? x.id) === (c.group ?? c.id) && clipSrc(x));
  const [openId, setOpenId] = useState<string | null>(() => shots.find((c) => !filled(c))?.id ?? null);
  const done = shots.filter(filled).length;
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="What to film" className="fixed inset-0 z-50 flex flex-col text-white" style={{ background: INK }}>
      <div className="flex shrink-0 items-center justify-between px-2 pt-[max(4px,env(safe-area-inset-top))]" style={{ height: 52 }}>
        <button type="button" onClick={close} aria-label="Back" className="flex h-11 w-11 items-center justify-center"><ArrowLeft className="h-6 w-6" /></button>
        <p className="text-[16px] font-bold">What to film</p>
        <span className="min-w-11 pr-2 text-right text-[13px] font-bold tabular-nums text-white/60">{done} of {shots.length} done</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
        <p className="text-[15.5px] leading-snug text-white/80">
          {views ? <>This reel got <b className="text-white">{fmtViews(views)} views</b>. </> : null}Copy its {shots.length} shot{shots.length === 1 ? "" : "s"}, about 2 seconds each.
        </p>
        {shots.map((c) => {
          const n = shotNumber(clips, c.id);
          const has = filled(c);
          const open = openId === c.id;
          const own = clips.find((x) => (x.group ?? x.id) === (c.group ?? c.id) && clipSrc(x));
          const wait = busy.includes(c.id);
          return (
            <div key={c.id} className={`mt-4 ${!open && !has ? "opacity-70" : ""}`}>
              <div className="flex gap-3">
                {c.example ? <LikeThis ex={c.example} play={open} className={open ? "h-[192px] w-[108px]" : "h-[114px] w-[64px]"} /> : null}
                {own && (
                  <div className="relative h-[114px] w-[64px] shrink-0 overflow-hidden bg-black">
                    <ThumbImg src={clipSrc(own) ?? ""} className="absolute inset-0 h-full w-full object-cover" />
                    <span className="absolute left-0 top-0 bg-black/70 px-1.5 py-0.5 text-[11px] font-bold">Yours</span>
                  </div>
                )}
                <button type="button" onClick={() => setOpenId(open ? null : c.id)} aria-expanded={open} className="flex min-w-0 flex-1 flex-col items-start text-left">
                  <span className={`text-[13px] font-bold ${has ? "text-[#9fe3c9]" : "text-white/55"}`}>{has ? `Shot ${n} done` : `Shot ${n}`}</span>
                  <span className={`font-bold leading-snug ${open ? "text-[19px]" : "text-[16px]"}`}>{c.label}</span>
                  {(c.camera ?? c.hint) && <span className="mt-1 text-[14.5px] text-white/70">{(c.camera ?? c.hint ?? "").replace(/\.$/, "")}.</span>}
                  {open && c.steps?.length ? <span className="mt-2 block text-[14px] text-white/70">{c.steps.slice(0, 3).map((st, k) => <span key={st} className="block">{k + 1}. {st}</span>)}</span> : null}
                  {open && c.text ? <span className="mt-2 text-[13.5px] text-white/60">Text on it: <span className="text-white">&ldquo;{c.text}&rdquo;</span></span> : null}
                </button>
              </div>
              {open && (
                wait ? (
                  <p className="mt-3 flex min-h-12 items-center justify-center gap-2 text-[15px] font-bold text-white/80"><Loader2 className="h-5 w-5 animate-spin" />Adding your clip</p>
                ) : has ? (
                  <button type="button" onClick={() => onPhone(own?.id ?? c.id, false)} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 bg-white/10 text-[15.5px] font-bold"><RotateCcw className="h-5 w-5" />Change this clip</button>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => onFilm(c.id)} className="btn-primary flex min-h-12 items-center justify-center gap-2 text-[15.5px] font-bold [border-color:#fff] [box-shadow:2px_2px_0_#fff]"><Camera className="h-5 w-5" />Film it</button>
                    <button type="button" onClick={() => onPhone(c.id, true)} className="flex min-h-12 items-center justify-center gap-2 bg-white/10 text-[15.5px] font-bold"><ImageIcon className="h-5 w-5" />From phone</button>
                    <button type="button" onClick={() => onShots(c.id)} className="flex min-h-11 items-center justify-center gap-2 text-[15px] font-bold" style={{ color: LINK }}><Images className="h-5 w-5" />Screenshots</button>
                    <button type="button" onClick={() => onFiles(c.id)} className="flex min-h-11 items-center justify-center gap-2 text-[15px] font-bold" style={{ color: LINK }}><FolderOpen className="h-5 w-5" />My files</button>
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** An empty shot: the viral reel's moment ("Like this"), how to film it, and the ways to add a clip. */
function SlotSheet({ clip, n, onClose, onFilm, onPhone, onFiles, onShots }: { clip: DemoClip; n: number; onClose: () => void; onFilm: () => void; onPhone: () => void; onFiles: () => void; onShots: () => void }) {
  const how = clip.camera ?? clip.hint ?? "";
  const secs = clip.target ? Math.round(clip.target) : 2;
  const ex = clip.example;
  return (
    <Sheet x title={`Shot ${n}: ${clip.label}`} onClose={onClose}>
      <p className="mt-1 text-[15px] text-muted">{how ? `${how.replace(/\.$/, "")}. ` : ""}About {secs} second{secs === 1 ? "" : "s"}.</p>
      <div className="mt-3 flex gap-3 pb-2">
        {ex && (
          <div className="relative shrink-0 overflow-hidden bg-black" style={{ width: 92, height: 164 }}>
            <video src={`${ex.media ? `/api/media/${ex.media}` : `/api/examples/${ex.code}`}#t=${ex.start.toFixed(2)},${ex.end.toFixed(2)}`} muted loop playsInline autoPlay preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute left-1 top-1 bg-black/65 px-1.5 py-0.5 text-[11px] font-bold text-white">Like this</span>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col justify-end gap-2">
          {clip.steps?.length ? <ol className="mb-1 list-decimal pl-5 text-[14px] text-muted">{clip.steps.slice(0, 3).map((s) => <li key={s}>{s}</li>)}</ol> : null}
          <button type="button" onClick={onFilm} className="btn-primary flex min-h-12 items-center justify-center gap-2 text-[16px] font-bold"><Camera className="h-5 w-5" />Film it</button>
          <button type="button" onClick={onPhone} className="flex min-h-12 items-center justify-center gap-2 border-2 border-line-strong bg-panel text-[15px] font-bold"><ImageIcon className="h-5 w-5" />From your phone</button>
          <button type="button" onClick={onShots} className="flex min-h-12 items-center justify-center gap-2 border-2 border-line-strong bg-panel text-[15px] font-bold"><Images className="h-5 w-5" />From screenshots</button>
          <button type="button" onClick={onFiles} className="flex min-h-12 items-center justify-center gap-2 border-2 border-line-strong bg-panel text-[15px] font-bold"><FolderOpen className="h-5 w-5" />From My files</button>
        </div>
      </div>
    </Sheet>
  );
}

