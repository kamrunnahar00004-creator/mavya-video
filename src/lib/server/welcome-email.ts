import "server-only";

/**
 * Welcome email, sent when the free trial starts (founder 2026-12-28; was at signup since 2026-11-26, where it pulled
 * people out of /start before the trial). The trial's first hook is already being made (src/app/checkout/return), and
 * most trials start on a phone, but the demo, editing and export happen on a computer: this puts that video's link in
 * their inbox. Sent after the redirect (never slows the way in), once per account (Resend Idempotency-Key, and only on
 * the first return from a fresh trial checkout). Off without RESEND_API_KEY.
 */

/** The video their first hook is being made in, or the app when there is none. */
export const welcomeLink = (run: string | null) => run ? `https://mavya.app/studio/${encodeURIComponent(run)}` : "https://mavya.app/studio";

export type WelcomeUser = { id: string; email?: string | null; user_metadata?: Record<string, unknown> | null };

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;

/** First name from the sign-up (Google gives a name), letters only, or "" when unknown. */
export function firstName(meta: Record<string, unknown> | null | undefined): string {
  const raw = [meta?.first_name, meta?.given_name, meta?.full_name, meta?.name].find((v) => typeof v === "string" && v.trim());
  const word = typeof raw === "string" ? raw.trim().split(/\s+/)[0] : "";
  return /^[\p{L}'-]{1,30}$/u.test(word) ? word : "";
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The email itself (copy chosen with the founder 2026-12-28): subject, plain text and HTML. No em or en dashes.
    `making`: the first hook really is being made (its job started). Otherwise (the hook could not start, or the cron
    fallback sends it) a version that never claims a hook is being made. */
export function welcomeEmail(name: string, link: string, making = true): { subject: string; text: string; html: string } {
  const hi = `Hey ${name || "there"},`;
  const subject = making ? "your hook is being made 🎬" : "your trial is on 🎬";
  const intro = making ? ["Your trial is on, and your hook is being made right now.", "To finish your reel, open Mavya on your laptop:"] : ["Your trial is on.", "To make your first reel, open Mavya on your laptop:"];
  const steps = making ? ["Add your app demo (Mavya shows you what to film)", "Export", "Post it"] : ["Open your video", "Add your app demo (Mavya shows you what to film)", "Export and post it"];
  const cta = making ? "Open my hook" : "Open Mavya";
  const text = [
    hi,
    "",
    intro[0],
    "",
    intro[1],
    "",
    ...steps.map((s, i) => `${i + 1}. ${s}`),
    "",
    `${cta}: ${link}`,
    "",
    "Stuck anywhere? Just reply. I read every email.",
    "",
    "Farhan",
    "Founder, Mavya",
  ].join("\n");
  // Every margin set inline (Gmail drops <style> and resets <p>).
  const p = 'style="margin:0 0 16px"';
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#111;max-width:480px">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Open this on your laptop to finish your first reel.</div>
<p ${p}>${esc(hi)}</p>
<p ${p}>${esc(intro[0])}</p>
<p ${p}>${esc(intro[1])}</p>
<ol style="margin:0 0 8px;padding-left:22px">${steps.map((s) => `<li style="margin:0 0 6px">${esc(s)}</li>`).join("")}</ol>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 28px"><tr><td style="border-radius:8px;background:#111"><a href="${esc(link)}" style="display:inline-block;color:#fff;text-decoration:none;padding:12px 22px;font-weight:600;font-size:15px">${cta} &rarr;</a></td></tr></table>
<p ${p}>Stuck anywhere? Just reply. I read every email.</p>
<p style="margin:0">Farhan<br>Founder, Mavya</p>
</div>`;
  return { subject, text, html };
}

/**
 * Sends the welcome email once per account, with one retry on a timeout, 429 or 5xx (Codex 2026-11-26). Never throws:
 * a failure is logged by status only (no provider text, which can hold the address); signup is not affected.
 */
export async function sendWelcome(user: WelcomeUser, run: string | null, making: boolean, env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch, retryMs = 3000): Promise<boolean> {
  const key = env.RESEND_API_KEY;
  const to = user.email?.trim() ?? "";
  if (!key || !EMAIL.test(to) || to.length > 254) return false;
  const mail = welcomeEmail(firstName(user.user_metadata), welcomeLink(run), making);
  const body = JSON.stringify({
    from: env.WELCOME_FROM || "Mavya <hello@mavya.app>",
    to: [to],
    reply_to: "hello@mavya.app",
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, retryMs));
    let status = 0;
    try {
      const res = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        // Same key on the retry: Resend sends it at most once.
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": `trial-welcome/${user.id}` },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return true;
      status = res.status;
    } catch {
      status = 0;
    }
    console.error("welcome email failed", status || "network");
    if (status && status !== 429 && status < 500) return false;
  }
  return false;
}
