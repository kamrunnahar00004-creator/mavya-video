// Follow-up emails (founder 2026-11-27; every signup since 2026-12-02; two series since 2026-12-28): "checkout" for
// people who opened the Stripe card page and left (1 h, 1 day, 3 days after it expired), "signup" for people who never
// opened it (from signup + 1 h). Each email once PER PERSON, never to someone with a plan, a used trial, an admin
// account, an account being deleted, or who unsubscribed; one person's failure never stops the others.
// Offline: Stripe, Supabase and Resend are stubs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const EXPECTED = 46;
const tpl = load('src/lib/recovery-email.ts');
const H = 3600_000;
const LINK = 'https://mavya.app/start';
const STOP = 'https://mavya.app/api/email/stop?u=a&t=b';

finish('recovery-email-checks', EXPECTED, () => checks, async () => {
  const exp = Date.parse('2026-11-27T00:00:00Z');
  ok(tpl.dueStep(exp, exp + 10 * 60_000) === 0 && tpl.dueStep(exp, exp + 25 * H) === 1 && tpl.dueStep(exp, exp + 73 * H) === 2, 'email 1 at the start, 2 at a day, 3 at 3 days');
  ok(tpl.dueStep(exp, exp - 60_000) === null && tpl.dueStep(exp, exp + 50 * H) === null && tpl.dueStep(exp, exp + 97 * H) === null && tpl.STEP_HOURS.length === 3, 'nothing before, between steps, or after the third email');

  const A = [0, 1, 2].map((i) => tpl.recoveryEmail('checkout', i, LINK, STOP));
  const B = [0, 1, 2].map((i) => tpl.recoveryEmail('signup', i, LINK, STOP, true));
  const B0 = tpl.recoveryEmail('signup', 0, LINK, STOP, false);
  const every = [...A, ...B, B0];
  { const all = JSON.stringify(every); ok(all.includes('And you try it for 7 days for $0.') && all.includes('$0 today. 7 days free.') && !/3 days|3 free days/.test(all), 'emails say the 7 day trial, never 3 days (founder 2026-12-31)'); }
  ok(JSON.stringify(A.map((m) => m.subject)) === JSON.stringify(['i saved your picks', '$500 a video vs $29 a month', 'one word?']), 'checkout series: card worry, price worry, one-word question');
  ok(JSON.stringify(B.map((m) => m.subject)) === JSON.stringify(['your hook is one tap away', 'how i got 582 users from 1 reel', 'what were you hoping for?']) && B0.subject === 'pick a hook in 1 minute', 'signup series: what they get (picked or not), proof story, what they hoped for');
  ok(A[0].text.includes('- Today you pay $0.\n- We make your hook right away.\n- The day before your plan starts, we email you.\n- Don\'t love it? Cancel in Settings before then and pay nothing.') && A[0].html.includes('<ul'), 'A1: the four plain facts about the card, as a list');
  ok(A[0].text.includes("My app's plain demo got 113 views. Then I made a reel that starts with a viral hook. It got 20.2k views and 582 users.") && !/same demo/i.test(every.map((m) => m.text).join('')), 'A1 proof: true before and after, never "same demo"');
  ok(A[1].text.includes('"Every UGC creator I contacted either ghosted me or quoted $500+ per video."') && A[1].text.includes('Mavya is $29 a month.'), 'A2: a real founder quote against the price');
  ok(B[1].text.includes('So I found a reel with 443K views') && !/5M|5\.6M/.test(every.map((m) => m.subject + m.text).join('')), 'B2: 443K, the reel the 20.2k one was remade from (never 5M)');
  ok(B[1].html.includes('src="https://mavya.app/email/before-after.gif"') && every.filter((m) => m.html.includes('.gif')).length === 1 && fs.statSync('public/email/before-after.gif').size < 1024 * 1024, 'only the proof story has the before/after GIF (under 1 MB)');
  const pitch = [A[0], A[1], B[0], B[1], B0];
  ok(pitch.every((m) => m.html.includes(`href="${LINK}"`) && m.text.includes(LINK)) && [A[0], A[1], B[0], B[1]].every((m) => m.html.includes('Make my hook &rarr;')) && B0.html.includes('Pick my hook &rarr;'), 'every pitch email: one button to /start (their saved picks), named for the outcome');
  ok([A[2], B[2]].every((m) => !m.html.includes('href="https://mavya.app/start"') && !m.html.includes('&rarr;') && m.text.includes('I read every reply.') && m.text.includes('\n\nFarhan\n\n')), 'the questions: no button, no pitch, signed Farhan');
  ok(A[2].html.includes('<strong>price</strong>, <strong>card</strong>, <strong>not sure</strong>, or <strong>later</strong>') && A[2].text.includes('price, card, not sure, or later'), 'A3: four one-word answers, bold in HTML, plain in text');
  ok(every.every((m) => m.html.includes('Unsubscribe') && m.text.includes(`Unsubscribe: ${STOP}`)), 'every email has a working unsubscribe link');
  ok(every.every((m) => /display:none[^>]*>[^<]{10,}<\/div>/.test(m.html)), 'every email has preview text');
  const words = every.map((m) => m.subject + m.html + m.text).join('');
  ok(!/[\u2013\u2014]/.test(words) && !/publish-ready/i.test(words), 'no em or en dashes');
  ok(!/\b\d+\s*hooks?\b/i.test(words) && !/\d+\s*[×x]\s*\d+/.test(words) && !/go(ing)? viral/i.test(words), 'no hook counts, no "10 x 10", no go-viral promise');
  ok(!/hook is (ready|done)\b/i.test(words) && !/your hook is ready/i.test(words), 'never claims a hook exists before it is made');
  ok(tpl.recoveryEmail('checkout', 0, 'https://x.co/?a="><script>', 's').html.includes('&#34;&#62;&#60;script&#62;'), 'link escaped in HTML');

  // runRecovery with stubs.
  const rows = new Set();
  const checkouts = {};
  const signupUsers = [];
  const supabase = { createSupabaseAdminClient: () => ({ auth: { admin: { listUsers: async () => ({ data: { users: signupUsers }, error: null }) } }, from: (table) => {
    let id = null, user = null;
    const q = {
      upsert(row) { rows.add(row.id); return Promise.resolve({ error: null }); },
      select() { return q; },
      eq(col, v) { if (col === 'id') id = v; if (col === 'user_id') user = v; return q; },
      limit: async () => (table === 'billing_checkouts' ? { data: checkouts[user] ? [checkouts[user]] : [], error: null } : { data: rows.has(id) ? [{ id }] : [], error: null }),
    };
    return q;
  } }) };
  const subs = new Set(), usedTrial = new Set(), closing = new Set(), picks = new Set();
  const mod = load('src/lib/server/checkout-recovery.ts', {
    '@/lib/server/stripe': { stripe: () => { throw Error('use list stub'); } },
    '@/lib/server/usage': { subscriptionOf: async (u) => (subs.has(u) ? { plan: 'pro' } : null) },
    '@/lib/server/billing-state': { trialEligible: async () => true }, '@/lib/server/account-state': { accountClosing: async () => false },
    '@/lib/server/onboarding': { readPicks: async (u) => { if (u === BROKEN) throw Error('db down'); return picks.has(u) ? { at: 'x' } : null; } },
    '@/lib/supabase/server': supabase, '@/lib/recovery-email': tpl, 'node:crypto': require('node:crypto'),
  }, { RESEND_API_KEY: 'k', SUPABASE_SERVICE_ROLE_KEY: 'service-key', ADMIN_USER_IDS: 'adadadad-0000-0000-0000-000000000000' });
  const gate = {
    subscribed: async (u) => subs.has(u),
    eligible: async (u) => { if (u === BOOM) throw Error('db down'); return !usedTrial.has(u); },
    closing: async (u) => closing.has(u),
  };
  const u = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
  const [U1, U2, U3, U4, U5, U6, U7, U8, BOOM] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(u);
  const BROKEN = u('b');
  const ADMIN = 'adadadad-0000-0000-0000-000000000000';
  const sec = (ms) => Math.floor(ms / 1000);
  const now = exp + 30 * 60_000;
  const sess = (id, user, status, created) => ({ id, client_reference_id: user, mode: 'subscription', status, payment_status: 'unpaid', created: sec(created), expires_at: sec(created + H), customer_details: { email: `${user.slice(0, 2)}@ex.com` } });
  const sessions = [
    sess('cs_a', U1, 'expired', exp - H),
    sess('cs_b_old', U2, 'expired', exp - H - 60_000), sess('cs_b_new', U2, 'open', exp),
    sess('cs_c', U3, 'expired', exp - H),
    sess('cs_d', U4, 'expired', exp - H),
    sess('cs_e', U5, 'expired', exp - H),
    sess('cs_f', U6, 'expired', exp - H),
    sess('cs_g', U7, 'expired', exp - H),
    sess('cs_h', ADMIN, 'expired', exp - H),
    sess('cs_boom', BOOM, 'expired', exp - H),
  ];
  checkouts[U5] = { session_id: 'cs_e_newer', created_at: new Date(exp).toISOString() };
  const list = () => (async function* () { yield* sessions; })();
  const sent = [];
  let fail = false;
  const fetcher = async (url, init) => { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, idem: init.headers['idempotency-key'], html: b.html }); return new Response('{}', { status: fail ? 500 : 200 }); };
  const run = (t, l = list) => mod.runRecovery(t, fetcher, l, async function* () { yield* signupUsers; }, gate);
  subs.add(U3);
  usedTrial.add(U6);
  closing.add(U7);
  await mod.stopRecovery(U4);
  const n = await run(now);
  ok(n === 1 && sent.length === 1 && sent[0].to === '11@ex.com' && sent[0].subject === 'i saved your picks', 'one email: U1 gets A1');
  ok(!sent.some((s) => ['22@ex.com', '55@ex.com'].includes(s.to)), 'came back (a newer checkout, in Stripe or just opened): nothing');
  ok(!sent.some((s) => ['33@ex.com', '44@ex.com'].includes(s.to)), 'has a plan, or unsubscribed: nothing');
  ok(!sent.some((s) => s.to === '66@ex.com'), 'already used the trial (former trial or paid account): never offered a trial');
  ok(!sent.some((s) => s.to === '77@ex.com'), 'account being deleted: nothing');
  ok(!sent.some((s) => s.to === 'ad@ex.com'), 'admin or founder account: nothing');
  ok(!sent.some((s) => s.to === '99@ex.com') && sent.some((s) => s.to === '11@ex.com'), "one person's database error never stops the others");
  ok(sent[0].html.includes(`href="${LINK}"`) && !sent[0].html.includes('checkout.stripe.com') && sent[0].idem === `recovery:user:${U1}:checkout:0`, 'button opens /start (own checks); Resend key per person, series and step');
  ok(await run(now + 5 * 60_000) === 0 && sent.length === 1, 'the next cron pass sends nothing again');
  ok(await run(exp + 25 * H) === 1 && sent[1].subject === '$500 a video vs $29 a month', 'a day later: A2');
  fail = true;
  ok(await run(exp + 73 * H) === 0 && !rows.has(`recovery:user:${U1}:checkout:2`), 'Resend down: not recorded');
  fail = false;
  ok(await run(exp + 74 * H) === 1 && sent[sent.length - 1].subject === 'one word?' && sent[sent.length - 1].idem === `recovery:user:${U1}:checkout:2`, 'next pass retries A3 with the same key');
  {
    // A second checkout a week later: the series does not start again (Codex 2026-12-28).
    const later = exp + 7 * 24 * H;
    const again = [sess('cs_a2', U1, 'expired', later - H)];
    const before = sent.length;
    ok(await run(later + 10 * 60_000, () => (async function* () { yield* again; })()) === 0 && sent.length === before, 'a second abandoned checkout: no repeat of emails already sent');
  }
  {
    // Sent under the old keys before 2026-12-28: not sent again.
    const U = u('c');
    rows.add('recovery:cs_old:0');
    const old = [sess('cs_old', U, 'expired', exp - H)];
    ok(await run(now, () => (async function* () { yield* old; })()) === 0, 'a step sent under the old per-checkout key is not sent again');
  }

  // Signed up, never opened checkout: the signup series.
  const su = exp + 400 * H;
  const V1 = u('d'), V2 = u('e'), V3 = u('f'), V4 = u('a');
  const acct = (id, at) => ({ id, email: `${id.slice(0, 2)}@ex.com`, created_at: new Date(at).toISOString() });
  signupUsers.push(acct(V1, su - 2 * H), acct(V2, su - 2 * H), acct(V3, su - 30 * 24 * H), acct(V4, su - 2 * H));
  picks.add(V1);
  checkouts[V2] = { session_id: 'cs_v2', created_at: new Date(su - H).toISOString() };
  let before = sent.length;
  const first = await run(su);
  const got = sent.slice(before);
  ok(first === 2 && got.map((m) => m.to).sort().join() === 'aa@ex.com,dd@ex.com' && got.every((m) => /^recovery:user:.{36}:signup:0$/.test(m.idem)), 'signed up an hour+ ago, never opened checkout: B1, once per person');
  ok(got.find((m) => m.to === 'dd@ex.com').subject === 'your hook is one tap away' && got.find((m) => m.to === 'aa@ex.com').subject === 'pick a hook in 1 minute', 'picked a hook and a face: "one tap away"; did not: "pick a hook"');
  ok(!got.some((m) => ['ee@ex.com', 'ff@ex.com'].includes(m.to)), 'opened a checkout, or signed up a month ago: nothing from the signup series');
  ok(await run(su + 5 * 60_000) === 0, 'the next pass sends nothing again');
  {
    // Picks unreadable: the "pick a hook" copy, never "your picks are saved" (Codex 2026-12-28).
    signupUsers.push(acct(BROKEN, su - 2 * H));
    const b4 = sent.length;
    ok(await run(su + 10 * 60_000) === 1 && sent[b4].to === 'bb@ex.com' && sent[b4].subject === 'pick a hook in 1 minute', 'picks unreadable: the pick-a-hook email');
  }
  // V4 opens a checkout that expires: it moves to the checkout series (A1 is new to them), and B stops.
  sessions.push(sess('cs_v4', V4, 'expired', su));
  checkouts[V4] = { session_id: 'cs_v4', created_at: new Date(su).toISOString() };
  before = sent.length;
  ok(await run(su + H + 10 * 60_000) === 1 && sent[before].to === 'aa@ex.com' && sent[before].subject === 'i saved your picks', 'signup moves to checkout: the card email goes out');
  before = sent.length;
  ok(await run(su + 24 * H) === 2 && sent.slice(before).map((m) => `${m.to} ${m.subject}`).sort().join() === 'bb@ex.com how i got 582 users from 1 reel,dd@ex.com how i got 582 users from 1 reel', 'a day later: B2 to the signups only (V4 is in the checkout series now)');
  before = sent.length;
  ok(await run(su + 72.5 * H) === 2 && sent.slice(before).every((m) => m.subject === 'what were you hoping for?' && !m.html.includes('&rarr;')), 'day 3: the plain question');

  const t = mod.stopToken(U1);
  ok(mod.validStop(U1, t) && !mod.validStop(U2, t) && !mod.validStop(U1, '0'.repeat(32)) && !mod.validStop('x', t), 'unsubscribe link is signed per user');
  ok(!/after_expiration/.test(fs.readFileSync('src/lib/server/billing-state.ts', 'utf8')), 'checkout creation unchanged (no Stripe recovery link: it would skip Mavya\'s checks)');
  const stop = fs.readFileSync('src/app/api/email/stop/route.ts', 'utf8');
  ok(/export async function GET[\s\S]*?<form method="post">/.test(stop) && /export async function POST[\s\S]*?stopRecovery\(user\)/.test(stop) && !/export async function GET[\s\S]*?stopRecovery\(user\)[\s\S]*?export async function POST/.test(stop), 'opening the link only shows a button; the POST unsubscribes (scanners cannot)');
  const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  ok(vercel.crons.some((c) => c.path === '/api/internal/recovery' && c.schedule === '*/15 * * * *') && /"\/api\/internal\/recovery", "\/api\/email\/stop"/.test(fs.readFileSync('src/lib/supabase/session.ts', 'utf8')), 'cron every 15 minutes; cron and unsubscribe reachable without sign-in');
  const contact = fs.readFileSync('src/app/api/contact/route.ts', 'utf8');
  ok(!/res\.text\(\)/.test(contact) && /"idempotency-key": `contact\//.test(contact) && !/Sent: \$\{entry\.at\}/.test(contact), "contact form: logs a status only (Resend's reply can hold the address); a retried message is the same email, so it goes once");
});
