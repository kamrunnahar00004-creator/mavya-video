// Founder 2027-01-02: "i didn't add any website so how are you telling me how to film?" With nothing known about the
// product, the editor asks "What are you showing?" (Phone app / Website / Something else / Skip) before the shots go
// in, and every shot's words are general in that kind: never another product's screens or buttons.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
const L = load('src/lib/layers.ts'), adjust = load('src/lib/adjust.ts');
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust, '@/lib/layers': L });
const valid = load('src/lib/server/run-validation.ts', { '@/lib/client': { AVATAR_TONES: [['#000', '#fff']] }, '@/lib/layers': L });
let n = 0; const check = (name, fn) => { fn(); n++; };
const recipeShots = [
  { label: 'Trigger quick shortcut', hint: 'Over-the-shoulder POV looking down at store display.', camera: 'Over-the-shoulder POV', steps: ['Show item on display shelf', 'Turn phone and tap back cover'], text: 'triple tap the back', seconds: 3.2, start: 3.3, end: 6.5 },
  { label: 'Input expense details', hint: 'Record yourself typing the price', camera: 'Close-up handheld POV', steps: ['Type the price'], text: 'type it', seconds: 6, start: 6.5, end: 12.5 },
  { label: 'Pick category', steps: ['Select a category'], seconds: 3.5, start: 12.5, end: 16 },
  { label: 'Live balance update', steps: ['Film the dashboard'], seconds: 6, start: 16, end: 22 },
];
const source = { id: 'ref1', sourceUrl: 'https://www.instagram.com/reel/DcOiTp0xxTK/', recipe: { demo: { shots: recipeShots } } };
const run = (extra = {}) => ({ id: 'r', hook: {}, demo: { mode: 'clips', clips: [] }, texts: [], ...extra });

check('asked only when nothing is known about the product, before any shot, and once', () => {
  assert.equal(edit.needsProductKind(run(), source), true);
  assert.equal(edit.needsProductKind(run({ product: { url: 'x', brief: { name: 'A' }, at: '' } }), source), false);
  assert.equal(edit.needsProductKind(run({ productNotes: 'a budget app' }), source), false);
  assert.equal(edit.needsProductKind(run({ productNotes: '   ' }), source), true);
  assert.equal(edit.needsProductKind(run({ productScreens: ['a'.repeat(36) + '.png'] }), source), false);
  assert.equal(edit.needsProductKind(run({ productKind: 'skip' }), source), false, 'Skip is an answer: never asked again');
  assert.equal(edit.needsProductKind(run({ demo: { mode: 'clips', clips: [{ id: 'c', label: 'x' }] } }), source), false);
  assert.equal(edit.needsProductKind(run({ script: { shots: [{}], refId: 'ref1' } }), source), false);
  assert.equal(edit.needsProductKind(run(), { id: 'ref2' }), false, 'no recipe shots: the default list is already general');
});
check('general shots keep the viral rhythm (3 to 5 shots, 1.5 to 4 s, Like this moments) and never copy its words', () => {
  for (const kind of ['app', 'web', 'other', 'skip']) {
    const shots = edit.shotList(source, run({ productKind: kind }));
    assert.equal(shots.length, 4);
    assert.equal(shots[0].label, 'Open it'); assert.equal(shots[3].label, 'Show the result');
    const words = JSON.stringify(shots.map(({ example, ...x }) => x));
    for (const bad of ['shortcut', 'back cover', 'expense', 'price', 'category', 'dashboard', 'POV', 'Over-the-shoulder', 'triple']) assert.ok(!words.includes(bad), `${kind}: ${bad}`);
    assert.ok(!/—|–/.test(words), 'no dashes');
    assert.equal(JSON.stringify(shots.map((s) => s.target)), '[3.2,4,3.5,4]');
    assert.equal(shots[0].example.code, 'DcOiTp0xxTK'); assert.equal(shots[0].example.start, 3.3);
    assert.ok(shots.every((s) => s.text === ''), 'no captions naming another product');
  }
  assert.match(edit.shotList(source, run({ productKind: 'web' }))[0].steps[0], /website/);
  assert.match(edit.shotList(source, run({ productKind: 'app' }))[1].steps[0], /Tap/);
  assert.match(edit.shotList(source, run({ productKind: 'web' }))[1].steps[0], /Click/);
  // Unanswered (older runs, computer editor) reads as Skip: still general.
  assert.equal(JSON.stringify(edit.shotList(source, run())), JSON.stringify(edit.shotList(source, run({ productKind: 'skip' }))));
  // Shot count clamps to the winning 3 to 5.
  assert.equal(edit.generalShots('app', [{ seconds: 1 }]).length, 3);
  assert.equal(edit.generalShots('app', Array(8).fill({ seconds: 9 })).length, 5);
  assert.equal(edit.generalShots('app', [{ seconds: 0.5 }])[0].target, 1.5);
});
check('a known product keeps the reel\'s own steps (the script fills them in later)', () => {
  const shots = edit.shotList(source, run({ productNotes: 'a budget app' }));
  assert.equal(shots[0].label, 'Trigger quick shortcut');
});
check('the answer is saved: validated, stored by the run route', () => {
  for (const k of ['app', 'web', 'other', 'skip']) assert.equal(valid.validRunPatch({ productKind: k }), true, k);
  assert.equal(valid.validRunPatch({ productKind: 'phone' }), false);
  const route = fs.readFileSync('src/app/api/runs/[id]/route.ts', 'utf8');
  assert.match(route, /body\.productKind === "app" \|\| body\.productKind === "web" \|\| body\.productKind === "other" \|\| body\.productKind === "skip"\) patch\.productKind = body\.productKind;/);
});
check('phone editor: shots wait for the answer; the answer goes in with the shots it shaped', () => {
  const src = fs.readFileSync('src/components/phone-editor.tsx', 'utf8'), rv = fs.readFileSync('src/components/run-view.tsx', 'utf8');
  // Asked only at open: deleting the last clip later never covers the editor (Codex: it blocked Undo).
  assert.match(src, /const \[askAtOpen\] = useState\(\(\) => Boolean\(p\.needsKind\) && !clips\.length\);/);
  assert.match(src, /const askKind = askAtOpen && !clips\.length;/);
  assert.doesNotMatch(src, /const askKind = Boolean\(p\.needsKind\)/);
  assert.match(src, /if \(started\.current \|\| clips\.length \|\| askKind\) return;/);
  assert.match(src, /if \(askKind\) return <KindPage onBack=\{p\.nav\.back\} onPick=\{answerKind\} \/>;/);
  const page = src.slice(src.indexOf('function KindPage('), src.indexOf('/** Bottom tools, always with words. */'));
  for (const w of ['What are you showing?', 'Phone app', 'Website', 'Something else', 'Skip for now']) assert.ok(page.includes(w), w);
  assert.ok(!/—|–/.test(page));
  assert.match(rv, /needsKind=\{needsProductKind\(run, source\)\}/);
  assert.match(rv, /const next = kind \? \{ \.\.\.cur, productKind: kind \} : cur;\s*save\(\{ \.\.\.\(kind \? \{ productKind: kind \} : \{\}\), demo: \{ \.\.\.cur\.demo, mode: "clips", clips: shotList\(source, next\)/);
});
console.log(`product-kind-checks: ${n} checks pass`);
