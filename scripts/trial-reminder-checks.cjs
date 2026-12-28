// Trial reminder (founder 2026-12-28): one positive email in the last day of a free trial ("Your Mavya plan starts
// tomorrow"), and the card screen promises it ("We email you before your plan starts", in place of "Anytime").
// Offline: Stripe, Supabase and Resend are stubs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const EXPECTED = 31;
const H = 3600_000;
const plans = load('src/lib/plans.ts');
const rec = load('src/lib/recovery-email.ts');
const tpl = load('src/lib/trial-reminder-email.ts', { '@/lib/plans': plans, '@/lib/recovery-email': rec });

finish('trial-reminder-checks', EXPECTED, () => checks, async () => {
  // The email: the founder's copy.
  const end = Date.parse('2026-12-31T03:00:00Z');
  const m = tpl.trialReminderEmail(end, end - 23 * H, 'Asia/Tokyo');
  ok(m.subject === 'Your Mavya plan starts tomorrow 🎉', "founder's subject");
  ok(m.text.includes('Your Mavya Starter plan starts tomorrow, Dec 31, at $29 a month.') && m.text.includes('That means up to 20 hooks a month, plus scripts, AI characters (or yours) and exports.'), 'plan, date, price and what they get');
  ok(m.html.includes('href="https://mavya.app/studio"') && m.html.includes('Make my next hook') && m.text.includes('Make my next hook: https://mavya.app/studio'), 'button opens Mavya');
  ok(m.html.includes('href="https://mavya.app/settings/billing"') && m.html.includes('>Manage plan</a>') && m.text.includes('Manage plan: https://mavya.app/settings/billing'), 'small Manage plan link');
  ok(!/cancel/i.test(m.subject + m.html + m.text), 'positive: no cancel push anywhere (founder 2026-12-28)');
  ok(!/[–—]/.test(m.subject + m.html + m.text) && !/publish-ready/i.test(m.html), 'no em or en dashes');
  ok(m.html.includes('Farhan<br>Founder, Mavya') && m.text.includes('Any questions? Just reply. I read every email.'), 'signed by the founder, invites replies');
  ok(tpl.payDayLabel(end, 'America/Los_Angeles') === 'Dec 30' && tpl.payDayLabel(end, 'Asia/Tokyo') === 'Dec 31', "date in the buyer's own time zone");
  const noZone = tpl.trialReminderEmail(end, end - 23 * H, 'Not/AZone');
  ok(tpl.payDayLabel(end, 'Not/AZone') === null && tpl.payDayLabel(end, undefined) === null && noZone.text.includes('plan starts soon at $29 a month.') && noZone.subject === 'Your Mavya plan starts soon 🎉', 'unknown or bad zone: no date (never a wrong one), no crash');
  const late = tpl.trialReminderEmail(end, Date.parse('2026-12-30T16:00:00Z'), 'Asia/Tokyo');
  ok(late.subject === 'Your Mavya plan starts today 🎉' && late.text.includes('starts today, Dec 31,') && tpl.whenWord(end, end - 2 * H) === 'soon', 'sent late on the plan day itself: says today, not tomorrow');
  const dst = Date.parse('2027-03-15T04:30:00Z');
  ok(tpl.whenWord(dst, Date.parse('2027-03-14T04:45:00Z'), 'America/New_York') === null && tpl.whenWord(dst, Date.parse('2027-03-14T05:00:00Z'), 'America/New_York') === 'tomorrow', 'daylight saving: plan day 2 dates away waits (null), then tomorrow');
  const shop = tpl.trialReminderEmail(end, end - 23 * H, 'Asia/Tokyo', 'pro', 'annual');
  ok(shop.text.includes('Your Mavya Pro plan starts tomorrow, Dec 31, at $590 a year.') && shop.text.includes('up to 60 hooks a month'), 'their own plan and cycle, not always Starter');

  // The sender.
  const rows = new Set();
  const closing = new Set();
  let recordFail = false;
  const supabase = { createSupabaseAdminClient: () => ({ from: () => { let id; const q = {
    upsert(row) { if (recordFail) return Promise.resolve({ error: Error('db down') }); rows.add(row.id); return Promise.resolve({ error: null }); },
    select() { return q; }, eq(_c, v) { id = v; return q; },
    limit: async () => ({ data: rows.has(id) ? [{ id }] : [], error: null }),
  }; return q; } }) };
  const recovery = load('src/lib/server/checkout-recovery.ts', {
    '@/lib/server/stripe': { stripe: () => { throw Error('stub'); } }, '@/lib/server/usage': { subscriptionOf: async () => null },
    '@/lib/supabase/server': supabase, '@/lib/recovery-email': rec, 'node:crypto': require('node:crypto'), '@/lib/server/onboarding': { readPicks: async () => null },
  }, { RESEND_API_KEY: 'k', SUPABASE_SERVICE_ROLE_KEY: 's' });
  const mod = load('src/lib/server/trial-reminder.ts', {
    '@/lib/server/stripe': { stripe: () => { throw Error('use list stub'); }, planOfPrice: (id) => ({ price_s: { plan: 'starter', cycle: 'monthly' }, price_p: { plan: 'pro', cycle: 'monthly' } })[id] ?? null }, '@/lib/supabase/server': supabase,
    '@/lib/server/account-state': { accountClosing: async (u) => { if (u === 'boom') throw Error('db down'); return closing.has(u); } },
    '@/lib/server/checkout-recovery': recovery, '@/lib/trial-reminder-email': tpl,
  }, { RESEND_API_KEY: 'k' });
  const now = Date.parse('2026-12-30T04:00:00Z');
  const sec = (ms) => Math.floor(ms / 1000);
  const sub = (id, user, endMs, extra = {}) => ({ id, status: 'trialing', trial_end: sec(endMs), cancel_at_period_end: false, cancel_at: null, metadata: { user_id: user, tz: 'Asia/Tokyo' }, items: { data: [{ price: { id: 'price_s' } }] }, ...extra });
  const subs = [
    sub('sub_due', 'u1', now + 23 * H),
    sub('sub_early', 'u2', now + 47 * H),
    sub('sub_cancel', 'u3', now + 20 * H, { cancel_at_period_end: true }),
    sub('sub_closing', 'u4', now + 20 * H),
    sub('sub_boom', 'boom', now + 20 * H),
    sub('sub_past', 'u6', now - H),
    sub('sub_nouser', '', now + 20 * H, { metadata: {} }),
    sub('sub_noemail', 'u8', now + 20 * H),
    sub('sub_cancelat', 'u10', now + 20 * H, { cancel_at: 99 }),
    sub('sub_foreign', 'u11', now + 20 * H, { items: { data: [{ price: { id: 'price_x' } }] } }),
  ];
  closing.add('u4');
  const list = () => (async function* () { yield* subs; })();
  const emailOf = async (u) => (u === 'u8' ? '' : `${u}@ex.com`);
  const sent = [];
  let fail = false;
  const fetcher = async (_url, init) => { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, idem: init.headers['idempotency-key'], text: b.text }); return new Response('{}', { status: fail ? 500 : 200 }); };
  ok(await mod.runTrialReminders(now, fetcher, list, emailOf) === 1 && sent.length === 1 && sent[0].to === 'u1@ex.com', 'only the trial ending within a day gets it');
  ok(sent[0].subject === 'Your Mavya plan starts tomorrow 🎉' && sent[0].text.includes('tomorrow, Dec 31,') && sent[0].idem === `trial-reminder:sub_due:${sec(now + 23 * H)}`, 'their date, idempotency key per subscription and trial end');
  ok(!sent.some((s) => ['u2@ex.com', 'u3@ex.com', 'u4@ex.com', 'u6@ex.com'].includes(s.to)), 'too early, already cancelling, account closing or already ended: nothing');
  {
    const d = [sub('sub_lasthour', 'u15', now + 30 * 60_000)];
    ok(await mod.runTrialReminders(now, fetcher, () => (async function* () { yield* d; })(), emailOf) === 0, 'last hour of the trial: nothing (keeps every retry inside Resend idempotency)');
  }
  ok(!sent.some((s) => ['u10@ex.com', 'u11@ex.com'].includes(s.to)), 'a cancel date on its own, or a price that is not ours: nothing');
  ok(rows.has(`trial-reminder:sub_due:${sec(now + 23 * H)}`), 'recorded in billing_events');
  ok(await mod.runTrialReminders(now + 15 * 60_000, fetcher, list, emailOf) === 0 && sent.length === 1, 'next cron pass: not sent twice');
  subs.push(sub('sub_retry', 'u9', now + 10 * H));
  fail = true;
  ok(await mod.runTrialReminders(now, fetcher, list, emailOf) === 0 && !rows.has(`trial-reminder:sub_retry:${sec(now + 10 * H)}`), 'Resend down: not recorded');
  fail = false;
  ok(await mod.runTrialReminders(now + 15 * 60_000, fetcher, list, emailOf) === 1 && sent[sent.length - 1].to === 'u9@ex.com', 'next pass retries it');
  ok(await mod.runTrialReminders(now, fetcher, list, emailOf) === 0, 'a failing account (db error) never stops the pass or the others');
  {
    const d = [sub('sub_dst', 'u13', dst, { metadata: { user_id: 'u13', tz: 'America/New_York' } })];
    const before = sent.length;
    ok(await mod.runTrialReminders(Date.parse('2027-03-14T04:45:00Z'), fetcher, () => (async function* () { yield* d; })(), emailOf) === 0 && sent.length === before, 'daylight saving: the sender waits instead of saying a wrong tomorrow');
  }
  {
    // Trial ends 23:55 Tokyo; the 23:00 run the day before (24 h 55 min left) sends it, saying tomorrow.
    const e = Date.parse('2027-01-02T14:55:00Z');
    const d = [sub('sub_late', 'u14', e)];
    const before = sent.length;
    ok(await mod.runTrialReminders(Date.parse('2027-01-01T14:00:00Z'), fetcher, () => (async function* () { yield* d; })(), emailOf) === 1 && sent.length === before + 1 && sent[before].subject === 'Your Mavya plan starts tomorrow 🎉' && mod.REMINDER_WINDOW_H === 25, 'trial ending just before midnight: sent the day before, as the card screen says');
  }
  subs.push(sub('sub_shop', 'u12', now + 20 * H, { items: { data: [{ price: { id: 'price_p' } }] } }));
  recordFail = true;
  ok(await mod.runTrialReminders(now, fetcher, list, emailOf) === 0 && sent[sent.length - 1].to === 'u12@ex.com' && sent[sent.length - 1].text.includes('Your Mavya Pro plan'), 'switched plan in the trial: the email names their plan; sent but the record failed: not counted');
  recordFail = false;
  const idem = sent[sent.length - 1].idem;
  ok(await mod.runTrialReminders(now + 15 * 60_000, fetcher, list, emailOf) === 1 && sent[sent.length - 1].idem === idem, 'next pass resends with the same Idempotency-Key (Resend drops the copy), then records');

  // Wiring.
  const route = fs.readFileSync('src/app/api/internal/recovery/route.ts', 'utf8');
  ok(/Promise\.allSettled\(\[runRecovery\(\), runTrialReminders\(\)\]\)/.test(route) && route.includes('status: 503'), 'cron runs both; one failing never blocks the other, still reports 503');
  const billing = fs.readFileSync('src/lib/server/billing-state.ts', 'utf8');
  ok(billing.includes('metadata: { user_id: user.id, ...(trial && zone ? { tz: zone } : {}) }') && billing.includes('/^[A-Za-z0-9_+\\-/]{1,64}$/.test(timeZone)'), "checkout saves the buyer's time zone on the trial subscription");
  const flow = fs.readFileSync('src/components/start-flow.tsx', 'utf8');
  ok(flow.includes('[Bell, mailDay, "We email you before your plan starts.", false]') && flow.includes('new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1)'), 'card screen: reminder row on the calendar day before the plan starts (daylight saving safe)');
  const rows3 = flow.slice(flow.indexOf('{(free ? ['), flow.indexOf('] as const : ['));
  ok(!rows3.includes('[MousePointerClick, "Anytime"') && rows3.indexOf('"Today"') < rows3.indexOf('mailDay') && rows3.indexOf('mailDay') < rows3.indexOf('payDay'), 'trial card: Today, reminder, plan day; no Anytime row');
  ok(JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts.test.includes('node scripts/trial-reminder-checks.cjs'), 'wired into npm test');
});
