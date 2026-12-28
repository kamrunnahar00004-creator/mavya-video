import "server-only";
import { firstName } from "@/lib/server/welcome-email";

/**
 * "Finish this video on your computer" (founder 2026-12-01): a phone makes the hook; adding the demo, editing and
 * exporting happen on a computer. When the hook is ready on a phone, this email puts that video's link in their inbox,
 * so nothing needs typing. One per video per 24 hours (Resend's Idempotency-Key), so opening the page again never
 * sends another. Never throws; off without RESEND_API_KEY.
 */

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The email itself: subject, plain text and HTML. No em or en dashes (founder rule). */
export function handoffEmail(name: string, title: string, link: string): { subject: string; text: string; html: string } {
  const hi = `Hey ${name || "there"},`;
  const video = title.trim() && title !== "Untitled video" && title !== "Untitled run" ? `"${title.trim().slice(0, 80)}"` : "your video";
  const subject = "Your hook is ready. Finish it on your computer";
  const text = [
    hi,
    "",
    `Your hook for ${video} is ready.`,
    "",
    "Open this link on your laptop or desktop to add your app demo, edit and export:",
    link,
    "",
    "Everything you made is saved.",
    "",
    "The Mavya team",
  ].join("\n");
  const p = 'style="margin:0 0 16px"';
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#111;max-width:480px">
<p ${p}>${esc(hi)}</p>
<p ${p}>Your hook for ${esc(video)} is ready.</p>
<p style="margin:0">Open this link on your laptop or desktop to add your app demo, edit and export.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0"><tr><td style="border-radius:8px;background:#111"><a href="${esc(link)}" style="display:inline-block;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px">Finish my video</a></td></tr></table>
<p ${p}>Everything you made is saved.</p>
<p style="margin:0">The Mavya team</p>
</div>`;
  return { subject, text, html };
}

export type HandoffUser = { id: string; email?: string | null; user_metadata?: Record<string, unknown> | null };

/** Sends it (one retry on a timeout, 429 or 5xx). True when Resend took it. Logs a status only, never the address. */
export async function sendHandoff(user: HandoffUser, run: { id: string; title: string }, env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch, retryMs = 3000): Promise<boolean> {
  const key = env.RESEND_API_KEY;
  const to = user.email?.trim() ?? "";
  if (!key || !EMAIL.test(to) || to.length > 254) return false;
  const mail = handoffEmail(firstName(user.user_metadata), run.title, `https://mavya.app/studio/${encodeURIComponent(run.id)}`);
  const body = JSON.stringify({ from: env.WELCOME_FROM || "Mavya <hello@mavya.app>", to: [to], reply_to: "hello@mavya.app", subject: mail.subject, text: mail.text, html: mail.html });
  // One per video per 24 hours: Resend sends the same key at most once inside 24 h. No date in the key (Codex
  // 2026-12-28: a date key sent a second email to someone reopening the video just after midnight UTC).
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, retryMs));
    let status = 0;
    try {
      const res = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": `handoff/${user.id}/${run.id}` },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return true;
      // 409 "invalid_idempotent_request": this video's email already went out today (renamed since, so the text
      // differs). Counts as sent. Any other 409 (another send still running, or unknown) is tried again, never claimed.
      if (res.status === 409) {
        const name = ((await res.json().catch(() => null)) as { name?: string } | null)?.name;
        if (name === "invalid_idempotent_request") return true;
      }
      status = res.status === 409 ? 429 : res.status;
    } catch {
      status = 0;
    }
    console.error("handoff email failed", status || "network");
    if (status && status !== 429 && status < 500) return false;
  }
  return false;
}

/** "f•••@gmail.com": enough for them to recognise the address on screen, without showing it in full. */
export function maskEmail(email: string | null | undefined): string | null {
  const e = email?.trim() ?? "";
  const at = e.lastIndexOf("@");
  if (at < 1) return null;
  return `${e[0]}•••${e.slice(at)}`;
}
