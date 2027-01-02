"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, Lightbulb, Loader2, Plus, Upload, Volume2, VolumeX, X } from "lucide-react";
import { hookCode, hookVideoUrl, inLibrary } from "@/lib/library-hooks";
import { HOOK_CATEGORIES, hookCategory, type HookCategory } from "@/lib/hook-category";
import { fmtViews, type Reference } from "@/lib/types";
import { Thumb } from "@/components/source-picker";
import { useWide } from "@/components/wide-context";

/**
 * Phone step 2 "Pick a viral hook" (phone plan 2027-01-01, founder-approved hook-step mockup). The grid, most viewed
 * first, one row of app kinds ("Like <app>" first when the seller's app kind is known), a sort sheet, and "Use your own"
 * as the first tile. A tap plays the reel big with one button; "More about this reel" opens the details while it plays.
 */
export type HookSort = "most" | "fewest" | "new" | "old";
export const HOOK_SORTS: [HookSort, string][] = [["most", "Most views"], ["fewest", "Fewest views"], ["new", "Newest"], ["old", "Oldest"]];

/** Sorted copy; ties keep their order (stable), reels without views count as 0, without a date as oldest. */
export function sortHooks(list: Reference[], sort: HookSort): Reference[] {
  const when = (r: Reference) => Date.parse(r.postedAt ?? r.createdAt ?? "") || 0;
  const key = (r: Reference) => (sort === "most" ? -(r.views ?? 0) : sort === "fewest" ? r.views ?? 0 : sort === "new" ? -when(r) : when(r));
  return list.map((r, i) => ({ r, i })).sort((a, b) => key(a.r) - key(b.r) || a.i - b.i).map((x) => x.r);
}

/** The app a reel sold, from its summary ("... demos **Mise** ..."). */
export function soldApp(summary?: string): string | null {
  const m = summary?.match(/\*\*([^*]{2,40})\*\*/);
  return m ? m[1].trim() : null;
}

/** Only kinds with at least this many reels get a chip (a chip with 1 or 2 reels looks broken). */
const MIN_CHIP = 3;
/** Reels shown per batch; more are added as the seller scrolls near the end. */
const BATCH = 24;

