// Founder 2026-12-13: sign-in moves from the first step to the Generate hook tap. Signed-out visitors open /start, pick
// their app, a viral hook and a face, and the Google popup opens at Generate hook (or at Use your own photo, which needs
// an account). Their picks wait on the device through the sign-in and the flow goes on by itself. Offline: every
// database, storage and auth call is a stub.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
let checks = 0;
const ok = (c, m) => { checks++; assert.ok(c, m); };
const eq = (a, b, m) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), m); };
const read = (f) => fs.readFileSync(f, 'utf8');

finish('signin-later-checks', 51, () => checks, async () => {
  // 1. Picks waiting through the sign-in.
  const { takePending, pendingNext, PENDING_MS } = load('src/lib/start-pending.ts');
  { const { isAuthCookie } = load('src/lib/auth-cookie.ts');
    ok(isAuthCookie('sb-abcd1234-auth-token') && isAuthCookie('sb-abcd1234-auth-token.0') && isAuthCookie('sb-abcd1234-auth-token.12') && !isAuthCookie('sb-abcd1234-auth-token-code-verifier') && !isAuthCookie('_clck') && !isAuthCookie('xsb-a-auth-token'), 'refresh while signed in: only the Supabase sign-in cookie counts');
    const page = read('src/app/start/page.tsx');
    ok(!page.includes('cookies()') && read('src/components/start-flow.tsx').includes('document.cookie.split("; ").some((c) => isAuthCookie(c.split("=")[0]))') && page.includes('sb-[a-z0-9]+-auth-token'), 'refresh while signed in: loading screen until the saved picks, never a flash of step 1 (founder 2026-12-28)');
    const sf = read('src/components/start-flow.tsx');
    ok(sf.includes('useState<Step | null>(resume ? null : "app")') && sf.includes('} else setStep((s) => s ?? "app");') && sf.includes('setStep((s) => (s === null || s === "app" ? "trial" : s));'), 'refresh while signed in: waits on a loading screen; saved picks go to the card screen, no picks go to step 1');
    ok(page.includes('l.href="/api/onboarding"') && page.includes('l.rel="preload"') && sf.includes('fetch("/api/onboarding", { cache: "no-store", signal: AbortSignal.timeout(10_000) })'), 'refresh while signed in: the saved picks start loading with the page (founder 2026-12-28)');
    const ob = read('src/app/api/onboarding/route.ts');
    ok(/Promise\.allSettled\(\[who === "local" \? false : accountClosing\(who\), readPicks\(who\), trialEligible\(who\), billingRow\(who\)\]\)/.test(ob) && !/export async function GET\(\) \{(?:(?!export async function POST)[\s\S])*await currentUser\(\)/.test(ob), 'saved picks: the closing-account check runs beside the reads, and a closing account still gets 401 with no data');
    const obGet = async ({ closing = false, failRead = false, failClosing = false, cloudOn = true, user = 'u1' } = {}) => {
      const route = load('src/app/api/onboarding/route.ts', {
        '@/lib/server/onboarding': { readPicks: async () => { if (failRead) throw new Error('read'); return { ref: 'r' }; }, savePicks: async () => ({}) },
        '@/lib/server/billing-state': { trialEligible: async () => true, billingRow: async () => ({ status: 'active' }) },
        '@/lib/server/who': { currentUser: async () => user, signInFirst: () => Response.json({ error: 'Sign in first.' }, { status: 401 }) },
        '@/lib/server/account-state': { accountClosing: async () => { if (failClosing) throw new Error('closing'); return closing; } },
        '@/lib/supabase/server': { authEnabled: () => true, getSessionUser: async () => (user ? { id: user } : null) },
        '@/lib/server/store': { cloud: () => cloudOn },
      });
      const r = await route.GET(); return [r.status, await r.json()];
    };
    eq(await obGet(), [200, { picks: { ref: 'r' }, trial: true, pastDue: false }], 'saved picks: a signed-in account gets its picks');
    eq((await obGet({ closing: true }))[0], 401, 'saved picks: a closing account gets 401');
    eq((await obGet({ closing: true, failRead: true }))[0], 401, 'saved picks: a closing account gets 401 even when a read fails (no retry loop)');
    eq((await obGet({ failRead: true }))[0], 503, 'saved picks: a failed read is an error, never partial data');
    eq((await obGet({ failClosing: true }))[0], 503, 'saved picks: an unknown closing state is an error, never data');
    eq((await obGet({ closing: true, cloudOn: false }))[0], 401, 'saved picks: without cloud a closing account is still signed out');
    eq((await obGet({ cloudOn: false, failClosing: true }))[0], 503, 'saved picks: without cloud an unknown closing state is an error');
    eq((await obGet({ user: null }))[0], 401, 'saved picks: signed out gets 401'); }
  const FACES = ['olivia', 'ava'];
  const now = 1_000_000_000;
  const good = { step: 'generate', site: 'myapp.io', hook: 'ref-1', face: 'ava', at: now - 1000, n: 'abc123def456' };
  eq(takePending(JSON.stringify(good), FACES, now), good, 'picks from before the sign-in come back whole');
  eq(takePending(JSON.stringify({ ...good, at: now - PENDING_MS - 1 }), FACES, now), null, 'older than an hour: dropped');
  eq(takePending(JSON.stringify({ ...good, at: now + 5 * 60_000 }), FACES, now), null, 'from the future: dropped');
  eq([takePending(null, FACES, now), takePending('{bad', FACES, now), takePending('null', FACES, now), takePending('5', FACES, now)], [null, null, null, null], 'nothing or broken text: nothing');
  eq(takePending(JSON.stringify({ ...good, face: 'nobody' }), FACES, now)?.step, 'face', 'an unknown face: back to the face step, never Generate');
  eq(takePending(JSON.stringify({ ...good, face: 'you' }), FACES, now)?.face, null, 'never a photo (it needs an account first)');
  eq([takePending(JSON.stringify({ ...good, step: 'trial' }), FACES, now), takePending(JSON.stringify({ ...good, hook: '' }), FACES, now), takePending(JSON.stringify({ ...good, site: 5 }), FACES, now)], [null, null, null], 'unknown step, no hook, odd site: nothing');
  eq(takePending(JSON.stringify({ ...good, hook: 'x'.repeat(500), site: 'y'.repeat(900) }), FACES, now)?.hook.length, 64, 'long values are cut');
  {
    // The picks ride in the sign-in's return link (Codex P1: the jump from Instagram to Safari for Google keeps them).
    const link = pendingNext({ step: 'generate', site: 'myapp.io', hook: 'ref-1', face: 'ava', n: 'abc123def456' }, now);
    const back = new URL(link, 'https://mavya.app');
    eq([back.pathname, takePending(back.searchParams.get('picks'), FACES, now)], ['/start', { ...good, at: now }], 'the return link carries the picks and reads back whole');
    const { safeNext } = load('src/lib/auth-next.ts');
    eq(safeNext(link), link, 'the sign-in keeps the whole return link (safeNext)');
    eq([takePending(JSON.stringify({ ...good, n: 'bad mark!' }), FACES, now).n, takePending(JSON.stringify({ ...good, n: undefined }), FACES, now).n], ['', ''], 'an odd or missing mark reads as none (never runs Generate by itself)');
  }

  // 2. The gate: /start and its hook list open signed out; everything else stays closed.
  let claims = null;
  const next = Object.assign(function () {}, {
    next: () => ({ kind: 'next', cookies: { getAll: () => [], set() {} } }),
    redirect: (u) => ({ kind: 'redirect', to: String(u), cookies: { set() {} } }),
    json: (b, o) => ({ kind: 'json', status: o.status, cookies: { set() {} } }),
  });
  const session = load('src/lib/supabase/session.ts', { 'next/server': { NextResponse: next }, '@supabase/ssr': { createServerClient: () => ({ auth: { getClaims: async () => ({ data: { claims } }) } }) } },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://fixture.invalid', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' },
    { fetch: async () => Response.json({ plan: 'starter' }) });
  const req = (p, method = 'GET') => { const url = new URL(p, 'https://mavya.app'); return { url: url.href, method, nextUrl: url, cookies: { getAll: () => [], set() {} } }; };
  eq((await session.updateSession(req('/start'))).kind, 'next', 'signed out: /start opens (no sign-up wall first)');
  eq((await session.updateSession(req('/api/start/hooks'))).kind, 'next', 'signed out: the hook list loads');
  const studio = await session.updateSession(req('/studio'));
  ok(studio.kind === 'redirect' && studio.to.includes('auth=signup'), 'signed out: the app itself still asks to sign up');
  eq([(await session.updateSession(req('/api/onboarding', 'POST'))).status, (await session.updateSession(req('/api/references?view=catalog&scope=curated&all=1'))).status, (await session.updateSession(req('/api/onboarding/photo', 'POST'))).status], [401, 401, 401], 'signed out: saving picks, the full library and photo upload stay closed');
  claims = { sub: 'paid-user' };
  const paid = await session.updateSession(req('/start'));
  ok(paid.kind === 'redirect' && paid.to.endsWith('/studio'), 'with a plan: /start still goes to the app');

  // 3. The public hook list: the same startHooks rule, links anyone can load, cached at the edge.
  const refs = [
    { id: 'a', owner: 'curated', sourceUrl: 'https://www.instagram.com/reel/AAAAA1/', views: 10, coverUrl: 'https://r2/cover-a' },
    { id: 'b', owner: 'curated', sourceUrl: 'https://www.instagram.com/reel/BBBBB2/', views: 90, coverUrl: 'https://r2/cover-b' },
    { id: 'f', owner: 'curated', sourceUrl: 'https://www.instagram.com/reel/FFFFF6/', views: 95, coverUrl: 'https://r2/cover-f', mediaId: 'b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d.mp4' },
    { id: 'c', owner: 'curated', sourceUrl: 'https://www.instagram.com/reel/CCCCC3/', views: 50, thumbUrl: '/api/media/x.jpg' },
    { id: 'd', owner: 'curated', sourceUrl: 'https://www.instagram.com/reel/DDDDD4/', views: 70, pending: true, coverUrl: 'https://r2/cover-d' },
    { id: 'e', owner: 'curated', sourceUrl: 'https://www.instagram.com/reel/DZ8__oTNbiZ/', views: 99, coverUrl: 'https://r2/cover-e' },
  ];
  let who = null, catalogUrl = null;
  const route = load('src/app/api/start/hooks/route.ts', {
    'next/server': { connection: async () => {} },
    '@/lib/server/list-pages': { listPage: async (kind, w, r) => { who = w; catalogUrl = r.url; return { items: refs }; } },
    '@/lib/server/store': { cloud: () => true, libraryLink: async (kind, code) => `https://r2/${kind}/${code}`, mediaLink: async () => { throw Error('never signs account media'); } },
  });
  const res = await route.GET(new Request('https://mavya.app/api/start/hooks'));
  const list = await res.json();
  eq(list.map((h) => h.id), ['b', 'a'], 'most viewed first; pending, founder-dropped, no-public-picture and uploaded-video hooks left out (Codex P1)');
  eq([list[0].clip, list[1].clip], ['https://r2/hooks/BBBBB2', 'https://r2/hooks/AAAAA1'], 'videos are signed links to the library cut hook clips only');
  eq(Object.keys(list[0]).sort(), ['clip', 'coverUrl', 'id', 'sourceUrl', 'views'], 'only what a tile needs (no captions, recipes or reviews)');
  ok(/max-age=60, s-maxage=300/.test(res.headers.get('cache-control')) && /^public/.test(res.headers.get('cache-control')), 'edge-cached 5 minutes: an ad burst is one database read');
  ok(who === 'public' && /view=catalog&scope=curated/.test(catalogUrl), 'reads the curated catalog only');

  // 4. The page: sign-in at Generate hook, then the flow goes on by itself.
  const flow = read('src/components/start-flow.tsx');
  ok(/if \(anon\) \{ if \(hook && face\) askSignIn\(face === "you" \? \{ step: "face", site: link\.trim\(\), hook, face: null \} : \{ step: "generate", site: link\.trim\(\), hook, face \}\); return; \}/.test(flow), 'signed out, Generate hook: the picks wait and the sign-in popup opens; nothing is saved or made');
  ok(/anon \? \([\s\S]{0,200}askSignIn\(\{ step: "face"/.test(flow), 'signed out, Use your own photo: sign in first (upload needs an account)');
  ok(/const back = loadKey === 0 \? readPending\(\) : null;[\s\S]{0,500}if \(p\.step === "generate" && back\.mine\) \{ autoGen\.current = true;/.test(flow) && /const mine = Boolean\(p\.n\) && mark === p\.n;[\s\S]{0,200}return \{ p, mine \};/.test(flow) && /document\.cookie = `\$\{MARK_COOKIE\}=; path=\/; max-age=0/.test(flow), 'back from sign-in: Generate goes on by itself only in the browser that started it (one-time mark, used up); a crafted or replayed link only shows the picks (Codex P1 round 2)');
  ok(/setSavedAt\(j\.at \?\? null\); clearPending\(\); return true;/.test(flow) && (flow.match(/clearPending\(\)/g) ?? []).length === 2 && !/localStorage/.test(flow), 'the link drops the picks on any successful save (auto or a later tap), never before; never device storage');
  ok(/if \(Date\.now\(\) - hooksAt > 20 \* 60_000\) \{ hooksOnce = null;/.test(flow), 'a tab left open gets fresh hook links after 20 minutes (signed links last 30 or more)');
  ok(/const start = next === "\/start" \|\| next\.startsWith\("\/start\?"\) \? next : "\/start";/.test(read('src/lib/server/after-sign-in.ts')) && /if \(justCreated\(user\.created_at\)\) return NextResponse\.redirect\(`\$\{origin\}\$\{start\}`\);/.test(read('src/lib/server/after-sign-in.ts')), 'after sign-up: back to /start with the picks link');
  ok(/pendingNext\(\{ \.\.\.p, site: safeSite\(p\.site\), n \}\)/.test(flow), 'only the safe host or name goes in the link, never a pasted link');
  ok(/<AuthModalHost \/>/.test(read('src/app/start/page.tsx')) && /window\.history\.replaceState\(null, "", `\/start\?auth=signup&next=\$\{encodeURIComponent\(pendingNext/.test(flow) && !/router\.(replace|push)/.test(flow), 'the same sign-in popup as the landing page, coming back to /start');
  ok(!/href="\/studio" className="btn-primary/.test(read('src/components/landing.tsx')) && (read('src/components/landing.tsx').match(/<Link href="\/start" className="btn-primary/g) ?? []).length === 2, 'landing: both main buttons open /start');
  ok((read('src/components/landing.tsx').match(/Make my viral reel/g) ?? []).length >= 2, 'landing buttons say Make my viral reel (founder 2026-12-29, was Make my hook)');
  ok(!/auth=signup&next=%2Fstart/.test(read('src/components/pricing-page.tsx')), 'pricing, signed out: /start too');
  // Founder 2026-12-13: back from sign-in, step 1 flashed before the ticks.
  // Founder 2026-12-29 ("make my viral reel doesn't work on the first tap", "has to be super fast"): the instant part of
  // /start is step 1 itself, not a spinner, so a tap from the landing opens it at once (it no longer waits for the server),
  // and a phone sees the first question with the HTML. Signed-in / back from Stripe: an inline check shows the spinner.
  { const pg = read('src/app/start/page.tsx'); const sf2 = read('src/components/start-flow.tsx');
    ok(!/<Suspense fallback=\{<StartShell/.test(pg) && !pg.includes('cookies()') && /<div className="\[html\.start-wait_&\]:hidden"><StartFlow \/><\/div>/.test(pg) && /hidden \[html\.start-wait_&\]:block"><StartLoading \/>/.test(pg), '/start: static page, step 1 in the HTML (one flow, no swap), the spinner only for start-wait');
    ok(pg.includes('[?&](resume|picks)(=|&|$)') && sf2.includes('[?&](resume|picks)(=|&|$)') && /if \(step === "app" && hiddenApp\.current\) \{ hiddenApp\.current = false; return; \}/.test(sf2) && pg.includes('classList.add("start-wait")') && pg.includes('<script dangerouslySetInnerHTML={{ __html: WAIT }} />') && sf2.includes('if (startWaits()) { hiddenApp.current = true; setStep((s) => (s === "app" ? null : s)); }') && sf2.includes('document.documentElement.classList.remove("start-wait");') && /suppressHydrationWarning/.test(read('src/app/layout.tsx')), '/start: signed in or back from Stripe never sees step 1 flash, on a full load (inline check) or a tap from the landing (decided before the first paint)');
    ok(/preload\(START_HOOKS_URL, \{ as: "fetch", crossOrigin: "anonymous", fetchPriority: "low" \}\)/.test(pg), '/start: the hook list loads at low priority (step 1 needs only the page code)'); }
  ok(flow.includes('return /[?&](resume|picks)(=|&|$)/.test(window.location.search)') && /if \(!step \|\| \(autoing && step === "generate"\)\) return <StartLoading \/>;/.test(flow) && /go\("setup"\); setAutoing\(false\);/.test(flow), 'back from sign-in: a loading screen, then straight to the ticks (no flash of step 1 or the Ready screen)');
  ok(/fetch\("\/api\/onboarding", \{ cache: "no-store", signal: AbortSignal\.timeout\(10_000\) \}\)/.test(flow), 'a stalled account check times out and retries: the loading screen never waits forever');
  // Founder 2026-12-13: the popup at Generate hook must open as fast as on the landing page.
  ok(/if \(r\?\.status === 401\) \{ signedOutNow\(\);/.test(flow) && /setSignedOut\(known\); setSure\(false\);[\s\S]{0,80}void Promise\.resolve\(\)\.then\(sessionState\)/.test(read('src/components/auth-modal.tsx')), 'popup opens at once: no page request, no second account check when /start already knows they are signed out');
});
