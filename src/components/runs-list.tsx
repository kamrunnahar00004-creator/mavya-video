"use client";
import { flushSync } from "react-dom";
import { RouteSkeleton } from "@/components/route-skeleton";
import { ThumbImg } from "@/components/thumb-img";
import { PhoneHome } from "@/components/phone-home";
import { usePhoneWidth } from "@/lib/use-phone";
import { useNewDesktop } from "@/lib/desk-flag";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/pending-link";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, Loader2, Plus, Trash2 } from "lucide-react";
import { loadLibrary } from "@/lib/library-cache";
import { fetchPage } from "@/lib/list-client";
import { changeRun, prefetchRun, startCreate } from "@/lib/pending-runs";
import { STEP_NAMES, runSteps } from "@/lib/edit";
import { fmtDate, type Reference, type Run } from "@/lib/types";

const titleOf = (r: Run) => (r.title === "Untitled run" ? "Untitled video" : r.title);
const VIEW_KEY = "mavya-videos-view";
type View = "grid" | "list";

/** A video's picture: the generated hook's first frame, else the stolen hook's cover. */
/** `first`: a tile in the first row (founder 2026-11-26, page speed): its picture loads right away, not lazily. */
function Cover({ run, source, first }: { run: Run; source?: Reference; first?: boolean }) {
  const thumb = (run as Run & {cover?: string}).cover ?? source?.analysis?.segments[0]?.thumb ?? source?.thumbUrl;
  if (run.hook.generated) return <TileVideo src={`${run.hook.generated.src}#t=0.5`} first={first} />;
  if (thumb)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={thumb} alt="" loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} className="absolute inset-0 h-full w-full object-cover" />;
  return null;
}

/** The generated hook's still picture (thumbOf): a list never decodes videos. */
function TileVideo({ src, first }: { src: string; first?: boolean }) {
  return <ThumbImg src={src} eager={first} className="absolute inset-0 h-full w-full object-cover" />;
}

/** Progress as a short label: "Ready", or the next step to do by name (founder 2026-12-08: "Step 1 of 6" with step 4
 * already done read as wrong). */
function progress(r: Run) {
  const steps = runSteps(r);
  const done = steps.filter(Boolean).length;
  const next = steps.findIndex((d) => !d);
  return { ready: done === steps.length, label: done === steps.length ? "Ready" : `Next: ${STEP_NAMES[next] ?? "Your app"}`, done, total: steps.length, steps };
}

/** The title, renamed in place: click it (it does not open the video), Enter saves, Esc cancels. */
function Title({ run, editing, onEdit, onRename, className }: { run: Run; editing: boolean; onEdit: (on: boolean) => void; onRename: (t: string) => void; className?: string }) {
  const [draft, setDraft] = useState(titleOf(run));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  if (!editing)
    return (
      <span
        role="button"
        tabIndex={0}
        title="Rename"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEdit(true); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onEdit(true); } }}
        className={`block cursor-text truncate rounded-sm hover:underline hover:decoration-dotted hover:underline-offset-4 ${className ?? ""}`}
      >
        {titleOf(run)}
      </span>
    );
  const done = (save: boolean) => {
    onEdit(false);
    const t = draft.trim();
    if (save && t && t !== titleOf(run)) onRename(t);
    else setDraft(titleOf(run));
  };
  return (
    <input
      ref={input}
      value={draft}
      maxLength={140}
      aria-label="Video title"
      onChange={(e) => setDraft(e.target.value)}
      onClick={(e) => e.preventDefault()}
      onBlur={() => done(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") done(true);
        if (e.key === "Escape") done(false);
      }}
      className={`-mx-1.5 box-border block h-[1.55em] w-[calc(100%+0.75rem)] min-w-0 rounded-md border border-accent bg-panel px-1.5 py-0 leading-none outline-none ${className ?? ""}`}
    />
  );
}