export function PhoneHookStep({ refs, app, busyId, error, onPick, onOwn, onMore, onOpenReel }: {
  refs: Reference[];
  /** The seller's app: its name and words, to open on reels that sold the same kind of app. */
  app?: { name: string; text: string } | null;
  /** The reel being picked (a moment while it loads). */
  busyId?: string | null;
  error?: string | null;
  onPick: (r: Reference) => void;
  onOwn: (kind: "upload" | "describe") => void;
  /** More reels from the server (the catalog comes in pages when it is long). */
  onMore?: () => Promise<void>;
  /** A reel opened: an older pick's error is cleared (it belonged to another reel; Codex). */
  onOpenReel?: () => void;
}) {
  const wide = useWide();
  const library = useMemo(() => refs.filter((r) => inLibrary(r)), [refs]);
  const kinds = useMemo(() => new Map(library.map((r) => [r.id, hookCategory(r)])), [library]);
  const counts = useMemo(() => {
    const c = new Map<HookCategory, number>();
    for (const k of kinds.values()) c.set(k, (c.get(k) ?? 0) + 1);
    return c;
  }, [kinds]);
  const appKind = useMemo<HookCategory | null>(() => {
    if (!app?.text.trim()) return null;
    const k = hookCategory({ summary: `then ${app.text}` });
    return k !== "Other" && (counts.get(k) ?? 0) >= MIN_CHIP ? k : null;
  }, [app, counts]);
  const [cat, setCat] = useState<HookCategory | "All" | null>(null);
  // Which chip was tapped: the app's kind has two ("Like X" and its plain name), only the tapped one is on.
  const [tapped, setTapped] = useState<string | null>(null);
  const shown = cat ?? appKind ?? "All";
  const [sort, setSort] = useState<HookSort>("most");
  const [sheet, setSheet] = useState<"sort" | "own" | null>(null);
  const [open, setOpen] = useState<Reference | null>(null);
  const [limit, setLimit] = useState(BATCH);
  const list = useMemo(() => sortHooks(shown === "All" ? library : library.filter((r) => kinds.get(r.id) === shown), sort), [library, kinds, shown, sort]);
  const chips: [HookCategory | "All", string][] = [
    ...(appKind && app ? [[appKind, `Like ${app.name}`] as [HookCategory, string]] : []),
    ["All", "All"],
    ...HOOK_CATEGORIES.filter((k) => k !== appKind && k !== "Other" && (counts.get(k) ?? 0) >= MIN_CHIP).map((k) => [k, k] as [HookCategory, string]),
    ...((counts.get("Other") ?? 0) >= MIN_CHIP && appKind !== "Other" ? [["Other", "Other"] as [HookCategory, string]] : []),
  ];

  // More tiles as the end comes near (never all 274 at once: each tile is a picture).
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || (limit >= list.length && !onMore)) return;
    let asking = false;
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      if (limit < list.length) setLimit((n) => n + BATCH);
      else if (onMore && !asking) { asking = true; void onMore().catch(() => undefined).finally(() => { asking = false; }); }
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, list.length, onMore]);

  useEffect(() => { holdTiles(Boolean(open)); return () => holdTiles(false); }, [open]);
  const pickCat = (k: HookCategory | "All", label: string) => { setCat(k); setTapped(label); setLimit(BATCH); };

  return (
    <div>
      <div role="group" aria-label="Kind of app" className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {chips.map(([k, label]) => (
          <button key={label} type="button" aria-pressed={chipOn(k, label, shown, tapped)} onClick={() => pickCat(k, label)}
            className={`min-h-11 shrink-0 whitespace-nowrap border-2 px-4 text-[15px] font-bold ${chipOn(k, label, shown, tapped) ? "border-ink bg-ink text-white" : "border-line-strong bg-panel text-text"}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[14px] text-muted">{list.length} {list.length === 1 ? "reel" : "reels"}</span>
        <button type="button" onClick={() => setSheet("sort")} className="flex min-h-11 items-center gap-1 pl-3 text-[15px] font-bold">
          {HOOK_SORTS.find(([s]) => s === sort)?.[1]}<ChevronDown className="h-4 w-4" />
        </button>
      </div>
      {error && <p role="alert" className="mb-2 text-[14px] font-semibold text-red-600">{error}</p>}
      <div className={`mt-1 grid gap-2 ${wide ? "grid-cols-5" : "grid-cols-3"}`}>
        {/* Your own hook: always the first tile, so it is never 274 reels down. */}
        <button type="button" onClick={() => setSheet("own")} className="flex aspect-[9/16] flex-col items-center justify-center gap-2 border-2 border-dashed border-line-strong bg-raised/60 text-center">
          <span className="keep-round flex h-10 w-10 items-center justify-center rounded-full bg-panel text-accent"><Plus className="h-5 w-5" strokeWidth={2.6} /></span>
          <span className="px-1 text-[13.5px] font-bold leading-tight">Use your own</span>
        </button>
        {list.slice(0, limit).map((r) => <Tile key={r.id} r={r} busy={busyId === r.id} onOpen={() => { onOpenReel?.(); setOpen(r); }} />)}
      </div>
      <div ref={end} aria-hidden className="h-1" />
      {list.length === 0 && <p className="py-8 text-center text-[15px] text-muted">{library.length ? "No reels here yet. Try All." : "No viral hooks to show right now. Use your own."}</p>}

      {open && <Preview r={open} busy={busyId === open.id} locked={Boolean(busyId)} error={error} onClose={() => setOpen(null)} onUse={() => onPick(open)} />}
      {sheet && (
        <Sheet title={sheet === "sort" ? "Sort by" : "Use your own hook"} onClose={() => setSheet(null)}>
          {sheet === "sort" ? (
            <div className="divide-y divide-line">
              {HOOK_SORTS.map(([s, label]) => (
                <button key={s} type="button" aria-pressed={s === sort} onClick={() => { setSort(s); setLimit(BATCH); setSheet(null); }} className="flex min-h-14 w-full items-center justify-between text-left text-[17px] font-semibold">
                  {label}{s === sort && <Check className="h-5 w-5 text-accent" strokeWidth={3} />}
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              <OwnRow icon={<Upload className="h-5 w-5 shrink-0 text-accent" />} title="Upload a video" sub="A reel you saved, or one you filmed" onClick={() => { setSheet(null); onOwn("upload"); }} />
              <OwnRow icon={<Lightbulb className="h-5 w-5 shrink-0 text-accent" />} title="Describe your idea" sub="We'll make a hook from your words" onClick={() => { setSheet(null); onOwn("describe"); }} />
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}

/** On: the chip showing now. The app's kind has two chips ("Like X" and its plain name): the tapped one, or on
 *  opening "Like X". */
export function chipOn(k: string, label: string, shown: string, tapped: string | null) {
  if (shown !== k) return false;
  if (tapped) return tapped === label;
  return label.startsWith("Like ") || label === k;
}

// At most two tiles play at once (phones choke on many videos): the two highest on screen. None while a reel is open
// big. Every change (a tile in or out of view, a preview opened or closed) picks again, so a freed slot is refilled.
/** A tile plays only the reel's short hook clip (seconds, not the whole reel). */
function tileVideo(r: Reference): string | null { return r.mediaId || hookCode(r) ? hookVideoUrl(r) : null; }
/** The preview plays the whole reel. */
function reelVideo(r: Reference): string | null { return r.mediaId ? `/api/media/${r.mediaId}` : hookCode(r) ? `/api/examples/${hookCode(r)}` : null; }

type Slot = { visible: boolean; top: () => number; set: (on: boolean) => void };
const tiles = new Set<Slot>();
let held = false;
function schedule() {
  const vis = [...tiles].filter((t) => t.visible).sort((a, b) => a.top() - b.top());
  const on = new Set(held ? [] : vis.slice(0, 2));
  for (const t of tiles) t.set(on.has(t));
}
/** The big preview is open: every tile stops (one video at a time on a phone). */
export function holdTiles(on: boolean) { held = on; schedule(); }

function Tile({ r, busy, onOpen }: { r: Reference; busy: boolean; onOpen: () => void }) {
  const box = useRef<HTMLButtonElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || !tileVideo(r) || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const slot: Slot = { visible: false, top: () => el.getBoundingClientRect().top, set: setOn };
    tiles.add(slot);
    // The newest record wins (older ones in the same batch can say "visible" for a tile already gone; Codex).
    const io = new IntersectionObserver((e) => { slot.visible = e[e.length - 1].intersectionRatio >= 0.6; schedule(); }, { threshold: [0, 0.6] });
    io.observe(el);
    return () => { io.disconnect(); tiles.delete(slot); schedule(); };
  }, [r]);
  return (
    <button ref={box} type="button" onClick={onOpen} aria-label={`Reel with ${fmtViews(r.views ?? null)} views`} className="relative aspect-[9/16] overflow-hidden bg-[#243142]">
      <Thumb r={r} className="absolute inset-0 h-full w-full" />
      {on && <video src={tileVideo(r)!} muted loop playsInline autoPlay preload="none" className="absolute inset-0 h-full w-full object-cover" />}
      {r.views != null && <span className="absolute bottom-1.5 left-1.5 bg-black/65 px-1.5 py-0.5 text-[12.5px] font-bold text-white">{fmtViews(r.views)} views</span>}
      {busy && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white"><Loader2 className="h-6 w-6 animate-spin" /></span>}
    </button>
  );
}

/** Tapped a reel: it plays big with sound one tap away, its numbers, the app it sold, and one button. */
/** Closes the preview: through its history entry when it is on top (so back stays in step), else straight away. */
function closeBy(onClose: () => void) {
  if ((window.history.state as { mavyaPreview?: boolean } | null)?.mavyaPreview) window.history.back(); else onClose();
}

function Preview({ r, busy, locked = false, error, onClose, onUse }: { r: Reference; busy: boolean; /** Another reel is still being picked. */ locked?: boolean; error?: string | null; onClose: () => void; onUse: () => void }) {
  const wide = useWide();
  const [muted, setMuted] = useState(true);
  const [more, setMore] = useState(false);
  const app = soldApp(r.summary);
  const video = reelVideo(r);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  const used = useRef(false);
  useEffect(() => { if (!busy && error) used.current = false; }, [busy, error]);
  // Back button / swipe closes the preview first: one history entry, added once (Codex). When a pick works the wizard
  // moves on and this closes: the entry becomes the next step's, so back from there lands on the grid in one press.
  useEffect(() => {
    // Not twice (React runs this twice in development; an open preview's entry is reused).
    if (!(window.history.state as { mavyaPreview?: boolean } | null)?.mavyaPreview) window.history.pushState({ ...(window.history.state ?? {}), mavyaPreview: true }, "");
    const onPop = () => closeRef.current();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeBy(closeRef.current); };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      const st = window.history.state as { mavyaPreview?: boolean; mavyaStep?: number } | null;
      if (used.current && st?.mavyaPreview) window.history.replaceState({ ...st, mavyaPreview: false, mavyaStep: (st.mavyaStep ?? 1) + 1 }, "");
    };
  }, []);
  // Computer (desktop plan D2, Codex): a real dialog for the keyboard. Tab stays inside it, and closing puts focus back
  // on the reel that opened it.
  const box = useRef<HTMLDivElement>(null);
  // Read while rendering, before Close takes focus (autoFocus), so it is still the reel that was clicked (Codex).
  const [opener] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  useEffect(() => {
    if (!wide) return;
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("button:not([disabled]),a[href],[tabindex]:not([tabindex='-1'])")];
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1], at = document.activeElement;
      if (e.shiftKey ? at === first || !box.current.contains(at) : at === last || !box.current.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    };
    window.addEventListener("keydown", onTab);
    return () => { window.removeEventListener("keydown", onTab); if (opener?.isConnected) opener.focus(); };
  }, [wide, opener]);
  const close = () => closeBy(closeRef.current);
  const pick = () => { used.current = true; onUse(); };
  const use = (
    <button type="button" disabled={busy || locked} onClick={pick} className="btn-primary flex min-h-14 w-full shrink-0 items-center justify-center gap-2 text-[17px] font-bold [border-color:#fff] [box-shadow:3px_3px_0_#fff] disabled:opacity-70">
      {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Use this hook<ArrowRight className="h-5 w-5" /></>}
    </button>
  );
  // Computer (desktop plan D2): the same preview as a phone-shaped dialog in the middle, the page dimmed around it.
  const dialog = (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Reel preview" className={wide ? "relative flex aspect-[9/16] h-[min(92dvh,860px)] max-w-[92vw] flex-col overflow-hidden bg-ink text-white" : "fixed inset-0 z-50 flex flex-col bg-ink text-white"}>
      {video
        ? <video src={video} poster={r.coverUrl ?? r.analysis?.segments[0]?.thumb ?? r.thumbUrl ?? undefined} muted={muted} loop playsInline autoPlay className={more ? "absolute inset-x-0 top-0 h-[44%] w-full object-contain" : "absolute inset-0 h-full w-full object-cover"} />
        : <Thumb r={r} className={more ? "absolute inset-x-0 top-0 h-[44%] w-full object-contain" : "absolute inset-0 h-full w-full"} />}
      {!more && <div aria-hidden className="absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.45)_0%,transparent_20%,transparent_55%,rgba(13,17,23,0.92)_85%)]" />}
      <div className="relative flex items-center justify-between px-2 pt-[max(8px,env(safe-area-inset-top))]">
        <button type="button" autoFocus onClick={close} aria-label="Close" className="flex h-11 w-11 items-center justify-center"><X className="h-7 w-7" /></button>
        {video && <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Sound on" : "Sound off"} className="flex h-11 w-11 items-center justify-center bg-black/45">{muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</button>}
      </div>
      {!more ? (
        <div className="relative mt-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))]">
          <p className="flex flex-wrap items-baseline gap-x-3 text-[15px] text-white/80">
            {r.views != null && <span><b className="text-[22px] font-black text-white">{fmtViews(r.views)}</b> views</span>}
            {r.likes != null && <span><b className="text-[17px] text-white">{fmtViews(r.likes)}</b> likes</span>}
            {r.comments != null && <span><b className="text-[17px] text-white">{fmtViews(r.comments)}</b> comments</span>}
          </p>
          {app && <p className="mt-2 text-[15px] text-white/85">Sold <b className="text-white">{app}</b></p>}
          {r.summary && <button type="button" onClick={() => setMore(true)} className="min-h-11 text-[14.5px] font-bold text-[#8cc2ea]">More about this reel</button>}
          {error && <p role="alert" className="mt-2 bg-red-600/90 px-3 py-2 text-[14px] font-semibold">{error}</p>}
          <div className="mt-3">{use}</div>
        </div>
      ) : (
        // The reel keeps playing above the sheet (founder 2027-01-01).
        <div className="absolute inset-x-0 bottom-0 top-[44%] flex flex-col bg-panel px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 text-text">
          <button type="button" onClick={() => setMore(false)} aria-label="Close details" className="mx-auto -mt-2 mb-1 flex h-11 w-20 items-center justify-center"><span className="h-[5px] w-11 bg-line" /></button>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <p className="text-[19px] font-bold">About this reel</p>
            {(r.author || r.postedAt) && <p className="mt-1 text-[14.5px] text-muted">{r.author ? `By @${r.author}` : ""}{r.author && r.postedAt ? " · " : ""}{r.postedAt ? `Posted ${new Date(r.postedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}</p>}
            <dl className="mt-3 divide-y divide-line text-[15.5px]">
              {r.views != null && <Row k="Seen" v={`${fmtViews(r.views)} times`} />}
              {r.views && r.likes != null ? <Row k="Liked by" v={likedBy(r.likes, r.views)} /> : null}
              {r.comments != null && <Row k="Comments" v={r.comments.toLocaleString("en-US")} />}
              {r.summary && <Row k="What happens" v={r.summary.replace(/\*\*/g, "")} />}
            </dl>
          </div>
          {error && <p role="alert" className="mt-2 text-[14px] font-semibold text-red-600">{error}</p>}
          <div className="mt-3 [&_button]:[border-color:var(--color-ink)] [&_button]:[box-shadow:3px_3px_0_var(--color-ink)]">{use}</div>
        </div>
      )}
    </div>
  );
  return wide ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <button type="button" tabIndex={-1} aria-label="Close" onClick={close} className="absolute inset-0 bg-black/70" />
      {dialog}
    </div>
  ) : dialog;
}

