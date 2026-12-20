"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Laptop, Loader2, Mail } from "lucide-react";
import { canSaveToPhone, prepare, saveButtonLabel, saveToPhone } from "@/lib/save-to-phone";
import { downloadHref, fileDownload } from "@/lib/export-name";
import { PHONE_QUERY, usePhoneWidth } from "@/lib/use-phone";

/**
 * Phones (founder 2026-12-01): a phone makes the hook; the demo, editing and export happen on a computer. Under the
 * ready hook: Save to phone (the share sheet puts it in Photos), and the link to finish on a computer, emailed by
 * itself once (the email goes only from a phone-sized screen, never from a desktop where this is hidden).
 */

/** Videos whose link email went out on this visit, with the masked address (a failed try is not kept). */
const sentFor = new Map<string, string | null>();
/** Videos whose email is being sent right now, with its answer: a panel shown again meanwhile waits for the same one. */
const sending = new Map<string, Promise<Mail>>();

type Mail = { state: "idle" | "sending" | "sent" | "failed"; to: string | null };

function sendLink(runId: string): Promise<Mail> {
  const running = sending.get(runId);
  if (running) return running;
  const p = post(runId);
  sending.set(runId, p);
  return p;
}

async function post(runId: string): Promise<Mail> {
  try {
    const r = await fetch(`/api/runs/${runId}/handoff`, { method: "POST" });
    const j = (await r.json().catch(() => null)) as { sent?: boolean; to?: string | null } | null;
    if (r.ok && j?.sent) { sentFor.set(runId, j.to ?? null); return { state: "sent", to: j.to ?? null }; }
  } catch {
  } finally {
    sending.delete(runId);
  }
  return { state: "failed", to: null };
}

/** Videos whose email was tried on this visit: never sent again by itself (the button still can). */
const tried = new Set<string>();

/**
 * The finish-on-your-computer link and Save to phone for one video (used under the hook and by the phone's steps):
 * the link is emailed by itself once from a phone-sized screen; the video loads ahead so Save opens the share sheet.
 */
export function useHandoff(runId: string, src: string, title: string) {
  // The saved file: "?download=" asks the server for an attachment, so a fallback download saves the video instead of
  // opening it in a player (Codex 2026-12-01).
  const named = (title || "Mavya hook").trim();
  const save = fileDownload(src, named) ?? { href: downloadHref(src, named), file: `${named}.mp4` };
  const [mail, setMail] = useState<Mail>(() => (sentFor.has(runId) ? { state: "sent", to: sentFor.get(runId) ?? null } : sending.has(runId) ? { state: "sending", to: null } : { state: "idle", to: null }));
  const [saved, setSaved] = useState(false);
  // A plain download started (no share sheet): the button says so, instead of looking like nothing happened.
  const [downloaded, setDownloaded] = useState(false);
  // Read on the device only, so the server and the first paint agree ("Download hook" until known).
  const [share, setShare] = useState(false);
  // Mounted for the panel's whole life: a rename mid-send must not drop the answer (Codex 2026-12-01).
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!window.matchMedia(PHONE_QUERY).matches) return;
    queueMicrotask(() => setShare(canSaveToPhone()));
    // The video loads ahead, so the tap on Save to phone can open the share sheet at once (iPhone needs that). It
    // waits 3 s, or the first touch, so the hook's own playback goes first (founder 2026-12-05: the two competed).
    let started = false;
    const go = () => { if (started) return; started = true; clearTimeout(timer); window.removeEventListener("touchstart", go); prepare(save.href); };
    const timer = setTimeout(go, 3000);
    window.addEventListener("touchstart", go, { once: true, passive: true });
    return () => { clearTimeout(timer); window.removeEventListener("touchstart", go); };
  }, [save.href]);
  // Re-checked when the screen turns phone-sized (a window narrowed later still sends; Codex 2026-12-01).
  const phoneWidth = usePhoneWidth();
  useEffect(() => {
    // Still sending from an earlier visit to this video: this panel takes that answer, at any width (Codex 2026-12-01).
    const running = sending.get(runId);
    if (running) { void running.then((m) => { if (alive.current) setMail(m); }); return; }
    if (!phoneWidth) return;
    // One try per video per visit (Resend also sends at most one per video per day); a failed try shows the button.
    if (sentFor.has(runId) || tried.has(runId)) return;
    tried.add(runId);
    queueMicrotask(() => { if (alive.current) setMail({ state: "sending", to: null }); });
    void sendLink(runId).then((m) => { if (alive.current) setMail(m); });
  }, [runId, phoneWidth]);
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/studio/${runId}`;
  return {
    mail, share, saved, downloaded, link,
    label: saveButtonLabel({ saved, downloaded, share }),
    save: () => void saveToPhone(save.href, save.file).then((r) => { if (r === "shared") setSaved(true); else if (r === "downloaded") setDownloaded(true); }),
    resend: () => { setMail({ state: "sending", to: null }); void sendLink(runId).then((m) => { if (alive.current) setMail(m); }); },
  };
}

export function PhoneHookReady({ runId, src, title }: { runId: string; src: string; title: string }) {
  const { mail, saved, downloaded, label, link, save, resend } = useHandoff(runId, src, title);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={save}
        className="btn-primary w-full px-4 py-3 text-[15px]"
      >
        {saved || downloaded ? <Check className="h-[18px] w-[18px]" strokeWidth={2.6} /> : <Download className="h-[18px] w-[18px]" />}
        {label}
      </button>
      <div className="card flex items-start gap-3 p-3">
        <Laptop className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-bold">Next: add your demo on your computer</p>
          <p className="mt-0.5 text-[13px] text-muted" role="status">
            {mail.state === "sending" ? "Sending you the link..." : mail.state === "sent" ? `We sent the link to ${mail.to ?? "your email"}.` : "Editing, sound and export work on a computer. Your hook is saved."}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {(mail.state === "failed" || mail.state === "idle") && (
              <button type="button" onClick={resend} className="flex items-center gap-1.5 border border-line-strong px-3 py-1.5 text-[13px] font-semibold hover:bg-raised">
                <Mail className="h-3.5 w-3.5" />Email me the link
              </button>
            )}
            {mail.state === "sending" && <Loader2 className="h-4 w-4 animate-spin text-soft" />}
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true), () => undefined)}
              className="flex items-center gap-1.5 border border-line-strong px-3 py-1.5 text-[13px] font-semibold hover:bg-raised"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Link copied" : "Copy link"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Phones, in place of steps 5 and 6: one line saying where they happen, so nobody opens an editor that cannot work. */
export function PhoneLaterSteps() {
  return (
    <section className="flex items-center gap-3 py-4 md:hidden">
      <Laptop className="h-5 w-5 shrink-0 text-soft" />
      <p className="text-[14px] text-muted"><b className="font-bold text-text">Demo and sound</b> come next, on your computer.</p>
    </section>
  );
}
