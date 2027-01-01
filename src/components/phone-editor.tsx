"use client";
/**
 * The phone editor (phone plan 2027-01-01, Phase 7; founder-approved editor mockup 2027-01-01): the hub after the hook
 * is made. A player, a play row with undo, a simple timeline (hook, then the script's shots; empty shots wait as
 * dashed slots; texts and sound below), and tools that change with what is picked. It edits the same Run as the
 * computer through run-view's own handlers, so saving, texts moving with clips and the export all stay the same.
 * Loaded only when opened (its own chunk), so the wizard stays small.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Camera, Gauge, Image as ImageIcon, Lightbulb, Loader2, Music, Pause, Play, Plus, Redo2, RotateCcw, SplitSquareHorizontal, Trash2, Type, Undo2, X } from "lucide-react";
import { ClipLayers } from "@/components/clip-layers";
import { SegmentVideos, SyncedAudio, TextOverlay, claimPlayback, soundAt, usePlaybackClaims, usePreviewClock } from "@/components/run-preview";
import { Sheet } from "@/components/phone-hook-step";
import { ThumbImg } from "@/components/thumb-img";
import { type Adjust, speedOf } from "@/lib/adjust";
import { type Seg, clipSrc, demoClips, fileAt, segAt, showsAt, splitDemoClip } from "@/lib/edit";
import { PX, type Pick, type Snap, SPEEDS, canSplitAt, clockTenths, emptyShots, hasDemo, pickAlive, pushSnap, shotNumber, textRows, timeFor, toolsFor } from "@/lib/phone-editor";
import { pieceEnd, soundPieces } from "@/lib/sound";
import { uid } from "@/lib/client";
import { thumbOf } from "@/lib/thumb";
import type { DemoClip, Reference, Run, TextLayer } from "@/lib/types";

const INK = "#0d1117";
const BAR = "#161b22";
const LINK = "#8cc2ea";
/** A shot slot on the timeline (2 seconds at PX). */
const SLOT = 100;
const GAP = 3;

export type PhoneEditorProps = {
  run: Run;
  source: Reference | null;
  segs: Seg[];
  texts: TextLayer[];
  videoLen: number;
  /** The hook's still (the picked reel's first frame), for its tile. */
  hookThumb: string | null;
  onBack: () => void;
  /** Undo / Redo put this back (run-view saves hook, demo, texts and sounds at once). */
  onRestore: (s: Snap) => void;
  /** A plain change to the run (split, speed), saved like any other. */
  save: (patch: Partial<Run>) => void;
  onAdjust: (clipId: string, adjust: Partial<Adjust>) => void;
  /** A video into one shot (its suggested text comes with it). */
  onFill: (clipId: string, file: File) => Promise<void>;
  /** Several videos: the empty shots from `from` take them in the order picked, extras go at the end. */
  onFillMany: (files: File[], from?: string) => Promise<void>;
  onDeleteClip: (clipId: string) => void;
  /** No shots yet: put the script's shots in as empty slots (free; never writes a new script). */
  onStartShots: () => void;
};

type SheetKind = { kind: "slot"; id: string } | { kind: "speed"; id: string } | null;

