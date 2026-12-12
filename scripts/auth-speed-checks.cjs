// Founder 2026-12-13: /start took 5.6 to 7.4 s after Google sign-in (Clarity). Google now runs afterSignIn inside
// /auth/callback (no extra hop to /auth/continue, no second Auth check), and a brand-new account goes straight to
// /start without the two billing reads. These checks run the real handlers with stubbed services.
const { load, loadContinue, finish } = require('./check-module.cjs');
const nextServer = require('next/server');
let checks = 0;
const ok = (c, m) => { checks++; if (!c) throw new Error('FAIL: ' + m); };

finish('auth-speed-checks', 12, () => checks, async () => {
  const globals = { Date, JSON, URLSearchParams, decodeURIComponent, encodeURIComponent, TextEncoder, crypto: globalThis.crypto };
  const px = load('src/lib/meta-pixel.ts', {}, {}, globals);
  const ft = load('src/lib/first-touch.ts', {}, {}, globals);
  const fresh = () => ({ id: 'u-new', email: 'a@b.c', created_at: new Date(Date.now() - 20_000).toISOString() });
  const old = { id: 'u-old', email: 'o@b.c', created_at: '2026-10-01T00:00:00Z' };
  let reads, plan, throwAfter;
  const stubs = () => ({
    'next/server': { ...nextServer, after: () => {} },
    '@/lib/server/welcome-email': { sendWelcome: async () => true },
    '@/lib/first-touch': ft,
    '@/lib/server/signup-source': { saveSource: async () => true },
    '@/lib/server/meta-capi': { PIXEL_OK_COOKIE: 'mv_px', clientIp: () => null, fbcFrom: () => null, sendCapi: async () => 'capi' },
    '@/lib/auth-next': load('src/lib/auth-next.ts'),
    '@/lib/server/usage': { allowance: async () => { reads.push('allowance'); return plan ? { plan: 'starter', limit: 10 } : { plan: null, limit: 0 }; } },
    '@/lib/server/billing-state': { billingRow: async () => { reads.push('billing'); return null; } },
    '@/lib/meta-pixel': throwAfter ? { ...px, signupEventId: async () => { throw new Error('down'); } } : px,
  });
  const reset = () => { reads = []; plan = false; throwAfter = false; };

  // /auth/continue (password sign-in).
  reset();
  let user = fresh();
  const cont = () => loadContinue({ ...stubs(), '@/lib/supabase/server': { getSessionUser: async () => user } }, {}, globals);
  let r = await cont().GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=%2Fstudio'));
  ok(r.headers.get('location') === 'https://mavya.app/start' && reads.length === 0, 'new account: straight to /start, no billing reads');
  ok((r.headers.get('set-cookie') || '').includes('mv_signup='), 'new account still gets the signup cookie');
  reset(); user = { ...fresh(), created_at: new Date(Date.now() - 5 * 60_000).toISOString() }; plan = true;
  r = await cont().GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=%2Flibrary'));
  ok(r.headers.get('location') === 'https://mavya.app/library' && reads.join() === 'allowance' && (r.headers.get('set-cookie') || '').includes('mv_signup='), '5 minutes old and already paid: plan checked, keeps its next (only the first 2 minutes skip it)');
  const lib = load('src/lib/server/after-sign-in.ts', stubs(), {}, globals); const t0 = Date.parse('2026-12-13T00:00:00Z');
  ok(lib.justCreated('2026-12-13T00:00:00Z', t0 + 119_000) && !lib.justCreated('2026-12-13T00:00:00Z', t0 + 121_000) && lib.justCreated('2026-12-13T00:00:30Z', t0) && !lib.justCreated('2026-12-13T00:02:00Z', t0) && !lib.justCreated(undefined, t0) && !lib.justCreated('nope', t0), 'justCreated: 2 minutes, one minute of clock skew, bad dates never count');
  reset(); user = old;
  r = await cont().GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=%2Fstudio'));
  ok(r.headers.get('location') === 'https://mavya.app/start' && reads.join() === 'allowance,billing', 'older account without a plan: billing still checked (overdue goes to Billing)');
  reset(); user = old; plan = true;
  r = await cont().GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=%2Flibrary'));
  ok(r.headers.get('location') === 'https://mavya.app/library', 'account with a plan: where it was going');
  reset(); user = fresh();
  r = await cont().GET(new nextServer.NextRequest('https://mavya.app/auth/continue?next=' + encodeURIComponent('/checkout/return?session_id=cs_1')));
  ok(r.headers.get('location') === 'https://mavya.app/checkout/return?session_id=cs_1', 'back from Stripe still goes first, even for a new account');

  // /auth/callback (Google): runs afterSignIn itself with the exchanged user.
  let exchanged, getUserCalls;
  const callback = () => {
    const lib = load('src/lib/server/after-sign-in.ts', stubs(), {}, globals);
    return load('src/app/auth/callback/route.ts', {
      ...stubs(), '@/lib/server/after-sign-in': lib,
      '@/lib/supabase/server': { getSessionUser: async () => { getUserCalls++; return exchanged; }, createSupabaseServerClient: async () => ({ auth: {
        exchangeCodeForSession: async () => ({ data: { user: exchanged }, error: null }),
        verifyOtp: async () => ({ data: { user: exchanged }, error: null }),
      } }) },
    }, {}, globals);
  };
  reset(); exchanged = fresh(); getUserCalls = 0;
  r = await callback().GET(new nextServer.NextRequest('https://mavya.app/auth/callback?code=c1&next=%2Fstudio&utm_source=meta&utm_medium=paid'));
  ok(r.headers.get('location') === 'https://mavya.app/start' && getUserCalls === 0 && reads.length === 0, 'Google, new account: callback goes straight to /start (no /auth/continue hop, no second Auth check)');
  ok((r.headers.get('set-cookie') || '').includes('mv_signup='), 'Google, new account: signup cookie set on the callback redirect');
  reset(); exchanged = old; plan = true;
  r = await callback().GET(new nextServer.NextRequest('https://mavya.app/auth/callback?code=c1&next=%2Flibrary'));
  ok(r.headers.get('location') === 'https://mavya.app/library', 'Google, account with a plan: where it was going');
  reset(); exchanged = fresh(); throwAfter = true;
  r = await callback().GET(new nextServer.NextRequest('https://mavya.app/auth/callback?code=c1&next=%2Fstudio&utm_source=meta'));
  ok(/^https:\/\/mavya\.app\/auth\/continue\?next=%2Fstudio&.*utm_source=meta/.test(r.headers.get('location') || ''), 'afterSignIn fails: falls back to the old /auth/continue hop with the ad codes');
  reset(); exchanged = fresh();
  r = await callback().GET(new nextServer.NextRequest('https://mavya.app/auth/callback?token_hash=t1&type=recovery'));
  ok(r.headers.get('location') === 'https://mavya.app/reset-password', 'password reset link: still straight to /reset-password');
});
