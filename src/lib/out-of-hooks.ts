import { planById, type BillingCycle, type Plan, type PlanId } from "@/lib/plans";

/**
 * The out-of-hooks popup and the "running low" bar (founder 2026-12-01). Pure: the words and the offer for one account,
 * from its plan and this period's usage. Sells the result (posting every day), shows the wait in days, and every popup
 * has a "wait" way out. No fake urgency.
 */
/** ending: the plan stops at or before this window's reset (cancelled), so no hooks come back and nothing to wait for. */
export type HookAccount = { plan: PlanId; cycle: BillingCycle; trial: boolean; used: number; limit: number; resetsAt: string | null; ending?: boolean };
export type OfferMode = "out" | "low";
export type Offer = {
  /** start: end the trial now on the same plan. change: upgrade to `to`. contact: the biggest plan, talk to us. */
  action: "start" | "change" | "contact";
  title: string;
  body: string;
  to: Plan | null;
  price: string | null;
  perks: string[];
  terms: string | null;
  button: string;
  wait: string;
};

const NEXT: Partial<Record<PlanId, PlanId>> = { starter: "pro", pro: "studio" };
/** The plan one step up, or null for the biggest. */
export const nextPlan = (id: PlanId): Plan | null => (NEXT[id] ? planById(NEXT[id]!) : null);

/** Whole days until `at` (at least 1), for "Wait 25 days". */
export function daysUntil(at: string | null, now = Date.now()): number {
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) ? Math.max(1, Math.ceil((t - now) / 86_400_000)) : 30;
}
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
const hooks = (n: number) => `${n} ${n === 1 ? "hook" : "hooks"}`;

/** "enough to post twice a day" from a monthly hook count; nothing under once a day. */
export function postsPerDay(monthly: number): string | null {
  const n = Math.floor(monthly / 30); // never round up: 20 a month is not once a day
  return n < 1 ? null : `enough to post ${n === 1 ? "once" : n === 2 ? "twice" : `${n} times`} a day`;
}

const priceText = (p: Plan, cycle: BillingCycle) => (cycle === "annual" ? `$${p.yearly}/yr` : `$${p.price}/mo`);

export function hookOffer(a: HookAccount, mode: OfferMode, now = Date.now()): Offer {
  const wait = daysUntil(a.resetsAt, now);
  const left = Math.max(0, a.limit - a.used);
  const from = planById(a.plan);
  const perks = (p: Plan) => [`${p.hooks} AI hooks a month${postsPerDay(p.hooks) ? `, ${postsPerDay(p.hooks)}` : ""}`, ...p.features.slice(1, 3)];
  // A cancelled plan's hooks never come back: no "wait", no "come back in" (Codex 2026-12-01).
  const waitText = mode === "out" && !a.ending ? `Wait ${days(wait)}` : "Not now";
  if (a.trial) {
    return {
      action: "start",
      title: mode === "out" ? `You used your ${a.limit} free ${a.limit === 1 ? "hook" : "hooks"}` : `${hooks(left)} left in your free days`,
      body: `Don't stop now. Start today and get ${from.hooks} hooks right away.`,
      to: from,
      price: priceText(from, a.cycle),
      perks: perks(from),
      // The price is on the card above; a promo code can change the amount, so the terms never quote it.
      terms: "Your free days end now and your card is charged today. Cancel anytime.",
      button: `Start now, get ${from.hooks} hooks`,
      wait: waitText,
    };
  }
  const to = nextPlan(a.plan);
  if (!to) {
    return {
      action: "contact",
      title: mode === "out" ? `You used all ${from.hooks} hooks this month` : `${hooks(left)} left this month`,
      body: a.ending ? "Need more hooks? Talk to us." : `Your hooks come back in ${days(wait)}. Need more before then? Talk to us.`,
      to: null, price: null, perks: [], terms: null,
      button: "Talk to us",
      wait: "OK",
    };
  }
  return {
    action: "change",
    title: mode === "out" ? `You used all ${from.hooks} hooks this month` : `${hooks(left)} left this month`,
    body: mode === "out" ? (a.ending ? "You're on a roll. Keep posting today." : `You're on a roll. Don't wait ${days(wait)} to post again.`) : "Upgrade now so you never have to stop posting.",
    to,
    price: priceText(to, a.cycle),
    perks: perks(to),
    terms: "Today you only pay the difference. Cancel anytime.",
    button: `Get ${to.hooks - from.hooks} more hooks now`,
    wait: waitText,
  };
}

/** The "running low" bar: paying Starter or Pro accounts with 1 or 2 hooks left. Never in a trial (3 hooks would nag
 *  after the first one) and never on Studio (nothing to offer). */
export function lowHooks(a: HookAccount | null): { left: number; text: string; button: string } | null {
  if (!a || a.trial) return null;
  const to = nextPlan(a.plan);
  const left = a.limit - a.used;
  if (!to || left < 1 || left > 2) return null;
  const per = postsPerDay(to.hooks);
  return { left, text: `${hooks(left)} left this month. ${to.name} gives you ${to.hooks}${per ? `, ${per}` : ""}.`, button: `See ${to.name}` };
}