export function PhoneEditor(p: PhoneEditorProps) {
  const { run, segs, texts, videoLen: total } = p;
  const clips = demoClips(run);
  const empty = emptyShots(run);

  // No shots yet: the script's shots go in once, as slots to fill.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || clips.length) return;
    started.current = true;
    p.onStartShots();
  }, [clips.length, p]);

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
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [busy, setBusy] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  // Undo / Redo: each edit keeps what was there before it.
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const snap = useCallback((): Snap => ({ hook: run.hook, demo: run.demo, texts, sounds: soundPieces(run, total) }), [run, texts, total]);
  const act = (fn: () => void) => {
    setPast((s) => pushSnap(s, snap()));
    setFuture([]);
    fn();
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast(past.slice(0, -1));
    setFuture((f) => pushSnap(f, snap()));
    setPlaying(false);
    p.onRestore(prev);
  };
  const redo = () => {
    const next = future[future.length - 1];
    if (!next) return;
    setFuture(future.slice(0, -1));
    setPast((s) => pushSnap(s, snap()));
    setPlaying(false);
    p.onRestore(next);
  };

  // Files: one hidden picker for filming, one for the phone's videos. The slot they fill is kept while the picker is open.
  const filmInput = useRef<HTMLInputElement>(null);
  const pickInput = useRef<HTMLInputElement>(null);
  const target = useRef<{ id: string | null; many: boolean }>({ id: null, many: false });
  const openFiles = (id: string | null, how: "film" | "phone", many = false) => {
    target.current = { id, many };
    (how === "film" ? filmInput : pickInput).current?.click();
  };
  const onFiles = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name));
    if (!files.length) return;
    const { id, many } = target.current;
    const into = id ? [id] : [];
    const wait = many ? empty.map((c) => c.id) : into;
    setBusy((b) => [...b, ...wait]);
    closeSheet();
    const done = () => setBusy((b) => b.filter((x) => !wait.includes(x)));
    const fail = () => setToast("Couldn't add your clip. Try again.");
    act(() => {
      const job = many || files.length > 1 || !id ? p.onFillMany(files, id ?? undefined) : p.onFill(id, files[0]);
      void job.catch(fail).finally(done);
    });
  };

  const closeSheet = () => {
    if (sheet) window.history.back();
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
  const slotClip = sheet?.kind === "slot" ? clips.find((x) => x.id === sheet.id) ?? null : null;
  const speedSeg = sheet?.kind === "speed" ? segs.find((x) => x.id === sheet.id) ?? null : null;

  const tools = toolsFor(pick);
  const firstEmpty = empty[0] ?? null;
  const showStart = !hasDemo(run) && !pick;

  return (
    <div className="flex h-full flex-col overflow-hidden text-white" style={{ background: INK }}>
      <input ref={filmInput} type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
      <input ref={pickInput} type="file" accept="video/*" multiple className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />

      {/* Top: back to the hook, the title, (Save comes with the export step). */}
      <div className="flex shrink-0 items-center gap-2 px-2 pt-[max(4px,env(safe-area-inset-top))]" style={{ height: 52 }}>
        <button type="button" onClick={p.onBack} aria-label="Back" className="flex h-11 w-11 items-center justify-center"><ArrowLeft className="h-6 w-6" /></button>
        <p className="min-w-0 flex-1 truncate text-center text-[16px] font-bold">Edit your reel</p>
        <span className="w-11" />
      </div>

      {/* Player: the real video (hook, clips, texts, sound) on one clock. Tap to play or pause. */}
      <div className="relative flex min-h-0 flex-1 justify-center px-3 pt-1">
        <div role="button" tabIndex={0} aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePlay(); } }}
          className="relative h-full max-w-full overflow-hidden bg-black [container-type:size]" style={{ aspectRatio: "9 / 16" }}>
          <Player segs={segs} texts={texts} time={time} playing={playing} masterRef={masterRef} />
          {!playing && total > 0 && !showStart && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-14 w-14 items-center justify-center bg-black/45"><Play className="ml-1 h-6 w-6" fill="currentColor" /></span>
            </span>
          )}
          {showStart && (
            <div className="absolute inset-x-0 bottom-0 p-3" style={{ background: `linear-gradient(transparent, ${INK}f2 45%)` }} onClick={(e) => e.stopPropagation()}>
              <p className="pt-6 text-[17px] font-black leading-tight">Your hook is in. Now the demo.</p>
              <p className="mt-0.5 text-[13.5px] text-white/75">{empty.length || 4} quick shots of your app. We show you how.</p>
              <button type="button" disabled={!firstEmpty} onClick={() => firstEmpty && setSheet({ kind: "slot", id: firstEmpty.id })}
                className="btn-primary mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 text-[15.5px] font-bold [border-color:#fff] [box-shadow:2px_2px_0_#fff]">
                <Lightbulb className="h-5 w-5" />Show me what to film
              </button>
              <button type="button" onClick={() => openFiles(firstEmpty?.id ?? null, "phone", true)} className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 text-[14px] font-bold" style={{ color: LINK }}>
                <Plus className="h-4 w-4" />or add clips you have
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

      <Timeline run={run} segs={segs} texts={texts} total={total} time={time} pick={pick} busy={busy} hookThumb={p.hookThumb}
        onScrub={(x) => { setPlaying(false); setT(x); }}
        onPick={(x) => setPick((old) => (old && x && old.kind === x.kind && ("id" in old ? old.id : "") === ("id" in x ? x.id : "") ? null : x))}
        onSlot={(id) => setSheet({ kind: "slot", id })}
        onAdd={() => openFiles(null, "phone")} />

      <div className="mt-auto shrink-0 border-t border-white/10 px-2 pb-[max(12px,env(safe-area-inset-bottom))] pt-1.5" style={{ background: BAR }}>
        {tools === "main" && (
          <Tools items={[
            { icon: Lightbulb, label: "What to film", lead: Boolean(firstEmpty), on: () => firstEmpty ? setSheet({ kind: "slot", id: firstEmpty.id }) : setToast("All your shots are in.") },
            { icon: Type, label: "Text", on: () => setToast("Text is coming next.") },
            { icon: Music, label: "Sound", on: () => setToast("Sound is coming next.") },
            { icon: Plus, label: "Add clip", on: () => openFiles(null, "phone") },
          ]} />
        )}
        {tools === "clip" && seg && (
          <Tools title={`Shot ${shotNumber(clips, seg.id)}`} items={[
            { icon: RotateCcw, label: "Replace", lead: true, on: () => openFiles(seg.id, "phone") },
            { icon: SplitSquareHorizontal, label: "Split", on: split },
            { icon: Gauge, label: "Speed", on: () => setSheet({ kind: "speed", id: seg.id }) },
            { icon: Trash2, label: "Delete", on: remove },
            { icon: X, label: "Close", on: () => setPick(null) },
          ]} />
        )}
        {tools === "hook" && (
          <Tools title="Hook" items={[
            { icon: Gauge, label: "Speed", on: () => setSheet({ kind: "speed", id: "hook" }) },
            { icon: X, label: "Close", on: () => setPick(null) },
          ]} />
        )}
        {tools === "text" && <Tools title="Text" items={[{ icon: X, label: "Close", on: () => setPick(null) }]} />}
      </div>

      {slotClip && <SlotSheet clip={slotClip} n={shotNumber(clips, slotClip.id)} onClose={() => setSheet(null)} onFilm={() => openFiles(slotClip.id, "film")} onPhone={() => openFiles(slotClip.id, "phone")} />}
      {speedSeg && (
        <Sheet title="Speed" onClose={() => setSheet(null)}>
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

      {toast && <div role="status" className="fixed bottom-28 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 bg-white px-4 py-2.5 text-center text-[14px] font-semibold" style={{ color: INK }}>{toast}</div>}
    </div>
  );
}

/** What plays at the playhead: the clip's video (two players taking turns), its layers, the texts, and the sounds. */
function Player({ segs, texts, time, playing, masterRef }: { segs: Seg[]; texts: TextLayer[]; time: number; playing: boolean; masterRef: ReturnType<typeof usePreviewClock>["masterRef"] }) {
  const hit = segAt(segs, time);
  const seg = hit ?? segs[segs.length - 1];
  const { file: at, i: piece } = seg ? fileAt(seg, time - seg.offset) : { file: 0, i: 0 };
  return (
    <>
      {!seg ? null : hit && seg.src ? (
        <>
          <SegmentVideos segs={segs} seg={seg} at={at} piece={piece} playing={playing} masterRef={masterRef} />
          <ClipLayers layers={seg.layers} rel={time - seg.offset} playing={playing} />
        </>
      ) : null}
      {texts.filter((x) => x.text.trim() && showsAt(x, time)).map((x) => <TextOverlay key={x.id} x={x} />)}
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
 */
function Timeline({ run, segs, texts, total, time, pick, busy, hookThumb, onScrub, onPick, onSlot, onAdd }: {
  run: Run; segs: Seg[]; texts: TextLayer[]; total: number; time: number; pick: Pick; busy: string[]; hookThumb: string | null;
  onScrub: (t: number) => void; onPick: (p: Pick) => void; onSlot: (id: string) => void; onAdd: () => void;
}) {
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
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    if (expect.current !== null && Math.abs(el.scrollLeft - expect.current) <= 2) { expect.current = null; return; }
    expect.current = null;
    fromScroll.current = true;
    onScrub(timeFor(el.scrollLeft, total));
  };

  const clips = demoClips(run);
  const slots = clips.filter((c) => !clipSrc(c));
  const rows = textRows(texts);
  const pieces = soundPieces(run, total);
  const end = total * PX;
  const width = end + slots.length * (SLOT + GAP) + 48;
  const rowsShown = Math.min(2, Math.max(1, ...rows.map((r) => r.row + 1)));

  return (
    <div className="relative mt-2 shrink-0">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[2px] -translate-x-1/2 bg-white" style={{ boxShadow: "0 0 0 1px rgba(0,0,0,0.35)" }}>
        <span className="keep-round absolute -left-[4px] -top-px h-[10px] w-[10px] rounded-full bg-white" />
      </div>
      <div ref={box} onScroll={onScroll} className="overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ touchAction: "pan-x" }}>
        <div className="relative" style={{ width: width + half * 2, paddingLeft: half, paddingRight: half }}>
          {/* Ruler: a number every 2 seconds, a dot each half second. */}
          <div className="relative h-[14px]" style={{ width: Math.max(end, 1) }}>
            {Array.from({ length: Math.ceil(total) + 1 }, (_, i) => i % 2 === 0 && (
              <span key={i} className="absolute top-0 text-[10px] font-semibold tabular-nums text-white/45" style={{ left: i * PX }}>{i}s</span>
            ))}
          </div>
          {/* Clips, then empty shots, then + */}
          <div className="relative mt-1 h-[62px]" style={{ width }}>
            {segs.map((s) => {
              const on = pick && ((pick.kind === "hook" && s.id === "hook") || (pick.kind === "clip" && pick.id === s.id));
              const name = s.id === "hook" ? "Hook" : `Shot ${shotNumber(clips, s.id)}`;
              return (
                <button key={s.id} type="button" aria-label={name} aria-pressed={Boolean(on)} onClick={() => onPick(s.id === "hook" ? { kind: "hook" } : { kind: "clip", id: s.id })}
                  className="absolute top-0 h-full overflow-hidden bg-black" style={{ left: s.offset * PX, width: Math.max(8, s.len * PX - GAP), outline: on ? "3px solid #fff" : undefined, outlineOffset: -3 }}>
                  <Strip src={s.src} still={s.id === "hook" && !(s.src && thumbOf(s.src)) ? hookThumb : null} w={s.len * PX} />
                  <span className="absolute left-0 top-0 bg-black/65 px-1 text-[10.5px] font-bold">{name}</span>
                </button>
              );
            })}
            {slots.map((c, k) => (
              <button key={c.id} type="button" onClick={() => onSlot(c.id)} aria-label={`Shot ${shotNumber(clips, c.id)}: add a clip`}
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
              return (
                <button key={x.id} type="button" onClick={() => onPick({ kind: "text", id: x.id })} aria-label={`Text: ${x.text}`} aria-pressed={on}
                  className="absolute flex h-8 items-center gap-1 overflow-hidden pl-1.5 text-left" style={{ left: x.start * PX, top: row * 35, width: Math.max(16, (x.end - x.start) * PX - GAP), background: "#24435c", color: "#dcebf7", outline: on ? "2px solid #fff" : undefined, outlineOffset: -2 }}>
                  <Type className="h-3 w-3 shrink-0 opacity-70" />
                  <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px] font-medium" style={{ maskImage: "linear-gradient(90deg,#000 70%,transparent)", WebkitMaskImage: "linear-gradient(90deg,#000 70%,transparent)" }}>{x.text}</span>
                </button>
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
      </div>
    </div>
  );
}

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

/** An empty shot: the viral reel's moment ("Like this"), how to film it, and the ways to add a clip. */
function SlotSheet({ clip, n, onClose, onFilm, onPhone }: { clip: DemoClip; n: number; onClose: () => void; onFilm: () => void; onPhone: () => void }) {
  const how = clip.camera ?? clip.hint ?? "";
  const secs = clip.target ? Math.round(clip.target) : 2;
  const ex = clip.example;
  return (
    <Sheet title={`Shot ${n}: ${clip.label}`} onClose={onClose}>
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
        </div>
      </div>
    </Sheet>
  );
}

