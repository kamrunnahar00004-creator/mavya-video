// Phone step 4 "Make my hook" (phone plan 2027-01-01, founder-approved generate-step mockup): Confirm, Making, Done and
// the Redo sheet. Behavior checks on the real rules plus wiring (Redo asks first, the reason is passed, the removed-hook
// guard stays, one tap makes one hook, no hook counts).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let n = 0;
const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-generate: ${name}`); throw e; } };
const read = (f) => fs.readFileSync(f, 'utf8');
const src = read('src/components/phone-generate.tsx');
const wiz = read('src/components/phone-wizard.tsx');
const rv = read('src/components/run-view.tsx');
const steps = load('src/lib/phone-steps.ts');
const plain = (x) => JSON.parse(JSON.stringify(x));
const pure = (() => {
  const ts = require('typescript');
  const js = ts.transpileModule(src.slice(src.indexOf('export const MAKING_STEPS'), src.indexOf('const BIG =')), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', js)(m, m.exports); return m.exports;
})();

check('making steps move forward, never finish on their own, never go back', () => {
  let last = 0;
  for (let t = 0; t <= 600; t += 5) {
    const s = pure.makingStage(t, 100);
    assert.ok(s >= last, `step went back at ${t}s`);
    assert.ok(s <= pure.MAKING_STEPS.length - 1);
    last = s;
  }
  assert.equal(pure.makingStage(0, 100), 0);
  assert.equal(pure.makingStage(9999, 100), pure.MAKING_STEPS.length - 1, 'the last step waits for the real hook');
  assert.equal(pure.makingStage(-5, 100), 0, 'a clock ahead of the server never breaks it');
  assert.equal(pure.makingStage(10, 0), pure.makingStage(10, 1), 'a zero estimate never divides by zero');
});
check('the clock reads like a phone timer', () => {
  assert.equal(pure.clock(0), '0:00');
  assert.equal(pure.clock(24.7), '0:24');
  assert.equal(pure.clock(65), '1:05');
});
check('Redo reason goes into the next try; "Just try again" sends nothing', () => {
  assert.equal(pure.redoNote('The face looks off'), 'The face looks off');
  assert.equal(pure.redoNote('Just try again'), undefined);
  assert.equal(pure.redoNote(null), undefined);
  assert.ok(!pure.REDO_REASONS.includes('Text is wrong'), 'no reason a new try cannot fix (text is not in the video; Codex)');
  assert.match(wiz, /setMadeFrom\(p\.generated\?\.src \?\? null\); p\.onGenerate\(\);/, 'only a new hook opens Ready (a Redo stopped by the out-of-hooks popup stays on Confirm)');
  assert.ok(pure.REDO_REASONS.every((r) => !/\b(her|his|she|he)\b/i.test(r)), 'reasons fit any face');
});
check('Confirm screen: its own history entry, only while a hook and a face are in', () => {
  assert.equal(steps.CONFIRM, 7);
  assert.deepEqual(plain(steps.stepEntries(3, steps.CONFIRM)), [7], 'face then Confirm: one entry');
  assert.deepEqual(plain(steps.stepEntries(1, steps.CONFIRM)), [2, 3, 7], 'opened straight at Confirm: back walks 3, 2, 1');
  assert.equal(steps.screenForPop(7, false), 7);
  assert.equal(steps.stepFix(7, 5), 5, 'the made hook takes over the Confirm entry (back from Ready goes to the face step)');
  assert.equal(steps.stepFix(7, 4), null, 'making never touches history');
  assert.match(wiz, /moved === CONFIRM \? \(p\.ready && !p\.faceBusy && !p\.facePending \? CONFIRM : auto\)/, 'never Confirm with a photo uploading or words not used (Forward; Codex)');
  assert.match(wiz, /if \(!p\.gen\.busy && moved === CONFIRM && p\.generated && p\.generated\.src !== madeFrom && !p\.gen\.error\) setMoved\(5\);/, 'a landed hook opens Ready; a failed start stays on Confirm (no doubled face entry; Codex)');
  assert.match(wiz, /onClick=\{\(\) => go\(CONFIRM\)\}/, 'the face step button only moves on, it never makes a hook');
});
check('one tap makes one hook; a failed start lets them tap again', () => {
  assert.match(src, /const make = \(\) => \{ if \(sent\) return; setSent\(true\); onMake\(\); setTimeout\(\(\) => setSent\(false\), 2500\); \};/, 'never stuck on a spinner when the out-of-hooks popup opens instead');
  assert.match(src, /if \(error !== errorSeen\) \{ setErrorSeen\(error\); if \(error\) setSent\(false\); \}/);
  assert.match(src, /disabled=\{sent\} onClick=\{make\}/);
});
check('Redo never starts without the sheet, passes the reason, keeps the removed-hook guard, double-tap safe', () => {
  assert.match(src, /onClick=\{openRedo\}/);
  assert.match(src, /const closeRedo = \(\) => \{ setRedo\(false\); if \(wasPlaying\.current\) void video\.current\?\.play\(\)/, 'closing Redo plays again if it was playing');
  assert.match(src, /aria-label=\{paused \? "Play" : "Pause"\}/, 'a keyboard pause/play button (Codex)');
  assert.ok(!/useEffect\(\(\) => \{ video\.current\?\.pause\(\); \}/.test(src), 'nothing pauses the hook on opening');
  assert.ok(!/onClick=\{onRedo\}/.test(src), 'the top Redo button only opens the sheet');
  assert.match(src, /onClick=\{\(\) => \{ if \(sent\) return; setSent\(true\); onRedo\(redoNote\(why\)\); \}\}/);
  assert.match(rv, /onRedo=\{\(note\) => \{ if \(stepDone\[1\] && hook\.face && !hook\.removed\) startGenerate\(note\); \}\}/);
  assert.match(rv, /const startGenerate = \(note\?: string\) =>/);
  assert.match(src, /title="Redo this hook\?"/);
  assert.match(read('src/components/phone-hook-step.tsx'), /bg-panel px-5 text-text/, 'sheet words stay dark over a dark screen (Redo sheet title was white on white)');
});
check('no hook counts, no em dashes, never "publish-ready", Mavya not Claude', () => {
  const ui = (src + wiz).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\d+\s+(hooks?|reels?)\b/i.test(ui.replace(/\{[^}]*\}/g, '')), 'no "N hooks" / "N reels" next to the words');
  assert.ok(!/\b(hooks?|reels?) left\b/i.test(ui), 'no "hooks left"');
  assert.ok(!/[\u2013\u2014]/.test(ui));
  assert.ok(!/publish-ready/i.test(ui));
  assert.ok(!/Claude/.test(ui));
});
check('Done: the app demo is next (the phone editor; the computer screen without one), save just the hook, tap targets 44px', () => {
  assert.match(wiz, /onDemo=\{\(\) => go\(p\.editor \? EDIT : 6\)\}/);
  assert.match(src, /Add your app demo<ArrowRight/);
  assert.match(src, /"Save just the hook to phone"/);
  assert.match(src, /min-h-12 w-full items-center justify-center gap-2 text-\[15\.5px\]/);
  assert.match(wiz, /className="min-h-11 font-bold text-accent">Email me the link/);
  assert.match(wiz, /flex min-h-11 w-full items-center justify-center text-\[14\.5px\] font-bold text-muted">Done/);
});
check('Confirm fits small phones: the phone shrinks with the screen height', () => {
  assert.match(src, /w-\[min\(220px,calc\(\(100dvh-380px\)\*9\/19\.5\)\)\]/);
  assert.match(read('src/components/phone-frame.tsx'), /export function Phone\(/);
});
check('a new reel asks about a hook in progress only once it exists (live test 2027-01-01: 404 on every new reel)', () => {
  assert.match(rv, /const pending = peekLoad\(runId\);[\s\S]{0,200}void videoExists\(pending\)\.then\(\(ok\) => \(ok \? fetch\(`\/api\/runs\/\$\{runId\}\/generate`/);
  assert.match(rv, /if \(abort\.signal\.aborted \|\| submitting\.current \|\| !reply\?\.job\) return;/);
  assert.match(rv, /import \{ pageLoad, peekLoad, startCreate, videoExists \} from "@\/lib\/pending-runs";/);
});
check('the face screen shows the hook words on the reel, not the post caption (live test 2027-01-01)', () => {
  assert.match(rv, /text: source\.recipe\?\.onScreenText\?\.\[0\]\?\.text\?\.trim\(\) \|\| source\.title \}/);
});
// Codex 2027-01-01: a create that failed or went to pricing made no video, so the page never asks the server about it.
const pr = require('./check-module.cjs').load('src/lib/pending-runs.ts', {}, {}, { setTimeout, AbortSignal, fetch: () => Promise.reject(new Error('no fetch')) });
(async () => {
  assert.equal(await pr.videoExists(undefined), true);
  assert.equal(await pr.videoExists({ kind: 'prefetch', job: Promise.resolve(null) }), true);
  assert.equal(await pr.videoExists({ kind: 'create', job: Promise.resolve({ run: { id: 'a' }, source: null }) }), true);
  assert.equal(await pr.videoExists({ kind: 'create', job: Promise.resolve({ pricing: true }) }), false);
  assert.equal(await pr.videoExists({ kind: 'create', job: Promise.resolve({ error: true }) }), false);
  assert.equal(await pr.videoExists({ kind: 'create', job: Promise.reject(new Error('x')) }), false);
  console.log(`phone-generate-checks: ${n + 1} checks pass`);
})().catch((e) => { console.error(e); process.exit(1); });
