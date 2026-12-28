import { timingSafeEqual } from "node:crypto";
import { runRecovery } from "@/lib/server/checkout-recovery";
import { runTrialReminders, runTrialWelcomes } from "@/lib/server/trial-reminder";

// Checkout recovery emails' cron (founder 2026-11-27), every 15 minutes: see src/lib/server/checkout-recovery.ts.
// Also the trial reminder and the trial welcome fallback (founder 2026-12-28): src/lib/server/trial-reminder.ts.
// One failing never blocks the others.
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || secret.length < 32 || got.length !== want.length || !timingSafeEqual(got, want)) return new Response(null, { status: 401 });
  const [recovery, reminders, welcomes] = await Promise.allSettled([runRecovery(), runTrialReminders(), runTrialWelcomes()]);
  if (recovery.status === "rejected") console.error("checkout recovery", recovery.reason);
  if (reminders.status === "rejected") console.error("trial reminders", reminders.reason);
  if (welcomes.status === "rejected") console.error("trial welcomes", welcomes.reason);
  if (recovery.status === "rejected" || reminders.status === "rejected" || welcomes.status === "rejected") return new Response(null, { status: 503 });
  return Response.json({ ok: true, sent: recovery.value, reminders: reminders.value, welcomes: welcomes.value });
}
