// Signup source (founder 2026-11-27, paid Meta ads): the ad's codes from the first tagged visit are kept in a cookie and
// saved on the new account, so ad signups can be told apart from post signups. Offline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
let checks = 0;
const ok = (c, m) => { checks++; assert.ok(c, m); };
const eq = (a, b, m) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), m); };

const ft = load('src/lib/first-touch.ts', {}, {}, { URLSearchParams, decodeURIComponent, encodeURIComponent, Date, JSON });
const now = new Date('2026-11-27T12:00:00Z');

finish('signup-source-checks', 29, () => checks, async () => {
  const s = ft.sourceFromSearch('?utm_source=meta&utm_medium=paid&utm_campaign=Mavya%20%7C%20Signups%20%7C%20Nov%2027&utm_content=500%20users%20reel%20v1&fbclid=IwAR0abc-123_x', now);
  const big = ft.sourceFromSearch('?' + ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id'].map(k => k + '=' + encodeURIComponent('日本'.repeat(50))).join('&') + '&fbclid=' + 'f'.repeat(200), now);
  const bigCookie = ft.writeSource(big);
  ok(bigCookie.length <= 3000 && ft.readSource(bigCookie).fbclid === 'f'.repeat(200) && ft.readSource(bigCookie).utm_source.length > 0, 'long non-Latin names: cookie stays under the browser limit, fbclid kept whole');
  eq(s, { at: '2026-11-27T12:00:00.000Z', utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'Mavya | Signups | Nov 27', utm_content: '500 users reel v1', fbclid: 'IwAR0abc-123_x' }, 'the ad\'s codes from the landing page, campaign and ad names kept readable');
  eq(ft.sourceFromSearch('?auth=signup&next=%2Fvideos', now), null, 'a visit without ad codes sets nothing');
  eq(ft.sourceFromSearch('', now), null, 'no query: nothing');
  eq(ft.sourceFromSearch('?utm_source=%3Cscript%3Ealert(1)%3C%2Fscript%3E', now).utm_source, 'scriptalert1script', 'markup is stripped');
  ok(ft.sourceFromSearch('?fbclid=' + 'a'.repeat(500), now).fbclid.length === 200 && ft.sourceFromSearch('?utm_source=' + 'b'.repeat(500), now).utm_source.length === 100, 'values are capped (cookie size)');
  eq(ft.readSource(ft.writeSource(s)), s, 'cookie round trip');
  eq(ft.readSource('not json'), null, 'garbage cookie: ignored');
  eq(ft.readSource(encodeURIComponent(JSON.stringify({ utm_source: 'meta' }))), null, 'no time: ignored');
  eq(ft.readSource(encodeURIComponent(JSON.stringify({ at: 'x', utm_source: 'meta' }))), null, 'bad time: ignored');
  eq(ft.readSource(encodeURIComponent(JSON.stringify({ at: now.toISOString(), evil: 'x', utm_source: 'meta' }))), { at: now.toISOString(), utm_source: 'meta' }, 'unknown keys dropped');

  // Saving on the account: once, merged, never failing signup.
  const calls = [];
  const db = (meta, fail) => ({ auth: { admin: {
    getUserById: async (id) => ({ data: { user: { id, app_metadata: meta } }, error: null }),
    updateUserById: async (id, body) => { calls.push([id, body]); return { error: fail ? { status: 500 } : null }; },
  } } });
  const save = load('src/lib/server/signup-source.ts', { '@/lib/supabase/server': { createSupabaseAdminClient: () => null } }).saveSource;
  eq(await save('u1', s, db({ provider: 'google' })), true, 'new account: saved');
  eq(calls[0], ['u1', { app_metadata: { signup_source: s } }], 'only signup_source is written (provider info kept by the merge)');
  eq(await save('u2', s, db({ signup_source: { at: 'old' } })), false, 'already has one: kept, never overwritten');
  eq(await save('u3', s, db({}, true)), false, 'a failed save never throws (signup goes on)');

  const route = fs.readFileSync('src/app/auth/continue/route.ts', 'utf8');
  ok(/isNewSignup\(user\.created_at, Date\.now\(\)\)\)[\s\S]*const cookie = readSource\(request\.cookies\.get\(SOURCE_COOKIE\)\?\.value\);[\s\S]*const source = cookie && beforeSignup\(cookie, user\.created_at\) \? cookie : cookie \? null : sourceFromSearch\(new URL\(request\.url\)\.search, new Date\(user\.created_at\)\);\s*if \(source\) after\(\(\) => saveSource\(user\.id, source\)\)/.test(route) && !/SOURCE_COOKIE, ""/.test(route), 'only a brand-new account; the cookie wins (only a visit made before it existed); no cookie: the codes in the link; after the redirect; cookie kept so a failed save can retry');
  eq([ft.beforeSignup({ at: '2026-11-27T12:00:00Z' }, '2026-11-27T12:05:00Z'), ft.beforeSignup({ at: '2026-11-27T12:10:00Z' }, '2026-11-27T12:05:00Z')], [true, false], 'a tagged visit after the account was made never counts');
  eq(ft.sourceFromSearch('?utm_campaign=%E6%97%A5%E6%9C%AC%E3%82%AD%E3%83%A3%E3%83%B3%E3%83%9A%E3%83%BC%E3%83%B3&utm_id=120200', now), { at: now.toISOString(), utm_campaign: '日本キャンペーン', utm_id: '120200' }, 'non-Latin campaign names and utm_id kept');
  const comp = fs.readFileSync('src/components/first-touch.tsx', 'utf8');
  ok(/if \(document\.cookie\.split\("; "\)\.some\(\(c\) => c\.startsWith\(`\$\{SOURCE_COOKIE\}=`\)\)\) return;\s*const secure[\s\S]*document\.cookie = `\$\{SOURCE_COOKIE\}=[\s\S]*if \(!hasSessionCookie/.test(comp) && /\}, \[pathname, query\]\);/.test(comp) && /<FirstTouch \/>/.test(fs.readFileSync('src/app/layout.tsx', 'utf8')), 'first tagged visit wins (never overwritten), on every page; a page that already had the cookie never late-saves (no race with sign-up\'s save, which has the fbclid)');

  // Late save (founder 2026-12-12): Facebook's in-app browser lost the cookie before sign-up, then put the UTMs back on /pricing.
  const T = Date.parse('2026-12-10T13:52:00Z');
  eq([ft.lateSaveOk('2026-12-10T13:52:00Z', T + 60_000), ft.lateSaveOk('2026-12-10T13:52:00Z', T + 29 * 60_000), ft.lateSaveOk('2026-12-10T13:52:00Z', T + 31 * 60_000), ft.lateSaveOk('2026-12-10T13:52:00Z', T - 5 * 60_000), ft.lateSaveOk(undefined, T), ft.lateSaveOk('nope', T)], [true, true, false, false, false, false], 'late save only within 30 min after the account was made; bad or missing times never');
  eq([ft.hasSessionCookie('a=1; sb-abcd123-auth-token=base64-x'), ft.hasSessionCookie('sb-abcd123-auth-token.0=x; b=2'), ft.hasSessionCookie('mavya_src=1; sb-abcd123-auth-token-code-verifier=x'), ft.hasSessionCookie('xsb-abcd-auth-token=1'), ft.hasSessionCookie('')], [true, true, false, false, false], 'signed in = the Supabase session cookie (also split in parts); the sign-in code cookie or look-alikes are not');
  const fbPricing = '?utm_term=120252868772560503&utm_source=meta&utm_medium=paid&utm_id=120252868772550503&utm_campaign=Mavya%2B%7C%2BSignups%2B%7C%2BNov%2B27&utm_content=500%2Busers%2Breel%2Bv1';
  eq(ft.sourceFromSearch(fbPricing, now).utm_source, 'meta', 'the exact /pricing link Facebook put back (lost signup 83e38b0e) is read as Meta');
  eq([ft.adQuery('?next=%2Fstudio&code=abc&utm_source=meta&fbclid=F1&evil=1'), ft.adQuery('?next=%2Fstudio&code=abc'), ft.adQuery('?utm_source=' + 'x'.repeat(500)).length < 230], ['utm_source=meta&fbclid=F1', null, true], 'only the ad codes are passed along a redirect (never the sign-in code), capped');

  const late = (user, saved) => load('src/app/api/signup-source/route.ts', {
    'next/server': { after: (fn) => fn() },
    '@/lib/supabase/server': { getSessionUser: async () => user },
    '@/lib/first-touch': ft,
    '@/lib/server/signup-source': { saveSource: async (id, src) => { saved.push([id, src.utm_source]); return true; } },
  }, {}, { Date }).POST;
  const req = (search) => new Request('https://mavya.app/api/signup-source', { method: 'POST', body: JSON.stringify({ search }) });
  const fresh = new Date(Date.now() - 2 * 60_000).toISOString();
  const runs = [];
  for (const [user, search] of [
    [{ id: 'new', created_at: fresh, app_metadata: { provider: 'google' } }, fbPricing],
    [null, fbPricing],
    [{ id: 'old', created_at: new Date(Date.now() - 3 * 3600_000).toISOString(), app_metadata: {} }, fbPricing],
    [{ id: 'has', created_at: fresh, app_metadata: { signup_source: { at: 'x', utm_source: 'youtube' } } }, fbPricing],
    [{ id: 'none', created_at: fresh, app_metadata: {} }, '?next=%2Fstudio'],
  ]) { const saved = []; const res = await late(user, saved)(req(search)); runs.push([res.status, saved]); }
  eq(runs, [[204, [['new', 'meta']]], [204, []], [204, []], [204, []], [204, []]], 'late save: only a fresh account with no source and real ad codes; signed out, old account, existing source or no codes save nothing');
  const bad = []; const r = await late({ id: 'n', created_at: fresh, app_metadata: {} }, bad)(new Request('https://mavya.app/api/signup-source', { method: 'POST', body: 'not json' }));
  eq([r.status, bad], [204, []], 'garbage body: nothing saved, never an error');

  ok(/if \(!hasSessionCookie\(document\.cookie\) \|\| sessionStorage\.getItem\(LATE_KEY\)\) return;\s*sessionStorage\.setItem\(LATE_KEY, "1"\);\s*void fetch\("\/api\/signup-source"/.test(comp), 'page side: asks only when signed in, once per tab (signed-out ad visitors never call the server)');
  // /auth/continue end to end with the real first-touch module: the lost-cookie signup is saved from the link's codes.
  const nextServer = require('next/server');
  const px = load('src/lib/meta-pixel.ts', {}, {}, { Date, JSON, crypto: globalThis.crypto, TextEncoder });
  async function cont(url, cookie) {
    const saved = [];
    const route = load('src/app/auth/continue/route.ts', {
      'next/server': { ...nextServer, after: (fn) => { const p = fn(); return p; } },
      '@/lib/server/welcome-email': { sendWelcome: async () => true },
      '@/lib/first-touch': ft,
      '@/lib/server/signup-source': { saveSource: async (id, src) => { saved.push([id, src.utm_source, src.at]); return true; } },
      '@/lib/server/meta-capi': { PIXEL_OK_COOKIE: 'mv_px', clientIp: () => null, fbcFrom: () => null, sendCapi: async () => 'capi' },
      '@/lib/auth-next': { safeNext: (n) => n || '/studio' },
      '@/lib/server/usage': { allowance: async () => ({ plan: null, limit: 0 }) },
      '@/lib/supabase/server': { getSessionUser: async () => ({ id: 'u9', email: 'a@b.c', created_at: fresh }) },
      '@/lib/server/billing-state': { billingRow: async () => null },
      '@/lib/meta-pixel': px,
    }, {}, { Date, JSON, URLSearchParams, decodeURIComponent, encodeURIComponent, TextEncoder, crypto: globalThis.crypto });
    const req = new nextServer.NextRequest(url, cookie ? { headers: { cookie } } : undefined);
    const res = await route.GET(req);
    await new Promise((r) => setTimeout(r, 0));
    return [res.headers.get('location'), saved];
  }
  const [loc1, s1] = await cont('https://mavya.app/auth/continue?next=%2Fstudio&utm_source=meta&utm_medium=paid');
  eq([loc1, s1.map(x => x.slice(0, 2)), s1[0] && s1[0][2] === new Date(fresh).toISOString()], ['https://mavya.app/pricing', [['u9', 'meta']], true], 'no cookie, codes in the link: saved as Meta (dated at signup), still goes to Pricing');
  const yt = encodeURIComponent(JSON.stringify({ at: new Date(Date.now() - 5 * 60_000).toISOString(), utm_source: 'youtube' }));
  const [, s2] = await cont('https://mavya.app/auth/continue?next=%2Fstudio&utm_source=meta', `mavya_src=${yt}`);
  eq(s2.map(x => x.slice(0, 2)), [['u9', 'youtube']], 'cookie from before signup wins over codes in the link');
  const cb = fs.readFileSync('src/app/auth/callback/route.ts', 'utf8');
  ok(/const ad = adQuery\(request\.nextUrl\.search\);[\s\S]*\/auth\/continue\?next=\$\{encodeURIComponent\(next\)\}\$\{ad \? `&\$\{ad\}` : ""\}/.test(cb), 'Google callback passes the ad codes on to /auth/continue');
});