/** "3 in every 100 people who saw it" (under 1 in 100: "Fewer than 1 in every 100 ..."). */
export function likedBy(likes: number, views: number): string {
  const per = Math.round((likes / views) * 100);
  return per < 1 ? "Fewer than 1 in every 100 people who saw it" : `${per} in every 100 people who saw it`;
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex gap-4 py-2.5"><dt className="w-[34%] shrink-0 text-muted">{k}</dt><dd className="min-w-0 font-semibold [overflow-wrap:anywhere]">{v}</dd></div>;
}

export function OwnRow({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-[72px] w-full items-center gap-3 border-2 border-line-strong p-4 text-left">
      {icon}<span><span className="block text-[16px] font-bold">{title}</span><span className="block text-[14px] text-muted">{sub}</span></span>
    </button>
  );
}

/** Sheets open now, and the history entry of the newest (React runs effects twice in development: a sheet that comes
 *  straight back reuses its own entry, never an old one the Forward button brought back; Codex 2027-01-01). */
let openSheets = 0;
let sheetEntry = 0;

/**
 * The history side of a sheet or a full-screen page over a step: its own entry, so the phone's Back closes it first
 * (like the reel preview; Codex 2027-01-01); Escape closes it; Tab stays inside `box`; focus goes back to what opened
 * it. Closed by a choice instead of Back, its entry is taken off.
 */
