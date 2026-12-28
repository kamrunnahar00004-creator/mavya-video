/**
 * Trial reminder (founder 2026-12-28, copy approved with the founder): one email the day before a free trial turns
 * into the paid plan. Proven pattern (Duolingo, Headspace, Cal AI and others promise it on the paywall), so the card
 * screen can say "We email you before your plan starts". Positive tone on purpose: no cancel push in the body, just a
 * small "Manage plan" link. Sent by src/lib/server/trial-reminder.ts. No em or en dashes (founder rule).
 * The hook count describes the plan they are on (founder approved this body 2026-12-28).
 * Since 2026-12-28 (founder): one line follows what they did. Exported a video: post it and make the next one.
 * Not yet: finish it on a laptop (no time promise: no real user has exported yet, so there is no honest number).
 */
import { PLANS, type BillingCycle, type PlanId } from "@/lib/plans";
import { SITE, esc, p, SIGN, wrap } from "@/lib/recovery-email";

export const REMINDER_LINK = `${SITE}/studio`;
export const MANAGE_LINK = `${SITE}/settings/billing`;

const dayIn = (ms: number, timeZone: string) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone });

/** "Jan 3" in the buyer's time zone (the same words the card screen showed), or null when the zone is unknown or bad. */
export function payDayLabel(trialEnd: number, timeZone?: string | null): string | null {
  if (!timeZone) return null;
  try {
    return dayIn(trialEnd, timeZone);
  } catch {
    return null;
  }
}

const ymd = (ms: number, timeZone: string) => new Date(ms).toLocaleDateString("en-CA", { timeZone });

/** "tomorrow", or "today" when the email goes out on the plan's first day (a late cron run or a retry); null when
    the plan day is still 2 dates away in their zone (a daylight saving shift), so the sender waits. Without a time
    zone it says "soon" (never a wrong day). */
export function whenWord(trialEnd: number, now: number, timeZone?: string | null): "today" | "tomorrow" | "soon" | null {
  if (payDayLabel(trialEnd, timeZone) && timeZone) {
    const end = ymd(trialEnd, timeZone);
    const today = ymd(now, timeZone);
    if (end <= today) return "today";
    const [y, m, d] = today.split("-").map(Number);
    return end === new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10) ? "tomorrow" : null;
  }
  return "soon";
}

/** The reminder for a trial ending at `trialEnd` (ms), on `plan` and `cycle` (their subscription's own price). */
export function trialReminderEmail(trialEnd: number, now: number, timeZone?: string | null, plan: PlanId = "starter", cycle: BillingCycle = "monthly", exported: boolean | null = null): { subject: string; html: string; text: string } {
  const pl = PLANS.find((x) => x.id === plan) ?? PLANS[0];
  const when = whenWord(trialEnd, now, timeZone) ?? "tomorrow";
  const day = payDayLabel(trialEnd, timeZone);
  const price = cycle === "annual" ? `$${pl.yearly} a year` : `$${pl.price} a month`;
  const lines = [
    "Hi,",
    `Your Mavya ${pl.name} plan starts ${when}${day ? `, ${day},` : ""} at ${price}.`,
    `That means up to ${pl.hooks} hooks a month, plus scripts, AI characters (or yours) and exports.`,
    exported === true ? "Your first reel is done. Post it today, then make the next one:"
      : exported === false ? "Haven't finished your reel yet? Open Mavya on your laptop, add your demo, and export:"
      : "Your next hook is one tap away:",
  ];
  const cta = exported === false ? "Finish my reel" : "Make my next hook";
  const after = "Any questions? Just reply. I read every email.";
  const button = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px"><tr><td style="border-radius:8px;background:#111"><a href="${esc(REMINDER_LINK)}" style="display:inline-block;color:#fff;text-decoration:none;padding:12px 22px;font-weight:600;font-size:15px">${cta} &rarr;</a></td></tr></table>`;
  const manage = `<p style="margin:0;font-size:12px;color:#888"><a href="${esc(MANAGE_LINK)}" style="color:#888">Manage plan</a></p>`;
  const html = wrap(lines.map((l) => p(esc(l))).join("") + button + p(esc(after)) + SIGN + manage);
  const text = [...lines, `${cta}: ${REMINDER_LINK}`, after, "Farhan\nFounder, Mavya", `Manage plan: ${MANAGE_LINK}`].join("\n\n");
  return { subject: `Your Mavya plan starts ${when} 🎉`, html, text };
}
