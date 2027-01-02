"use client";
import { useEffect, useRef, useState } from "react";
import Link from "@/components/pending-link";
import { Check, Download, Loader2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { ThumbImg } from "@/components/thumb-img";
import { prefetchRun } from "@/lib/pending-runs";
import { groupsOf, heroCopy, rowStatus, stageOf } from "@/lib/phone-home";
import { downloadHref, exportFileName } from "@/lib/export-name";
import { canSaveToPhone, prepare, saveButtonLabel, saveToPhone } from "@/lib/save-to-phone";
import { fmtDate, type Run } from "@/lib/types";

/**
 * The phone home screen (founder 2027-01-01, approved mockup): one big card with the newest reel and its one next step,
 * then the other reels as a plain list, grouped by app when there are reels for 2+ apps. `wide` (desktop plan D1, the
 * computer): the same screen laid out wide, the reel and its step on the left, the other reels as a grid on the
 * right. Same words, same actions. Posted (a third state) comes with the share button: nothing records a post yet.
 */

const titleOf = (r: Run) => (r.title === "Untitled run" ? "Untitled reel" : r.title);
const latestExport = (r: Run) => r.exports?.at(-1) ?? null;

/** A reel's still picture: the made video's first frame, else the copied reel's cover. */
function Still({ run }: { run: Run }) {
  const cover = (run as Run & { cover?: string }).cover;
  if (run.hook.generated) return <ThumbImg src={`${run.hook.generated.src}#t=0.5`} className="absolute inset-0 h-full w-full object-cover" />;
  // eslint-disable-next-line @next/next/no-img-element
  if (cover) return <img src={cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />;
  return null;
}

/** Rename and Delete for one reel (the desktop grid's two actions), behind a "More" button. */
function ReelMenu({ run, busy, onRename, onDelete, dark }: { run: Run; busy: boolean; onRename: (r: Run, title: string) => void; onDelete: (r: Run) => void; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  // Keyboard (Codex 2027-01-01): focus starts on Rename, arrows move, Escape or Tab closes and focus goes back.
  useEffect(() => {
    if (!open) return;
    const items = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    items()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); setOpen(false); trigger.current?.focus(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const all = items(), at = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  const item = "flex w-full items-center gap-2.5 px-4 py-3 text-left text-[15px] font-semibold";
  return (
    <span className="relative">
      <button ref={trigger} type="button" aria-label={`More for ${titleOf(run)}`} aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen((o) => !o)} className={`flex h-10 w-10 items-center justify-center ${dark ? "bg-black/55 text-white" : "text-soft"}`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-5 w-5" />}
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close" tabIndex={-1} className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />
          <span ref={menu} role="menu" aria-label={titleOf(run)} className="absolute right-0 top-11 z-30 block w-44 border border-line bg-panel text-text shadow-[0_12px_32px_-12px_rgba(15,23,42,0.45)]">
            <button type="button" role="menuitem" className={item} onClick={() => {
              setOpen(false);
              const t = window.prompt("Name this reel", titleOf(run))?.trim().slice(0, 140);
              if (t && t !== titleOf(run)) onRename(run, t);
            }}><Pencil className="h-4 w-4" />Rename</button>
            <button type="button" role="menuitem" className={`${item} text-red-600`} onClick={() => { setOpen(false); onDelete(run); }}><Trash2 className="h-4 w-4" />Delete</button>
          </span>
        </>
      )}
    </span>
  );
}

export function PhoneHome(p: {
  runs: Run[] | null;
  error: string | null;
  creating: boolean;
  deleting: string | null;
  more: { show: boolean; busy: boolean; load: () => void };
  onNew: () => void;
  onDelete: (r: Run) => void;
  onRename: (r: Run, title: string) => void;
  wide?: boolean;
}) {
  const wide = Boolean(p.wide);
  // Phone: shown under 768 px only (the old computer grid takes over above). Wide: the computer's own home.
  const shown = wide ? "" : "md:hidden";
  const [trial, setTrial] = useState<{ left: number; of: number } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/usage")
      .then((r) => (r.ok ? (r.json() as Promise<{ trial?: boolean; used?: number; limit?: number }>) : null))
      .then((u) => { if (alive && u?.trial && typeof u.limit === "number") setTrial({ left: Math.max(0, u.limit - (u.used ?? 0)), of: u.limit }); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const current = p.runs?.[0] ?? null;
  const done = current ? latestExport(current) : null;
  const file = done && current ? exportFileName(current.hook.text, done.at) : "reel";
  const href = done ? downloadHref(done.src, file) : null;
  const [saved, setSaved] = useState<{ href: string; how: "shared" | "downloaded" } | null>(null);
  // iPhone opens the share sheet only straight from a tap: the reel is fetched ahead (save-to-phone.ts).
  useEffect(() => { if (href) prepare(href); }, [href]);

  if (p.runs === null)
    return (
      <div className={`card flex h-full flex-col items-center px-5 pt-6 ${shown}`}>
        <div className="shimmer" style={{ width: 188, aspectRatio: "9/16" }} />
        <div className="shimmer mt-5 h-7 w-56" />
        <div className="shimmer mt-6 h-[52px] w-full" />
      </div>
    );

  if (!current)
    return (
      <div className={`card flex h-full flex-col items-center justify-center gap-4 px-6 text-center ${shown}`}>
        <h1 className="text-[26px] font-bold tracking-[-0.02em]">Make your first reel</h1>
        <p className="text-[16px] text-muted">Copy a reel that already went viral, then show your app.</p>
        {p.error && <p role="alert" className="text-[14px] text-red-500">{p.error}</p>}
        <button type="button" onClick={p.onNew} disabled={p.creating} className={`btn-primary w-full py-3.5 text-[17px] ${wide ? "max-w-sm" : ""}`}>Make a new reel</button>
      </div>
    );

  const copy = heroCopy(current);
  const stage = stageOf(current);
  const rest = p.runs.slice(1);
  const videoSrc = stage === "ready" ? done!.src : current.hook.generated?.src ?? null;
  const savedNow = saved && saved.href === href ? saved.how : null;
  const saveLabel = saveButtonLabel({ saved: savedNow === "shared", downloaded: savedNow === "downloaded", share: typeof window !== "undefined" && canSaveToPhone() });

  return (
    <div data-phone-home={wide ? "wide" : ""} className={`card flex h-full flex-col overflow-hidden ${shown}`}>
      <div className={`min-h-0 flex-1 overflow-y-auto px-5 pb-6 ${wide ? "lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[360px_minmax(0,1fr)] xl:gap-12 lg:px-10 lg:pb-10" : ""}`} style={{ scrollbarWidth: "none" }}>
        <section className={`flex flex-col items-center pt-5 text-center ${wide ? "mx-auto w-full max-w-sm lg:sticky lg:top-0 lg:self-start lg:pt-8" : ""}`}>
          {/* The reel itself, playing: the one thing on this screen. */}
          <div className="relative" style={{ width: wide ? 240 : 188 }}>
            <Link prefetch={null} href={`/studio/${current.id}`} onTouchStart={() => prefetchRun(current.id)} aria-label={`Open ${titleOf(current)}`} className="relative block overflow-hidden bg-[#243142]" style={{ aspectRatio: "9/16", boxShadow: "0 18px 40px -22px rgba(15,23,42,0.6)" }}>
              {videoSrc ? <video key={videoSrc} src={videoSrc} muted loop playsInline autoPlay preload="metadata" className="absolute inset-0 h-full w-full object-cover" /> : <Still run={current} />}
            </Link>
            <span className="absolute right-1.5 top-1.5 z-10"><ReelMenu dark run={current} busy={p.deleting === current.id} onRename={p.onRename} onDelete={p.onDelete} /></span>
          </div>
          <h1 className="mt-5 text-[26px] font-bold leading-tight tracking-[-0.02em]">{copy.title}</h1>
          <p className="mt-1.5 text-[16px] text-muted">{copy.sub}</p>
          {p.error && <p role="alert" className="mt-3 text-[14px] text-red-500">{p.error}</p>}
          {stage === "ready" && href ? (
            <button type="button" onClick={() => void saveToPhone(href, file).then((how) => { if (how !== "cancelled") setSaved({ href, how }); })} className="btn-primary mt-5 flex w-full items-center justify-center gap-2 py-3.5 text-[17px]">
              {savedNow ? <Check className="h-5 w-5" /> : <Download className="h-5 w-5" />}
              {saveLabel === "Download hook" ? "Download reel" : saveLabel}
            </button>
          ) : (
            <Link prefetch={null} href={`/studio/${current.id}`} onTouchStart={() => prefetchRun(current.id)} className="btn-primary mt-5 flex w-full items-center justify-center py-3.5 text-[17px]">{copy.main}</Link>
          )}
          <button type="button" onClick={p.onNew} disabled={p.creating} className="mt-2 flex w-full items-center justify-center gap-2 py-3 text-[16px] font-bold text-accent">
            {p.creating && <Loader2 className="h-4 w-4 animate-spin" />}Make a new reel
          </button>
          {trial && <p className="mt-1 text-[13.5px] text-soft">{trial.left} of {trial.of} free reels left</p>}
        </section>

        <div className={wide ? "lg:pt-8" : ""}>
        {rest.length > 0 && groupsOf(rest).map(([app, items]) => (
          <section key={app ?? "all"} className={wide ? "mt-8 lg:mt-0 lg:mb-8" : "mt-8"}>
            {/* One app: "Your reels". Reels for 2+ apps: grouped by the app each reel is for. */}
            <h2 className="flex items-baseline justify-between text-[17px] font-bold">
              {app ?? "Your reels"}
              {app && <span className="text-[13.5px] font-normal text-muted">{items.length} {items.length === 1 ? "reel" : "reels"}</span>}
            </h2>
            {wide ? (
              // The computer: the same reels as a grid of covers (title, status and date under each).
              <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-6">
                {items.map((r) => (
                  <li key={r.id} className="min-w-0">
                    <div className="relative">
                      <Link prefetch={null} href={`/studio/${r.id}`} onMouseEnter={() => prefetchRun(r.id)} aria-label={`Open ${titleOf(r)}`} className="relative block overflow-hidden bg-[#243142]" style={{ aspectRatio: "9/16" }}><Still run={r} /></Link>
                      {/* No z-index here: each one would stack above an earlier card's open menu (Codex). */}
                      <span className="absolute right-1.5 top-1.5"><ReelMenu dark run={r} busy={p.deleting === r.id} onRename={p.onRename} onDelete={p.onDelete} /></span>
                    </div>
                    <Link prefetch={null} href={`/studio/${r.id}`} className="mt-2 block truncate text-[15px] font-semibold">{titleOf(r)}</Link>
                    <span className="block truncate text-[13.5px] text-muted">{rowStatus(r)} · {fmtDate(r.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
            <ul className="mt-2 divide-y divide-line">
              {items.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-3">
                  <Link prefetch={null} href={`/studio/${r.id}`} onTouchStart={() => prefetchRun(r.id)} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="relative block shrink-0 overflow-hidden bg-[#243142]" style={{ width: 44, aspectRatio: "9/16" }}><Still run={r} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15.5px] font-semibold">{titleOf(r)}</span>
                      <span className="block text-[13.5px] text-muted">{rowStatus(r)} · {fmtDate(r.createdAt)}</span>
                    </span>
                  </Link>
                  <ReelMenu run={r} busy={p.deleting === r.id} onRename={p.onRename} onDelete={p.onDelete} />
                </li>
              ))}
            </ul>
            )}
          </section>
        ))}
        {p.more.show && <button type="button" disabled={p.more.busy} onClick={p.more.load} className={`btn-secondary mt-4 w-full py-3 ${wide ? "lg:w-auto lg:px-8" : ""}`}>Show more reels</button>}
        </div>
      </div>
    </div>
  );
}
