/**
 * Follow-up emails to people who signed up and did not start the trial (founder 2026-11-27; every signup since
 * 2026-12-02). Rewritten 2026-12-28 with the founder (marketing brain + emails/copywriting skills): two short series,
 * each email one job, sent by src/lib/server/checkout-recovery.ts at most once per person and step.
 * - "checkout": opened the Stripe card page and left. 1: the card worry, 2: the price worry, 3: one-word question.
 * - "signup": saw the card screen but never opened Stripe. 1: what they get, 2: the proof story, 3: what they hoped for.
 * Facts only: 443K is the reel the HackStation hook was remade from (DaBzNCqtACr), 113 views was the plain demo, 20.2k
 * views and 582 users the remade reel (a different demo: never "same demo"). Creator prices are quotes from app
 * founders (docs/marketing-brain/customers.md). No hook counts, no claim a hook exists before it is made, no em or en
 * dashes (founder rules).
 */

export const SITE = "https://mavya.app";
/** Hours after the start (checkout expired, or signup + 1 h) that each email is due; each stays due for a day. */
export const STEP_HOURS = [0, 24, 72] as const;
export const DUE_WINDOW_H = 24;
export type Series = "checkout" | "signup";

/** The step (0 to 2) due at `now` for a start time `start` (ms), or null. */
export function dueStep(start: number, now: number): number | null {
  const h = (now - start) / 3600_000;
  for (let i = STEP_HOURS.length - 1; i >= 0; i--) if (h >= STEP_HOURS[i] && h < STEP_HOURS[i] + DUE_WINDOW_H) return i;
  return null;
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const p = (t: string, m = "0 0 18px") => `<p style="margin:${m}">${t}</p>`;
export const button = (link: string, label: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td style="border-radius:8px;background:#111"><a href="${esc(link)}" style="display:inline-block;color:#fff;text-decoration:none;padding:12px 22px;font-weight:600;font-size:15px">${esc(label)} &rarr;</a></td></tr></table>`;
export const SIGN = `<p style="margin:0 0 28px">Farhan<br>Founder, Mavya</p>`;
const footer = (stop: string) => `<p style="margin:0;font-size:12px;color:#888">Don't want these emails? <a href="${esc(stop)}" style="color:#888">Unsubscribe</a></p>`;
export const wrap = (body: string, preview = "") => `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#111;max-width:520px">${preview ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preview)}</div>` : ""}${body}</div>`;

/** A block: a paragraph, a bullet list, the before/after GIF, or the button. `**x**` in a line is bold. */
type Block = string | { list: string[] } | { gif: true } | { cta: true };
type Mail = { subject: string; preview: string; blocks: Block[]; sign: "full" | "short"; cta?: string };

const CTA = "Make my hook";
const bold = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1");

const MAILS: Record<Series, Mail[]> = {
  checkout: [
    {
      subject: "i saved your picks",
      preview: "You pay $0 today. Here is exactly what happens next.",
      blocks: [
        "Hey,",
        "You picked a viral hook and a face on Mavya, then stopped at the card page.",
        "Fair. A card for something new feels risky. So here is exactly what happens:",
        { list: ["Today you pay $0.", "We make your hook right away.", "The day before your plan starts, we email you.", "Don't love it? Cancel in Settings before then and pay nothing."] },
        "Why bother? My app's plain demo got 113 views. Then I made a reel that starts with a viral hook. It got 20.2k views and 582 users.",
        "Your picks are saved:",
        { cta: true },
        "Something else stopped you? Reply with one word: price, card, or not sure. I read every reply.",
      ],
      sign: "full",
    },
    {
      subject: "$500 a video vs $29 a month",
      preview: "What app founders told me they pay for one UGC reel.",
      blocks: [
        "Hey,",
        "When I asked app founders how they get promo reels, I kept hearing the same thing.",
        "\"Every UGC creator I contacted either ghosted me or quoted $500+ per video.\"",
        "Others pay $60 to $120 a video. Or they film themselves and hate every second.",
        "Mavya is $29 a month. You pick a hook that already went viral, an AI face says it, and Mavya writes your demo script shot by shot. Your face never goes on camera.",
        "And you try it for 7 days for $0. We email you the day before your plan starts.",
        { cta: true },
      ],
      sign: "full",
    },
    {
      subject: "one word?",
      preview: "I'm trying to fix the card page. You can help in 2 seconds.",
      blocks: [
        "Hey, Farhan here. I built Mavya.",
        "You got to the card page and stopped. I'm trying to make that page better, and I'd love to know why.",
        "Just reply with one word:",
        "**price**, **card**, **not sure**, or **later**",
        "That's it. I read every reply.",
      ],
      sign: "short",
    },
  ],
  signup: [
    {
      subject: "your hook is one tap away",
      preview: "Your viral hook and face are saved. Here is what you get.",
      blocks: [
        "Hey,",
        "You picked a viral hook and a face. They're saved.",
        "Tap Start my free trial, add your card, and we make your hook right away. Then:",
        { list: ["The AI face says the viral hook.", "Mavya writes your app demo script, shot by shot.", "You add your demo and export. Ready to post."] },
        "You pay $0 today, and we email you before your plan starts.",
        { cta: true },
      ],
      sign: "full",
    },
    {
      subject: "how i got 582 users from 1 reel",
      preview: "My demo had 113 views. Then I changed the first 3 seconds.",
      blocks: [
        "Hey,",
        "My app had 0 users for 6 months.",
        "My demo video got 113 views. People scrolled past in a second.",
        "So I found a reel with 443K views and took its hook, the first 3 seconds that make people stop. I had an AI face say it, then showed my app.",
        "That reel got 20.2k views and 582 users.",
        { gif: true },
        "I built Mavya to do that for you. You pick the viral hook, the AI face says it, and Mavya writes your demo script.",
        { cta: true },
        "$0 today. 7 days free.",
      ],
      sign: "full",
    },
    {
      subject: "what were you hoping for?",
      preview: "One line is perfect.",
      blocks: [
        "Hey, Farhan here. I built Mavya.",
        "You signed up but didn't start. Totally fine, I'm just trying to learn.",
        "What were you hoping Mavya would do for you?",
        "One line is perfect. I read every reply.",
      ],
      sign: "short",
    },
  ],
};

/** Email 1 of the signup series for someone who never picked a hook and a face. */
const SIGNUP_FIRST_UNPICKED: Mail = {
  subject: "pick a hook in 1 minute",
  preview: "Pick a viral hook and a face. We make the rest.",
  blocks: [
    "Hey,",
    "Pick a viral hook and a face. It takes about a minute.",
    "Then tap Start my free trial, add your card, and we make your hook right away. Then:",
    { list: ["The AI face says the viral hook.", "Mavya writes your app demo script, shot by shot.", "You add your demo and export. Ready to post."] },
    "You pay $0 today, and we email you before your plan starts.",
    { cta: true },
  ],
  sign: "full",
  cta: "Pick my hook",
};

/** Email `step` (0 to 2) of `series`: subject, HTML and plain text. `link` opens /start; `stop` unsubscribes.
    `picked`: they picked a hook and a face on /start (changes the signup series' first email only). */
export function recoveryEmail(series: Series, step: number, link: string, stop: string, picked = true): { subject: string; html: string; text: string } {
  const m = series === "signup" && step === 0 && !picked ? SIGNUP_FIRST_UNPICKED : MAILS[series][step];
  const label = m.cta ?? CTA;
  const gif = `<a href="${esc(link)}"><img src="${SITE}/email/before-after.gif" width="420" alt="A viral hook and the same hook made with Mavya" style="display:block;width:100%;max-width:420px;height:auto;border-radius:8px;margin:0 0 18px"></a>`;
  const html = m.blocks.map((b) => typeof b === "string" ? p(bold(b))
    : "list" in b ? `<ul style="margin:0 0 18px;padding-left:20px">${b.list.map((l) => `<li style="margin:0 0 6px">${bold(l)}</li>`).join("")}</ul>`
    : "gif" in b ? gif : button(link, label)).join("");
  const sign = m.sign === "full" ? SIGN : `<p style="margin:0 0 28px">Farhan</p>`;
  const text = [
    ...m.blocks.flatMap((b) => typeof b === "string" ? [plain(b)] : "list" in b ? [b.list.map((l) => `- ${plain(l)}`).join("\n")] : "gif" in b ? [] : [`${label}: ${link}`]),
    m.sign === "full" ? "Farhan\nFounder, Mavya" : "Farhan",
    `Unsubscribe: ${stop}`,
  ].join("\n\n");
  return { subject: m.subject, html: wrap(html + sign + footer(stop), m.preview), text };
}
