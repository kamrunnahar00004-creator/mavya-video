// Founder 2026-12-28: in a private window with another tab open, the sign-up popup on /start closed after a few
// seconds and the flow fell back to step 1 with the picks gone. Codex traced three holes, all fixed here:
// 1. /start's account check said signed out (401) or failed: the picks in the link were dropped, step 1 showed;
// 2. /auth/continue found no session after the popup saw one: the login link dropped `next` (and the picks);
// 3. one tab used up another tab's one-time sign-in mark.
const fs = require('node:fs');
const path = require('node:path');
const { load, loadContinue, finish } = require('./check-module.cjs');
const nextServer = require('next/server');
process.chdir(path.join(__dirname, '..'));
let checks = 0;
const ok = (c, m) => { checks++; if (!c) throw new Error('FAIL: ' + m); };

finish('signin-cross-tab-checks', 16, () => checks, async () => {
  const globals = { Date, JSON, URLSearchParams, decodeURIComponent, encodeURIComponent, TextEncoder, crypto: globalThis.crypto };
  const px = load('src/lib/meta-pixel.ts', {}, {}, globals);
  const ft = load('src/lib/first-touch.ts', {}, {}, globals);
  const stubs = () => ({
    'next/server': { ...nextServer, after: () => {} },
    '@/lib/server/welcome-email': { sendWelcome: async () => true },
    '@/lib/first-touch': ft,
    '@/lib/server/signup-source': { saveSource: async () => true },
    '@/lib/server/meta-capi': { PIXEL_OK_COOKIE: 'mv_px', clientIp: () => null, fbcFrom: () => null, sendCapi: async () => 'capi' },
    '@/lib/auth-next': load('src/lib/auth-next.ts'),
    '@/lib/server/usage': { allowance: async () => ({ plan: null, limit: 0 }) },
    '@/lib/server/billing-state': { billingRow: async () => null },
    '@/lib/meta-pixel': px,
  });
  let user = null;
  const cont = () => loadContinue({ ...stubs(), '@/lib/supabase/server': { getSessionUser: async () => user } }, {}, globals);
  const picks = '/start?picks=' + encodeURIComponent(JSON.stringify({ step: 'generate', site: '', hook: 'h1', face: 'olivia', at: Date.now(), n: 'abcdef1234' }));

  // 2. No session at /auth/continue: the login keeps where they were going, picks included.
  let r = await cont().GET(new nextServer.NextRequest(`https://mavya.app/auth/continue?next=${encodeURIComponent(picks)}`));
  const loc = new URL(r.headers.get('location'));
  ok(loc.pathname === '/start' && loc.searchParams.get('auth') === 'login' && loc.searchParams.get('next') === picks && loc.searchParams.get('picks') === new URL('https://x' + picks).searchParams.get('picks'), 'no session at continue: /start login popup over the same picks link (closing it keeps the picks)');
  r = await cont().GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=%2Fstart'));
  ok(r.headers.get('location') === 'https://mavya.app/start?auth=login&next=%2Fstart', 'no session, plain /start: login popup on /start');
  const flowSrc = fs.readFileSync('src/components/start-flow.tsx', 'utf8');
  ok(flowSrc.includes('if (r?.status === 401) { signedOutNow(); setAnon(true); setSaveErr("Sign in to save your picks. Tap Generate hook again."); return false; }'), 'save finds them signed out: next Generate opens the sign-in popup, not the same error');
  r = await cont().GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=%2Flibrary'));
  ok(r.headers.get('location') === 'https://mavya.app/?auth=login&next=%2Flibrary', 'no session, other page: login keeps its next');
  r = await cont().GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=https%3A%2F%2Fevil.example'));
  ok(r.headers.get('location') === 'https://mavya.app/?auth=login&next=%2Fstudio', 'a foreign next is still dropped (safeNext)');
  {
    const dup = picks + '&auth=signup&next=%2Fstudio';
    const r2 = await cont().GET(new nextServer.NextRequest(`https://mavya.app/auth/continue?next=${encodeURIComponent(dup)}`));
    const u2 = new URL(r2.headers.get('location'));
    ok(u2.searchParams.getAll('auth').join() === 'login' && u2.searchParams.getAll('next').length === 1 && u2.searchParams.get('picks'), 'a /start link that already has auth/next: one auth=login, one next, picks kept');
  }
  ok(fs.readFileSync('src/components/start-flow.tsx', 'utf8').includes('if (anon) { if (hook && face) askSignIn(face === "you" ? { step: "face", site: link.trim(), hook, face: null } : { step: "generate", site: link.trim(), hook, face }); return; }'), 'signed out with their own photo: Generate opens sign-in (back to the face step), never does nothing');
  const modal = fs.readFileSync('src/components/auth-modal.tsx', 'utf8');
  ok(modal.includes('for (const k of ["auth", "next", "google", "error"]) u.searchParams.delete(k);') && modal.includes('window.history.replaceState(null, "", `${pathname}${u.search}`);') && !modal.includes('window.history.replaceState(null, "", pathname);'), 'closing the popup removes only its own parameters; /start picks stay in the link');
  user = { id: 'u-new', email: 'a@b.c', created_at: new Date(Date.now() - 20_000).toISOString() };
  r = await cont().GET(new nextServer.NextRequest(`https://mavya.app/auth/continue?next=${encodeURIComponent(picks)}`));
  ok(r.headers.get('location') === `https://mavya.app${picks}`, 'signed in (new account): straight back to /start with the picks');
  user = { id: 'u-old', email: 'o@b.c', created_at: '2026-10-01T00:00:00Z' };
  r = await cont().GET(new nextServer.NextRequest(`https://mavya.app/auth/continue?next=${encodeURIComponent(picks)}`));
  ok(r.headers.get('location') === `https://mavya.app${picks}`, "another tab's older account without a plan: back to /start with the picks too");

  // 1 and 3. /start keeps the picks in its link whatever the account check says.
  const flow = fs.readFileSync('src/components/start-flow.tsx', 'utf8');
  const body = flow.slice(flow.indexOf('const keepPicks = (): boolean => {'), flow.indexOf('const load = async (tries = 0)'));
  ok(body.includes('loadKey === 0 ? readPending() : null') && body.includes('setHook(back.p.hook)') && body.includes('setFace(back.p.face)') && body.includes('setStep((s) => s ?? back.p.step)') && body.includes('typed.current = true'), 'keepPicks puts the link picks back and goes to their step');
  ok(!body.includes('autoGen') && !body.includes('setAutoing'), 'keepPicks never runs Generate by itself (they tap it again)');
  ok(flow.includes('if (r?.status === 401) { signedOutNow(); setAnon(true); keepPicks(); setStep((s) => s ?? "app"); return; }'), 'signed out answer: picks kept, not step 1');
  ok(/setTrial\("error"\);\s*keepPicks\(\);\s*setStep\(\(s\) => s \?\? "app"\);/.test(flow), 'account check failed 3 times: picks kept, not step 1');
  const pend = flow.slice(flow.indexOf('function readPending()'), flow.indexOf('function clearPending()'));
  ok(pend.includes('const mine = Boolean(p.n) && mark === p.n;') && /if \(mine\) document\.cookie = `\$\{MARK_COOKIE\}=; path=\/; max-age=0/.test(pend), "only this sign-in's own mark is used up, never another tab's");
  ok(JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts.test.includes('node scripts/signin-cross-tab-checks.cjs'), 'wired into npm test');
});
