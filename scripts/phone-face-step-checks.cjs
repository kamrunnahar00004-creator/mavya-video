// Phone step 3 "Pick your AI face" (phone plan 2027-01-01, founder-approved face-step mockup). Behavior checks on the
// real rules (chips, the seller's own faces first, the last face picked for them) plus wiring.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let n = 0;
const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-face-step: ${name}`); throw e; } };
const read = (f) => fs.readFileSync(f, 'utf8');
const src = read('src/components/phone-face-step.tsx');
const chars = load('src/lib/characters.ts');
const pure = (() => {
  const ts = require('typescript');
  const js = ts.transpileModule(src.slice(src.indexOf('export type { Face }'), src.indexOf('export function PhoneFaceStep')), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', 'CHARACTERS', 'characterById', js)(m, m.exports, chars.CHARACTERS, chars.characterById); return m.exports;
})();
const plain = (x) => JSON.parse(JSON.stringify(x));
const ids = (tiles) => tiles.map((t) => t.key);

check('every cast member is tagged, 14 men (looked at all 72 pictures)', () => {
  assert.equal(chars.CHARACTERS.length, 72);
  assert.equal(chars.CHARACTERS.filter((c) => c.man).length, 14);
  for (const id of chars.MEN) assert.ok(chars.characterById(id), `${id} is in the cast`);
  assert.equal(chars.characterById('jordan').man, false);
  assert.equal(chars.characterById('ayo').man, false);
});
check('All shows the whole cast once; Women + Men split it with nobody lost', () => {
  const all = pure.faceTiles('All', [], null);
  const w = pure.faceTiles('Women', [], null);
  const m = pure.faceTiles('Men', [], null);
  assert.equal(all.length, 72);
  assert.equal(new Set(ids(all)).size, 72);
  assert.equal(w.length + m.length, 72);
  assert.ok(m.every((t) => chars.MEN.has(t.face.id)));
  assert.ok(w.every((t) => !chars.MEN.has(t.face.id)));
});
check('faces used before come first, newest first, never twice', () => {
  const recent = [{ face: { kind: 'character', id: 'noah' }, still: null }, { face: { kind: 'character', id: 'mei' }, still: null }];
  const all = ids(pure.faceTiles('All', recent, null));
  assert.deepEqual(all.slice(0, 2), ['character:noah', 'character:mei']);
  assert.equal(all.length, 72);
  // Women: Noah is not a woman, so Mei leads.
  assert.equal(ids(pure.faceTiles('Women', recent, null))[0], 'character:mei');
  assert.equal(ids(pure.faceTiles('Men', recent, null))[0], 'character:noah');
});
check('own photo and described person show under All only, with a name a kid can read', () => {
  const recent = [{ face: { kind: 'photo', mediaId: 'm1' }, still: null }, { face: { kind: 'described', text: 'A guy with glasses' }, still: '/api/media/gen-1.mp4' }];
  const all = plain(pure.faceTiles('All', recent, null));
  assert.equal(all[0].name, 'Your photo');
  assert.equal(all[0].img, '/api/media/m1');
  assert.equal(all[1].name, 'A guy with glasses');
  assert.equal(all[1].still, '/api/media/gen-1.mp4');
  assert.equal(all[1].img, null, 'a hook video is never put in an <img>');
  assert.equal(all.length, 74);
  assert.equal(pure.faceTiles('Women', recent, null).length, 72 - 14);
});
check('the face picked now is always in the list, even before the server knows it', () => {
  const cur = { kind: 'photo', mediaId: 'new' };
  assert.equal(ids(pure.faceTiles('All', [], cur))[0], 'photo:new');
  assert.equal(ids(pure.faceTiles('All', [{ face: cur, still: null }], cur)).filter((k) => k === 'photo:new').length, 1);
});
check('AI faces and removed cast members never show', () => {
  const recent = [{ face: { kind: 'ai', index: 2 }, still: null }, { face: { kind: 'character', id: 'gone' }, still: null }];
  assert.equal(pure.faceTiles('All', recent, null).length, 72);
  assert.equal(pure.autoFace(null, recent), null);
});
check('returning seller: the newest face is picked for them, never over a pick', () => {
  const recent = [{ face: { kind: 'character', id: 'gone' }, still: null }, { face: { kind: 'character', id: 'mei' }, still: null }];
  assert.deepEqual(plain(pure.autoFace(null, recent)), { kind: 'character', id: 'mei' });
  assert.equal(pure.autoFace({ kind: 'character', id: 'noah' }, recent), null);
  assert.equal(pure.autoFace(null, []), null);
});
check('screen wiring: chips, Use your own sheet, square tick, auto pick once', () => {
  assert.match(src, /FACE_CHIPS\.map/);
  assert.match(src, /aria-pressed=\{c === chip\}/);
  assert.match(src, /Use your own<\/span>/);
  assert.match(src, /title="A photo of you"/);
  assert.match(src, /title="Describe a person"/);
  assert.match(src, /border-4 border-accent/);
  assert.ok(!/rounded-full bg-accent/.test(src), 'tick is square');
  assert.match(src, /if \(!fresh \|\| auto\.current\) return;\n\s*auto\.current = true;/);
  assert.match(src, /loading="lazy" decoding="async"/);
  assert.ok(!/—|–/.test(src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')), 'no em/en dashes in UI text');
});
check('wizard copy matches the mockup', () => {
  const wiz = read('src/components/phone-wizard.tsx');
  assert.match(wiz, /No filming\. They do the hook for you\./);
  assert.match(wiz, /"Pick a face first"/);
});
check('Upload or Describe open: Make my hook never uses the grid face from before', () => {
  const rv = read('src/components/run-view.tsx');
  const wiz = read('src/components/phone-wizard.tsx');
  assert.match(rv, /\(hook\.faceMode !== "upload" \|\| hook\.face\?\.kind === "photo"\) && \(hook\.faceMode !== "describe" \|\| \(hook\.face\?\.kind === "described" && !faceEmpty\)\)/);
  assert.match(rv, /onEmpty\?\.\(!t\.trim\(\)\)/);
  assert.match(rv, /onMode=\{\(faceMode\) => \{ setFaceEmpty\(false\);/);
  assert.match(rv, /faceMode=\{hook\.faceMode\}/);
  assert.match(wiz, /"Upload your photo first"/);
  assert.match(wiz, /"Describe the person first"/);
  assert.match(rv, /Back to faces<\/button>/);
});
check('Codex round 1: only the fresh list auto-picks; a described still goes through ThumbImg', () => {
  assert.match(src, /if \(!fresh \|\| auto\.current\) return;/);
  assert.match(src, /loadRecent\(\)\.then\(\(list\) => take\(list, true\)/);
  assert.ok(/\(\) => take\(initial, false\)\)/.test(src) && !/if \(initial\.length\) take/.test(src), 'the cached list never picks, not even when the refresh fails');
  assert.match(src, /<ThumbImg src=\{t\.still\}/);
});
check('sheets: Back closes the sheet first, Tab stays inside, focus comes back', () => {
  const hs = read('src/components/phone-hook-step.tsx');
  const sheet = hs.slice(hs.indexOf('export function useSheetHistory('));
  assert.match(sheet, /pushState\(\{ \.\.\.\(window\.history\.state \?\? \{\}\), mavyaSheet: sheetEntry \}/);
  assert.match(sheet, /if \(!sheetEntry \|\| mark\(\) !== sheetEntry\)/, 'an old sheet entry (brought back by Forward) is never reused');
  assert.match(sheet, /const onPop = \(\) => \{ popped = true; sheetEntry = 0; closeRef\.current\(\); \}/);
  assert.match(sheet, /if \(!popped\) setTimeout\(\(\) => \{ if \(openSheets === 0 && mark\(\) === mine\) \{ sheetEntry = 0; window\.history\.back\(\); \} \}, 0\)/);
  assert.match(sheet, /e\.key !== "Tab"/);
  assert.match(sheet, /const \[opener\] = useState\(\(\) =>/, 'the opener is read before the Close button takes focus');
  assert.match(sheet, /opener\?\.isConnected\) opener\.focus\(/);
  assert.match(sheet, /return \(\) => window\.history\.back\(\);/);
  assert.match(sheet, /const close = useSheetHistory\(onClose, box\);/);
});
check('Codex round 2: a failed refresh never picks from the old list', () => {
  const rv = read('src/components/run-view.tsx');
  assert.match(rv, /loadRecent=\{\(\) => loadRecentFaces\(true, true\)\}/);
  assert.match(rv, /return strict \? load : recentLoad;/);
  const shots = read('scripts/browser/phone-shots.mjs');
  assert.match(shots, /\["wiz-3-own-back"[^\n]*Pick your AI face/, 'the harness checks Back left the seller on the face step');
});
console.log(`phone-face-step-checks: ${n} checks pass`);
