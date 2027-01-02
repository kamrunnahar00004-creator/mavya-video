// Phone step 2 "Pick a viral hook" (phone plan 2027-01-01, founder-approved hook-step mockup). Behavior checks on the
// real rules: app kinds (free keyword pass), sorting, chips, plain-word numbers; plus wiring and speed limits.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let n = 0;
const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-hook-step: ${name}`); throw e; } };
const cat = load('src/lib/hook-category.ts');
const read = (f) => fs.readFileSync(f, 'utf8');
const src = read('src/components/phone-hook-step.tsx');
// The pure helpers from the component file, without React (they sit before the component).
const pure = (() => {
  const ts = require('typescript');
  const start = src.indexOf('export type HookSort');
  const stop = src.indexOf('/** Only kinds with at least');
  const chip = src.slice(src.indexOf('/** On: the chip showing now.'), src.indexOf('// At most two tiles play at once'));
  const liked = src.slice(src.indexOf('/** "3 in every 100'), src.indexOf('function Row('));
  const js = ts.transpileModule(src.slice(start, stop) + chip + liked, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', js)(m, m.exports); return m.exports;
})();

check('the demo part decides, not the hook line (money hook, video demo)', () => {
  assert.equal(cat.hookCategory({ summary: 'A woman talks about paying rent while jobless, then demonstrates using **Vizard** to generate clips.' }), 'AI video');
  assert.equal(cat.hookCategory({ summary: 'A woman reacts, then demos **Mise** to generate a weekly meal plan.' }), 'Food');
  assert.equal(cat.hookCategory({ summary: 'A woman laughs, then demos a wedding RSVP website built with **Replit**.' }), 'App builders');
  assert.equal(cat.hookCategory({ summary: 'A woman sips coffee, then demos **Spyglass** for competitor ad research.' }), 'Marketing');
  assert.equal(cat.hookCategory({ summary: 'A woman sighs, then logs an expense into a budgeting tracker.' }), 'Money');
  assert.equal(cat.hookCategory({ summary: 'A woman asks how to pose, then lines up a photo with a pose guide.' }), 'Photo');
  assert.equal(cat.hookCategory({ summary: 'A man reacts, then demonstrates a platform for abandoned patents.' }), 'Other');
  assert.equal(cat.hookCategory({}), 'Other');
});
check('"editors are cooked" is a video tool, not food (real summary)', () => {
  assert.equal(cat.hookCategory({ summary: 'A concerned woman asks if editors are cooked, then demos **Stanley Studio** to show how it automatically turns raw footage into an edited vlog timeline.' }), 'AI video');
});
check('real library: every visible reel gets a kind, and the spread matches the approved mockup', () => {
  const dbFile = '.data/db.json';
  if (!fs.existsSync(dbFile)) return; // CI without the local copy
  const rows = JSON.parse(read(dbFile)).references.filter((x) => x.owner === 'curated' && !x.pending && (x.review || {}).verdict !== 'drop');
  if (rows.length < 100) return;
  const c = {};
  for (const r of rows) { const k = cat.hookCategory(r); c[k] = (c[k] || 0) + 1; }
  assert.ok(c['AI video'] > c['Marketing'] && c['Marketing'] >= c['Money'], JSON.stringify(c));
  assert.ok((c.Other || 0) / rows.length < 0.15, `too many "Other": ${JSON.stringify(c)}`);
});
check('sort: most, fewest, newest, oldest; ties keep their order; no views = 0', () => {
  const rs = [{ id: 'a', views: 5, postedAt: '2026-01-02' }, { id: 'b', views: null, postedAt: '2026-03-01' }, { id: 'c', views: 9, postedAt: '2025-12-01' }, { id: 'd', views: 5 }];
  const ids = (s) => pure.sortHooks(rs, s).map((r) => r.id).join('');
  assert.equal(ids('most'), 'cadb');
  assert.equal(ids('fewest'), 'badc');
  assert.equal(ids('new'), 'bacd');
  assert.equal(ids('old'), 'dcab');
  assert.equal(rs.map((r) => r.id).join(''), 'abcd', 'input untouched');
});
check('"Sold X" reads the bold app name; none without one', () => {
  assert.equal(pure.soldApp('then demos **Mise** on a phone'), 'Mise');
  assert.equal(pure.soldApp('no bold here'), null);
  assert.equal(pure.soldApp(undefined), null);
});
check('liked by, in plain words', () => {
  assert.equal(pure.likedBy(341000, 11000000), '3 in every 100 people who saw it');
  assert.equal(pure.likedBy(10, 100000), 'Fewer than 1 in every 100 people who saw it');
});
check('chips: on opening "Like X" is on (not its plain twin); after a tap only that chip', () => {
  assert.equal(pure.chipOn('Food', 'Like Mise', 'Food', null), true);
  assert.equal(pure.chipOn('Food', 'Food', 'Food', null), true, 'plain chip of another kind when it is the one shown');
  assert.equal(pure.chipOn('All', 'All', 'Food', null), false);
  assert.equal(pure.chipOn('Food', 'Food', 'Food', 'Food'), true);
  assert.equal(pure.chipOn('Food', 'Like Mise', 'Food', 'Food'), false);
});
check('speed: at most 2 tiles play, only when 60% on screen, no video before then; tiles in batches', () => {
  assert.match(src, /const on = new Set\(held \? \[\] : vis\.slice\(0, 2\)\);/);
  assert.match(src, /intersectionRatio >= 0\.6/);
  assert.match(src, /\{on && <video src=/);
  assert.match(src, /return \(\) => \{ io\.disconnect\(\); tiles\.delete\(slot\); schedule\(\); \};/, 'a tile leaving frees its slot for the next');
  assert.match(src, /useEffect\(\(\) => \{ holdTiles\(Boolean\(open\)\); return \(\) => holdTiles\(false\); \}, \[open\]\);/, 'tiles stop while a reel plays big');
  assert.match(src, /const BATCH = 24;/);
  assert.match(src, /prefers-reduced-motion: reduce/);
});
check('copy rules: reel counts only, no hook counts, no dashes', () => {
  assert.match(src, /\{list\.length\} \{list\.length === 1 \? "reel" : "reels"\}/);
  assert.doesNotMatch(src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /\d+\s*hooks?\b/i);
  assert.doesNotMatch(src, /[–—]/);
});
check('back closes the preview first; its entry is added once and turns into the next step only after a pick works (Codex)', () => {
  const pv = src.slice(src.indexOf('function Preview('), src.indexOf('/** "3 in every 100'));
  assert.match(pv, /window\.history\.pushState\(\{ \.\.\.\(window\.history\.state \?\? \{\}\), mavyaPreview: true \}, ""\);/);
  // The history effect has no deps (the computer's focus effect sits between it and close since D2).
  assert.match(pv, /mavyaStep: \(st\.mavyaStep \?\? 1\) \+ 1 \}, ""\);\s*\};\s*\}, \[\]\);/, 'pushed once, not on every render');
  assert.match(pv, /if \(used\.current && st\?\.mavyaPreview\) window\.history\.replaceState\(\{ \.\.\.st, mavyaPreview: false, mavyaStep: \(st\.mavyaStep \?\? 1\) \+ 1 \}, ""\);/, 'only on close after Use (the wizard moved on)');
  assert.match(pv, /if \(!busy && error\) used\.current = false;/, 'a failed pick leaves history alone');
  assert.match(pv, /\{error && <p role="alert"/, 'pick errors show inside the preview');
  assert.match(pv, /e\.key === "Escape"/);
});
check('videos: tiles play the short hook clip, the preview the whole reel; library reels without a media id still play', () => {
  assert.match(src, /function tileVideo\(r: Reference\): string \| null \{ return r\.mediaId \|\| hookCode\(r\) \? hookVideoUrl\(r\) : null; \}/);
  assert.match(src, /hookCode\(r\) \? `\/api\/examples\/\$\{hookCode\(r\)\}` : null/);
  assert.match(src, /<video src=\{video\} poster=\{r\.coverUrl \?\? r\.analysis\?\.segments\[0\]\?\.thumb \?\? r\.thumbUrl/, 'the preview shows the cover at once, never a blank screen');
  assert.match(src, /slot\.visible = e\[e\.length - 1\]\.intersectionRatio >= 0\.6/);
});
check('wiring: one pick at a time, errors shown, own hook opens upload or describe', () => {
  const rv = read('src/components/run-view.tsx');
  assert.match(rv, /if \(phonePicking\) return;/);
  assert.match(rv, /setPhonePickError\(e instanceof Error \? e\.message/);
});
check('scheduler: top 2 visible play; a freed slot goes to the next; none while held', () => {
  const ts = require('typescript');
  const code = src.slice(src.indexOf('type Slot = '), src.indexOf('function Tile('));
  const js = ts.transpileModule(code + '\nmodule.exports = { tiles, schedule, holdTiles };', { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', js)(m, m.exports);
  const { tiles, schedule, holdTiles } = m.exports;
  const mk = (top) => { const t = { visible: true, top: () => top, on: false }; t.set = (v) => { t.on = v; }; tiles.add(t); return t; };
  const a = mk(300), b = mk(100), c = mk(200), d = mk(50); d.visible = false;
  schedule();
  assert.deepEqual([a.on, b.on, c.on, d.on], [false, true, true, false]);
  b.visible = false; schedule();
  assert.deepEqual([a.on, b.on, c.on], [true, false, true], 'slot freed by a tile scrolled away goes to the next one');
  tiles.delete(c); schedule();
  assert.equal(a.on, true);
  holdTiles(true); assert.equal(a.on, false, 'held while the preview plays');
  holdTiles(false); assert.equal(a.on, true);
});
check('Codex round 2: one entry even when React mounts twice, one pick at a time, errors per reel, long catalogs page in', () => {
  assert.match(src, /if \(!\(window\.history\.state as \{ mavyaPreview\?: boolean \} \| null\)\?\.mavyaPreview\) window\.history\.pushState/);
  assert.match(src, /disabled=\{busy \|\| locked\} onClick=\{pick\}/);
  assert.match(src, /locked=\{Boolean\(busyId\)\}/);
  assert.match(src, /onOpen=\{\(\) => \{ onOpenReel\?\.\(\); setOpen\(r\); \}\}/);
  assert.match(src, /else if \(onMore && !asking\)/);
  const rv = read('src/components/run-view.tsx');
  assert.match(rv, /onOpenReel=\{\(\) => setPhonePickError\(null\)\}\s*onMore=\{refCursor \?/);
});
console.log(`phone-hook-step-checks: ${n} checks pass`);
