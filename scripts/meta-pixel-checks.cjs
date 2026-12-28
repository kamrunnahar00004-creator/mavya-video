// Meta Pixel signup tracking (founder 2026-11-07): the Pixel id check, the new-account window, the Europe time-zone
// gate, the dedup event id, the cookie reader, and /auth/continue setting the signup cookie only for a new account
// while keeping its redirects. Offline.
const assert = require('node:assert/strict');
const path = require('node:path');
const { load, loadContinue, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const EXPECTED = 36;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.equal(a, b, msg); };

const globals = { crypto: globalThis.crypto, Uint8Array, Array };
const px = load('src/lib/meta-pixel.ts', {}, {}, globals);

finish('meta-pixel-checks', EXPECTED, () => checks, async () => {
  // Pixel id: digits only (it goes into an inline script).
  eq(px.pixelId(' 1234567890123456 '), '1234567890123456', 'trimmed numeric id accepted');
  eq(px.pixelId(undefined), null, 'unset id: Pixel off');
  eq(px.pixelId(''), null, 'empty id: Pixel off');
  eq(px.pixelId('123");alert(1);//'), null, 'script injection rejected');

  // New-account window.
  const now = Date.parse('2026-11-07T12:00:00Z');
  ok(px.isNewSignup('2026-11-07T11:59:30Z', now), 'created 30 s ago: new');
  ok(px.isNewSignup('2026-11-07T11:50:00Z', now), 'created exactly 10 min ago: new');
  ok(!px.isNewSignup('2026-11-07T11:49:59Z', now), 'created over 10 min ago: returning login');
  ok(!px.isNewSignup('2026-11-02T01:45:00Z', now), 'old account: not new');
  ok(px.isNewSignup('2026-11-07T12:00:30Z', now), 'small clock skew still new');
  ok(!px.isNewSignup('2026-11-07T13:00:00Z', now), 'far-future time: not new');
  ok(!px.isNewSignup(undefined, now) && !px.isNewSignup('garbage', now), 'missing or bad time: not new');

  // Europe gate.
  ok(px.pixelAllowed('America/New_York') && px.pixelAllowed('America/Los_Angeles'), 'US: Pixel on');
  ok(px.pixelAllowed('Asia/Tokyo') && px.pixelAllowed('Asia/Dhaka'), 'Asia: Pixel on');
  ok(!px.pixelAllowed('Europe/London') && !px.pixelAllowed('Europe/Berlin') && !px.pixelAllowed('Europe/Zurich'), 'UK, EU, CH: Pixel off');
  ok(!px.pixelAllowed('Atlantic/Canary') && !px.pixelAllowed('Atlantic/Reykjavik'), 'EEA islands: Pixel off');
  ok(!px.pixelAllowed(undefined) && !px.pixelAllowed(''), 'unknown time zone: Pixel off');

  // Event id: stable per account, different across accounts, no raw user id.
  const uid = 'c4d71805-588e-4af9-acf0-d42b7eb80941';
  const a = await px.signupEventId(uid), b = await px.signupEventId(uid), c = await px.signupEventId('d9e20ba7-f9ee-4e2b-8942-f22f1a5521e1');
  ok(/^signup-[0-9a-f]{24}$/.test(a) && a === b, 'event id stable and well-formed');
  ok(a !== c && !a.includes('c4d71805'), 'event id differs per account and hides the user id');

  // Cookie reader.
  eq(px.readSignupCookie(`foo=1; mv_signup=${a}; bar=2`), a, 'cookie found among others');
  eq(px.readSignupCookie(`mv_signup=${a}`), a, 'cookie alone');
  eq(px.readSignupCookie('mv_signup=<script>'), null, 'foreign value ignored');
  eq(px.readSignupCookie('xmv_signup=signup-' + 'a'.repeat(24)), null, 'similar cookie name ignored');

  // /auth/continue: cookie only for a new account, redirects unchanged.
  const nextServer = require('next/server');
  const welcomed = [];
  async function run(user, plan) {
    const route = loadContinue( {
      'next/server': { ...nextServer, after: (fn) => welcomed.push(fn) },
      '@/lib/server/welcome-email': { sendWelcome: async (u) => u.id },
      '@/lib/first-touch': { SOURCE_COOKIE: 'mavya_src', readSource: () => null, beforeSignup: () => false, sourceFromSearch: () => null },
      '@/lib/server/signup-source': { saveSource: async () => true },
      '@/lib/server/meta-capi': { PIXEL_OK_COOKIE: 'mv_px', clientIp: () => null, fbcFrom: () => null, sendCapi: async () => 'capi' },
      '@/lib/auth-next': { safeNext: (n) => n || '/studio' },
      '@/lib/server/usage': { allowance: async () => (plan ? { plan: 'starter', limit: 10 } : { plan: null, limit: 0 }) },
      '@/lib/supabase/server': { getSessionUser: async () => user },
      '@/lib/server/billing-state': { billingRow: async () => null },
      '@/lib/meta-pixel': px,
    }, {}, globals);
    return route.GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=%2Fstudio'));
  }
  const fresh = { id: uid, created_at: new Date(Date.now() - 20_000).toISOString() };
  const old = { id: uid, created_at: '2026-10-01T00:00:00Z' };
  const r1 = await run(fresh, false);
  eq(r1.headers.get('location'), 'https://mavya.app/start', 'new account without a plan goes to /start (founder 2026-12-12)');
  ok((r1.headers.get('set-cookie') || '').includes(`mv_signup=${a}`), 'new account gets the signup cookie');
  const r2 = await run(old, true);
  ok(r2.headers.get('location') === 'https://mavya.app/studio' && !(r2.headers.get('set-cookie') || '').includes('mv_signup'), 'returning login: no cookie, normal redirect');
  const r3 = await run(null, false);
  ok(r3.headers.get('location').startsWith('https://mavya.app/?auth=login&next=') && !(r3.headers.get('set-cookie') || '').includes('mv_signup'), 'signed out: login, no cookie');
  // Welcome email (founder 2026-11-26): queued once, only for the new account, after the response.
  ok(welcomed.length === 2 && await welcomed[0]() === uid && await welcomed[1]() === 'capi', 'only a new account gets the welcome email and the server signup event, both after the redirect (founder 2026-12-06)');

  // StartTrial / Subscribe for paid ads (founder 2026-11-26).
  const eid = await px.conversionEventId('cs_test_abc');
  ok(/^checkout-[0-9a-f]{24}$/.test(eid) && eid === await px.conversionEventId('cs_test_abc') && eid !== await px.conversionEventId('cs_test_abd'), 'one event id per Checkout Session: a reload never counts twice');
  const raw = px.conversionCookie({ kind: 'trial', eventId: eid, value: 29, currency: 'usd' });
  ok(JSON.stringify(px.readConversionCookie(`a=1; ${px.CONVERSION_COOKIE}=${raw}; b=2`)) === JSON.stringify({ kind: 'trial', eventId: eid, value: 29, currency: 'USD' }), 'a trial cookie reads back: StartTrial, $29');
  ok(px.readConversionCookie(`${px.CONVERSION_COOKIE}=${encodeURIComponent(px.conversionCookie({ kind: 'subscribe', eventId: eid, value: 59.5, currency: 'usd' }))}`)?.kind === 'subscribe', 'an encoded cookie (| as %7C) reads too');
  ok(px.readConversionCookie(`${px.CONVERSION_COOKIE}=trial|checkout-xyz|29|USD`) === null && px.readConversionCookie(`${px.CONVERSION_COOKIE}=refund|${eid}|29|USD`) === null, 'anything else is ignored');
  const ret = require('node:fs').readFileSync('src/app/checkout/return/route.ts', 'utf8');
  ok(ret.indexOf('response.cookies.set(CONVERSION_COOKIE') > ret.indexOf('withBillingLock') && /\["trialing", "active"\]\.includes\(sub\.status\)/.test(ret), 'set only after Stripe confirms the buyer\'s own checkout and the subscription is recorded');
  ok(/const kind = sub\.trial_end \? "trial" : "subscribe";/.test(ret) && /session\.created < 3600/.test(ret), 'a trial checkout is always StartTrial, and an old return link opened later sends nothing (no double count)');
  ok(/ZERO_DECIMAL\.has\(currency\.toLowerCase\(\)\) \? 1 : 100/.test(ret) && /"jpy"/.test(ret), 'values right for zero-decimal currencies too');
  const comp = require('node:fs').readFileSync('src/components/meta-pixel.tsx', 'utf8');
  ok(/"StartTrial"/.test(comp) && /eventID: conversion\.eventId/.test(comp) && comp.indexOf('readConversionCookie(document.cookie)') < comp.indexOf('if (!allowed) return;'), 'fired once with its id, and the cookie is deleted even where the Pixel may not run (EU)');
  ok(/<Suspense fallback=\{null\}><MetaPixel id=\{META_PIXEL_ID\} \/><\/Suspense>/.test(require('node:fs').readFileSync('src/app/layout.tsx', 'utf8')), 'the Pixel sits in its own Suspense (with the id set the build failed: usePathname outside Suspense)');
});
