"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/pending-link";
import { Check, X } from "lucide-react";
import { ContactDialog } from "@/components/contact-dialog";
import type { Usage } from "@/components/settings-shell";
import { hookOffer, lowHooks, type HookAccount, type OfferMode } from "@/lib/out-of-hooks";
import type { BillingCycle } from "@/lib/plans";

type UsageReply = Usage & { subscription?: { cycle?: BillingCycle | null; periodEnd?: string | null; cancelAtPeriodEnd?: boolean } | null };

/** The account as the popup needs it, from /api/usage; null when there is no plan (the pricing page handles that). */
export function hookAccount(u: UsageReply | null): HookAccount | null {
  if (!u?.plan || u.admin || u.limit === null || u.limit === undefined) return null;
  const sub = u.subscription;
  // Cancelled and the plan ends by this window's reset: no hooks come back.
  const ending = Boolean(sub?.cancelAtPeriodEnd) && (!sub?.periodEnd || !u.resetsAt || Date.parse(sub.periodEnd) <= Date.parse(u.resetsAt) + 1000);
  return { plan: u.plan, cycle: sub?.cycle === "annual" ? "annual" : "monthly", trial: Boolean(u.trial), used: u.used, limit: u.limit, resetsAt: u.resetsAt, ending };
}

async function readUsage(): Promise<UsageReply | null> {
  try {
    const r = await fetch("/api/usage", { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    return r.ok ? ((await r.json()) as UsageReply) : null;
  } catch {
    return null;
  }
}

/** This period's hooks, used / limit: a full bar is red, a nearly full one yellow. Square like the rest of the app. */
function Meter({ used, limit, trial }: { used: number; limit: number; trial: boolean }) {
  return (
    <div className="mt-4">
      <div className="flex justify-between text-[12px] font-semibold text-soft">
        <span>{trial ? "Free hooks" : "AI hooks this month"}</span>
        <span className="tabular-nums">{used} / {limit}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden bg-raised">
        <div className={`h-full ${used >= limit ? "bg-red-600" : "bg-[#e8a317]"}`} style={{ width: `${Math.min(100, (used / Math.max(1, limit)) * 100)}%` }} />
      </div>
    </div>
  );
}

/**
 * Out of hooks (or running low): the offer for this account. Trial: start the plan now. Starter or Pro: the next plan
 * up, only the difference charged today. Studio: talk to us. `onDone` runs after a plan started or changed.
 */
export function OutOfHooksDialog({ mode, initial, onClose, onDone }: { mode: OfferMode; initial?: HookAccount; onClose: () => void; onDone: () => void }) {
  // The low bar already read usage: start from it instead of asking again (Codex 2026-12-01).
  const [account, setAccount] = useState<HookAccount | null | undefined>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contact, setContact] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Who opened the popup, read once before anything inside takes focus; focus goes back there on close.
  const [opener] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  useEffect(() => () => opener?.focus?.(), [opener]);
  const closeContact = useCallback(() => { setContact(false); onClose(); }, [onClose]);

  useEffect(() => {
    if (initial) return;
    let live = true;
    void readUsage().then((u) => { if (live) setAccount(hookAccount(u)); });
    return () => { live = false; };
  }, [initial]);
  // A real modal: Tab stays inside, Escape closes, and focus goes back where it was (Codex 2026-12-01).
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (contact) return;
      if (e.key === "Escape" && !busy) return onClose();
      if (e.key !== "Tab" || !box.current) return;
      const all = Array.from(box.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]"));
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1];
      if (!box.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [busy, contact, onClose]);

  if (contact) return <ContactDialog open onClose={closeContact} />;
  // Hooks are back (a reset, or an earlier upgrade that did go through): no second sale, just carry on (Codex).
  const hasHooks = mode === "out" && Boolean(account && account.used < account.limit);
  const offer = account && !hasHooks ? hookOffer(account, mode) : null;

  const act = async () => {
    if (!offer || !account || busy) return;
    if (offer.action === "contact") return setContact(true);
    setBusy(true);
    setError(null);
    // The plan this popup showed goes with the request: a stale offer is refused, never charged (Codex 2026-12-01).
    const body = offer.action === "start" ? { action: "start", plan: account.plan, cycle: account.cycle } : { action: "change", plan: offer.to!.id, cycle: account.cycle, from: account.plan };
    let reply: { ok?: boolean; error?: string; stale?: boolean; scheduled?: boolean } = {};
    try {
      const r = await fetch("/api/billing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
      reply = await r.json().catch(() => ({}));
      if (!r.ok) reply.ok = false;
    } catch {
      reply = { ok: false };
    }
    setBusy(false);
    if (reply.stale) {
      setAccount(hookAccount(await readUsage()));
      return setError(reply.error ?? "Your plan changed. Have a look again.");
    }
    if (!reply.ok) return setError(reply.error ?? "Something went wrong. Try again.");
    // Only an immediate change brings hooks now; anything else never retries the hook.
    if (reply.scheduled) return setError("This change starts on your next bill.");
    onDone();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2633]/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="hooks-title" className="w-full max-w-[420px] rounded-2xl bg-panel p-6 shadow-[0_24px_64px_-16px_rgba(21,18,31,0.45)]">
        {account === undefined ? (
          <p id="hooks-title" className="py-6 text-center text-[14px] text-muted">Loading...</p>
        ) : hasHooks && account ? (
          <>
            <h2 id="hooks-title" className="text-[19px] font-bold">You have hooks again</h2>
            <p className="mt-2 text-[14px] text-muted">{account.limit - account.used} left this month.</p>
            <div className="mt-6 flex flex-col gap-2">
              <button type="button" autoFocus onClick={onDone} className="btn-primary w-full py-2.5 text-[15px]">Make my hook</button>
              <button type="button" onClick={onClose} className="w-full py-2 text-[14px] font-semibold text-muted hover:text-text">Not now</button>
            </div>
          </>
        ) : !offer || !account ? (
          <>
            <h2 id="hooks-title" className="text-[19px] font-bold">You&apos;re out of AI hooks</h2>
            <p className="mt-2 text-[14px] text-muted">See the plans to get more.</p>
            <div className="mt-6 flex flex-col gap-2">
              <Link href="/settings/plans" onClick={onClose} className="btn-primary w-full py-2.5 text-[15px]">See plans</Link>
              <button type="button" onClick={onClose} className="w-full py-2 text-[14px] font-semibold text-muted hover:text-text">Close</button>
            </div>
          </>
        ) : (
          <>
            <h2 id="hooks-title" className="text-[19px] font-bold">{offer.title}</h2>
            <p className="mt-2 text-[14px] text-muted">{offer.body}</p>
            <Meter used={account.used} limit={account.limit} trial={account.trial} />
            {offer.to && (
              <div className="mt-5 border-2 border-accent bg-accent-tint/40 p-4">
                <div className="flex items-baseline justify-between">
                  <p className="text-[16px] font-bold">{offer.to.name}</p>
                  <p className="text-[15px] font-bold tabular-nums">{offer.price}</p>
                </div>
                <ul className="mt-3 space-y-1.5 text-[13.5px]">
                  {offer.perks.map((p) => (
                    <li key={p} className="flex gap-2"><Check className="mt-[3px] h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={3} aria-hidden /><span>{p}</span></li>
                  ))}
                </ul>
                {offer.terms && <p className="mt-3 text-[12px] text-soft">{offer.terms}</p>}
              </div>
            )}
            {error && (
              <p role="alert" className="mt-4 text-[13px] font-semibold text-red-700">
                {error}{" "}
                {/card|payment/i.test(error) && <Link href="/settings/billing" onClick={onClose} className="underline">Update card</Link>}
              </p>
            )}
            <div className="mt-6 flex flex-col gap-2">
              <button type="button" autoFocus disabled={busy} onClick={() => void act()} className="btn-primary w-full py-2.5 text-[15px] disabled:opacity-60">
                {busy ? "One moment..." : offer.button}
              </button>
              <button type="button" disabled={busy} onClick={onClose} className="w-full py-2 text-[14px] font-semibold text-muted hover:text-text disabled:opacity-60">
                {offer.wait}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const DISMISS = "mavya-low-hooks";

/**
 * A small yellow bar in the hook step when a paying Starter or Pro account has 1 or 2 hooks left. Reads usage once
 * after the page is idle (never on the way to Generate) and again when `refresh` changes. Closing it hides it until the
 * count or the period changes.
 */
export function LowHooksBar({ refresh, onOpen }: { refresh: unknown; onOpen: (account: HookAccount) => void }) {
  const [account, setAccount] = useState<HookAccount | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => void readUsage().then((u) => {
      if (!live) return;
      let closed: string | null = null;
      try { closed = localStorage.getItem(DISMISS); } catch { /* Storage can be unavailable. */ }
      setHidden(closed);
      setAccount(hookAccount(u));
    });
    const idle = typeof window.requestIdleCallback === "function";
    const handle = idle ? window.requestIdleCallback(read, { timeout: 3000 }) : globalThis.setTimeout(read, 1500);
    return () => {
      live = false;
      if (idle) window.cancelIdleCallback(handle as number);
      else globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>);
    };
  }, [refresh]);
  const low = lowHooks(account);
  const key = account && low ? `${account.resetsAt}:${low.left}` : null;
  if (!low || !key || hidden === key) return null;
  return (
    <div className="mb-3 flex items-center gap-3 border border-[#f0d9a8] bg-[#fff8e8] px-4 py-3">
      <p className="flex-1 text-[13.5px]">{low.text}</p>
      <button type="button" onClick={() => account && onOpen(account)} className="btn-primary px-3 py-1.5 text-[13px]">{low.button}</button>
      <button type="button" aria-label="Close" onClick={() => { setHidden(key); try { localStorage.setItem(DISMISS, key); } catch { /* Storage can be unavailable. */ } }} className="p-1 text-soft hover:text-text">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
