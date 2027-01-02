// Founder 2027-01-02 (batch F): reorder clips by hold and drag, like CapCut / Edits. Hold a clip (HOLD_MS, no
// moving), it lifts and follows the finger, a white line shows where it lands, it moves when the finger lifts.
// The hook always stays first; past the last clip it lands before the empty shots. Alt + arrow is the keyboard way.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
const adjust = load('src/lib/adjust.ts'), L = load('src/lib/layers.ts');
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust, '@/lib/layers': L });
const P = load('src/lib/phone-editor.ts', { '@/lib/edit': edit, '@/lib/adjust': adjust });
const src = fs.readFileSync('src/components/phone-editor.tsx', 'utf8');
const view = fs.readFileSync('src/components/run-view.tsx', 'utf8');
let n = 0; const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-reorder: ${name}`); throw e; } };
const ids = (xs) => xs.map((c) => c.id).join();
// Hook 0-3 s, clips a (3-5), b (5-8), c (8-10); then an empty shot e. 50 px per second.
const segs = [{ id: 'hook', offset: 0, len: 3 }, { id: 'a', offset: 3, len: 2 }, { id: 'b', offset: 5, len: 3 }, { id: 'c', offset: 8, len: 2 }];
const clips = [{ id: 'a', src: 'x' }, { id: 'b', src: 'x' }, { id: 'c', src: 'x' }, { id: 'e' }];

check('moveClipBefore: before a clip, at the end, unknown ids change nothing', () => {
  assert.equal(ids(P.moveClipBefore(clips, 'c', 'a')), 'c,a,b,e');
  assert.equal(ids(P.moveClipBefore(clips, 'a', null)), 'b,c,e,a');
  assert.equal(ids(P.moveClipBefore(clips, 'zz', 'a')), 'a,b,c,e');
  assert.equal(ids(P.moveClipBefore(clips, 'a', 'zz')), 'a,b,c,e');
  assert.equal(ids(P.moveClipBefore(clips, 'a', 'a')), 'a,b,c,e');
});
check('drop: left of a clip middle goes in front of it; the white line is at that clip start', () => {
  // c dragged to x = 3.5 s (left of a middle at 4 s).
  assert.equal(JSON.stringify(P.reorderDrop(segs, clips, 'c', 3.5 * 50)), JSON.stringify({ before: 'a', at: 150 }));
  // c dragged to 6 s (left of b middle 6.5 s): between a and b.
  assert.equal(JSON.stringify(P.reorderDrop(segs, clips, 'c', 6 * 50)), JSON.stringify({ before: 'b', at: 250 }));
});
check('drop: over the hook still lands after it (the hook stays first)', () => {
  assert.equal(JSON.stringify(P.reorderDrop(segs, clips, 'c', 0)), JSON.stringify({ before: 'a', at: 150 }));
});
check('drop: past the last clip lands after it, in front of the empty shots', () => {
  const d = P.reorderDrop(segs, clips, 'a', 20 * 50);
  assert.equal(JSON.stringify(d), JSON.stringify({ before: 'e', at: 500 }));
  assert.equal(ids(P.moveClipBefore(clips, 'a', d.before)), 'b,c,a,e');
  // No empty shots: the very end.
  assert.equal(JSON.stringify(P.reorderDrop(segs, clips.slice(0, 3), 'a', 1000)), JSON.stringify({ before: null, at: 500 }));
});
check('drop: where it already is gives null (no save, no undo step); hook and one clip never move', () => {
  assert.equal(P.reorderDrop(segs, clips, 'b', 6 * 50), null);
  assert.equal(P.reorderDrop(segs, clips, 'hook', 400), null);
  assert.equal(P.reorderDrop(segs.slice(0, 2), clips.slice(0, 1), 'a', 0), null);
});
check('Alt + arrow moves one place; none past the ends', () => {
  assert.equal(P.reorderStep(segs, clips, 'b', -1).before, 'a');
  assert.equal(ids(P.moveClipBefore(clips, 'b', P.reorderStep(segs, clips, 'b', 1).before)), 'a,c,b,e');
  assert.equal(P.reorderStep(segs, clips, 'a', -1), null);
  assert.equal(P.reorderStep(segs, clips, 'c', 1), null);
});
check('the timeline: hold timer, scroll slop, no scroll or menu while moving, tap after a hold skipped', () => {
  assert.match(src, /export const HOLD_MS = 350;/);
  assert.match(src, /> HOLD_SLOP\) cancelPress\(\)/);
  assert.match(src, /window\.addEventListener\("touchmove", noScroll, \{ passive: false \}\);/);
  assert.match(src, /window\.addEventListener\("contextmenu", noMenu\);/);
  // Only demo clips, and only when there are two or more.
  assert.match(src, /const movable = s\.id !== "hook" && segs\.filter\(\(x\) => x\.id !== "hook"\)\.length > 1;/);
  // The trim handles hide while a clip moves; a trim drag blocks a hold.
  assert.match(src, /\{on && s\.src && !hold && handle\("clip", s\.id, "start"/);
  assert.match(src, /if \(live\.current \|\| holdLive\.current \|\| e\.button > 0 \|\| !e\.isPrimary\) return;/);
  // Unmount mid-hold removes the window listeners.
  assert.match(src, /useEffect\(\(\) => \(\) => \{ if \(press\.current\) clearTimeout\(press\.current\.timer\); stopHold\.current\?\.\(\); \}, \[\]\);/);
});
check('the move saves once through the run (texts on the clip go with it) and Undo can bring it back', () => {
  assert.match(src, /act\(\(\) => p\.onMoveClip\(id, before\)\);/);
  assert.match(view, /onMoveClip=\{\(cid, before\) => reorderClips\(moveClipBefore\(demoClips\(run\), cid, before\)\)\}/);
  assert.match(src, /Hold it to move it/);
});
check('an empty shot between clips: dropping a clip where it is does nothing (Codex)', () => {
  const sg = [{ id: 'a', offset: 0, len: 2 }, { id: 'b', offset: 2, len: 2 }];
  const cs = [{ id: 'a', src: 'x' }, { id: 'e' }, { id: 'b', src: 'x' }];
  assert.equal(P.reorderDrop(sg, cs, 'a', 50), null);
  assert.equal(P.reorderDrop(sg, cs, 'b', 150), null);
  // A real move still works.
  assert.equal(ids(P.moveClipBefore(cs, 'b', P.reorderDrop(sg, cs, 'b', 10).before)), 'b,a,e');
});
check('one finger; the blocker is on the track from the start; a tap after a hold is skipped once', () => {
  assert.match(src, /e\.button > 0 \|\| !e\.isPrimary\) return;/);
  assert.match(src, /el\.addEventListener\("touchmove", noScroll, \{ passive: false \}\);/);
  assert.match(src, /if \(noTap\.current\) \{ noTap\.current = false; return; \}/);
  assert.match(src, /onPointerDownCapture=\{\(\) => \{ if \(!holdLive\.current\) noTap\.current = false; \}\}/);
  assert.match(src, /window\.addEventListener\("pointerup", off\);/);
  assert.doesNotMatch(src, /noTap\.current = false; \}, 300\)/);
});
console.log(`phone-reorder-checks: ${n} checks pass`);
