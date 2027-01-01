"use client";

import { useState } from "react";
import { ArrowRight, Globe, Link2, Loader2, Plus } from "lucide-react";
import type { Run } from "@/lib/types";
import { appKey, linkOrName, type SellerApp } from "@/lib/apps";
import { SiteIcon } from "@/components/product-step";

/**
 * Phone step 1 "What's your app?" (phone plan 2027-01-01, founder-approved app-step mockup: "simple af").
 * - Returning seller, one app: "Is this reel for X?" Yes / No.
 * - Returning seller, 2+ apps: "Which app is this reel for?" one tap each, or "A new app".
 * - New app: one field for a website or the app's name, or "No website? Describe your app".
 * Picking a past app copies it (no AI). Only a typed website is read (the existing Analyze call, on Continue).
 */
export function PhoneAppStep({ product, words = false, reading, host, error, apps, onRead, onUseApp, onNewApp, onWords, onDone }: {
  product: Run["product"] | null;
  /** The reel holds the seller's words or photos of an app (with or without a website). */
  words?: boolean;
  reading: boolean;
  /** The site being read (no brief yet). */
  host?: string;
  /** Reading the typed website failed. */
  error: string | null;
  /** The seller's apps from past reels; null while loading. */
  apps: SellerApp[] | null;
  /** Read a website (the Analyze call). */
  onRead: (url: string) => void;
  /** Copy an app already read for another reel onto this one. */
  onUseApp: (app: SellerApp) => Promise<boolean>;
  /** Clear the app on this reel (and its words and photos) before a new one goes in. */
  onNewApp: () => Promise<boolean>;
  /** The seller's own words (an app name or a description): saved, and the script is written again with them. */
  onWords: (text: string) => void;
  /** Move on to step 2 (given by the wizard). */
  onDone?: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const has = Boolean(product?.brief || reading);
  const done = () => onDone?.();

  // The apps list is quick (one small read, loaded with the page); until it lands a quiet placeholder shows, so the
  // screen never jumps from one question to another under the seller's thumb.
  if (!adding && apps === null) return <Shell bottom={<button type="button" onClick={done} className={QUIET}>Skip for now</button>}><div className="mt-7 h-[84px] animate-pulse bg-raised" aria-hidden /></Shell>;

  const list = apps ?? [];
  const current = product?.url ? appKey(product.url) : null;
  const choose = async (a: SellerApp) => {
    if (busy) return;
    if (current && appKey(a.url) === current) return done();
    setBusy(true); setFailed(null);
    const ok = await onUseApp(a);
    setBusy(false);
    if (ok) done(); else setFailed("Couldn't switch to that app. Try again.");
  };

  if (!adding && list.length >= 2) {
    return (
      <Shell title="Which app is this reel for?" bottom={<button type="button" disabled={busy} onClick={done} className={QUIET}>Skip for now</button>}>
        <div className="mt-7 space-y-3">
          {list.map((a) => (
            <button key={a.runId} type="button" disabled={busy} onClick={() => void choose(a)} className="flex min-h-[84px] w-full items-center gap-4 border-2 border-line-strong bg-panel p-4 text-left disabled:opacity-60">
              <AppIcon url={a.url} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[18px] font-bold">{a.name}</span>
                <span className="block truncate text-[14.5px] text-muted">{host_(a.url)}</span>
              </span>
              <ArrowRight className="h-5 w-5 shrink-0 text-soft" />
            </button>
          ))}
          <button type="button" disabled={busy || reading} onClick={() => { setAdding(true); setFailed(null); }} className="flex min-h-[84px] w-full items-center gap-4 border-2 border-dashed border-line-strong p-4 text-left disabled:opacity-60">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-raised text-muted"><Plus className="h-5 w-5" /></span>
            <span className="text-[17px] font-bold">A new app</span>
          </button>
        </div>
        {failed && <p role="alert" className="mt-3 text-[14px] font-semibold text-red-600">{failed}</p>}
      </Shell>
    );
  }

  // One app: this reel's own, or (a reel made before any app was set) the seller's only past app, one tap to use.
  const only = !has && list.length === 1 ? list[0] : null;
  if (!adding && (has || only)) {
    const loading = reading && !product?.brief;
    const name = only ? only.name : loading ? host ?? "your app" : product?.brief?.name ?? "your app";
    const url = only ? only.url : product?.url;
    return (
      <Shell title={`Is this reel for ${name}?`} bottom={
        <>
          <button type="button" disabled={busy} onClick={() => (only ? void choose(only) : done())} className={BIG}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}Yes, keep going{!busy && <ArrowRight className="h-5 w-5" />}
          </button>
          {/* Not while the site is still being read: its result would land on top of the new app (Codex). */}
          <button type="button" disabled={busy || loading} onClick={() => { setAdding(true); setFailed(null); }} className={QUIET}>No, a different app</button>
        </>
      }>
        <div className="mt-7 flex items-center gap-4 border-2 border-line-strong bg-panel p-4">
          {loading ? <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-accent-tint text-accent"><Loader2 className="h-5 w-5 animate-spin" /></span> : <AppIcon url={url} />}
          <span className="min-w-0">
            <span className="block truncate text-[18px] font-bold">{name}</span>
            <span className="block truncate text-[14.5px] text-muted">{loading ? "Reading your app" : host_(url)}</span>
          </span>
        </div>
        {failed && <p role="alert" className="mt-3 text-[14px] font-semibold text-red-600">{failed}</p>}
      </Shell>
    );
  }

  return <NewApp error={error} hadApp={has || words} canGoBack={list.length > 0 || has} onBack={() => setAdding(false)} onRead={onRead} onNewApp={onNewApp} onWords={onWords} onDone={done} />;
}

/** A new app: one field (website or name), or a box to describe it when there is no website. */
function NewApp({ error, hadApp, canGoBack, onBack, onRead, onNewApp, onWords, onDone }: {
  error: string | null; hadApp: boolean; canGoBack: boolean; onBack: () => void;
  onRead: (url: string) => void; onNewApp: () => Promise<boolean>; onWords: (text: string) => void; onDone: () => void;
}) {
  const [value, setValue] = useState("");
  const [about, setAbout] = useState("");
  const [describe, setDescribe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const typed = linkOrName(value);
  const ready = describe ? Boolean(about.trim()) : typed.kind !== "empty";

  const go = async () => {
    if (!ready || busy) return;
    setBusy(true); setFailed(null);
    // The reel still holds the last app (carried into every new reel): cleared first, so its words never mix in.
    if (hadApp && !(await onNewApp())) { setBusy(false); setFailed("Couldn't change the app. Try again."); return; }
    setBusy(false);
    if (describe) onWords(about.trim());
    else if (typed.kind === "link") onRead(typed.url);
    else if (typed.kind === "name") onWords(typed.name);
    onDone();
  };

  return (
    <Shell title="What's your app?" sub="We'll write your reel for it." bottom={
      <>
        <button type="button" disabled={!ready || busy} onClick={() => void go()} className={BIG}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}Continue{!busy && <ArrowRight className="h-5 w-5" />}
        </button>
        {/* Always there (founder 2026-12-21: this step is never a must). Skipping keeps the reel's app as it was. */}
        <button type="button" disabled={busy} onClick={onDone} className={QUIET}>Skip for now</button>
      </>
    }>
      <form onSubmit={(e) => { e.preventDefault(); void go(); }}>
        {describe ? (
          <>
            <label htmlFor="app-about" className="sr-only">Describe your app</label>
            <textarea id="app-about" value={about} onChange={(e) => setAbout(e.target.value)} rows={5} maxLength={2000} autoFocus
              placeholder="e.g. a coaching group for new moms who want to get back in shape at home"
              style={{ outline: "none" }}
              className="mt-7 block w-full resize-none border-2 border-line-strong bg-panel p-4 text-[17px] leading-relaxed placeholder:text-[16px] placeholder:italic placeholder:text-soft focus:border-accent" />
            <p className="mt-2 text-[14px] text-muted">Who it&apos;s for and what it does. A few words is enough.</p>
            <button type="button" onClick={() => setDescribe(false)} className="mt-3 min-h-11 text-[15px] font-semibold text-accent">Use a website instead</button>
          </>
        ) : (
          <>
            <label htmlFor="app-field" className="sr-only">Your website or app name</label>
            <div className="mt-7 flex h-[60px] items-center gap-3 border-2 border-line-strong bg-panel px-4 focus-within:border-accent">
              {typed.kind === "link" ? <Globe className="h-5 w-5 shrink-0 text-accent" /> : <Link2 className="h-5 w-5 shrink-0 text-muted" />}
              <input id="app-field" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} enterKeyHint="go"
                value={value} onChange={(e) => setValue(e.target.value)} maxLength={300}
                placeholder="Your website or app name"
                style={{ outline: "none", boxShadow: "none", border: 0 }}
                className="min-w-0 flex-1 bg-transparent text-[17px] placeholder:text-[16px] placeholder:text-soft" />
            </div>
            <button type="button" onClick={() => setDescribe(true)} className="mt-3 min-h-11 text-[15px] font-semibold text-accent">No website? Describe your app</button>
          </>
        )}
        {(failed || error) && <p role="alert" className="mt-2 text-[14px] font-semibold text-red-600">{failed ?? error}</p>}
        {canGoBack && <button type="button" disabled={busy} onClick={onBack} className="mt-1 block min-h-11 text-[15px] font-semibold text-muted">Back to my apps</button>}
      </form>
    </Shell>
  );
}

const BIG = "btn-primary flex min-h-14 w-full items-center justify-center gap-2 text-[17px] font-bold disabled:bg-raised disabled:text-soft disabled:shadow-none";
const QUIET = "h-11 w-full text-[16px] font-semibold text-muted";

/** Title, content that scrolls, and the buttons fixed at the bottom (same frame as the other steps). */
function Shell({ title = "What's your app?", sub, bottom, children }: { title?: string; sub?: string; bottom?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-4 pt-6">
        <h2 className="text-[clamp(26px,8vw,30px)] font-bold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]">{title}</h2>
        {sub && <p className="mt-2 text-[17px] text-muted">{sub}</p>}
        {children}
      </div>
      {bottom && <div className="shrink-0 space-y-1.5 border-t border-line bg-bg px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">{bottom}</div>}
    </>
  );
}

function AppIcon({ url }: { url?: string | null }) {
  return <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden bg-accent-tint text-accent"><SiteIcon url={url} /></span>;
}

/** "datapulsesocial.com" from a saved link. */
function host_(url?: string | null) {
  if (!url) return "";
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
