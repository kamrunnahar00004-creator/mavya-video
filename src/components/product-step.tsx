"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Globe, Link2, Loader2, Plus, Sparkles, X } from "lucide-react";
import type { Run } from "@/lib/types";


async function post(url: string, body?: unknown): Promise<{ run?: Run; error?: string; status?: number }> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const data = (await res.json().catch(() => null)) as (Run & { error?: string }) | null;
    if (!res.ok || !data) return { error: data?.error ?? "Something went wrong. Try again.", status: res.status };
    return { run: data };
  } catch {
    return { error: "Couldn't reach Mavya. Check your connection." };
  }
}

/** Read the site into a brief. A 409 means the run moved under the request (before migration 0017): try once more. */
export async function readProduct(runId: string, url: string): Promise<{ run?: Run; error?: string }> {
  const first = await post(`/api/runs/${runId}/product`, { url });
  return first.status === 409 ? post(`/api/runs/${runId}/product`, { url }) : first;
}

/** Three new hook lines for this product (Regenerate on the hook text), avoiding the ones already seen. */
export async function newHookLines(runId: string, avoid: string[]): Promise<{ run?: Run; error?: string }> {
  const first = await post(`/api/runs/${runId}/hook-text`, { avoid });
  return first.status === 409 ? post(`/api/runs/${runId}/hook-text`, { avoid }) : first;
}

/** Write the script and demo shot plan for this product and hook. Same single retry on 409. */
export async function writeScript(runId: string): Promise<{ run?: Run; error?: string }> {
  const first = await post(`/api/runs/${runId}/script`);
  return first.status === 409 ? post(`/api/runs/${runId}/script`) : first;
}

const FILE_TYPES = /^(image\/(png|jpeg|webp)|video\/(mp4|quicktime|webm))$/;
const VIDEO_MAX = 12 * 1024 * 1024;

/** The phone's Continue (outside this component) submits this form. */
export const PRODUCT_FORM = "product-step-form";

/**
 * Step 1 "Your product": the website goes in (paste or Analyze, both explicit; it runs Gemini) and is read in the
 * background. Under it, an optional box for the seller's own words, photos and videos; the step stays open until they
 * open step 2. Send (an explicit click) saves the box and, when a clip is picked, rewrites the script.
 */
