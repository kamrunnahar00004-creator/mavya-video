// Phone step 1 "What's your app?" (phone plan 2027-01-01, founder-approved app-step mockup). Behavior checks on the
// real rules in src/lib/apps.ts, plus the wiring: copying a past app is free (no AI), a new app clears the old words.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let n = 0;
const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-app-step: ${name}`); throw e; } };
const a = load('src/lib/apps.ts');
const read = (f) => fs.readFileSync(f, 'utf8');
const p = (url, name, oneLiner = '') => ({ url, brief: { name, oneLiner }, at: 'x' });

check('same app however the link was typed', () => {
  const k = a.appKey('https://datapulse.io/');
  for (const v of ['datapulse.io', 'http://www.datapulse.io', 'HTTPS://DataPulse.io/?ref=ig', ' datapulse.io// ']) assert.equal(a.appKey(v), k, v);
  assert.notEqual(a.appKey('datapulse.io/pro'), k);
});
check('apps: newest first, each once, only apps really read', () => {
  const rows = [
    { id: 'r5', product: p('https://datapulse.io', 'Datapulse') },
    { id: 'r4', product: p('https://www.datapulse.io/', 'Datapulse old') },
    { id: 'r3', product: null },
    { id: 'r2', product: { url: 'https://x.app', brief: { name: '  ' }, at: 'x' } },
    { id: 'r1', product: p('https://tarot.app', 'Tarot Guide', 'Daily tarot') },
  ];
  const out = JSON.parse(JSON.stringify(a.distinctApps(rows)));
  assert.deepEqual(out, [
    { runId: 'r5', name: 'Datapulse', url: 'https://datapulse.io', oneLiner: '' },
    { runId: 'r1', name: 'Tarot Guide', url: 'https://tarot.app', oneLiner: 'Daily tarot' },
  ]);
});
check('apps: at most 6, long names cut', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ id: `r${i}`, product: p(`https://app${i}.com`, 'N'.repeat(200)) }));
  const out = a.distinctApps(rows);
  assert.equal(out.length, 6);
  assert.equal(out[0].name.length, 80);
});
check('one field: website or app name', () => {
  const kind = (v) => a.linkOrName(v).kind;
  for (const v of ['datapulse.io', 'https://x.app/path?a=1', 'www.site.co.uk', 'my-app.ai', 'localhost.dev:3000/x']) assert.equal(kind(v), 'link', v);
  for (const v of ['Datapulse', 'my app', 'Tarot Guide 🔮', 'v1.0', 'a.b c.d', 'e.g. a budgeting app']) assert.equal(kind(v), 'name', v);
  for (const v of ['https://example.com?ref=ig', 'example.com#pricing', 'example.com/?a=b#c']) assert.equal(kind(v), 'link', `${v} (Codex)`);
  assert.equal(kind('   '), 'empty');
  assert.equal(a.linkOrName('x'.repeat(500)).name.length, 200);
  assert.equal(a.linkOrName('  datapulse.io  ').url, 'datapulse.io');
});
check('copy a past app: owner-checked, no AI, words and photos go with it; a new app clears them', () => {
  const route = read('src/app/api/runs/[id]/product/route.ts');
  assert.match(route, /if \(typeof body\?\.fromRun === "string"\) \{\s*const from = body\.fromRun === run\.id \? run : await getRun\(body\.fromRun, who\);/);
  assert.match(route, /productNotes: from\.productNotes \?\? "",\s*productScreens: from\.productScreens \?\? \[\],/);
  const copy = route.slice(route.indexOf('typeof body?.fromRun'), route.indexOf('return readProduct'));
  assert.doesNotMatch(copy, /readProduct|gemini|beginAI/i);
  assert.match(route, /updateRun\(id, \{ product: null, script: null, productNotes: "", productScreens: \[\] \}, who\)/);
});
check('apps list: signed in only, per seller, never cached across users', () => {
  const r = read('src/app/api/apps/route.ts');
  assert.match(r, /if \(!who\) return signInFirst\(\);/);
  assert.match(r, /"cache-control": "private, no-store"/);
  const store = read('src/lib/server/store.ts');
  assert.match(store, /select\("id, product:data->product"\)\s*\.eq\("user_id", who\)\.is\("data->>deletedAt", null\)/);
});
check('screen: returning 1 app asks yes/no, 2+ apps list, no app a field; list loads with the page', () => {
  const s = read('src/components/phone-app-step.tsx');
  assert.ok(/if \(!adding && list\.length >= 2\)/.test(s));
  assert.ok(/if \(!adding && apps === null\) return <Shell /.test(s), 'placeholder until the apps list lands, for new reels too (no jump)');
  assert.match(s, /title=\{`Is this reel for \$\{name\}\?`\}/);
  assert.ok(/Yes, keep going\{!busy && <ArrowRight/.test(s));
  assert.match(s, />No, a different app</);
  assert.match(s, /const only = !has && list\.length === 1 \? list\[0\] : null;/, 'a reel with no app and one past app: one tap to use it');
  assert.match(s, /onClick=\{\(\) => \(only \? void choose\(only\) : done\(\)\)\}/);
  assert.match(s, /if \(current && appKey\(a\.url\) === current\) return done\(\);/);
  assert.match(s, /if \(hadApp && !\(await onNewApp\(\)\)\)/);
  assert.match(s, /placeholder="Your website or app name"/);
  assert.doesNotMatch(s, /[–—]/, 'no dashes in the copy');
  const rv = read('src/components/run-view.tsx');
  assert.match(rv, /fetch\("\/api\/apps", \{ signal: AbortSignal\.timeout\(5000\) \}\)/);
});
check('Codex round 1: no mixing, no stale copies, no moves while changing', () => {
  const st = read('src/components/phone-app-step.tsx');
  assert.ok(/hadApp=\{has \|\| words\}/.test(st), 'words or photos of an app without a website also get cleared before a new app');
  assert.ok(/apps === null\) return <Shell bottom=\{<button type="button" onClick=\{done\} className=\{QUIET\}>Skip for now/.test(st), 'Skip while the list loads');
  assert.ok(/title="Which app is this reel for\?" bottom=\{<button type="button" disabled=\{busy\} onClick=\{done\} className=\{QUIET\}>Skip for now/.test(st), 'Skip under the apps list');
  assert.ok(/disabled=\{busy\} onClick=\{onDone\} className=\{QUIET\}>Skip for now/.test(st) && /disabled=\{busy\} onClick=\{onBack\}/.test(st), 'Skip and Back locked while the old app is cleared');
  const route = read('src/app/api/runs/[id]/product/route.ts');
  assert.ok(/appKey\(from\.product\.url\) !== appKey\(body\.url\)\) return Response\.json\(\{ error: "That app changed\. Pick it again\.", changed: true \}, \{ status: 409 \}\)/.test(route), 'copy refuses an app that moved since the list loaded');
  const rv = read('src/components/run-view.tsx');
  const use = rv.slice(rv.indexOf('onUseApp={async (app) => {'), rv.indexOf('onWords={(words) => {'));
  assert.equal((use.match(/await waitRunSaves\(run\.id\)\)\) return false;/g) || []).length, 2, 'queued saves land before copy and before clear');
  assert.ok(/JSON\.stringify\(\{ fromRun: app\.runId, url: app\.url \}\)/.test(use));
  assert.ok(/productJobRef\.current = null;\s*setProductJob\(null\);/.test(use), 'a running site read is forgotten at once');
  assert.equal((use.match(/setAppsKey\(\(k\) => k \+ 1\);/g) || []).length, 2, 'list reloads after a copy or a clear');
  assert.ok(/\}, \[phoneWidth, appsKey\]\);/.test(rv));
});
check('Codex round 2: failed saves stop a switch, late reads stay away, no switch while a site is read', () => {
  const rv = read('src/components/run-view.tsx');
  assert.equal((rv.match(/if \(!\(await waitRunSaves\(run\.id\)\)\) return false;/g) || []).length, 2);
  assert.ok(/if \(productJobRef\.current\?\.url !== url\) return;\s*if \(r\?\.product\) \{\s*takeAI\(r\);\s*setAppsKey/.test(rv), 'a late read is dropped; a read that lands reloads the apps list');
  const st = read('src/components/phone-app-step.tsx');
  assert.ok(/disabled=\{busy \|\| loading\}[\s\S]{0,120}>No, a different app</.test(st) && /disabled=\{busy \|\| reading\}[\s\S]{0,80}className="flex min-h-\[84px\] w-full items-center gap-4 border-2 border-dashed/.test(st));
});
console.log(`phone-app-step-checks: ${n} checks pass`);
