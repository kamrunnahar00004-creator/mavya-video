// /start (founder 2026-12-12): after sign-up an account without a plan picks its app, a viral hook and a face, the picks
// are saved on the account, then the free trial. Once the trial (or a plan) starts, the video and its hook start by
// themselves from the picks, once per account, and they land in it. No AI before the card. Offline: every database,
// Stripe and AI call is a stub.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
let checks = 0;
const ok = (c, m) => { checks++; assert.ok(c, m); };
const eq = (a, b, m) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), m); };
const read = (f) => fs.readFileSync(f, 'utf8');

const hooks = load('src/lib/library-hooks.ts');
const characters = load('src/lib/characters.ts');
const REF = '7d3c1f0e-2b4a-4c5d-8e9f-0a1b2c3d4e5f';
/** Library rows the fake store knows: one good hook, and ones /start must refuse. */
const REFS = {
  [REF]: { id: REF, title: 'Viral', owner: 'curated', mediaId: 'b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d.mp4', sourceUrl: 'https://www.instagram.com/reel/GOOD123/', views: 5, analysis: null },
  pending: { id: 'pending', owner: 'curated', mediaId: 'm.mp4', pending: true },
  dropped: { id: 'dropped', owner: 'curated', mediaId: 'm.mp4', review: { verdict: 'drop' } },
  founderDropped: { id: 'founderDropped', owner: 'curated', mediaId: 'm.mp4', sourceUrl: 'https://www.instagram.com/reel/DZ8__oTNbiZ/' },
  noVideo: { id: 'noVideo', owner: 'curated', sourceUrl: 'https://example.com/' },
  curatorUpload: { id: 'curatorUpload', owner: 'curated', mediaId: 'private.mp4', sourceUrl: 'https://www.instagram.com/reel/NoClip12345/' },
  sharedUpload: { id: 'sharedUpload', owner: 'curated', mediaId: 'shared.mp4' },
  missingClip: { id: 'missingClip', owner: 'curated', sourceUrl: 'https://www.instagram.com/reel/NoClip12345/' },
  libraryClip: { id: 'libraryClip', owner: 'curated', sourceUrl: 'https://www.instagram.com/reel/DQabc123xyz/', views: 70 },
  mine: { id: 'mine', owner: 'user', mediaId: 'm.mp4' },
};
const MEDIA = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d.jpg';

/** A fake account store (GoTrue merges app_metadata keys) and a fake app. Every call yields first, so parallel callers
 * really interleave; the run upsert and the reservation key behave like the database (one row per id / per key). */
const tick = () => new Promise((r) => setImmediate(r));
function world({ meta = {}, media = {}, reserve = 'job', runs: seedRuns = {} } = {}) {
  const users = { u1: { id: 'u1', app_metadata: { provider: 'email', ...meta } } };
  const runs = { ...seedRuns }, calls = [];
  const db = { auth: { admin: {
    getUserById: async (id) => { await tick(); return { data: { user: users[id] ?? null }, error: users[id] ? null : { status: 404 } }; },
    updateUserById: async (id, body) => { await tick(); calls.push(['meta', body.app_metadata]); users[id].app_metadata = { ...users[id].app_metadata, ...body.app_metadata }; return { error: null }; },
  } } };
  const jobs = {};
  const store = {
    isMediaId: (id) => /^[0-9a-f-]{36}\.[a-z0-9]+$/.test(id),
    ownMedia: async (id, who) => media[id] && media[id].owner === who ? { mime: media[id].mime, size: 1 } : null,
    getReference: async (id) => { await tick(); return REFS[id] ?? null; },
    libraryHas: async (kind, code) => { await tick(); calls.push(['has', kind, code]); return code !== 'NoClip12345'; },
    mediaStored: async (id) => { await tick(); return id === 'shared.mp4' ? { mime: 'video/mp4' } : null; },
    getRunStored: async (id) => { await tick(); return runs[id] ?? null; },
    getRun: async (id) => { await tick(); return runs[id] && !runs[id].deletedAt ? runs[id] : null; },
    createRun: async (who, id, source) => { await tick(); calls.push(['create', id]); runs[id] ??= { id, sourceRefId: source.id, hook: { mode: 'upload', text: '', source: 'library' }, picked: undefined }; return runs[id]; },
    updateRun: async (id, patch) => { await tick(); calls.push(['update', Object.keys(patch)]); runs[id] = { ...runs[id], ...patch }; return runs[id]; },
  };
  const gen = {
    reserveGeneration: async (who, run, key) => { await tick(); calls.push(['reserve', run, key]); if (reserve !== 'job') return { error: reserve }; jobs[key] ??= { id: `job-${Object.keys(jobs).length + 1}`, state: 'reserved' }; return { job: jobs[key] }; },
    advanceGeneration: async (who, id) => { calls.push(['advance', id]); },
  };
  const product = { readProduct: async (who, run, url) => { calls.push(['product', run.id, url]); return new Response('{}'); } };
  const mod = load('src/lib/server/onboarding.ts', {
    'node:crypto': require('node:crypto'),
    '@/lib/characters': characters,
    '@/lib/library-hooks': hooks,
    '@/lib/server/generation-jobs': gen,
    '@/lib/server/product-read': product,
    '@/lib/server/store': store,
    '@/lib/supabase/server': { createSupabaseAdminClient: () => db },
  }, {}, { setImmediate });
  return { mod, users, runs, jobs, calls };
}