export function RunsList() {
  const router = useRouter();
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [runs, setRuns] = useState<Run[] | null>(null);
  const creationBusy = useRef(false);
  const [creating, setCreating] = useState(false);
  // New video leaves this page while the video is created; Next keeps the page and shows it again on Back, so its
  // busy state resets as it is hidden (otherwise Back shows the loading skeleton for good).
  useEffect(() => () => {
    creationBusy.current = false;
    setCreating(false);
  }, []);
  const [view, setView] = useState<View>("grid");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  // Only one of the two screens is mounted: the hidden one would still fetch its pictures, video and usage (Codex).
  const phone = usePhoneWidth();
  // The new computer flow (desktop plan D1, behind ?newdesk=1 until D6): the phone home, laid out wide.
  const newDesk = useNewDesktop();

  useEffect(() => {
    let alive = true;
    void loadLibrary().catch(() => undefined);
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      if (saved === "list" || saved === "grid") queueMicrotask(() => alive && setView(saved));
    } catch {
      // No storage: grid by default.
    }
    fetchPage<Run>("/api/runs?view=summary")
      .then((page) => { if (alive) { setRuns(page.items); setCursor(page.next); } })
      .catch(() => { if (alive) { setRuns([]); setError("Videos are unavailable. Try again."); } });
    return () => {
      alive = false;
    };
  }, []);

  function pick(v: View) {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Not remembered; fine.
    }
  }

  /** Opens the new video at once; it is created on the server meanwhile (src/lib/pending-runs.ts). */
  function newRun() {
    if (creationBusy.current) return;
    creationBusy.current = true;
    flushSync(() => setCreating(true));
    setError(null);
    const id = crypto.randomUUID();
    void startCreate(id);
    window.dispatchEvent(new CustomEvent("mavya:navigate", { detail: `/studio/${id}` }));
    router.push(`/studio/${id}`);
  }

  async function rename(r: Run, title: string) {
    setRuns((all) => all?.map((x) => (x.id === r.id ? { ...x, title } : x)) ?? null);
    // Data the card's hover loaded has the old title: dropped before and after the save (changeRun).
    const response = await changeRun(r.id, () => fetch(`/api/runs/${r.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title }) }).catch(() => null));
    if (!response?.ok) {
      setRuns(all => all?.map(x => x.id === r.id && x.title === title ? { ...x, title: r.title } : x) ?? null);
      setError("Couldn't rename the video. Try again.");
    }
  }

  async function remove(r: Run) {
    if (!confirm(`Delete "${titleOf(r)}"? This can't be undone.`)) return;
    setDeleting(r.id);
    const response = await changeRun(r.id, () => fetch(`/api/runs/${r.id}`, { method: "DELETE" }).catch(() => null));
    setDeleting(null);
    if (!response?.ok) return setError("Couldn't delete the video. Try again.");
    setRuns((all) => all?.filter((x) => x.id !== r.id) ?? null);setError(null);
  }

  const iconBtn = "flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-raised hover:text-text";
  /** Delete, shown on hover (and always reachable by keyboard). Renaming is a click on the title. */
  const actions = (r: Run, onDark = false) => (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        disabled={deleting === r.id}
        aria-label="Delete"
        title="Delete"
        onClick={(e) => {
          e.preventDefault();
          void remove(r);
        }}
        className={onDark ? "flex h-8 w-8 items-center justify-center rounded-md bg-black/55 text-white hover:bg-red-600" : `${iconBtn} hover:!bg-red-50 hover:!text-red-600`}
      >
        {deleting === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
      </button>
    </div>
  );

  if (creating) return <RouteSkeleton path="/studio/new" />;

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try { const page = await fetchPage<Run>("/api/runs?view=summary", cursor); setRuns(old => [...(old ?? []), ...page.items]); setCursor(page.next); } catch { setError("List is unavailable. Try again."); } finally { setLoadingMore(false); }
  }

  return (
    <>
    {/* Phones: the home screen with the newest reel and its next step (founder 2027-01-01). Desktop: the grid below. */}
    {phone || newDesk ? <PhoneHome wide={!phone} runs={runs} error={error} creating={creating} deleting={deleting} more={{ show: Boolean(cursor), busy: loadingMore, load: () => void loadMore() }} onNew={() => void newRun()} onDelete={(r) => void remove(r)} onRename={(r, t) => void rename(r, t)} /> : (
    <div className="card hidden h-full flex-col overflow-hidden md:flex">
      <header className="flex items-center gap-3 border-b border-line px-4 py-4 md:gap-4 md:px-6">
        <h1 className="whitespace-nowrap text-[20px] font-bold md:text-[22px]">Your videos</h1>
        {/* Hidden on small phones, so the title and New video fit at 320 px (Codex 2026-11-26). */}
        <div role="group" aria-label="View" className="ml-auto hidden rounded-lg bg-raised p-0.5 min-[400px]:flex">
          {(
            [
              ["grid", LayoutGrid, "Grid view"],
              ["list", List, "List view"],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={view === id}
              onClick={() => pick(id)}
              className={`flex h-8 w-9 items-center justify-center rounded-md ${view === id ? "bg-panel text-text shadow-[0_1px_2px_rgba(21,18,31,0.08)]" : "text-soft hover:text-text"}`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
        <button type="button" onClick={() => void newRun()} disabled={creating} className="btn-primary ml-auto whitespace-nowrap px-4 py-2.5 text-[14px] min-[400px]:ml-0">
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" strokeWidth={2.6} />}
          New video
        </button>
      </header>

      {/* Phones: two videos side by side (founder 2026-12-01: one filled the whole screen). */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        {cursor && <button type="button" disabled={loadingMore} className="btn-secondary m-4 px-4 py-2" onClick={() => void loadMore()}>Load more</button>}
      {error && <p role="alert" className="mb-4 text-[13px] text-red-500">{error}</p>}
        {runs === null ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] sm:gap-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="shimmer aspect-[9/16] rounded-xl" />
            ))}
          </div>
        ) : runs.length === 0 ? (
          <div className="mx-auto flex max-w-[380px] flex-col items-center gap-4 pt-20 text-center">
            <div className="text-[20px] font-bold">Make your first video</div>
            <p className="text-[14.5px] text-muted">Pick a hook that already went viral, put your character in it, then show your product.</p>
            <button type="button" onClick={() => void newRun()} disabled={creating} className="btn-primary px-5 py-2.5 text-[14px]">
              <Plus className="h-4 w-4" strokeWidth={2.6} />
              New video
            </button>
          </div>
        ) : view === "grid" ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] sm:gap-x-5 sm:gap-y-6">
            {/* A second, bigger way in (founder 2026-12-08): the first tile starts a new video. */}
            <button
              type="button"
              data-new-video-tile
              onClick={() => void newRun()}
              disabled={creating}
              className="group flex aspect-[9/16] flex-col items-center justify-center gap-3 border-2 border-dashed border-line-strong bg-raised/60 text-muted transition-colors hover:border-accent hover:bg-accent-tint hover:text-accent"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-panel text-accent shadow-[0_1px_2px_rgba(28,38,51,0.08),0_6px_16px_-8px_rgba(28,38,51,0.25)] transition-transform group-hover:scale-105">
                <Plus className="h-5 w-5" strokeWidth={2.6} />
              </span>
              <span className="text-[14.5px] font-semibold">New video</span>
            </button>
            {runs.map((r, i) => {
              const p = progress(r);
              return (
                <Link prefetch={null} key={r.id} href={`/studio/${r.id}`} className="group block" onPointerEnter={() => prefetchRun(r.id)} onFocus={() => prefetchRun(r.id)} onTouchStart={() => prefetchRun(r.id)} onClick={(e) => editing === r.id && e.preventDefault()}>
                  <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-[#243142] transition-transform group-hover:-translate-y-0.5">
                    <Cover run={r} first={i < 6} />
                    <span className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-[12px] font-bold ${p.ready ? "bg-done text-white" : "bg-white/90 text-text"}`}>{p.label}</span>
                    {/* How far the video is: one bar per step, filled in green (founder 2026-12-08, more colour; yellow looked wrong). */}
                    <div aria-hidden data-progress-bar className="absolute inset-x-0 bottom-0 flex gap-1 bg-gradient-to-t from-black/75 to-transparent px-2 pb-2 pt-8">
                      {p.steps.map((on, k) => (
                        <span key={k} className={`h-1 flex-1 ${on ? "bg-done-bright" : "bg-white/20"}`} />
                      ))}
                    </div>
                    <div className="absolute right-2 top-2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">{actions(r, true)}</div>
                  </div>
                  <Title run={r} editing={editing === r.id} onEdit={(on) => setEditing(on ? r.id : null)} onRename={(t) => void rename(r, t)} className="mt-2.5 text-[14.5px] font-semibold group-hover:text-accent" />
                  <div className="mt-1 text-[13px] text-soft">{fmtDate(r.createdAt)}</div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line">
            <div className="grid grid-cols-[56px_minmax(0,1fr)_160px_110px_80px] items-center gap-4 border-b border-line bg-raised px-4 py-2.5 text-[13px] font-semibold text-muted">
              <span />
              <span>Title</span>
              <span>Progress</span>
              <span>Created</span>
              <span />
            </div>
            {runs.map((r, i) => {
              const p = progress(r);
              return (
                <Link
                  prefetch={null}
                  key={r.id}
                  href={`/studio/${r.id}`}
                  onPointerEnter={() => prefetchRun(r.id)}
                  onFocus={() => prefetchRun(r.id)}
                  onTouchStart={() => prefetchRun(r.id)}
                  onClick={(e) => editing === r.id && e.preventDefault()}
                  className="group grid grid-cols-[56px_minmax(0,1fr)_160px_110px_80px] items-center gap-4 border-b border-line px-4 py-2.5 last:border-b-0 hover:bg-raised"
                >
                  <div className="relative h-[72px] w-[40px] overflow-hidden rounded-md bg-[#243142]">
                    <Cover run={r} first={i < 6} />
                  </div>
                  <Title run={r} editing={editing === r.id} onEdit={(on) => setEditing(on ? r.id : null)} onRename={(t) => void rename(r, t)} className="text-[14.5px] font-semibold" />
                  <div className="flex items-center gap-2.5">
                    <div className="flex gap-1">
                      {p.steps.map((on, i) => (
                        <span key={i} className={`h-1.5 w-4 rounded-none ${on ? "bg-accent" : "bg-hover"}`} />
                      ))}
                    </div>
                    <span className={`text-[13px] ${p.ready ? "font-semibold text-accent" : "text-muted"}`}>{p.ready ? "Ready" : `${p.done}/${p.total}`}</span>
                  </div>
                  <span className="text-[13px] tabular-nums text-muted">{fmtDate(r.createdAt)}</span>
                  <div className="flex justify-end opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">{actions(r)}</div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
    )}
    </>
  );
}