export function ProductStep({ product, reading, host, error, failedUrl, onAnalyze, notes = "", files = [], writing = false, onAddFiles, onRemoveFile, onSend, onSave, big = false, onContinue, onFilled }: {
  product: Run["product"] | null;
  reading: boolean;
  /** The site being read (shown while there is no brief yet). */
  host?: string;
  error: string | null;
  failedUrl?: string;
  onAnalyze: (url: string) => void;
  /** The seller's own words about the product (saved). */
  notes?: string;
  /** Photos and short videos of the product (media ids), up to 5. */
  files?: string[];
  /** The script is being rewritten after Send. */
  writing?: boolean;
  onAddFiles: (files: File[]) => Promise<void>;
  onRemoveFile: (mediaId: string) => void;
  onSend: (notes: string) => void;
  /** Keep the typed notes (no AI). */
  onSave: (notes: string) => void;
  /** Phone look (founder 2026-12-21): big, clean fields like the first screen of /start. */
  big?: boolean;
  /** Phone Continue (founder 2026-12-21: one tap like /start): a typed link is read, typed words are kept, then on. */
  onContinue?: () => void;
  /** Phone: something is typed (link or words), so Continue can be tapped. */
  onFilled?: (filled: boolean) => void;
}) {
  const [url, setUrl] = useState(failedUrl ?? product?.url ?? "");
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(notes);
  const [dirty, setDirty] = useState(false);
  const [adding, setAdding] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const filled = Boolean(url.trim() || text.trim());
  useEffect(() => { onFilled?.(filled); }, [filled, onFilled]);
  const picker = useRef<HTMLInputElement>(null);

  const analyze = (value = url) => {
    if (!value.trim() || reading) return;
    setEditing(false);
    onAnalyze(value.trim());
  };

  const addFiles = async (list: FileList | null) => {
    const all = [...(list ?? [])];
    const ok = all.filter((f) => FILE_TYPES.test(f.type) && (!f.type.startsWith("video/") || f.size <= VIDEO_MAX)).slice(0, 5 - files.length);
    if (!ok.length) return setFileError(all.some((f) => f.type.startsWith("video/")) ? "Videos up to 12 MB." : "Use photos (PNG, JPG) or videos (MP4, MOV).");
    setFileError(null);
    setAdding(true);
    try {
      await onAddFiles(ok);
      setDirty(true);
    } catch {
      setFileError("Couldn't upload. Try again.");
    } finally {
      setAdding(false);
    }
  };

  // Send: something new, nothing running, and without a website some words to go on (a screenshot alone cannot write
  // a script; Codex 2026-12-07). Ctrl/Cmd+Enter follows the same rule.
  const canSend = dirty && !writing && !reading && Boolean(product?.brief || text.trim());
  // The seller's own words, screenshots and screen recordings (optional). Shown from the start too, so someone who
  // would rather not paste a link can describe the app instead (founder 2026-12-07).
  const notesBox = (
    <div className={big ? "rounded-xl border-2 border-line-strong bg-panel focus-within:border-accent" : "rounded-2xl border border-line-strong bg-panel focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20"}>
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3 pt-3">
          {files.map((id) => (
            <span key={id} className="group relative h-14 w-14 overflow-hidden rounded-lg border border-line bg-raised">
              {/\.(mp4|mov|webm)$/i.test(id) ? (
                <video src={`/api/media/${id}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/media/${id}`} alt="" className="h-full w-full object-cover object-top" />
              )}
              <button type="button" onClick={() => { onRemoveFile(id); setDirty(true); }} aria-label="Remove file" className="absolute inset-0 flex items-center justify-center bg-black/55 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </span>
          ))}
        </div>
      )}
      <textarea
        ref={box}
        value={text}
        rows={big ? 4 : 7}
        maxLength={2000}
        onChange={(e) => { setText(e.target.value); setDirty(true); }}
        // Leaving the box keeps what was typed (no AI); Send is what rewrites the script.
        onBlur={() => onSave(text)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canSend) { e.preventDefault(); onSend(text); setDirty(false); }
        }}
        aria-label="About your product (optional)"
        placeholder={big ? "e.g. who it's for, what problem it fixes, and which feature to show off" : "(Optional)\nWho's it for?\n\nWhat problem does it fix for them?\n\nWhich feature should the video show off?"}
        // Inline: the global :focus-visible outline and textarea background would otherwise cut across the box's border.
        style={{ outline: "none", background: "transparent" }}
        className={big ? "block w-full resize-none rounded-t-xl px-4 pt-3.5 text-[17px] leading-relaxed placeholder:text-[16px] placeholder:italic placeholder:text-soft" : "block w-full resize-none rounded-t-2xl px-4 pt-3 text-[14.5px] leading-relaxed placeholder:text-soft"}
      />
      <div className="flex items-center justify-between px-2.5 pb-2.5">
        <span className="group/add relative">
          <button type="button" onClick={() => picker.current?.click()} disabled={adding || files.length >= 5} aria-label="Add a screenshot or a screen recording" className={`flex h-9 items-center justify-center text-muted hover:border-accent hover:text-accent disabled:opacity-50 ${big ? "rounded-lg px-2 text-soft" : "w-9 rounded-none border border-line"}`}>
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {big && <span className="ml-1.5 text-[14px] font-semibold">Add a screenshot</span>}
          </button>
          {/* Computer only: phones have no hover, and the button already says it (founder 2026-12-21 size check). */}
          {!big && <span role="tooltip" className="pointer-events-none absolute left-full top-1/2 z-20 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[12px] font-semibold text-white opacity-0 transition-opacity group-hover/add:opacity-100 group-focus-within/add:opacity-100">
            A screenshot or a screen recording of your product
          </span>}
        </span>
        <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm" multiple className="hidden" onChange={(e) => void addFiles(e.target.files).then(() => (e.target.value = ""))} />
        {!big && <button type="button" onClick={() => { onSend(text); setDirty(false); }} disabled={!canSend} aria-label="Send" title="Send" className={`flex h-9 w-9 items-center justify-center bg-accent text-white hover:opacity-90 ${big ? "rounded-lg disabled:hidden" : "rounded-none disabled:opacity-35"}`}>
          {writing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
        </button>}
      </div>
    </div>
  );

  /** Phone Continue: read the typed link (unless it is the one already read or being read), keep the words, go on. */
  const continueOn = () => {
    // The app card on screen: its link is the one read (the typed box may hold an older one; Codex 2026-12-21).
    const card = Boolean((product?.brief || reading) && !editing && !error);
    const link = card ? "" : url.trim();
    // Compared the way the server saves it (https, no query): "example.com" is the same site as "https://example.com/".
    const newLink = Boolean(link && !reading && !(product?.brief && sameSite(product.url, link) && !error));
    if (newLink) analyze(link);
    // Changed words count as sent (founder 2026-12-21: one button on phones): saved, and with a hook already picked the
    // script is written again with them, like the computer's Send arrow.
    if (text !== notes || dirty) {
      // A new link being read writes the script itself when it lands, with these words: saved only, so it is one script,
      // not two (Codex 2026-12-21).
      // Also when the words were all removed: with a read site the script is written again without them (Codex).
      if ((text.trim() || files.length || product?.brief) && !newLink) onSend(text);
      else onSave(text);
      setDirty(false);
    }
    onContinue?.();
  };

  const brief = product?.brief;
  if ((brief || reading) && !editing && !error && big) {
    // Phone (founder 2026-12-21): the read app as a picked card, like "Your hook", and the same labelled box as before.
    // The same form as the link box, so Continue also sends changed words here (Codex 2026-12-21).
    return (
      <form id={PRODUCT_FORM} onSubmit={(e) => { e.preventDefault(); continueOn(); }} className="space-y-6">
        <div className="flex items-center gap-3 rounded-xl border-2 border-accent bg-panel p-2.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-accent-tint text-accent">
            {reading ? <Loader2 className="h-5 w-5 animate-spin" /> : <SiteIcon url={product?.url} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-bold text-accent">{reading ? "Reading your app" : "Your app"}</p>
            <p className="truncate text-[15px] font-semibold">{reading ? host : brief?.name}</p>
            {!reading && <p className="truncate text-[13.5px] text-muted">{brief?.oneLiner}</p>}
          </div>
          {!reading && <button type="button" onClick={() => { setUrl(product?.url ?? ""); setEditing(true); }} className="px-2 py-1.5 text-[14px] font-bold text-accent">Change</button>}
        </div>
        <div>
          <p className="mb-2 flex items-baseline justify-between text-[16px] font-semibold">Describe your app<span className="text-[13.5px] font-normal text-soft">Optional</span></p>
          {notesBox}
          {fileError && <p role="alert" className="mt-2 text-[13.5px] font-semibold text-red-600">{fileError}</p>}
        </div>
      </form>
    );
  }
  if ((brief || reading) && !editing && !error) {
    return (
      // The rest of the brief (audience, wow moment, features) is kept for the script and demo plan, not shown.
      <div className="space-y-3">
        <div className="flex items-center gap-4 rounded-2xl border border-line bg-panel p-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-tint text-accent">
            {reading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Globe className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold">{reading ? host : brief?.name}</p>
            {!reading && <p className="truncate text-[13.5px] text-muted">{brief?.oneLiner}</p>}
          </div>
          {!reading && (
            <button type="button" onClick={() => { setUrl(product?.url ?? ""); setEditing(true); }} className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-accent hover:bg-accent-tint">
              Change
            </button>
          )}
        </div>

        {notesBox}

        {fileError && <p role="alert" className="text-[13px] font-semibold text-red-600">{fileError}</p>}
      </div>
    );
  }

  const linkForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        analyze();
      }}
      className="rounded-2xl border border-line bg-panel p-4"
    >
      <label htmlFor="product-url" className="text-[14px] font-semibold">
        Your app or website
      </label>
      <div className="mt-2 flex flex-wrap gap-2.5">
        <input
          id="product-url"
          type="text"
          inputMode="url"
          autoComplete="url"
          value={url}
          disabled={reading}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="yourapp.com"
          className="min-w-0 flex-1 rounded-lg border border-line-strong bg-panel px-3 py-2.5 text-[14.5px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
        />
        {/* Grey until a link is typed (founder 2026-12-08: the pale blue looked broken); blue with a spinner while reading. */}
        <button type="submit" disabled={!url.trim() || reading} data-empty={!url.trim() && !reading ? "" : undefined} className={`px-4 py-2.5 text-[14px] ${!url.trim() && !reading ? "inline-flex cursor-not-allowed items-center justify-center gap-[0.45rem] border-2 border-line-strong bg-raised font-bold text-soft" : "btn-primary disabled:opacity-50"}`}>
          {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          Analyze
        </button>
        {editing && (
          <button type="button" onClick={() => setEditing(false)} className="rounded-lg px-3 text-[14px] font-semibold text-muted hover:text-text">
            Cancel
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-[13px] font-semibold text-red-600">{error}</p>}
    </form>
  );
  if (big) {
    return (
      <div className="space-y-6">
        <form id={PRODUCT_FORM} onSubmit={(e) => { e.preventDefault(); continueOn(); }}>
          {/* Labelled like "Describe your app", with an italic example inside (founder 2026-12-21). */}
          {/* Changing a read app: Cancel keeps it (in Optional's place; Codex 2026-12-21). */}
          <div className="mb-2 flex items-baseline justify-between">
            <label htmlFor="product-url" className="text-[16px] font-semibold">Your website</label>
            {editing
              ? <button type="button" onClick={() => { setUrl(product?.url ?? ""); setEditing(false); }} className="text-[14px] font-semibold text-accent">Cancel</button>
              : <span className="text-[13.5px] text-soft">Optional</span>}
          </div>
          <div className="flex h-14 items-center gap-3 rounded-xl border-2 border-line-strong bg-panel pr-2 pl-4 focus-within:border-accent">
            <Link2 className="h-5 w-5 shrink-0 text-muted" />
            <input
              id="product-url"
              type="text"
              inputMode="url"
              autoComplete="url"
              value={url}
              disabled={reading}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="e.g. yourapp.com"
              style={{ outline: "none", boxShadow: "none", border: 0 }}
              className="min-w-0 flex-1 bg-transparent text-[17px] placeholder:text-[16px] placeholder:italic placeholder:text-soft disabled:opacity-60"
            />
            {url.trim() && (
              // Reads the link and stays here to show it (not a submit: that would also move on).
              <button type="button" onClick={() => analyze()} disabled={reading} className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[15px] font-semibold text-white disabled:opacity-60">
                {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Analyze
              </button>
            )}
          </div>
          {error && <p role="alert" className="mt-2 text-[13.5px] font-semibold text-red-600">{error}</p>}
        </form>
        {!editing && (
          <div>
            <p className="mb-2 flex items-baseline justify-between text-[16px] font-semibold">Describe your app<span className="text-[13.5px] font-normal text-soft">Optional</span></p>
            {notesBox}
            {fileError && <p role="alert" className="mt-2 text-[13.5px] font-semibold text-red-600">{fileError}</p>}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {linkForm}
      {/* Not while changing an existing link: the box is already under the website card. */}
      {!editing && (
        <>
          <p className="text-[13px] font-semibold text-muted">Describe your app</p>
          {notesBox}
          {fileError && <p role="alert" className="text-[13px] font-semibold text-red-600">{fileError}</p>}
        </>
      )}
    </div>
  );
}

/** The app's own logo, loaded straight from its website (founder 2026-12-21). A page's own icon link can't be read from
 *  another site, so the usual places are tried, sharpest first (mavya.app itself only has /icon.svg); none there (or
 *  blocked), the globe. Nothing goes through Mavya or anyone else. */
export const ICON_PATHS = ["/apple-touch-icon.png", "/icon.svg", "/apple-icon.png", "/icon.png", "/favicon.svg", "/favicon.png", "/favicon.ico"];
// Per site, the place that worked or how far it got, so a reopened screen tries no place twice.
const iconTried = new Map<string, number>();
export function SiteIcon({ url }: { url?: string | null }) {
  const [tried, setTried] = useState<{ origin: string; n: number }>({ origin: "", n: 0 });
  let origin = "";
  try {
    if (url) origin = new URL(url).origin;
  } catch {}
  const n = tried.origin === origin ? tried.n : iconTried.get(origin) ?? 0;
  if (!origin || !/^https?:/.test(origin) || n >= ICON_PATHS.length) return <Globe className="h-5 w-5" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={origin + ICON_PATHS[n]} alt="" referrerPolicy="no-referrer" className="h-full w-full rounded-lg bg-white object-contain"
      onLoad={() => iconTried.set(origin, n)} onError={() => { iconTried.set(origin, n + 1); setTried({ origin, n: n + 1 }); }} />
  );
}

/** Two links to the same page, read the way the server saves a website (src/lib/server/product-read.ts). */
export function sameSite(a: string, b: string) {
  const norm = (v: string) => {
    try {
      const u = new URL(/^https?:\/\//i.test(v.trim()) ? v.trim() : `https://${v.trim()}`);
      u.username = ""; u.password = ""; u.search = ""; u.hash = "";
      return u.toString();
    } catch {
      return v.trim();
    }
  };
  return norm(a) === norm(b);
}
