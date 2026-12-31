/**
 * Plans: the pricing page and the Billing page both read these (one place to change them).
 * Prices match mavya.app: $29 / $59 / $99 a month, or $290 / $590 / $990 a year (two months free).
 * Every plan makes the same videos; Pro adds a weekly review, Studio a social media consultant. No free plan.
 * Checkout uses these plan IDs with the server's configured Stripe price IDs.
 */
export type PlanId = "starter" | "pro" | "studio";
export type BillingCycle = "monthly" | "annual";

export type Plan = {
  id: PlanId;
  name: string;
  /** USD per month, billed monthly. */
  price: number;
  /** USD per year, billed yearly. */
  yearly: number;
  /** AI video hooks per month. */
  hooks: number;
  /** One line under the name. */
  line: string;
  /** "Everything in <previous plan>, plus:" (none for the first plan). */
  plus?: string;
  features: string[];
  popular?: boolean;
};

/**
 * Free trial (founder 2026-11-21): new accounts only, card required at Stripe Checkout, charged when it ends unless
 * cancelled. While trialing the AI hook limit is TRIAL.hooks on every plan (also in migration 0021 mavya_allowance).
 */
export const TRIAL = { days: 7, hooks: 3 } as const;
/** The line under a trial button, e.g. "7 days free, then $29/mo" (founder 2026-12-31: 7 days, was 3). */
export const trialTerms = (p: Plan, cycle: BillingCycle) => `${TRIAL.days} days free, then ${cycle === "annual" ? `$${p.yearly}/yr` : `$${p.price}/mo`}`;
/**
 * The day the trial ends, in the buyer's time zone ("Dec 30"), for "Cancel before Dec 30 and pay nothing" above the
 * Stripe button (founder 2026-12-27). "Before" that day is always before the real end. A missing or unknown zone uses
 * the earliest calendar date on Earth (UTC-12), so the date is never later than the buyer's own.
 */
export function trialCancelBy(now: number, timeZone?: unknown): string {
  const end = new Date(now + TRIAL.days * 864e5);
  const fmt = (zone: string) => end.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: zone });
  if (typeof timeZone === "string" && timeZone.length <= 64) { try { return fmt(timeZone); } catch { /* unknown zone */ } }
  return fmt("Etc/GMT+12");
}

export const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: 29,
    yearly: 290,
    hooks: 20,
    line: "Viral reels, remade for your app",
    features: ["20 AI hooks a month", "Library of hooks that already went viral", "Unlimited scripts from any viral reel", "AI characters or your own face", "Add your app demo, text and music", "Content calendar with captions", "Unlimited edits and exports"],
  },
  {
    id: "pro",
    name: "Pro",
    price: 59,
    yearly: 590,
    hooks: 60,
    line: "3x hooks + weekly expert review",
    plus: "Starter",
    popular: true,
    features: ["60 AI hooks a month", "Weekly review of your videos", "Hook picks for your app every week", "Your hooks made first"],
  },
  {
    id: "studio",
    name: "Studio",
    price: 99,
    yearly: 990,
    hooks: 150,
    line: "Your own short-form expert",
    plus: "Pro",
    features: ["150 AI hooks a month", "Your own social media consultant", "Strategy for your app, built with you", "1:1 guidance when you need it", "Priority support"],
  },
];

/** Business is hidden from pricing and Plans until the service launches (founder 2026-11-21). Set true to show it again. */
export const SHOW_BUSINESS = false;

/** Business: we run your short-form for you, paid on performance. */
export const BUSINESS = {
  name: "Business",
  line: "Done for you",
  price: "Pay for results",
  note: "Minimum applies. Miss the quota, you don't pay.",
  features: ["Send us your website. That's it.", "A dedicated team runs your short-form", "A views quota, agreed up front", "Miss it, you don't pay"],
};

export const planById = (id: PlanId) => PLANS.find((p) => p.id === id) ?? PLANS[0];
/** Price per month for the cycle (yearly shown as its monthly equivalent). */
export const priceOf = (p: Plan, cycle: BillingCycle) => (cycle === "annual" ? p.yearly / 12 : p.price);
export const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
