/**
 * App colour pass (founder 2026-12-08: "colour grading looks a little boring", compared with hooked.so). The signed-in
 * app sits on a cool blue ground with lifted white panels; blue marks where you are, green marks what is done (yellow on blue looked wrong, founder 2026-12-08). The
 * landing page keeps its light ground. Static checks: each rule below is in the source.
 */
const fs = require('fs');
let n = 0; const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } n++; };
const read = (p) => fs.readFileSync(p, 'utf8');
const css = read('src/app/globals.css');
const shell = read('src/components/app-shell.tsx');
const runs = read('src/components/runs-list.tsx');
const view = read('src/components/run-view.tsx');
const nav = read('src/components/nav-links.tsx');
const files = read('src/components/history-panel.tsx');

ok(/--frame: #e6eef7;/.test(css) && /\[data-app-frame\] \{\n  background: var\(--frame\);/.test(css), 'the app frame has its own blue ground');
ok(/<div data-app-frame className="flex h-full/.test(shell), 'the app shell carries the frame');
ok(/\[data-app-frame\] > \.card,\n\[data-app-frame\] \[data-route-content\] > \.card \{[^}]*box-shadow: 0 1px 2px [^;]*, 0 10px 28px/.test(css), 'only the frame panels lift (nested cards stay flat)');
ok(/body \{\n  background: var\(--bg\);/.test(css) && /--bg: #f7fafc;/.test(css), 'the landing page keeps its light ground');
ok(/@layer base \{\n  \* \{\n    scrollbar-width: thin;\n    scrollbar-color: #8793a2 transparent;/.test(css), 'scrollbars use the palette, in the base layer so utilities still win');
ok(/::selection \{\n  background: #1c74b438;\n\}/.test(css), 'text selection uses the brand blue and keeps the text colour (dark panels stay readable)');
ok(/on \? "bg-accent-tint text-accent-hover"/.test(nav), 'sidebar: the open page is blue (5.3:1 on the tint)');
ok(/\$\{on \? "bg-accent text-white shadow-\[/.test(view), 'editor: the open step tab is filled blue');
ok(/rounded-full \$\{on \? "bg-white text-accent" : "bg-done text-white"\}`\}>\n\s*<Check/.test(view), 'editor: a done step has a green check, white on the open blue tab');
ok(/--done: #15803d;/.test(css) && /--color-done: var\(--done\);/.test(css), 'done is green');
ok(/p\.ready \? "bg-done text-white"/.test(runs), 'video card: Ready is green');
ok(/data-progress-bar[\s\S]{0,300}\{p\.steps\.map\(\(on, k\) => \([\s\S]{0,80}on \? "bg-done-bright" : "bg-white\/20"/.test(runs), 'video card: a bar per step, green where that step is done');
ok(!/k < p\.done|i < p\.done/.test(runs), 'bars follow each step, not a count (a hook made first is step 4, not step 1)');
ok(/tab === t\.id \? "border-accent text-text"/.test(files) && /tab === t\.id \? "bg-accent text-white" : "bg-raised text-muted"/.test(files), 'My files: the open tab and its count are blue');
ok(/on \? "border-white\/15 border-t-white"/.test(view), 'editor: the busy ring on the open (blue) tab is white, so it shows');
ok(!/yellow/.test(runs.replace(/\/\*[\s\S]*?\*\//g, '')) && !/bg-yellow|border-t-yellow/.test(view), 'no yellow left for done marks');
// Founder 2026-12-08 follow-ups: next step by name, a New video tile, Analyze grey until a link is typed.
const edit = read('src/lib/edit.ts');
const product = read('src/components/product-step.tsx');
const names = (edit.match(/export const STEP_NAMES = (\[[^\]]+\])/) || [])[1];
ok(names && view.includes(`const STEP_TABS = ${names};`), 'the card names the same steps as the editor tabs');
ok(/label: done === steps\.length \? "Ready" : `Next: \$\{STEP_NAMES\[next\] \?\? "Your app"\}`/.test(runs) && !/`Step \$\{/.test(runs), 'video card: "Next: <step>", never "Step 1 of 6" with a later step done');
ok(/data-new-video-tile\n\s*onClick=\{\(\) => void newRun\(\)\}/.test(runs) && runs.indexOf('data-new-video-tile') < runs.indexOf('{runs.map((r, i) => {'), 'grid: the first tile starts a new video');
ok(/!url\.trim\(\) && !reading \? "inline-flex cursor-not-allowed[^"]*bg-raised font-bold text-soft" : "btn-primary disabled:opacity-50"/.test(product), 'Analyze: grey until a link is typed, blue (with spinner) while reading');
console.log(`app-color-checks: ${n} checks pass`);