export function useSheetHistory(onClose: () => void, box: React.RefObject<HTMLElement | null>) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  // Read while rendering, before the sheet's own Close button takes focus.
  const [opener] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  useEffect(() => {
    openSheets++;
    const mark = () => (window.history.state as { mavyaSheet?: number } | null)?.mavyaSheet;
    if (!sheetEntry || mark() !== sheetEntry) {
      sheetEntry = Date.now() + Math.random();
      window.history.pushState({ ...(window.history.state ?? {}), mavyaSheet: sheetEntry }, "");
    }
    const mine = sheetEntry;
    let popped = false;
    const onPop = () => { popped = true; sheetEntry = 0; closeRef.current(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); window.history.back(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input, textarea, [tabindex]:not([tabindex='-1'])")];
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    // Focus moves inside, so the keyboard never stays on the screen underneath (Codex 2027-01-01).
    const el = box.current;
    if (el && !el.contains(document.activeElement)) {
      const first = el.querySelector<HTMLElement>("button:not([disabled]), [href], input, textarea");
      (first ?? el).focus({ preventScroll: true });
    }
    return () => {
      openSheets--;
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      // Closed by a choice in the sheet, not by Back: take its entry off, unless a sheet is straight back (development).
      if (!popped) setTimeout(() => { if (openSheets === 0 && mark() === mine) { sheetEntry = 0; window.history.back(); } }, 0);
    };
  }, [opener, box]);
  return () => window.history.back();
}

/** A bottom sheet (useSheetHistory: Back, Escape, focus). */
export function Sheet({ title, onClose, children, x = false }: { title: string; onClose: () => void; children: React.ReactNode; x?: boolean }) {
  const wide = useWide();
  const box = useRef<HTMLDivElement>(null);
  const close = useSheetHistory(onClose, box);
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" tabIndex={-1} aria-label="Close" onClick={close} className="absolute inset-0 bg-black/45" />
      {/* Computer (desktop plan D2): a small box in the middle with a plain X, not a sheet from the bottom. */}
      <div ref={box} className={wide ? "absolute left-1/2 top-1/2 max-h-[80dvh] w-[min(440px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain bg-panel px-5 pb-6 pt-4 text-text" : "absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto overscroll-contain bg-panel px-5 text-text pb-[max(24px,env(safe-area-inset-bottom))] pt-3"}>
        {!wide && <button type="button" autoFocus onClick={close} aria-label="Close" className="mx-auto -mt-2 mb-1 flex h-11 w-20 items-center justify-center"><span className="h-[5px] w-11 bg-line" /></button>}
        {/* `x`: a plain close button by the title (editor sheets; live test 2027-01-02: a lost seller found no way out). */}
        {x || wide ? (
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-[19px] font-bold">{title}</p>
            <button type="button" autoFocus={wide} onClick={close} aria-label={`Close ${title}`} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-[26px] leading-none text-muted">×</button>
          </div>
        ) : (
          <p className="mb-2 text-[19px] font-bold">{title}</p>
        )}
        {children}
      </div>
    </div>
  );
}
