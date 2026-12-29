// Funnel table (founder 2026-12-24): signups by source, then checkout, trial, paid, failed, cancelled. Read-only:
// Supabase auth users + Stripe checkout sessions and subscriptions, no writes, nothing paid. Visits come from Clarity.
//   node --env-file=.env.local scripts/funnel.mjs [--since 2026-12-29T12:00] [--exclude id1,id2]
// MAVYA_FUNNEL_EXCLUDE (comma user ids) also leaves accounts out, for the founder's own test signups.
import { createRequire } from "node:module";
const { funnel, table } = createRequire(import.meta.url)("./lib/funnel-core.cjs");

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const since = arg("--since") ?? "2026-12-29T12:00"; // count reset: new sign-up popup, card screen, fast /start all live (e56d6d9); was 2026-12-16 (039ff6b)
if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(since)) throw new Error("--since must be YYYY-MM-DD or YYYY-MM-DDTHH:MM (UTC)");
const exclude = [arg("--exclude"), process.env.MAVYA_FUNNEL_EXCLUDE].filter(Boolean).join(",").split(",").filter(Boolean);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const stripe = process.env.STRIPE_SECRET_KEY ?? process.env.STRIPE_LIVE_SECRET_KEY;
if (!url || !key || !stripe) throw new Error("Supabase or Stripe env missing");

const users = [];
for (let page = 1; ; page += 1) {
  const res = await fetch(`${url}/auth/v1/admin/users?per_page=1000&page=${page}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  const got = (await res.json()).users ?? [];
  users.push(...got);
  if (got.length < 1000) break;
}

async function stripeAll(path, params) {
  const out = [];
  let after;
  for (;;) {
    const q = new URLSearchParams({ limit: "100", ...params, ...(after ? { starting_after: after } : {}) });
    const res = await fetch(`https://api.stripe.com/v1/${path}?${q}`, { headers: { Authorization: `Bearer ${stripe}` } });
    if (!res.ok) throw new Error(`Stripe ${path} ${res.status}`);
    const body = await res.json();
    out.push(...body.data);
    if (!body.has_more) return out;
    after = body.data.at(-1).id;
  }
}
const sinceUnix = String(Math.floor(Date.parse(since.includes("T") ? `${since}:00Z` : `${since}T00:00:00Z`) / 1000));
const sessions = await stripeAll("checkout/sessions", { "created[gte]": sinceUnix });
const subs = await stripeAll("subscriptions", { status: "all", "created[gte]": sinceUnix });
const paidInvoices = await stripeAll("invoices", { status: "paid", "created[gte]": sinceUnix });
const everPaid = new Set(paidInvoices.filter((i) => i.amount_paid > 0).map((i) => (typeof i.subscription === "string" ? i.subscription : i.subscription?.id ?? i.parent?.subscription_details?.subscription)));
for (const s of subs) s.everPaid = everPaid.has(s.id);

console.log(`Funnel since ${since} (UTC). Visits: read Clarity.${exclude.length ? ` Excluded ${exclude.length} account(s).` : ""}`);
const known = createRequire(import.meta.url)("./lib/funnel-known.json");
console.log(table(funnel({ users, sessions, subs, since, exclude, known })));
