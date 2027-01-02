// Founder 2027-01-02 (batch A): "you should be able to drag the subtitle clipbar to trim it" and "the trim looks very
// dumb ... or you can drag from the clip itself to trim?" Like CapCut / Edits: a picked clip or text shows a handle on
// each end; the bar follows the finger; saved when the finger lifts (one undo step). The Trim sheet is gone. "+ Text"
// on a picked text adds a second or third text.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
const adjust = load('src/lib/adjust.ts'), L = load('src/lib/layers.ts');
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust, '@/lib/layers': L });
const P = load('src/lib/phone-editor.ts', { '@/lib/edit': edit, '@/lib/adjust': adjust });
const src = fs.readFileSync('src/components/phone-editor.tsx', 'utf8');
let n = 0; const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-drag-trim: ${name}`); throw e; } };
const seg = (x = {}) => ({ parts: [{ id: 'a', start: 1, end: 5 }], seconds: 8, adjust: {}, editable: true, ...x });
const J = (x) => JSON.stringify(x);

check('dragging the start right trims the start; the end left trims the end (pixels to seconds at 50 px/s)', () => {
  const a = P.dragTrim(seg(), 'start', 50);
  assert.equal(J(a.parts), J([{ id: 'a', start: 2, end: 5 }])); assert.equal(a.moved, 1);
  const b = P.dragTrim(seg(), 'end', -100);
  assert.equal(J(b.parts), J([{ id: 'a', start: 1, end: 3 }])); assert.equal(b.moved, -2);
});
check('dragging out brings back trimmed video, never past the file', () => {
  assert.equal(P.dragTrim(seg(), 'start', -500).parts[0].start, 0);
  assert.equal(P.dragTrim(seg(), 'end', 500).parts[0].end, 8);
});
check('never shorter than MIN_TRIM, from either edge', () => {
  assert.ok(Math.abs(P.dragTrim(seg(), 'start', 1000).parts[0].start - (5 - P.MIN_TRIM)) < 1e-9);
  assert.ok(Math.abs(P.dragTrim(seg(), 'end', -1000).parts[0].end - (1 + P.MIN_TRIM)) < 1e-9);
});
check('speed counts: 1 s of timeline at 2x is 2 s of the file (Codex)', () => {
  const s2 = seg({ adjust: { speed: 2 } });
  const a = P.dragTrim(s2, 'start', 50);
  assert.equal(a.parts[0].start, 3); assert.equal(a.moved, 1);
});
check('a cut clip: only the outer edges move, the pieces in between stay', () => {
  const s = seg({ parts: [{ id: 'a', start: 0, end: 2 }, { id: 'b', start: 3, end: 6 }] });
  const a = P.dragTrim(s, 'start', 500);
  assert.ok(Math.abs(a.parts[0].start - (2 - P.MIN_TRIM)) < 1e-9); assert.equal(J(a.parts[1]), J(s.parts[1]));
});
check('a text: start and end move inside the clip it belongs to, never shorter than MIN_TEXT', () => {
  const segs = [{ id: 'hook', offset: 0, len: 3 }, { id: 'c1', offset: 3, len: 4 }];
  const t = { start: 4, end: 5 };
  assert.equal(J(P.dragText(t, segs, 'start', -500)), J({ start: 3, end: 5 }));
  assert.equal(J(P.dragText(t, segs, 'end', 500)), J({ start: 4, end: 7 }));
  assert.equal(J(P.dragText(t, segs, 'start', 500)), J({ start: 4.7, end: 5 }));
  assert.equal(J(P.dragText(t, segs, 'end', 25)), J({ start: 4, end: 5.5 }));
});
check('a caption already shorter than MIN_TEXT never leaves its clip (Codex)', () => {
  const segs = [{ id: 'c1', offset: 3, len: 4 }];
  const t = { start: 3.05, end: 3.2 };
  const a = P.dragText(t, segs, 'start', -500); assert.ok(a.start >= 3);
  const b = P.dragText({ start: 6.9, end: 6.95 }, segs, 'end', 500); assert.ok(b.end <= 7);
});
check('handles: only on the picked clip (with a video) or text; touch never scrolls the timeline; cancel drops it', () => {
  // Outside the bar's ends (never overlapping or swapped on a very short bar; Codex).
  assert.match(src, /\{on && s\.src && !hold && handle\("clip", s\.id, "start", name, left - HANDLE, 62, 0, /);
  assert.match(src, /\{on && s\.src && !hold && handle\("clip", s\.id, "end", name, left \+ w, 62, 0, /);
  assert.match(src, /\{on && handle\("text", x\.id, "end", "the text", left \+ w, 32, row \* 35, /);
  // Screen readers hear the edge's time.
  assert.match(src, /aria-valuenow=\{value\.now\} aria-valuemin=\{value\.min\} aria-valuemax=\{value\.max\} aria-valuetext=\{`\$\{value\.now\.toFixed\(1\)\} seconds`\}/);
  // One finger: a second touch never takes over, moves or ends it.
  assert.match(src, /onPointerDown=\{\(e\) => \{ if \(live\.current\) return;/);
  assert.match(src, /d\.pointer === pointer/);
  assert.match(src, /style=\{\{ left, top, width: HANDLE, height: h, touchAction: "none" \}\}/);
  assert.match(src, /try \{ e\.currentTarget\.setPointerCapture\(e\.pointerId\); \} catch/);
  assert.match(src, /onPointerCancel=\{\(e\) => \{ if \(mine\(live\.current, id, edge, e\.pointerId\)\) moveTo\(null\); \}\}/);
  assert.match(src, /role="slider" tabIndex=\{0\}/);
  assert.match(src, /e\.key !== "ArrowLeft" && e\.key !== "ArrowRight"/);
});
check('saved once, when the finger lifts; the white line goes to the moved edge', () => {
  // Read from a ref: a fast flick can lift before React draws the first move (browser check 2027-01-02).
  assert.match(src, /onPointerUp=\{\(e\) => \{ const d = live\.current; if \(mine\(d, id, edge, e\.pointerId\)\) \{ moveTo\(null\); commit\(d, e\.clientX - d\.x0\); \} \}\}/);
  // The new length changes the timeline: the seek to the edge is kept exactly, not the scroll's rounded time (Codex).
  assert.match(src, /if \(expect\.current !== null\) return;/);
  assert.doesNotMatch(src.slice(src.indexOf('onPointerMove={(e) =>'), src.indexOf('onPointerMove={(e) =>') + 200), /onTrim|onTextTime|act\(/);
  assert.match(src, /act\(\(\) => p\.onParts\(id, parts\)\);/);
  assert.match(src, /setT\(edge === "start" \? before\.offset : Math\.max\(before\.offset, before\.offset \+ len - 0\.05\)\);/);
  assert.match(src, /text: \(id, start, end\) => act\(\(\) => p\.onPatchText\(id, \{ start, end \}\)\)/);
  // Stable callbacks: the memoized timeline never redraws while playing.
  assert.match(src, /const trimBy = useCallback\([^\n]*, \[\]\);/);
  assert.match(src, /const timeText = useCallback\([^\n]*, \[\]\);/);
});
check('the Trim sheet is gone; Add text is on a picked text', () => {
  assert.doesNotMatch(src, /function TrimSheet|label: "Trim"|kind: "trim"/);
  assert.match(src, /\{ icon: Plus, label: "Add text", on: \(\) => \(textWindow\(segs, time\) \? setSheet\(\{ kind: "text", id: null \}\)/);
});
console.log(`phone-drag-trim-checks: ${n} checks pass`);