finish('start-flow-checks', 173, () => checks, async () => {
  // The hooks: the whole library, same rule as the app's library (founder 2026-12-12), most viewed first.
  {
    const lib = [{ id: 'a', owner: 'curated', mediaId: 'a.mp4', views: 10 }, { id: 'b', owner: 'curated', mediaId: 'b.mp4', views: 900 }, { id: 'c', mediaId: 'c.mp4', views: 50 }, ...Object.values(REFS)];
    eq(hooks.startHooks(lib).map((r) => r.id), ['b', 'libraryClip', 'c', 'a', REF, 'curatorUpload', 'missingClip', 'sharedUpload'], 'every library hook, most viewed first (no upload needed: the cut clip by its code); pending, dropped, no-video and own uploads left out');
    eq([hooks.hookVideoUrl(REFS.libraryClip), hooks.hookVideoUrl(REFS[REF])], ['/api/examples/DQabc123xyz?part=hook', '/api/media/' + REFS[REF].mediaId], 'plays the cut hook clip the generator uses, or the uploaded file');
    const ex = read('src/app/api/examples/[code]/route.ts');
    ok(/searchParams\.get\("part"\) === "hook" \? "hooks" : "sources"/.test(ex) && /libraryLink\(kind, code\)/.test(ex), 'the clip route serves the cut hook clip for ?part=hook');
    ok(hooks.START_DROPPED.length === 3 && !hooks.startHookOk(REFS.founderDropped), 'the 3 hooks the founder dropped stay off /start');
    const picker = read('src/components/source-picker.tsx');
    ok(/refs\.filter\(\(r\) => inLibrary\(r, CURATOR\)\)/.test(picker), 'the app library and /start use the same rule (inLibrary)');
    ok(!fs.existsSync('src/lib/onboarding-hooks.ts') && !fs.existsSync('public/start/hooks'), 'no fixed hook list or copied clips left');
  }
  const flow = read('src/components/start-flow.tsx');
  const faces = [...flow.match(/const FACES = \[([^\]]+)\]/)[1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
  // Wren (founder test character, 2026-12-22) is in the app library only: /start stays frozen during the funnel hold.
  const LIBRARY_ONLY = ['wren'];
  ok(faces.length === characters.CHARACTERS.length - LIBRARY_ONLY.length && !faces.some((f) => LIBRARY_ONLY.includes(f)) && faces.every((f) => characters.CHARACTERS.some((c) => c.id === f) && fs.existsSync(`public/start/faces/${f}.webp`)), 'every face on /start is a real character with its small picture');

  // Ids: fixed per account, valid v4 UUIDs (POST /api/runs accepts only those), different per account.
  const { mod } = world();
  const a = mod.onboardingIds('u1'), b = mod.onboardingIds('u1'), c = mod.onboardingIds('u2');
  const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  ok(v4.test(a.run) && v4.test(a.key), 'video id and hook key are v4 UUIDs');
  ok(a.run === b.run && a.key === b.key && a.run !== c.run && a.run !== a.key, 'same account, same ids; another account, other ids');

  // What they typed.
  eq(mod.cleanSite('  my\u0000  app\n '), 'my app', 'control characters and extra spaces removed');
  ok(mod.cleanSite('x'.repeat(500)).length === 200 && mod.cleanSite(5) === '', 'capped at 200; not text: empty');
  eq(mod.siteUrl('yourapp.com'), 'https://yourapp.com/', 'a bare domain is a website');
  eq([mod.siteUrl('https://x.io/pricing'), mod.siteUrl('https://u:p@x.io/a?q=1#f')], ['https://x.io/', 'https://x.io/'], 'a full link: only its front page is read');
  eq([mod.safeSite('https://me:pw@App.io/preview?token=SECRET#x'), mod.safeSite('https://www.yourapp.com/'), mod.safeSite('My App'), mod.safeSite('http://10.0.0.1:3000/a?k=1'), mod.safeSite('app.io./x#t'), mod.safeSite('ftp://u:p@x/y?z')], ['app.io', 'yourapp.com', 'My App', '', '', ''], 'a pasted link keeps only its host (no login, path, token or fragment); IPs, odd dots, other schemes: nothing');
  eq([mod.safeSite('https%3A%2F%2Fu%3Ap%40app.example%2F%3Ftoken%3Dsecret'), mod.safeSite('https://user:PASS?word@app.example/'), mod.safeSite('https://app.example/team/@other.example'), mod.safeSite('my site https://u:pw@x.io'), mod.safeSite('Notion'), mod.safeSite('https://alice:my FAKESECRET password@example.com'), mod.safeSite('x.io/#a SECRET')], ['', '', 'app.example', '', 'Notion', '', ''], 'encoded or broken links: nothing; @ in a path: the real host; a name with any link character: nothing');
  {
    const longUser = 'https://' + 'a'.repeat(190) + '.leak-canary.example:pw@real.example/p';
    eq([mod.safeSite(longUser), mod.safeSite('user.name-canary.example\t@real.example'), mod.safeSite('/path-canary.example/rest?q=1#f'), mod.safeSite('///path-canary.example/x'), mod.safeSite('Acme Studio')], ['real.example', '', '', '', 'Acme Studio'], 'Codex round 10: long logins read whole, tab before @, and a leading path: no leak');
    ok(!/canary/.test(mod.safeSite(longUser) + mod.safeSite('user.name-canary.example\t@real.example') + mod.safeSite('/path-canary.example/rest')), 'no canary survives');
    ok(!/autoComplete="url"[^>]*maxLength|maxLength=\{\d+\}[^>]*autoComplete="url"/.test(read('src/components/start-flow.tsx')), 'the website box never cuts a pasted link (a cut login could read as a host); the server limits length');
    eq([mod.safeSite('www.www.example.com'), mod.safeSite(mod.safeSite('www.www.example.com'))], ['example.com', 'example.com'], 'saving twice gives the same host');
    eq([mod.safeSite('https:///path-canary.example/private'), mod.safeSite('https://%E2%88%95path-canary.example/x'), mod.safeSite('https://x.io:8080/a'), mod.safeSite('https://x.io:pw/a'), mod.safeSite('mailto:a@x.io'), mod.safeSite('HTTP://Shop.Example.com')], ['', '', 'x.io', '', '', 'shop.example.com'], 'Codex round 13: read as typed, never repaired or decoded; a port is dropped');
    eq([mod.safeSite('.private-canary.example/settings?token=q#f'), mod.safeSite('\u2215path-canary.example/x'), mod.safeSite('a..b.io/x'), mod.siteUrl('//canary.example/p'), mod.siteUrl('.canary.example')], ['', '', '', null, null], 'Codex round 12: leading dot, look-alike slash, empty label: nothing; siteUrl reads only a clean host');
    {
      const flow = read('src/components/start-flow.tsx');
      ok(/const site = safeSite\(link\) \|\| "your app"/.test(flow) && /data-clarity-mask="true" autoComplete="url"/.test(flow), 'the screen shows only what would be saved, and recordings never see the typed link');
    }
    eq([mod.safeSite('\\path-canary.example/rest?q=1#f'), mod.safeSite('/\\path-canary.example/x'), mod.safeSite('\\\\x.io/p')], ['', '', ''], 'Codex round 11: anything starting with a slash or backslash is a path: nothing');
  }
  ok(!/secret|pw/i.test(mod.safeSite('https://me:' + 'pw'.repeat(150) + '@x.io/p') + mod.safeSite('//u:secret@x.io/p') + mod.safeSite('https://a@b:secret@x.io/') + mod.safeSite('https:/u:secret@x.io/x') + mod.safeSite('https://u:secret' + 'a'.repeat(4000) + '@x.io/x') + mod.safeSite('HTTPS:\\\\u:secret@x.io') + mod.safeSite('x.io/?' + 'a'.repeat(300) + 'secret')) && mod.safeSite('//u:secret@x.io/p') === '', 'long logins, // links and several @: no login survives');
  ok(!/CANARY/.test(mod.encodePicks(mod.parsePicks({ ref: REF, face: { kind: 'character', id: 'ava' }, at: 'now', site: 'https://user:CANARY' + 'x'.repeat(190) + '@x.io/x' }))), 'stored text is cleaned whole before any cut, then to Stripe');
  ok(!mod.encodePicks({ ref: REF, face: { kind: 'character', id: 'ava' }, at: 'now', site: 'x.io/?token=SECRET' }).includes('SECRET'), 'older saved picks are cleaned again before Stripe');
  eq([mod.siteUrl('My App'), mod.siteUrl('notion'), mod.siteUrl(''), mod.siteUrl('javascript:alert(1)')], [null, null, null, null], 'a typed name, a bare word, nothing or a script: not read');

  // Saved picks are checked on every read.
  const good = { ref: REF, face: { kind: 'character', id: 'ava' }, site: 'x.io', at: 'now' };
  eq(mod.parsePicks(good), good, 'good picks read back');
  eq([mod.parsePicks({ ...good, ref: '../etc' }), mod.parsePicks({ ...good, ref: 'x'.repeat(65) })], [null, null], 'a hook id that is not an id: ignored (library checks happen on save and when the hook is made)');
  eq(mod.parsePicks({ ...good, face: { kind: 'character', id: 'nobody' } }), null, 'an unknown face: ignored');
  eq(mod.parsePicks({ ...good, face: { kind: 'described', text: 'x' } }), null, 'only a character or a photo');
  eq(mod.parsePicks({ ...good, runId: 'bad', extra: 1 }), good, 'a bad video id and unknown keys are dropped');
  eq(mod.parsePicks(null), null, 'nothing saved: null');

  // Saving.
  {
    const w = world({ media: { [MEDIA]: { owner: 'u1', mime: 'image/jpeg' }, ['b' + MEDIA.slice(1)]: { owner: 'u2', mime: 'image/jpeg' } } });
    eq(await w.mod.savePicks('u1', { ref: 'x', face: good.face }), { error: 'That hook is gone. Pick another one.', status: 400 }, 'unknown hook: refused');
    eq(await w.mod.savePicks('u1', { ref: REF, face: { kind: 'character', id: '../etc' } }), { error: 'Pick a face first.', status: 400 }, 'bad face: refused');
    eq((await w.mod.savePicks('u1', { ref: REF, face: { kind: 'photo', mediaId: 'b' + MEDIA.slice(1) } })).status, 400, "someone else's photo: refused");
    const saved = await w.mod.savePicks('u1', { ref: REF, face: { kind: 'photo', mediaId: MEDIA }, site: ' yourapp.com/?ref=abc ' });
    ok(saved.picks && saved.picks.site === 'yourapp.com' && saved.picks.face.mediaId === MEDIA, 'own photo and site saved (query dropped)');
    const again2 = await w.mod.savePicks('u1', { ref: REF, face: { kind: 'photo', mediaId: MEDIA }, site: 'yourapp.com' });
    ok(again2.picks.at !== saved.picks.at, 'every save gets its own revision');
    ok(w.users.u1.app_metadata.provider === 'email' && w.users.u1.app_metadata.onboarding.ref === REF, 'only onboarding is written; provider info kept');
    w.users.u1.app_metadata.onboarding_run = mod.onboardingIds('u1').run;
    const again = await w.mod.savePicks('u1', { ref: REF, face: good.face, site: 'other.com' });
    ok(again.picks.site === 'yourapp.com' && again.picks.runId, 'once the video was made, the picks stay as they were');
  }

  // Stripe carries the picks: what was on screen when they paid.
  const picksOf = (over = {}) => ({ ...good, site: 'yourapp.com', ...over });
  eq(mod.decodePicks(mod.encodePicks(picksOf())), picksOf(), 'picks survive the trip through Stripe');
  eq(mod.decodePicks(mod.encodePicks(picksOf({ face: { kind: 'photo', mediaId: MEDIA } }))).face, { kind: 'photo', mediaId: MEDIA }, 'own photo survives too');
  ok(mod.encodePicks(picksOf({ site: 'x'.repeat(200) })).length <= 500, 'fits Stripe metadata (500 characters)');
  {
    const worst = picksOf({ site: '"\\'.repeat(100), face: { kind: 'photo', mediaId: MEDIA } });
    const e = mod.encodePicks(worst);
    ok(e.length <= 500 && mod.decodePicks(e).face.mediaId === MEDIA && mod.decodePicks(e).ref === REF, 'a site full of escaped characters is shortened to fit, the picks still read back');
  }
  eq([mod.decodePicks('{"r":"x","f":"c:ava"}'), mod.decodePicks('not json'), mod.decodePicks(undefined), mod.decodePicks('{"r":"' + REF + '","f":"z:ava","a":"t"}')], [null, null, null, null], 'tampered or missing metadata: nothing made');

  // Starting: once per account, from the return page and the webhook in any order, even at the same moment.
  {
    const w = world();
    const ids = w.mod.onboardingIds('u1');
    const [s1, s2] = await Promise.all([w.mod.startOnboardingHook('u1', picksOf()), w.mod.startOnboardingHook('u1', picksOf())]);
    ok(s1.runId === ids.run && s2.runId === ids.run && s1.job === s2.job && Object.keys(w.jobs).length === 1, 'return page and webhook at the same moment: one video, one hook');
    ok(Object.keys(w.runs).length === 1, 'one video only');
    const run = w.runs[ids.run];
    ok(run.hook.face.id === 'ava' && run.sourceRefId === REF && run.hook.source === 'library', 'the video has the picked hook and face');
    ok(run.picked.refs[0].id === REF && run.picked.faces[0].face.id === 'ava', 'My files records the picks');
    ok(w.calls.filter((x) => x[0] === 'reserve').every((x) => x[1] === ids.run && x[2] === ids.key), 'the hook is reserved with the fixed key (one trial hook, refunded if it fails)');
    ok(w.users.u1.app_metadata.onboarding_run === ids.run && w.users.u1.app_metadata.onboarding_ids.key === ids.key, 'the account remembers the video and its hook key');
    const kept = { run: '11111111-1111-4111-8111-111111111111', key: '22222222-2222-4222-8222-222222222222' };
    const w9 = world({ meta: { onboarding_ids: kept } });
    const s9 = await w9.mod.startOnboardingHook('u1', picksOf());
    ok(s9.runId === kept.run && w9.calls.some((x) => x[0] === 'reserve' && x[2] === kept.key), 'once stored, the same video and key are used for good (a new server secret makes no second hook)');
    eq(s1.site, 'https://yourapp.com/', 'the website to read');
    await w.mod.continueOnboarding('u1', s1);
    ok(w.calls.some((x) => x[0] === 'advance' && x[1] === s1.job) && w.calls.filter((x) => x[0] === 'product').length === 1, 'after the return page: the hook starts and the website is read once');
    w.runs[ids.run].product = { url: 'https://www.YourApp.com', brief: {}, at: 'x' };
    const s3 = await w.mod.startOnboardingHook('u1', picksOf());
    ok(s3.site === null && s3.job === s1.job, 'opened again later: same hook job, website not read again');
    await w.mod.continueOnboarding('u1', { ...s1 });
    ok(w.calls.filter((x) => x[0] === 'product').length === 1, 'a second return page finds the brief there: no second read');
  }
  {
    const w = world();
    const other = picksOf({ face: { kind: 'character', id: 'zoe' } });
    await w.mod.startOnboardingHook('u1', picksOf());
    await w.mod.startOnboardingHook('u1', other);
    ok(w.runs[w.mod.onboardingIds('u1').run].hook.face.id === 'ava', 'a later call with other picks never changes the face (first paid checkout wins)');
  }
  {
    const w = world({ runs: { [mod.onboardingIds('u1').run]: { id: mod.onboardingIds('u1').run, deletedAt: 'x', hook: {} } } });
    eq(await w.mod.startOnboardingHook('u1', picksOf()), null, 'video deleted since: nothing made, they open the app');
    ok(!w.calls.some((x) => x[0] === 'reserve' || x[0] === 'create'), 'deleted: no hook used, not brought back');
  }
  {
    const w = world();
    const ids = w.mod.onboardingIds('u1');
    w.runs[ids.run] = { id: ids.run, sourceRefId: REF, hook: { face: good.face }, product: { url: 'https://x.io/App', brief: {}, at: 'x' } };
    ok((await w.mod.startOnboardingHook('u1', picksOf({ site: 'x.io' }))).site === 'https://x.io/', 'a different page of the site was read before: the front page is read');
  }
  {
    const w = world();
    for (const ref of ['5e0c1f0e-2b4a-4c5d-8e9f-0a1b2c3d4e5f', 'pending', 'dropped', 'founderDropped', 'noVideo', 'mine', 'missingClip', 'curatorUpload']) eq(await w.mod.savePicks('u1', { ref, face: good.face }), { error: 'That hook is gone. Pick another one.', status: 400 }, `not offered, cannot be saved: ${ref}`);
    ok('picks' in (await w.mod.savePicks('u1', { ref: REF, face: good.face })), 'any hook in the library can be saved');
    ok('picks' in (await world().mod.savePicks('u1', { ref: 'sharedUpload', face: good.face })), 'an uploaded library hook everyone may read can be saved');
    { const w2 = world(); ok('picks' in (await w2.mod.savePicks('u1', { ref: 'libraryClip', face: good.face })) && w2.calls.some((c) => c[0] === 'has' && c[1] === 'hooks' && c[2] === 'DQabc123xyz'), 'a library hook with only its cut clip can be saved, once the clip is checked in storage'); }
    eq(await w.mod.savePicks('u1', { ref: '../x', face: good.face }), { error: 'Pick a hook first.', status: 400 }, 'not an id: refused');
  }
  {
    const w = world();
    const s = await w.mod.startOnboardingHook('u1', picksOf({ site: 'My App' }));
    await w.mod.continueOnboarding('u1', s);
    ok(s.site === null && !w.calls.some((x) => x[0] === 'product'), 'a typed app name is never sent to the AI as a website');
  }
  {
    const w = world();
    await w.mod.startOnboardingHook('u1', picksOf({ face: { kind: 'photo', mediaId: MEDIA } }));
    const run = w.runs[w.mod.onboardingIds('u1').run];
    ok(run.hook.face.mediaId === MEDIA && run.hook.faceMode === 'upload', 'own photo: on the video as their face');
  }
  {
    const w = world({ reserve: 'quota' });
    const s = await w.mod.startOnboardingHook('u1', picksOf());
    ok(s.runId && s.job === null && !w.users.u1.app_metadata.onboarding_run, 'no plan seen yet: the video is ready, nothing marked, a later call reserves it');
  }
  {
    const w = world();
    const failing = load('src/lib/server/onboarding.ts', { 'node:crypto': require('node:crypto'), '@/lib/characters': characters, '@/lib/library-hooks': hooks, '@/lib/server/generation-jobs': { reserveGeneration: async () => { throw new Error('db down'); }, advanceGeneration: async () => {} }, '@/lib/server/product-read': {}, '@/lib/server/store': { getRunStored: async () => null, getReference: async () => ({ id: REF }), createRun: async (w2, id) => ({ id, hook: { face: { kind: 'character', id: 'ava' } } }), updateRun: async () => null, getRun: async () => null, isMediaId: () => true, ownMedia: async () => null }, '@/lib/supabase/server': { createSupabaseAdminClient: () => null } });
    let threw = false;
    try { await failing.startOnboardingHook('u1', picksOf()); } catch { threw = true; }
    ok(threw && !w.users.u1.app_metadata.onboarding_run, 'storage down: it throws (the webhook answers 500 and Stripe delivers again)');
  }

  // A save while the video is being made never erases it (separate keys, merged).
  {
    const w = world({ meta: { onboarding: good } });
    await Promise.all([w.mod.startOnboardingHook('u1', picksOf()), w.mod.savePicks('u1', { ref: REF, face: { kind: 'character', id: 'zoe' } })]);
    ok(w.users.u1.app_metadata.onboarding_run === w.mod.onboardingIds('u1').run && (await w.mod.readPicks('u1')).runId, 'the made video is still known after a save in flight');
  }

  // Wiring.
  const session = read('src/lib/supabase/session.ts');
  ok(/APP_PAGES\.some[\s\S]{0,200}return redirect\(new URL\("\/start", request\.url\)\);/.test(session) && !/new URL\("\/pricing", request\.url\)/.test(session), 'unpaid accounts opening the app go to /start, not Pricing');
  ok(/pathname === "\/start" && \(await paid\(data!\.claims\.sub as string\)\)\) return redirect\(new URL\("\/studio"/.test(session), 'accounts with a plan skip /start');
  ok(read('src/proxy.ts').includes('"/start"'), '/start passes the sign-in gate (signed out: sign up first)');
  ok(/past_due" \? "\/settings\/billing" : start\}/.test(read('src/lib/server/after-sign-in.ts')), 'after sign-up: /start (overdue payment: Billing)');
  const billing = read('src/lib/server/billing-state.ts');
  ok(/const cancelUrl = `\$\{origin\}\$\{from \? "\/start\?resume=1" : "\/pricing"\}`;/.test(billing) && /\.\.\.\(from \? \{ metadata: \{ onboarding: from\.onboarding \} \} : \{\}\)/.test(billing), 'the picks go into the Checkout Session; Back returns to the page they came from');
  ok(/pending\.params\.cancel_url !== cancelUrl \|\| \(pending\.params\.metadata\?\.onboarding \?\? null\) !== \(from\?\.onboarding \?\? null\)/.test(billing), 'an open checkout from the other page or with other picks is replaced');
  const billRoute = read('src/app/api/billing/route.ts');
  ok(/typeof body\.trial === "boolean" && body\.trial !== trial\) return Response\.json\(\{[^}]*stale: true \}, \{ status: 409 \}\)/.test(billRoute), 'a stale trial offer is refused, the page looks again');
  ok(/body\.from === "start"[\s\S]{0,200}readPicks\(user\.id\)[\s\S]{0,120}"Pick a hook first\."[\s\S]{0,700}hookUsable\(user\.id, picks\.ref\)[\s\S]{0,300}encodePicks\(picks\)/.test(billRoute), 'checkout from /start takes the saved picks');
  const ret = read('src/app/checkout/return/route.ts');
  ok(/const picks = decodePicks\(session\.metadata\?\.onboarding\);/.test(ret) && /picks && sub0 && \["trialing", "active"\]\.includes\(sub0\.status\) \? await startOnboardingHook\(user\.id, picks\)\.catch/.test(ret) && /after\(\(\) => continueOnboarding\(user\.id, started\)\)/.test(ret), 'return page: the session\'s picks, only on a trialing or active plan, work after the reply');
  ok(ret.indexOf('await startOnboardingHook') > ret.indexOf('if (result === "conflict")') && /to\(started \? `\/studio\/\$\{started\.runId\}(\$\{welcome \? `\?\$\{WELCOME_PARAM\}=1` : ""\})?` : "\/studio"\)/.test(ret), 'only after billing is recorded; they land in the video');
  ok(/error instanceof BillingBusy\) \|\| i >= 3\) throw error;/.test(ret) && /export const maxDuration = 300;/.test(ret), 'return page waits for the webhook\'s lease instead of dropping them on Billing; has time to start the hook');
  const hook = read('src/app/api/stripe/webhook/route.ts');
  ok(/onboarding = \["paid", "no_payment_required"\]\.includes\(session\.payment_status\) \? session\.metadata\?\.onboarding : null;/.test(hook) && /event\.type === "checkout\.session\.async_payment_succeeded"/.test(hook), 'webhook: only a settled payment (or a free trial) starts the hook; a delayed payment starts it when it settles');
  ok(/else if \(checkout && \["trialing", "active"\]\.includes\(status \?\? ""\)\) \{\s*const picks = decodePicks\(onboarding\);\s*if \(picks\) await startOnboardingHook\(owner, picks\);/.test(hook) && !/after\(/.test(hook) && !/continueOnboarding|readProduct/.test(hook), 'webhook: reserves before answering Stripe (fails: Stripe retries), no AI, no after()');
  ok(/readProduct\(who, run, body\?\.url\)/.test(read('src/app/api/runs/[id]/product/route.ts')), 'Analyze button and the trial start share one website reader');
  ok(!/\/api\/onboarding/.test(session), 'onboarding API is not behind the paid gate');
  ok(!fs.existsSync('src/app/checkout/cancel'), 'no guessing cancel page');
  // Founder 2026-12-13: signed out, the flow works until Generate hook; the popup opens only from a tap (no loop).
  ok(/if \(r\?\.status === 401\) \{ signedOutNow\(\); setAnon\(true\); keepPicks\(\); setStep\(\(s\) => s \?\? "app"\); return; \}/.test(read('src/components/start-flow.tsx')) && (read('src/components/start-flow.tsx').match(/auth=signup&next=/g) ?? []).length === 1 && /const askSignIn = /.test(read('src/components/start-flow.tsx')), 'signed out: the picks work without an account; sign-in only from a tap, no sign-in loop');
  ok(/url\.username = ""; url\.password = ""; url\.search = ""; url\.hash = "";/.test(read('src/lib/server/product-read.ts')) && /PROMPT\.replace\("\{URL\}", \(\) => url\.toString\(\)\)/.test(read('src/lib/server/product-read.ts')), 'website read: no login, token or fragment goes to the AI');
  ok(/if \(!user\) return to\(`\/\?auth=login&next=\$\{encodeURIComponent\(`\/checkout\/return\?session_id=\$\{sessionId\}`\)\}`\);/.test(ret) && /if \(next\.startsWith\("\/checkout\/return\?"\)\) return NextResponse\.redirect/.test(read('src/lib/server/after-sign-in.ts')), 'signed out on the way back from Stripe: sign in, then the same return page');
  ok(/reload\.current = true; setStep\(null\); setLoadKey/.test(read('src/components/start-flow.tsx')) && /\|\| reload\.current\)\) \{\s*reload\.current = false;/.test(read('src/components/start-flow.tsx')), 'picks changed in another tab: this page loads and shows them');
  ok(/const gone = await stripe\(\)\.checkout\.sessions\.expire\(session\.id\);\s*await billingRpc\("mavya_checkout_record", \{[^}]*p_status: gone\.status \}\);\s*if \(gone\.status !== "expired"\) throw new BillingBusy/.test(billing), 'replacing an open checkout records Stripe\'s expiry before clearing (works on the first tap); paid meanwhile: kept');
  ok(/if \(picks\.at !== body\.picks\) return Response\.json\(\{[^}]*picksChanged: true \}, \{ status: 409 \}\)/.test(billRoute) && /picks: savedAt \?\? ""/.test(read('src/components/start-flow.tsx')), 'checkout carries the picks this page saved; another tab\'s newer picks: look again');
  ok(/withBillingLock\(who, \(\) => finishUpload\(who, id, MIME, null\)\)/.test(read('src/app/api/onboarding/photo/route.ts')), 'photo finish takes the same lease as the count');
  ok(/process\.env\.SUPABASE_SERVICE_ROLE_KEY/.test(read('src/lib/server/onboarding.ts')), 'video id is salted with a server secret (cannot be taken first)');
  const pricing = read('src/components/pricing-page.tsx');
  ok((pricing.match(/if \(e\.persisted\) setBusy\(false\)/g) || []).length === 1 && !/openCheckout\(TRIAL_PLAN/.test(pricing) && /startCheckout\(plan\.id, cycle, \{ trial: false \}\)/.test(pricing), 'Pricing: no trial checkout from Pricing (trials start on /start); paying without a trial still works after Back');

  // Photo upload before a plan: the limit holds even when starts race.
  {
    let open = 4, lock = Promise.resolve();
    const route = load('src/app/api/onboarding/photo/route.ts', {
      'next/server': { after: () => {} },
      '@/lib/server/onboarding': { PHOTO_LIMIT: 5, PHOTO_MAX: 8 * 1024 * 1024 },
      '@/lib/server/store': { cloud: () => true, isMediaId: () => true },
      '@/lib/server/uploads': { expireUploads: async () => 0, finishUpload: async () => ({}), startUpload: async () => { await tick(); open++; return { mediaId: 'm', url: 'u' }; } },
      '@/lib/server/who': { currentUser: async () => 'u1', signInFirst: () => new Response(null, { status: 401 }) },
      '@/lib/supabase/server': { createSupabaseAdminClient: () => ({ from: (t) => { const q = { select: () => q, eq: () => q, neq: () => q, then: (r) => { tick().then(() => r(t === 'media' ? { count: 0 } : { count: open })); } }; return q; } }) },
      '@/lib/server/billing-state': { BillingBusy: class extends Error {}, withBillingLock: (u, work) => { const run = lock.then(() => work('t')); lock = run.catch(() => {}); return run; } },
    }, {}, { setImmediate });
    const post = (body) => route.POST(new Request('https://x/api/onboarding/photo', { method: 'POST', body: JSON.stringify(body) }));
    const codes = (await Promise.all([post({ step: 'start', size: 1000 }), post({ step: 'start', size: 1000 }), post({ step: 'start', size: 1000 })])).map((r) => r.status).sort();
    eq(codes, [200, 429, 429], 'three starts at once with one photo left: one gets a link, two are refused');
    eq((await post({ step: 'start', size: 9 * 1024 * 1024 })).status, 413, 'over 8 MB: refused');
  }

  // The editor takes the website brief that landed while it was open, never over its own.
  {
    const client = load('src/lib/client.ts', { '@/lib/studio-data': { DEFAULT_FONT: 'TikTok Sans' } });
    const adjust = load('src/lib/adjust.ts');
    const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust });
    const { reconcileGeneration } = load('src/lib/generation-edit.ts', { '@/lib/client': client, '@/lib/adjust': adjust, '@/lib/edit': edit, '@/lib/studio-data': { DEFAULT_FONT: 'TikTok Sans' } });
    const base = { id: 'r', hook: { mode: 'generate', text: '', clip: null }, demo: { clip: null, frame: 'none' }, texts: [] };
    const brief = { url: 'https://yourapp.com/', brief: { name: 'Yourapp' }, at: 't' };
    const updated = { ...base, product: brief, script: null, hook: { ...base.hook, generated: { src: '/n.mp4', seconds: 5, at: 'n' } } };
    ok(reconcileGeneration(base, updated, { texts: false, adjust: false }).product === brief && reconcileGeneration(base, updated, { texts: true, adjust: false }).product === brief, 'no brief on the page: the server\'s comes in with the hook');
    const mine = { url: 'https://mine.com/', brief: { name: 'Mine' }, at: 'm' };
    ok(reconcileGeneration({ ...base, product: mine }, updated, { texts: false, adjust: false }).product === mine, 'the page\'s own brief is kept');
  }

  // The page: honest copy, founder rules, fast.
  ok(!/Reading your website|Finding what your app does|Looking up/.test(flow), 'no screen says the website is being read before the trial');
  ok(/Got your website/.test(flow) && /Saving your hook/.test(flow) && (flow.match(/setSaveErr\(""\); setSaving\(save\(\)\); go\("setup"\);/g) ?? []).length === 2 && /if \(!autoGen\.current \|\| step !== "generate" \|\| anon \|\| !hook \|\| !face\) return;\s*autoGen\.current = false;\s*setSaveErr/.test(flow) && !/useEffect\(\(\) => \{ queueMicrotask\(\(\) => setSaved/.test(flow), 'one save per tap; the screens say what really happens');
  ok(!/[–—]/.test(flow.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')) && !/publish-ready|300\+|Your hook is ready/i.test(flow), 'no dashes, no publish-ready, no hook counts, never says the hook exists');
  ok(/startCheckout\(STARTER\.id, "monthly", \{ from: "start", trial: trial === true, picks: savedAt \?\? "" \}\)/.test(flow) && /\{known && free && <p/.test(flow) && /\{known && <ol/.test(flow) && /disabled=\{busy \|\| trial === null\}/.test(flow), 'trial button opens Starter checkout with the picks and the offer shown, waits until the offer is known');
  ok(/setTrial\("error"\)/.test(flow) && /Couldn&apos;t load\. Try again/.test(flow) && !/setTrial\(false\)/.test(flow), 'cannot tell if the trial is open: never guesses, offers Try again');
  ok(/if \(e\.persisted\) opening = false;/.test(read('src/lib/checkout-client.ts')) && /if \(r\.busy\) \{ setBusy\(false\); return; \}/.test(flow), 'back from Stripe: the button works again at once');
  ok(/\{laptop && \(step === "app"/.test(flow) && /useMedia\("\(prefers-reduced-motion: reduce\)"\)/.test(flow) && /autoPlay=\{motion\}/.test(flow), 'phones never load the laptop-only reel; less motion: still pictures');
  ok(/free \? "Start for \$0 today" : `Start for \$\$\{STARTER\.price\}\/mo`/.test(flow), 'no trial left: the button says the price; trial: "Start for $0 today" (founder 2026-12-31)');
  ok(/loading=\{k < 12 \? "eager" : "lazy"\}/.test(flow) && /src=\{coverOf\(r\)\}/.test(flow) && !/design-demo/.test(flow), 'grid: the library covers, lazy below the first rows, no mockup files');
  ok(/\{hook === r\.id && motion && <video src=\{videoOf\(r\)\}/.test(flow), 'only the picked hook plays');
  ok(/const HOOK_BATCH = 30;/.test(flow) && /hooks\.slice\(0, shown\)/.test(flow) && /new IntersectionObserver/.test(flow), 'the whole library, 30 at a time as they scroll');
  // Founder 2026-12-13: signed-out visitors pick too, so /start reads its own public, edge-cached list (same startHooks rule).
  ok(/loadHooks\(\)\.then\(\(hooks\) => \{ if \(alive\) setLib\(hooks\)/.test(flow) && /preload\(START_HOOKS_URL/.test(read('src/app/start/page.tsx')) && /startHooks\(items as Reference\[\]\)/.test(read('src/app/api/start/hooks/route.ts')), 'same hook list as the app (startHooks), loaded with the page');
  ok(/"set", "start_step", step/.test(flow), 'Clarity tags each step');
  ok(/if \(r\?\.status === 401\)/.test(flow) && /j\.pastDue\) \{ window\.location\.assign\("\/settings\/billing"\)/.test(flow), 'signed out or payment overdue: sent where they belong');
  ok(/c\.toBlob[\s\S]{0,80}"image\/jpeg", 0\.9/.test(flow), 'input capped; photos shrunk to JPEG before upload');
  ok(!/<TrialButton viewer=\{viewer\} cycle=\{cycle\} className="mt-6" \/>/.test(read('src/components/pricing-page.tsx')), 'Pricing: no trial button at the top');
  ok(/robots: \{ index: false \}/.test(read('src/app/start/page.tsx')), '/start is not indexed');
  // Founder 2026-12-29: the card screen is one calm screen (Cal AI pattern): their saved hook, the trial timeline, no
  // payment today, the button pinned at the bottom on phones. No "What you get" list (the landing and "Ready to make your
  // hook" already sell). Edge cases: no app link ("your app"), their own photo ("Starring you"), no picture yet.
  {
    const card = flow.slice(flow.indexOf('export function Trial('), flow.indexOf('/** Their hook in the middle (playing'));
    // Founder 2026-12-31: the outcome with proof. Their hook in the middle of a fan of 4 viral library reels, then
    // "Your hook is saved", "This reel got <views> views.", "Make reels for <app> in the same viral format."
    ok(flow.includes('Your hook is saved') && flow.includes('This reel got {views} views.') && flow.includes('Make reels for {app} in the same viral format.') && card.includes('<CardProof views={views} app={app} />') && !/What you get|<Perk|LazyEditor|Remade with AI|one tap away/.test(card), 'card screen: saved hook, proof line, their app line; no feature list');
    ok(card.includes('const app = appName(site);') && /<Trial hook=\{picked\} lib=\{lib\} faceSrc=\{faceSrc\} faceName=\{faceName\} site=\{site\}/.test(flow) && /const site = safeSite\(link\) \|\| "your app";/.test(flow), 'card screen: their app name from what they typed; skipped says your app');
    ok(card.includes('const others = useMemo(() => fanReels(lib, hook.id), [lib, hook.id]);') && flow.includes('{others.slice(0, 4).map((r, k) =>'), 'card screen: the 4 fixed fan reels, never their own one twice');
    ok(card.includes('const views = hook.views ? fmtViews(hook.views) : "";') && flow.includes('{views && <p className={`mt-3') && flow.includes('{views && <span className="absolute top-1.5'), 'card screen: a hook without a view count shows no views line or badge');
    ok((flow.match(/\{faceSrc && <img src=\{faceSrc\}/g) || []).length >= 1 && !card.includes('<img src={faceSrc}'), 'card screen: no broken face picture when there is none yet');
    ok(!flow.includes('next/dynamic') && !flow.includes('MiniEditor'), 'card screen: the mini editor is no longer loaded on /start');
    ok(card.includes('{fan(laptop)}') && card.includes('{fan(!laptop)}') && card.includes('play={motion && play && !big}') && flow.includes('<video ref={vid} src={play ? videoOf(hook) : undefined}'), 'card screen: only the video for this screen size loads, none under less motion (Codex 2026-12-29)');
    ok(/\$\{FOOTER\} mt-6 lg:static/.test(card) && card.includes('No payment due today') && card.includes('"Start for $0 today"'), 'card screen: button pinned at the bottom on phones, with No payment due today');
    ok(card.includes('lg:flex') && card.includes('lg:hidden') && card.includes('scale-[0.85]') && card.includes('scale-[1.38]') && card.includes('{known && <h1') && card.includes('{free ? "How your free trial works" : "How your plan works"}') && !card.includes('free || !known'), 'card screen: phone band 15% smaller fan (whole timeline above the button), laptop big band; paid offer says How your plan works');
    ok(flow.includes('{big && <BigReel src={videoOf(hook)}') && flow.includes('if (d && !d.open) d.showModal();') && flow.includes('onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}') && flow.includes('before?.focus();'), 'card screen: tapping their hook opens it full screen in a real modal dialog (focus kept inside, Esc closes, focus goes back; Codex 2026-12-31)');
    ok(card.includes('play={motion && play && !big}') && flow.includes('if (play) void v.play().catch(() => {}); else v.pause();') && flow.includes('[overflow-wrap:anywhere]'), 'card screen: the small hook stops while the big one plays; a long name wraps (Codex 2026-12-31)');
    ok(flow.includes('<span aria-hidden className={`shrink-0 ${big ? "w-[30px]" : "w-6"}`} />'), 'card screen: headline words centered on the lines under them (founder 2026-12-31 spacing)');
    {
      const site = load('src/lib/site-name.ts');
      const cases = [['listavolt.lovable.app', 'Listavolt'], ['https://www.getmavya.com/pricing', 'Getmavya'], ['app.notion.so', 'Notion'], ['shop.co.uk', 'Shop'], ['myapp.vercel.app', 'Myapp'], ['Listavolt', 'Listavolt'], ['budget buddy', 'budget buddy'], ['', 'your app'], ['your app', 'your app'], ['user:pass@evil.com/x', 'your app'], ['https://u:p@evil.com/x', 'Evil'], ['x'.repeat(40), 'your app'], ['a'.repeat(40) + '.com', 'your app'], ['token=abc123', 'your app'], ['Bearer abc123', 'your app'], ['my key', 'your app'], ['sk_live_abcdef', 'your app'], ['a1b2c3d4e5f6', 'your app'], ['App 2', 'App 2'], ['Notes+', 'Notes+'], ['one two three four five', 'your app']];
      const bad = cases.filter(([i, want]) => site.appName(i) !== want).map(([i, want]) => `${i.slice(0, 20)} -> ${site.appName(i)} (want ${want})`);
      ok(bad.length === 0, `appName: links read as the app's name, names as typed, nothing or too long says your app ${bad.join('; ')}`);
    }
    {
      // klg* 2026-12-31: 5 daily reads spent on a Facebook link, all failing (login wall).
      const site = load('src/lib/site-name.ts');
      const cases = [['facebook.com', 'Facebook'], ['m.facebook.com', 'Facebook'], ['www.instagram.com', 'Instagram'], ['tiktok.com', 'TikTok'], ['x.com', 'X'], ['twitter.com', 'X'], ['threads.net', 'Threads'], ['LinkedIn.com', 'LinkedIn'], ['fb.me', 'Facebook'], ['facebook.com.', 'Facebook'], ['notfacebook.com', null], ['facebook.com.evil.io', null], ['linktr.ee', null], ['stan.store', null], ['mavya.app', null], ['box.com', null]];
      const bad = cases.filter(([i, want]) => site.socialSite(i) !== want).map(([i, want]) => `${i} -> ${site.socialSite(i)} (want ${want})`);
      ok(bad.length === 0, `socialSite: social login walls by host and subdomain, look-alikes and link pages pass ${bad.join('; ')}`);
      const prod = read('src/lib/server/product-read.ts');
      // Run the real reader with counted stubs: a social link must answer 422 with no daily read and no Gemini call.
      const calls = { budget: 0, gemini: 0, finish: 0 };
      let answer = { name: '' };
      class GeminiError extends Error {}
      const reader = load('src/lib/server/product-read.ts', {
        '@/lib/server/ai-budget': { beginAI: async () => { calls.budget++; return { token: 't' }; }, finishAI: async () => { calls.finish++; return Response.json({}); } },
        '@/lib/server/gemini': { GeminiError, geminiJSON: async () => { calls.gemini++; return answer; } },
      });
      const run = { id: 'r1', updatedAt: 'x' };
      const fb = await reader.readProduct('u', run, 'https://m.facebook.com/kacey');
      const fbBody = await fb.json();
      ok(fb.status === 422 && fbBody.error === "We can't open Facebook pages. Use your own website, or describe it in the box below." && calls.budget === 0 && calls.gemini === 0, `Analyze: a social link answers 422 before any daily read or AI call (${fb.status} ${calls.budget} ${calls.gemini})`);
      const empty = await reader.readProduct('u', run, 'kacey.example');
      const emptyBody = await empty.json();
      ok(empty.status === 422 && emptyBody.error === "Couldn't read that page. Check the link, or describe it in the box below." && calls.budget === 1 && calls.gemini === 1 && calls.finish === 0, `Analyze: a page with nothing read points at the describe box (${empty.status} ${emptyBody.error})`);
      ok(prod.includes('anything a person sells or\noffers online: a course, coaching, a community, a shop or a service') && prod.includes('If the site cannot be opened or offers nothing at all, answer {"name": ""}.') && !prod.includes('is not a software product'), 'Analyze: any online business is read, not only software (klg*, a mom coach)');
      // The calendar analyzer: same guard, before the plan check, the daily claim and Gemini.
      const pc = { claim: 0, gemini: 0, sub: 0 };
      const posts = load('src/app/api/posts/app/route.ts', {
        '@/lib/server/scheduled-posts': { claimAnalysis: async () => { pc.claim++; return true; }, saveAnalysis: async () => null },
        '@/lib/server/posts-route': { postsUser: async () => ({ who: 'u' }), noStore: (r) => r, unavailable: () => Response.json({}, { status: 503 }) },
        '@/lib/server/gemini': { GeminiError, geminiJSON: async () => { pc.gemini++; return { name: '' }; } },
        '@/lib/server/usage': { adminUser: async () => false, subscriptionOf: async () => { pc.sub++; return { plan: 'starter' }; } },
        '@/lib/scheduled-posts': load('src/lib/scheduled-posts.ts'),
      });
      const pr = await posts.POST(new Request('https://mavya.app/api/posts/app', { method: 'POST', body: JSON.stringify({ url: 'www.instagram.com/kacey', rev: '1' }) }));
      const prBody = await pr.json();
      ok(pr.status === 422 && prBody.error === "We can't open Instagram pages. Use your own website, or type your link and hashtags yourself." && pc.claim === 0 && pc.gemini === 0 && pc.sub === 0, `calendar analyzer: a social link answers 422 before any daily analysis or AI call (${pr.status} ${pc.claim} ${pc.gemini})`);
    }
    {
      const fan = load('src/lib/card-fan.ts');
      const h = (id) => ({ id, views: 1, coverUrl: id, sourceUrl: '', clip: '' });
      const lib = [...fan.FAN, ...fan.FAN_SPARES, 'x'].map(h);
      const ids = (picked, l = lib) => fan.fanReels(l, picked).map((r) => r.id);
      ok(JSON.stringify(ids('x')) === JSON.stringify([...fan.FAN]), 'fan: the 4 fixed reels in order');
      ok(JSON.stringify(ids(fan.FAN[2])) === JSON.stringify([fan.FAN[0], fan.FAN[1], fan.FAN_SPARES[0], fan.FAN[3]]), 'fan: picked one of the 4, a spare takes its slot');
      ok(!ids(fan.FAN_SPARES[0]).includes(fan.FAN_SPARES[0]) && ids(fan.FAN_SPARES[0]).length === 4, 'fan: picked a spare, it never shows');
      ok(JSON.stringify(ids('x', lib.filter((r) => r.id !== fan.FAN[1]))) === JSON.stringify([fan.FAN[0], fan.FAN_SPARES[0], fan.FAN[2], fan.FAN[3]]), 'fan: a reel gone from the library is filled by a spare');
      ok(ids('x', [h('x')]).length === 0 && new Set(ids(fan.FAN[0])).size === ids(fan.FAN[0]).length, 'fan: empty library shows no side reels; never one twice');
    }
  }
  // Founder 2026-12-22: the trial's Today step says "Free." (felt faster than "Pay $0").
  // Founder 2026-12-27: the mini editor (now only on the landing) plays the founder's real reel, not a computer drawing.
  {
    const ed = read('src/components/mini-editor.tsx');
    ok(['editor-reel.mp4', 'editor-reel.webp', 'editor-strip.webp'].every((f) => ed.includes(`/landing/${f}`) && fs.existsSync(`public/landing/${f}`)), 'Easy editor: the reel, its still and its frame strip ship with the site');
    ok(fs.statSync('public/landing/editor-reel.mp4').size < 600_000, 'Easy editor: the reel stays small (under 600 KB)');
    ok(ed.includes('const load = shouldLoad({ motion, near, idle });') && ed.includes('src={load ? REEL.clip : undefined}') && ed.includes('new IntersectionObserver') && ed.includes('useEffect(() => afterLoadIdle(() => setIdle(true)), []);') && ed.includes('preload="none"'), 'Easy editor: the reel loads only on screen, after the page has loaded and the browser is idle; less motion = the still (founder 2026-12-27: no slowness)');
    ok(fs.statSync('public/landing/editor-reel.mp4').size < 300_000 && fs.statSync('public/landing/editor-reel.webp').size < 20_000, 'Easy editor: reel under 300 KB, still under 20 KB');
    ok(ed.includes('Object.assign(head.current.style, headAt(v.currentTime, TOTAL))') && ed.includes('const now = clockStep(MARKS, v.currentTime, last);') && ed.includes('if (now.changed) {'), 'Easy editor: playhead moves every frame without React; the caption switches on the exact frame its clip starts (founder 2026-12-27)');
    ok(ed.includes("if (!v || !load || !playing) { v?.pause(); return; }") && ed.includes('const playing = want && motion;') && ed.includes('return () => { alive = false; cancelAnimationFrame(raf); v.pause(); };') && ed.includes('.catch((e) => { if (playRefused(e, alive)) setWant(false); })') && ed.includes('alive = false;'), 'Easy editor: no loop while paused, off screen or less motion; the video stops on cleanup (Codex 2026-12-27)');
    ok(/const playing = want && motion;[\s\S]*\}, \[playing, load\]\);/.test(ed), 'Easy editor: follows a less motion change while open');
    ok(ed.includes('const BARS = WAVE.map(') && ed.includes('line-clamp-2') && !ed.includes(' truncate '), 'Easy editor: waveform drawn once; the caption line wraps to 2 lines, not cut to 1');
    ok(/\{TEXTS\.find\(on\)\?\.text \?\? TEXTS\[0\]\.text\}/.test(ed) && !/\{x\.text\}/.test(ed), 'Easy editor: caption blocks have no words; the full caption reads in the line below');
    ok(ed.includes('{ from: 0, to: 2.6, text: "my app demo got 40 views then I realized why 😜" }') && ed.includes('{ from: 14.95, to: TOTAL, text: "link in bio" }') && ed.includes('"link in bio"'), 'Easy editor: the latest Mavya export\'s real captions');
    ok(!/#f5b301|yellow|amber/.test(ed), 'Easy editor: no yellow text blocks (founder 2026-12-27)');
    ok(/className="relative grid min-h-0 flex-1[^"]*\bbg-bg\b[^"]*radial-gradient\(rgba\(15,23,42,0\.10\)_1px,transparent_1px\)[^"]*\[background-size:8px_8px\]/.test(ed) && !/\bbg-ink\b/.test(ed) && !/blur-(sm|md|lg|xl)/.test(ed), 'Easy editor: light dotted stage like the real editor, no black stage, no blurred edges (founder 2026-12-27)');
    ok(/aspect-\[9\/16\][^"]*\brounded-lg\b[^"]*shadow-\[0_8px_18px_-8px_rgba\(15,23,42,0\.45\)\][^"]*\bring-1 ring-line\b/.test(ed), 'Easy editor: rounded video with a light ring (founder 2026-12-27 look A)');
    ok(ed.includes('poster={near ? REEL.cover : undefined}') && ed.includes('backgroundImage: near ? `url(${REEL.strip})` : undefined'), 'Easy editor: no picture is fetched before the row is near the screen (Codex 2026-12-27)');
    // Behaviour, not just words: the timing helpers themselves.
    const clock = load('src/lib/mini-editor-clock.ts');
    { const a = clock.headAt(0, 16.09), b = clock.headAt(16.083, 16.09), c = clock.headAt(20, 16.09), d = clock.headAt(8.045, 16.09);
      ok(a.left === '0%' && a.transform === 'translateX(-0%)' && c.left === '100%' && c.transform === 'translateX(-100%)' && Math.abs(parseFloat(b.left) - parseFloat(b.transform.slice(12))) < 1e-9 && parseFloat(b.left) > 99.9 && parseFloat(d.left) === 50, 'Easy editor: playhead line stays inside the timeline, its right edge lands on the end at the last frame (founder 2026-12-27)'); }
    ok(/overflow-x-clip[^"]*"[\s\S]{0,80}ref=\{head\}[^>]*style=\{headAt\(t, TOTAL\)\}/.test(ed) && !/ref=\{head\}[^>]*-translate-x-1\/2/.test(ed), 'Easy editor: playhead knob never shows past the timeline ends (founder 2026-12-27)');
    const marks = [0, 2.6, 5.6, 7.1, 8.73, 11.5, 13.63, 14.95];
    ok(clock.markAt(marks, 2.599) === 0 && clock.markAt(marks, 2.6) === 2.6 && clock.markAt(marks, 8.7299) === 7.1 && clock.markAt(marks, 8.73) === 8.73 && clock.markAt(marks, 16) === 14.95, 'Easy editor: the caption switches on the exact frame its clip starts');
    {
      let last = { mark: -1, sec: -1 }, redraws = 0;
      for (let f = 0; f <= 16.09 * 60; f++) { const n = clock.clockStep(marks, f / 60, last); if (n.changed) { redraws++; last = { mark: n.mark, sec: n.sec }; } }
      ok(redraws <= marks.length + 17, `Easy editor: about one redraw a second over a 60 fps play (${redraws} for 966 frames)`);
    }
    ok(!clock.shouldPlay({ motion: true, near: false, idle: true, want: true }) && !clock.shouldPlay({ motion: true, near: true, idle: false, want: true }) && !clock.shouldPlay({ motion: false, near: true, idle: true, want: true }) && !clock.shouldPlay({ motion: true, near: true, idle: true, want: false }) && clock.shouldPlay({ motion: true, near: true, idle: true, want: true }), 'Easy editor: plays only on screen, after load, with motion allowed and not paused');
    ok(clock.playRefused({ name: 'NotAllowedError' }, true) && !clock.playRefused({ name: 'AbortError' }, true) && !clock.playRefused({ name: 'NotAllowedError' }, false), 'Easy editor: a play cut short by scrolling away never stops autoplay for later (Codex 2026-12-27)');
    ok(ed.includes('className={EDITOR_BOX}') && /h-\[288px\][^"]*lg:h-\[356px\]/.test(clock.EDITOR_BOX) && ed.includes('flex h-[30px] shrink-0') && !ed.includes('min-h-[26px]'), 'Easy editor: one fixed size, so nothing moves when it appears or a caption wraps');
    ok(ed.includes('new IntersectionObserver(([e]) => setNear(e.isIntersecting));') && !clock.afterLoadIdle.toString().includes('timeout:') && ed.includes('disabled={!motion}'), 'Easy editor: reel only when really on screen, idle never forced by a time limit, play button off under less motion (Codex 2026-12-27)');
    ok(ed.includes('aria-label={playing ? "Pause video" : "Play video"}') && !ed.includes('tabIndex={-1}') && !ed.includes('<div ref={box} aria-hidden'), 'Easy editor: keyboard and screen reader users can pause the looping reel (Codex 2026-12-27)');
    ok(!/[\u2013\u2014]/.test(ed), 'Easy editor: no dashes');
  }
  ok(flow.includes('[LockOpen, "Today", `Free. Make your ${TRIAL.hooks} reels now.`, true]') && !flow.includes('Pay $0.'), 'trial Today step: "Free. Make your 3 reels now." (founder 2026-12-31: say reel)');
  // Founder 2026-12-28: the laptop phone plays a real 11M view library reel (full: hook then app demo), note in grey.
  ok(flow.includes('src={motion ? "/landing/viral-11m-full.mp4" : undefined} poster="/landing/viral-11m.webp"') && fs.statSync('public/landing/viral-11m-full.mp4').size < 960_000 && fs.existsSync('public/landing/viral-11m.webp'), 'reel panel: full 11M reel, no bigger than the old reel');
  ok(flow.includes('text-soft`}>Make viral reels like this<br />11M+ views</span>') && flow.includes('{laptop && (step === "app" || step === "analyze" || step === "setup") && <ReelPanel'), 'reel panel: grey note with 11M+ views, laptop only (phone unchanged)');
});
// Bug 2026-12-30 (outside review): Enter / the phone keyboard's Go key did nothing in the app link box. Now it continues like the button, only with text typed.
{
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "src/components/start-flow.tsx"), "utf8");
  if (!src.includes('onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && link.trim()) { e.preventDefault(); go("analyze"); } }} enterKeyHint="go"')) { console.error("FAIL: Enter in the app link box continues to the next step"); process.exit(1); }
  console.log("PASS: Enter in the app link box continues to the next step");
}
