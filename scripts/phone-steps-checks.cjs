// Phone step history (phone plan 2027-01-01; Codex round on Phase 2): the phone's own back walks the same screens as
// the back arrow. Behavior checks on the real rules in src/lib/phone-steps.ts, plus the wiring in phone-wizard.tsx.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let n = 0;
const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-steps: ${name}`); throw e; } };
const s = load('src/lib/phone-steps.ts');
const list = (a) => [...a];

check('fresh video: step 1 adds nothing, each step forward adds one', () => {
  assert.deepEqual(list(s.stepEntries(1, 1)), []);
  assert.deepEqual(list(s.stepEntries(1, 2)), [2]);
  assert.deepEqual(list(s.stepEntries(2, 3)), [3]);
});
check('opened straight at step 3: entries for 2 and 3, so back goes to 2 first (Codex)', () => {
  assert.deepEqual(list(s.stepEntries(1, 3)), [2, 3]);
});
check('making gets no entry; Ready after the face step gets one', () => {
  assert.deepEqual(list(s.stepEntries(3, 4)), []);
  assert.deepEqual(list(s.stepEntries(3, 5)), [5]);
  assert.deepEqual(list(s.stepEntries(5, 6)), [6]);
});
check('opened at Ready: 2, 3 then 5 (never 4)', () => {
  assert.deepEqual(list(s.stepEntries(1, 5)), [2, 3, 5]);
});
check('going back never adds entries (no drift)', () => {
  assert.deepEqual(list(s.stepEntries(3, 2)), []);
  assert.deepEqual(list(s.stepEntries(3, 3)), []);
  assert.deepEqual(list(s.stepEntries(5, 3)), []);
});
check('simulated walk: forward to Ready, then back, lands 3, 2, 1', () => {
  const stack = [undefined];
  const show = (screen) => { for (const e of s.stepEntries(stack.at(-1) ?? 1, screen)) stack.push(e); };
  show(1); show(2); show(3); show(4); show(5);
  assert.deepEqual(stack, [undefined, 2, 3, 5]);
  const back = () => { stack.pop(); return s.screenForPop(stack.at(-1), false); };
  assert.equal(back(), 3); assert.equal(back(), 2); assert.equal(back(), 1);
});
check('back while making: nothing moves (lands on Ready when made, Codex)', () => {
  assert.equal(s.screenForPop(2, true), null);
  assert.equal(s.screenForPop(undefined, true), null);
});
check('an entry from before the steps opens step 1; junk values too', () => {
  assert.equal(s.screenForPop(undefined, false), 1);
  assert.equal(s.screenForPop(9, false), 1);
  assert.equal(s.screenForPop(0, false), 1);
});
check('reload on the computer screen (entry 6, shows Ready): the entry is fixed to 5, then back walks 3, 2, 1 (Codex)', () => {
  assert.equal(s.stepFix(6, 5), 5);
  assert.equal(s.stepFix(5, 5), null);
  assert.equal(s.stepFix(undefined, 3), null);
  assert.equal(s.stepFix(3, 4), null);
  const stack = [undefined, 2, 3, 6];
  const fix = s.stepFix(stack.at(-1), 5); if (fix !== null) stack[stack.length - 1] = fix;
  const back = () => { stack.pop(); return s.screenForPop(stack.at(-1), false); };
  assert.equal(back(), 3); assert.equal(back(), 2); assert.equal(back(), 1);
});
check('wizard wiring: pushes the planned entries, pops through screenForPop, arrow reuses history', () => {
  const wiz = fs.readFileSync('src/components/phone-wizard.tsx', 'utf8');
  assert.match(wiz, /for \(const n of stepEntries\(at, screen\)\) window\.history\.pushState\(\{ mavyaStep: n \}, ""\);/);
  assert.match(wiz, /if \(fix !== null\) window\.history\.replaceState\(\{ mavyaStep: fix \}, ""\);/);
  assert.match(wiz, /setMoved\(screenForPop\(s, busy\.current\)\);/);
  assert.match(wiz, /onBack=\{\(\) => stepBack\(3\)\}/);
  assert.match(wiz, /onBack=\{\(\) => stepBack\(5\)\}/);
  assert.match(wiz, /\{p\.generated && !p\.facePending && <button type="button" onClick=\{\(\) => go\(5\)\}[^>]*>Back to my hook<\/button>\}/);
});
console.log(`phone-steps-checks: ${n} checks pass`);
