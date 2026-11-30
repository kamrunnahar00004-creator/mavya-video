/**
 * Out of hooks (founder 2026-12-01): instead of a silent jump to the Plans page, an account that runs out of AI hooks
 * gets a popup with the next step. Unit and integration checks with every Stripe and Supabase call stubbed:
 * - Offer words: trial -> "Start now, get N hooks" (ends the trial, charges the plan); Starter -> Pro and Pro -> Studio
 *   ("Get 40 more hooks now", only the difference today); Studio -> "Talk to us"; the wait in days; no dashes.
 * - Running low bar: paying Starter or Pro with 1 or 2 hooks left only.
 * - startTrialNow: ends the trial with Stripe (trial_end now, charge now, a failed card changes nothing), once.
 * - /api/billing "start": only for a trial; the plan row is written from Stripe's answer.
 * - /api/runs/[id]/generate: the 402 says why (plan, trial or limit); /api/usage gives the billing cycle.
 * - The editor opens the popup for trial and limit, still sends someone with no plan to the plans page.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load, finish } = require('./check-module.cjs');
let n = 0;
const ok = async (label, fn) => { try { await fn(); n++; } catch (e) { console.error(`FAIL: ${label}`); throw e; } };

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-01T00:00:00Z');
const plans = load('src/lib/plans.ts');
const lib = load('src/lib/out-of-hooks.ts', { '@/lib/plans': plans });
const acct = (x) => ({ plan: 'starter', cycle: 'monthly', trial: false, used: 20, limit: 20, resetsAt: new Date(NOW + 25 * DAY).toISOString(), ...x });
const words = (o) => [o.title, o.body, o.price, ...o.perks, o.terms, o.button, o.wait].filter(Boolean).join(' | ');

async function main() {
  // ---- the offer ----
  await ok('Starter out: offers Pro, 40 more hooks, wait in days', () => {
    const o = lib.hookOffer(acct({}), 'out', NOW);
    assert.equal(o.action, 'change'); assert.equal(o.to.id, 'pro');
    assert.equal(o.title, 'You used all 20 hooks this month');
    assert.equal(o.body, "You're on a roll. Don't wait 25 days to post again.");
    assert.equal(o.price, '$59/mo');
    assert.equal(o.perks[0], '60 AI hooks a month, enough to post twice a day');
    assert.equal(o.button, 'Get 40 more hooks now');
    assert.equal(o.wait, 'Wait 25 days');
    assert.equal(o.terms, 'Today you only pay the difference. Cancel anytime.');
  });
  await ok('Pro out: offers Studio, 90 more hooks', () => {
    const o = lib.hookOffer(acct({ plan: 'pro', used: 60, limit: 60 }), 'out', NOW);
    assert.equal(o.to.id, 'studio'); assert.equal(o.button, 'Get 90 more hooks now');
    assert.equal(o.perks[0], '150 AI hooks a month, enough to post 5 times a day');
  });
  await ok('a yearly plan shows the yearly price', () => {
    assert.equal(lib.hookOffer(acct({ cycle: 'annual' }), 'out', NOW).price, '$590/yr');
  });
  await ok('Studio out: no bigger plan, talk to us', () => {
    const o = lib.hookOffer(acct({ plan: 'studio', used: 150, limit: 150 }), 'out', NOW);
    assert.equal(o.action, 'contact'); assert.equal(o.to, null);
    assert.equal(o.body, 'Your hooks come back in 25 days. Need more before then? Talk to us.');
    assert.equal(o.button, 'Talk to us');
  });
  await ok('trial out: start the same plan now with its full hooks and the real charge', () => {
    const o = lib.hookOffer(acct({ trial: true, used: 3, limit: 3, resetsAt: new Date(NOW + 2 * DAY).toISOString() }), 'out', NOW);
    assert.equal(o.action, 'start'); assert.equal(o.to.id, 'starter');
    assert.equal(o.title, 'You used your 3 free hooks');
    assert.equal(o.button, 'Start now, get 20 hooks');
    assert.equal(o.terms, 'Your free days end now and your card is charged today. Cancel anytime.', 'no exact amount: a promo code can change it');
    assert.equal(o.price, '$29/mo');
    assert.equal(o.wait, 'Wait 2 days');
    assert.equal(o.perks[0], '20 AI hooks a month', 'never claims once a day for 20 a month');
  });
  await ok('a yearly Pro trial charges the yearly price', () => {
    const o = lib.hookOffer(acct({ plan: 'pro', cycle: 'annual', trial: true, used: 3, limit: 3 }), 'out', NOW);
    assert.equal(o.button, 'Start now, get 60 hooks'); assert.equal(o.price, '$590/yr');
  });
  await ok('one day left reads "Wait 1 day"', () => {
    assert.equal(lib.hookOffer(acct({ resetsAt: new Date(NOW + 3600_000).toISOString() }), 'out', NOW).wait, 'Wait 1 day');
  });
  await ok('a cancelled plan never says wait or come back (Codex)', () => {
    const paid = lib.hookOffer(acct({ ending: true }), 'out', NOW);
    assert.equal(paid.wait, 'Not now'); assert.equal(paid.body, "You're on a roll. Keep posting today.");
    const studio = lib.hookOffer(acct({ plan: 'studio', used: 150, limit: 150, ending: true }), 'out', NOW);
    assert.equal(studio.body, 'Need more hooks? Talk to us.');
    assert.equal(lib.hookOffer(acct({ trial: true, used: 3, limit: 3, ending: true }), 'out', NOW).wait, 'Not now');
  });
  await ok('running low popup: not now instead of a wait', () => {
    const o = lib.hookOffer(acct({ used: 18 }), 'low', NOW);
    assert.equal(o.title, '2 hooks left this month'); assert.equal(o.wait, 'Not now'); assert.equal(o.action, 'change');
  });
  await ok('no em or en dashes in any offer (founder rule)', () => {
    for (const a of [acct({}), acct({ plan: 'pro', limit: 60, used: 60 }), acct({ plan: 'studio', limit: 150, used: 150 }), acct({ trial: true, limit: 3, used: 3 })]) {
      for (const mode of ['out', 'low']) assert.doesNotMatch(words(lib.hookOffer(a, mode, NOW)), /[–—]/);
    }
  });

  // ---- running low bar ----
  await ok('low bar: Starter with 2 or 1 left', () => {
    assert.equal(lib.lowHooks(acct({ used: 18 })).text, '2 hooks left this month. Pro gives you 60, enough to post twice a day.');
    assert.equal(lib.lowHooks(acct({ used: 19 })).text.startsWith('1 hook left'), true);
    assert.equal(lib.lowHooks(acct({ used: 18 })).button, 'See Pro');
  });
  await ok('low bar: never with 3+ left, at 0, in a trial, on Studio or without an account', () => {
    assert.equal(lib.lowHooks(acct({ used: 17 })), null);
    assert.equal(lib.lowHooks(acct({ used: 20 })), null);
    assert.equal(lib.lowHooks(acct({ trial: true, used: 1, limit: 3 })), null);
    assert.equal(lib.lowHooks(acct({ plan: 'studio', used: 149, limit: 150 })), null);
    assert.equal(lib.lowHooks(null), null);
  });

  // ---- the popup reads /api/usage ----
  const ui = load('src/components/out-of-hooks.tsx', {
    react: require('react'), 'react/jsx-runtime': require('react/jsx-runtime'),
    '@/components/pending-link': () => null, 'lucide-react': { Check: () => null, X: () => null },
    '@/components/contact-dialog': { ContactDialog: () => null },
    '@/lib/out-of-hooks': lib, '@/lib/plans': plans,
  });
  await ok('usage maps to the account; no plan or admin means no offer', () => {
    assert.deepEqual({ ...ui.hookAccount({ plan: 'pro', admin: false, used: 5, limit: 60, resetsAt: 'x', trial: false, subscription: { cycle: 'annual' } }) },
      { plan: 'pro', cycle: 'annual', trial: false, used: 5, limit: 60, resetsAt: 'x', ending: false });
    const end = '2026-12-26T00:00:00.000Z';
    assert.equal(ui.hookAccount({ plan: 'pro', admin: false, used: 5, limit: 60, resetsAt: end, subscription: { cancelAtPeriodEnd: true, periodEnd: end } }).ending, true);
    assert.equal(ui.hookAccount({ plan: 'pro', cycle: 'annual', admin: false, used: 5, limit: 60, resetsAt: end, subscription: { cycle: 'annual', cancelAtPeriodEnd: true, periodEnd: '2027-06-01T00:00:00.000Z' } }).ending, false, 'a yearly plan ending months later still resets this month');
    assert.equal(ui.hookAccount({ plan: null, admin: false, used: 0, limit: 0, resetsAt: null }), null);
    assert.equal(ui.hookAccount({ plan: 'pro', admin: true, used: 0, limit: null, resetsAt: null }), null);
    assert.equal(ui.hookAccount(null), null);
  });

  // ---- startTrialNow ----
  const trialEnd = Math.floor(Date.now() / 1000) + 2 * 86400;
  let calls = [], current, reply, paidStatus = 'paid';
  const change = load('src/lib/server/billing-change.ts', {
    'node:crypto': require('node:crypto'),
    '@/lib/plans': { planById: (id) => ({ hooks: { starter: 20, pro: 60, studio: 150 }[id] }) },
    '@/lib/server/stripe': {
      planOfPrice: (id) => (id ? { plan: id.split('-')[0], cycle: id.split('-')[1] } : null), priceFor: (p, c) => `${p}-${c}`,
      subscriptionPeriod: () => ({ start: null, end: null }),
      stripe: () => ({
        subscriptions: {
          retrieve: async () => current,
          update: async (id, params, options) => { calls.push(['update', params, options]); if (reply instanceof Error) throw reply; current = { ...current, status: reply, trial_end: null, latest_invoice: { status: paidStatus } }; return current; },
        },
        subscriptionSchedules: { release: async () => { calls.push(['release']); } },
      }),
    },
  });
  const trialing = (extra = {}) => ({ id: 'sub_1', status: 'trialing', trial_end: trialEnd, collection_method: 'charge_automatically', items: { data: [{ id: 'item', quantity: 1, price: { id: 'starter-monthly' } }] }, ...extra });
  await ok('start now: ends the trial, charges now, no proration, a failed card changes nothing, no replay key', async () => {
    current = trialing(); calls = []; reply = 'active';
    const r = await change.startTrialNow(current, 'owner');
    const u = calls.find((c) => c[0] === 'update');
    assert.equal(u[1].trial_end, 'now');
    assert.equal(u[1].proration_behavior, 'none');
    assert.equal(u[1].payment_behavior, 'error_if_incomplete');
    assert.equal(u[2], undefined, 'no idempotency key: a declined card must not replay after the card is fixed');
    assert.equal(u[1].items, undefined, 'the plan stays the same');
    assert.equal(r.status, 'active');
  });
  await ok('start now: a cancelled trial is resumed (pressing Start is a yes)', async () => {
    current = trialing({ cancel_at_period_end: true }); calls = []; reply = 'active';
    await change.startTrialNow(current, 'owner');
    const u = calls.find((c) => c[0] === 'update')[1];
    assert.equal(u.cancel_at_period_end, false); assert.equal(u.cancel_at, '');
  });
  await ok('start now: a pending schedule is released first', async () => {
    current = trialing({ schedule: 'sched' }); calls = []; reply = 'active';
    await change.startTrialNow(current, 'owner');
    assert.equal(calls[0][0], 'release'); assert.equal(calls[1][0], 'update');
  });
  await ok('start now: a declined card throws and nothing else happens', async () => {
    current = trialing(); calls = []; reply = Object.assign(new Error('declined'), { type: 'StripeCardError', statusCode: 402 });
    await assert.rejects(change.startTrialNow(current, 'owner'), /declined/);
    assert.equal(calls.filter((c) => c[0] === 'update').length, 1);
  });
  await ok('start now: an unpaid result is not treated as started', async () => {
    current = trialing(); reply = 'incomplete';
    await assert.rejects(change.startTrialNow(current, 'owner'), /needs recovery/);
  });
  await ok('start now: an open (unpaid) first invoice is not treated as started (Codex)', async () => {
    current = trialing(); reply = 'active'; paidStatus = 'open';
    await assert.rejects(change.startTrialNow(current, 'owner'), /Start state changed/);
    paidStatus = 'paid';
  });
  await ok('start now: refused for an active plan, an ended trial or an odd subscription, nothing sent', async () => {
    calls = []; reply = 'active';
    await assert.rejects(change.startTrialNow(trialing({ status: 'active' }), 'owner'), /needs support/);
    await assert.rejects(change.startTrialNow(trialing({ trial_end: Math.floor(Date.now() / 1000) - 10 }), 'owner'), /Trial period needs recovery/);
    await assert.rejects(change.startTrialNow(trialing({ collection_method: 'send_invoice' }), 'owner'), /needs support/);
    await assert.rejects(change.startTrialNow(trialing({ items: { data: [{ id: 'i', quantity: 2, price: { id: 'starter-monthly' } }] } }), 'owner'), /needs support/);
    assert.equal(calls.length, 0);
  });

  // ---- /api/billing "start" ----
  let subStatus = 'trialing', started = 0, applied = [], startError = null, rowValue, subPrice = 'starter-monthly', invoiceStatus = 'paid', changes = 0;
  const route = load('src/app/api/billing/route.ts', {
    'next/server': { connection: async () => {} },
    '@/lib/plans': plans,
    '@/lib/server/stripe': { planOfPrice: (id) => (id ? { plan: id.split('-')[0], cycle: id.split('-')[1] } : null), stripe: () => ({ subscriptions: { retrieve: async () => ({ id: 'sub', status: subStatus, items: { data: [{ price: { id: subPrice } }] }, latest_invoice: { status: invoiceStatus } }) } }), stripeEnabled: () => true },
    '@/lib/server/billing-change': {
      changeSubscription: async (sub) => { changes++; return { sub, scheduled: false }; }, clearPendingChange: async () => {},
      startTrialNow: async (sub) => { started++; if (startError) throw startError; return { ...sub, status: 'active' }; },
      startedAndPaid: (sub) => sub.status === 'active' && sub.latest_invoice?.status === 'paid',
    },
    '@/lib/supabase/server': { getSessionUser: async () => ({ id: 'u1' }) },
    '@/lib/server/billing-state': {
      applyBillingAction: async (_u, _t, _row, sub) => { applied.push(sub); }, BillingBusy: class extends Error {}, withBillingLock: async (_u, work) => work('token'),
      billingRow: async () => rowValue, trialEligible: async () => false, pendingCheckout: async () => '',
    },
  }, { STRIPE_SECRET_KEY: 'sk_test' });
  const post = (body) => route.POST(new Request('https://mavya.test/api/billing', { method: 'POST', body: JSON.stringify(body) }));
  const liveRow = () => ({ plan: 'starter', status: subStatus, stripe_subscription_id: 'sub' });
  const START = { action: 'start', plan: 'starter', cycle: 'monthly' };
  await ok('billing start: a trial starts and the row is written from Stripe', async () => {
    subStatus = 'trialing'; rowValue = liveRow(); started = 0; applied = []; startError = null;
    const r = await post(START);
    assert.equal(r.status, 200); assert.equal(started, 1); assert.equal(applied[0].status, 'active');
  });
  await ok('billing start: already started and paid (Stripe ahead of us) is recorded, no second charge (Codex)', async () => {
    subStatus = 'active'; invoiceStatus = 'paid'; rowValue = liveRow(); started = 0; applied = [];
    const r = await post(START);
    assert.equal(r.status, 200); assert.equal(started, 0); assert.equal(applied.length, 1);
  });
  await ok('billing start: active but unpaid is refused, nothing charged', async () => {
    subStatus = 'active'; invoiceStatus = 'open'; rowValue = liveRow(); started = 0; applied = [];
    const r = await post(START);
    assert.equal(r.status, 409); assert.equal(started, 0); assert.equal(applied.length, 0);
    invoiceStatus = 'paid';
  });
  await ok('billing start: a stale offer (plan or cycle changed) is refused, nothing charged (Codex)', async () => {
    subStatus = 'trialing'; rowValue = liveRow(); started = 0;
    subPrice = 'starter-annual';
    let r = await post(START);
    assert.equal(r.status, 409); assert.equal((await r.json()).stale, true); assert.equal(started, 0);
    subPrice = 'pro-monthly';
    r = await post(START); assert.equal(r.status, 409); assert.equal(started, 0);
    subPrice = 'starter-monthly';
  });
  await ok('billing change from the popup: a stale plan is refused, the shown one goes through (Codex)', async () => {
    subStatus = 'active'; rowValue = liveRow(); changes = 0;
    subPrice = 'pro-monthly';
    let r = await post({ action: 'change', plan: 'pro', cycle: 'monthly', from: 'starter' });
    assert.equal(r.status, 409); assert.equal(changes, 0);
    subPrice = 'starter-annual';
    r = await post({ action: 'change', plan: 'pro', cycle: 'monthly', from: 'starter' });
    assert.equal(r.status, 409, 'a cycle that moved on is stale: never a change scheduled for later'); assert.equal(changes, 0);
    subPrice = 'starter-monthly';
    r = await post({ action: 'change', plan: 'pro', cycle: 'monthly', from: 'starter' });
    assert.equal(r.status, 200); assert.equal(changes, 1);
  });
  await ok('billing start: no plan is refused', async () => {
    rowValue = null; started = 0;
    const r = await post(START);
    assert.equal(r.status, 400); assert.equal(started, 0);
  });
  await ok('billing start: a declined card says so', async () => {
    subStatus = 'trialing'; rowValue = liveRow(); applied = []; startError = Object.assign(new Error('declined'), { type: 'StripeCardError', statusCode: 402 });
    const r = await post(START);
    assert.equal(r.status, 402); assert.equal((await r.json()).error, 'Payment failed. Update your card.'); assert.equal(applied.length, 0);
  });

  // ---- generate: why the 402 ----
  let reserved;
  const gen = load('src/app/api/runs/[id]/generate/route.ts', {
    'next/server': { after: () => {} },
    '@/lib/server/generation-jobs': { reserveGeneration: async () => reserved, advanceGeneration: async () => {}, generationJob: async () => null, generationReply: async (j) => j },
    '@/lib/server/store': { cloud: () => true, getRun: async () => ({ id: 'r' }) },
    '@/lib/server/who': { currentUser: async () => 'u1', signInFirst: () => new Response(null, { status: 401 }) },
    '@/lib/server/temp-cleanup': { expireTemporaryObjects: async () => {} },
  });
  const generate = async () => {
    const r = await gen.POST(new Request('https://mavya.test/api/runs/r/generate', { method: 'POST', body: JSON.stringify({ key: '11111111-2222-4333-8444-555555555555' }) }), { params: Promise.resolve({ id: 'r' }) });
    return { status: r.status, body: await r.json() };
  };
  await ok('generate 402: no plan, trial and limit each say why', async () => {
    reserved = { error: 'quota', allowance: { limit: 0 } };
    let r = await generate(); assert.equal(r.status, 402); assert.equal(r.body.reason, 'plan'); assert.equal(r.body.needsPlan, true);
    reserved = { error: 'quota', allowance: { limit: 3, trial: true } };
    r = await generate(); assert.equal(r.body.reason, 'trial');
    reserved = { error: 'quota', allowance: { limit: 20, trial: false } };
    r = await generate(); assert.equal(r.body.reason, 'limit'); assert.equal(r.body.error, "You've used this month's AI hooks. Upgrade for more.");
  });

  // ---- /api/usage gives the cycle ----
  const usage = load('src/app/api/usage/route.ts', {
    '@/lib/server/read-timing': { readResponse: (work) => work() },
    'next/server': { connection: async () => {} },
    '@/lib/server/billing-state': { billingRow: async () => ({ status: 'active', stripe_subscription_id: 's' }), trialEligible: async () => false },
    '@/lib/server/usage': {
      allowance: async () => ({ plan: 'pro', admin: false, used: 1, limit: 60, resetsAt: 'x' }),
      subscriptionOf: async () => ({ plan: 'pro', cycle: 'annual', status: 'active', current_period_end: 'x', cancel_at_period_end: false }),
    },
    '@/lib/server/who': { currentUser: async () => 'u1', signInFirst: () => new Response(null, { status: 401 }) },
  });
  await ok('usage: the subscription carries its billing cycle', async () => {
    const j = await (await usage.GET()).json();
    assert.equal(j.subscription.cycle, 'annual');
  });

  // ---- the editor ----
  const run = fs.readFileSync('src/components/run-view.tsx', 'utf8');
  await ok('editor: trial and limit open the popup; no plan still goes to the plans page', () => {
    const branch = run.slice(run.indexOf('if (response.status === 402 && started?.needsPlan)'), run.indexOf('if (!response.ok || !started?.job)'));
    assert.match(branch, /started\.reason === "limit" \|\| started\.reason === "trial"[\s\S]*setOutOfHooks\(\{ note \}\);\s*return;/);
    assert.ok(branch.indexOf("setOutOfHooks({ note })") < branch.indexOf('router.push("/settings/plans")'), 'the popup comes before the plans page');
    assert.match(branch, /setOutOfHooks\(\{ note \}\)/, 'the note stays with the blocked request');
    assert.match(run, /onDone=\{\(\) => \{ const note = gen\.outOfHooks\?\.note; gen\.closeOutOfHooks\(\);[^}]*startGenerate\(note\)/);
    assert.match(run, /<LowHooksBar refresh=/);
  });
  const pop = fs.readFileSync('src/components/out-of-hooks.tsx', 'utf8');
  await ok('the low bar reads usage only when the page is idle and hands it to the popup (one read)', () => {
    assert.match(pop, /requestIdleCallback\(read/);
    assert.match(pop, /if \(initial\) return;/);
    assert.match(run, /mode="low" initial=\{lowOpen\}/);
  });
  await ok('the popup is a real modal and only an immediate change retries the hook (Codex)', () => {
    assert.match(pop, /e\.key !== "Tab"/);
    assert.match(pop, /useEffect\(\(\) => \(\) => opener\?\.focus\?\.\(\), \[opener\]\)/, 'focus returns to the opener, read once');
    assert.match(pop, /const hasHooks = mode === "out" && Boolean\(account && account\.used < account\.limit\)/, 'hooks back: carry on, no second sale');
    assert.match(pop, />Make my hook</);
    assert.match(pop, /if \(reply\.scheduled\) return setError/);
    assert.match(pop, /from: account\.plan/);
    assert.match(pop, /action: "start", plan: account\.plan, cycle: account\.cycle/);
  });
}

finish('out-of-hooks-checks', 32, () => n, main);
