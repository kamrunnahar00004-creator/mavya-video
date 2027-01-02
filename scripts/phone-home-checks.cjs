// Phone home screen (founder 2027-01-01, approved mockup): the newest reel and its one next step, the rest listed and
// grouped by app. Behavior checks on the real rules (src/lib/phone-home.ts with the real runSteps), plus wiring.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let n = 0;
const check = (name, fn) => { fn(); n++; };

const adjust = load('src/lib/adjust.ts');
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust });
const home = load('src/lib/phone-home.ts', { '@/lib/edit': edit });

const run = (over = {}) => ({ id: 'r1', title: 'Untitled run', createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z', sourceRefId: null, demo: [], hook: { mode: 'steal', text: '', clip: null, avatarIndex: null, variationIndex: null }, ...over });
const made = { sourceRefId: 'ref1', product: { url: 'https://datapulse.io', brief: { name: 'Datapulse' }, at: 'x' }, hook: { mode: 'steal', text: 'hi', clip: null, avatarIndex: null, variationIndex: null, face: { kind: 'character', id: 'ava' }, generated: { src: 'https://x/hook.mp4' } } };
const exported = { ...made, exports: [{ src: 'https://x/old.mp4', seconds: 9, at: '2026-12-30T00:00:00Z' }, { src: 'https://x/new.mp4', seconds: 10, at: '2027-01-01T00:00:00Z' }] };

check('empty reel is started, next step is the app', () => {
  assert.equal(home.stageOf(run()), 'started');
  assert.deepEqual({ ...home.heroCopy(run()) }, { title: 'Your reel is started', sub: 'Next: tell us about your app.', main: 'Finish this reel' });
});
check('started reel names the real next step (face missing)', () => {
  const r = run({ sourceRefId: 'ref1', product: made.product });
  assert.equal(home.heroCopy(r).sub, 'Next: add your face.');
});
check('made video, no demo: half done, next is the app demo', () => {
  const r = run(made);
  assert.equal(home.stageOf(r), 'half');
  assert.deepEqual({ ...home.heroCopy(r) }, { title: 'Your reel is half done', sub: 'Next: add your app demo.', main: 'Finish this reel' });
  assert.equal(home.rowStatus(r), 'Not finished');
});
check('exported reel is ready, main button saves it', () => {
  const r = run(exported);
  assert.equal(home.stageOf(r), 'ready');
  assert.equal(home.heroCopy(r).title, 'Your reel is ready');
  assert.equal(home.heroCopy(r).main, 'Save to phone');
  assert.equal(home.rowStatus(r), 'Ready to post');
});
check('an export counts even without a made AI video (own upload)', () => {
  assert.equal(home.stageOf(run({ exports: exported.exports })), 'ready');
});
check('empty exports list is not ready', () => {
  assert.equal(home.stageOf(run({ ...made, exports: [] })), 'half');
});
check('app name: brief name, else website host without www, else none', () => {
  assert.equal(home.appOf(run(made)), 'Datapulse');
  assert.equal(home.appOf(run({ product: { url: 'https://www.tarot.app/x', brief: { name: '  ' }, at: 'x' } })), 'tarot.app');
  assert.equal(home.appOf(run({ product: { url: 'not a url', brief: { name: '' }, at: 'x' } })), null);
  assert.equal(home.appOf(run()), null);
});
check('one app (or none): one untitled group, order kept', () => {
  const a = run({ id: 'a', ...made }), b = run({ id: 'b' }), c = run({ id: 'c', ...made });
  const g = home.groupsOf([a, b, c]);
  assert.equal(g.length, 1);
  assert.equal(g[0][0], null);
  assert.deepEqual([...g[0][1].map((r) => r.id)], ['a', 'b', 'c']);
});
check('2+ apps: grouped by app in order seen, no-app reels last as Other reels', () => {
  const tarot = { url: 'https://tarot.app', brief: { name: 'Tarot Guide' }, at: 'x' };
  const reels = [run({ id: 'a', product: tarot }), run({ id: 'b' }), run({ id: 'c', ...made }), run({ id: 'd', product: tarot })];
  const g = JSON.parse(JSON.stringify(home.groupsOf(reels).map(([k, v]) => [k, v.map((r) => r.id)])));
  assert.deepEqual(g, [['Tarot Guide', ['a', 'd']], ['Datapulse', ['c']], ['Other reels', ['b']]]);
});
check('every reel appears exactly once across groups', () => {
  const tarot = { url: 'https://tarot.app', brief: { name: 'Tarot Guide' }, at: 'x' };
  const reels = [run({ id: 'a', product: tarot }), run({ id: 'b' }), run({ id: 'c', ...made })];
  const ids = [...home.groupsOf(reels).flatMap(([, v]) => v.map((r) => r.id))].sort();
  assert.deepEqual(ids, ['a', 'b', 'c']);
});

const ui = fs.readFileSync('src/components/phone-home.tsx', 'utf8');
const list = fs.readFileSync('src/components/runs-list.tsx', 'utf8');
const pages = fs.readFileSync('src/lib/server/list-pages.ts', 'utf8');
check('phone home shows on phones only, desktop grid on md+ only', () => {
  // Desktop plan D1: the same home, wide, on computers with ?newdesk=1 only; phones keep md:hidden.
  assert.ok(ui.includes('const shown = wide ? "" : "md:hidden";') && ui.includes('className={`card flex h-full flex-col overflow-hidden ${shown}`}'));
  assert.match(list, /\{phone \|\| newDesk \? <PhoneHome wide=\{!phone\} runs=\{runs\}/);
  assert.match(list, /className="card hidden h-full flex-col overflow-hidden md:flex"/);
});
check('ready reel saves the newest export through the share sheet helper, fetched ahead', () => {
  assert.match(ui, /r\.exports\?\.at\(-1\)/);
  assert.match(ui, /useEffect\(\(\) => \{ if \(href\) prepare\(href\); \}, \[href\]\)/);
  assert.match(ui, /saveToPhone\(href, file\)/);
});
check('phone keeps Delete and Load more (no lost features)', () => {
  assert.match(ui, /onClick=\{\(\) => \{ setOpen\(false\); onDelete\(run\); \}\}/);
  assert.match(ui, /Show more reels/);
  assert.match(list, /onDelete=\{\(r\) => void remove\(r\)\}/);
});
check('trial line reads the real allowance, only for trial users', () => {
  assert.match(ui, /fetch\("\/api\/usage"\)/);
  assert.match(ui, /u\?\.trial && typeof u\.limit === "number"/);
  assert.match(ui, /free reels left/);
});
check('customer copy: no dashes, says reel, never publish-ready', () => {
  const text = fs.readFileSync('src/lib/phone-home.ts', 'utf8') + ui;
  assert.doesNotMatch(text, /[\u2013\u2014]/);
  assert.doesNotMatch(text, /publish-ready/i);
  // "Download hook" is the shared helper's word, replaced on screen by "Download reel".
  assert.doesNotMatch(text.match(/"[^"]*"/g).filter((t) => t !== '"Download hook"').join(' '), /\bhooks?\b/i);
  assert.match(ui, /saveLabel === "Download hook" \? "Download reel" : saveLabel/);
});

// The real list endpoint data (Codex 2027-01-01: the summary dropped exports and the app name, so "ready" and grouping
// never worked live while the fabricated-run checks passed). Both paths: hosted (SQL rows) and local (stored runs).
const fullRun = (id, over) => ({ id, title: 't', createdAt: '2027-01-01T00:00:00Z', updatedAt: 'x', sourceRefId: null, demo: { clip: null, clips: [] },
  hook: { mode: 'steal', text: 'secret words', clip: null, avatarIndex: null, variationIndex: null, face: { kind: 'character', id: 'ava' }, generated: { src: 'https://x/h.mp4', providerId: 'p' } }, ...over });
const stored = [
  fullRun('a', { sourceRefId: 'ref', product: { url: 'https://datapulse.io', brief: { name: 'Datapulse', oneLiner: 'long text' }, at: 'x' },
    exports: [{ src: 'https://x/1.mp4', seconds: 9, at: '2026-12-01T00:00:00Z' }, { src: 'https://x/2.mp4', seconds: 10, at: '2027-01-01T00:00:00Z', demo: { src: 'd', seconds: 3 } }] }),
  fullRun('b', { createdAt: '2026-12-30T00:00:00Z', product: { url: 'https://tarot.app', brief: { name: 'Tarot Guide' }, at: 'x' } }),
  fullRun('c', { createdAt: '2026-12-29T00:00:00Z', productNotes: 'my own words', hook: { mode: 'steal', text: '', clip: null, avatarIndex: null, variationIndex: null } }),
];
const runSummary = async (cloudOn) => {
  const selects = [];
  const sqlRows = stored.map((r) => ({ id: r.id, created_at: r.createdAt, title: r.title, updatedAt: r.updatedAt, sourceRefId: r.sourceRefId, hook: r.hook, demo: r.demo, product: r.product ?? null, sounds: null, sound: null, productNotes: r.productNotes ?? null, exports: r.exports ?? null }));
  const builder = (table) => { const q = { select(sel) { selects.push([table, sel]); return q; }, eq: () => q, is: () => q, or: () => q, in: () => q, order: () => q, limit: async () => ({ data: table === 'runs' ? sqlRows : [], error: null }), then: (ok) => ok({ data: [], error: null }) }; return q; };
  const pages = load('src/lib/server/list-pages.ts', {
    '@/lib/supabase/server': { createSupabaseAdminClient: () => ({ from: builder }) },
    '@/lib/server/store': { cloud: () => cloudOn, listRuns: async () => structuredClone(stored), listReferences: async () => [], listAssets: async () => [] },
    '@/lib/server/covers': { coverLinks: async () => new Map() },
  });
  const page = await pages.listPage('runs', 'u1', new Request('http://x/api/runs?view=summary'));
  return { items: JSON.parse(JSON.stringify(page.items)), selects };
};
const asyncChecks = [];
const checkAsync = (name, fn) => asyncChecks.push([name, fn]);
for (const cloudOn of [true, false]) {
  const where = cloudOn ? 'hosted' : 'local';
  checkAsync(`${where} summary: newest export only, slim (no demo part)`, async () => {
    const { items } = await runSummary(cloudOn);
    assert.deepEqual(items[0].exports, [{ src: 'https://x/2.mp4', seconds: 10, at: '2027-01-01T00:00:00Z' }]);
    assert.equal(items[1].exports, undefined);
  });
  checkAsync(`${where} summary: hook words kept (the saved file is named from them)`, async () => {
    const { items } = await runSummary(cloudOn);
    assert.equal(items[0].hook.text, 'secret words');
  });
  checkAsync(`${where} summary: app name and website kept, nothing else of the brief`, async () => {
    const { items } = await runSummary(cloudOn);
    assert.deepEqual(items[0].product, { url: 'https://datapulse.io', brief: { name: 'Datapulse' } });
    assert.equal(items[2].product, null);
  });
  checkAsync(`${where} summary feeds the home rules: ready, grouped by app, own words count as the app step`, async () => {
    const { items } = await runSummary(cloudOn);
    assert.equal(home.stageOf(items[0]), 'ready');
    assert.deepEqual(JSON.parse(JSON.stringify(home.groupsOf(items).map(([k, v]) => [k, v.map((r) => r.id)]))), [['Datapulse', ['a']], ['Tarot Guide', ['b']], ['Other reels', ['c']]]);
    assert.equal(home.heroCopy(items[2]).sub, 'Next: pick a reel to copy.');
  });
}
checkAsync('hosted summary reads productNotes and exports in its select', async () => {
  const { selects } = await runSummary(true);
  const runsSelect = selects.find(([t]) => t === 'runs')[1];
  assert.match(runsSelect, /productNotes:data->>productNotes/);
  assert.match(runsSelect, /exports:data->exports/);
});
check('phone keeps Rename and Delete on every reel, the newest too', () => {
  assert.match(ui, /<ReelMenu dark run=\{current\}/);
  assert.match(ui, /<ReelMenu run=\{r\}/);
  assert.match(ui, /window\.prompt\("Name this reel"/);
  assert.match(list, /onRename=\{\(r, t\) => void rename\(r, t\)\}/);
});
check('menu works by keyboard: focus in, arrows, Escape/Tab close and focus back', () => {
  assert.match(ui, /items\(\)\[0\]\?\.focus\(\)/);
  assert.match(ui, /e\.key === "Escape" \|\| e\.key === "Tab"/);
  assert.match(ui, /trigger\.current\?\.focus\(\)/);
  assert.match(ui, /aria-haspopup="menu"/);
});
check('only one screen is mounted (hidden one would fetch pictures, video, usage)', () => {
  assert.match(list, /const phone = usePhoneWidth\(\);/);
  assert.match(list, /\{phone \|\| newDesk \? <PhoneHome wide=\{!phone\} /);
});

const { finish } = require('./check-module.cjs');
finish('phone-home-checks', n + asyncChecks.length, () => n, async () => {
  for (const [, fn] of asyncChecks) { await fn(); n++; }
});
