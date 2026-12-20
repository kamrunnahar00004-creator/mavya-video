// Video page steps and Add your demo (founder 2026-11-27, final): steps look as before (round number, no cards);
// hook and character steps have only their 3 buttons; Add your demo has 2 buttons (Upload on your own, Get viral
// script), every slot has Phone / Computer / From My files, the instruction and "Like this" stay once a slot is
// filled, extra clips become new slots, and "or upload multiple videos at once" always ends the card. Offline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const rv = fs.readFileSync('src/components/run-view.tsx', 'utf8');
const ed = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');

// Founder 2026-12-07: on a computer the steps are tabs (short names, no numbers, a check when done), one step at a
// time, any order; each step's contents stay as before. Finishing a step still opens the next unfinished one.
ok(/max-w-\[760px\] px-8 \[zoom:var\(--step-zoom\)\]">\s*(\{welcome && <WelcomeNote \/>\}\s*)?<StepTabs active=\{tabStep\}/.test(rv) && !/border-ink py-5/.test(rv), 'steps: a tab bar above them, no cards or borders');
ok(/const STEP_TABS = \["Your app", "Hook", "Character", "Generate", "Demo", "Sound"\]/.test(rv), 'tabs: short names, no numbers');
ok((rv.match(/open=\{tabStep === \d\} summary=\{stepSummary\[\d\]\} tab>/g) || []).length === 6, 'all 6 steps are tab pages');
ok(/const tabStep = openSteps\[openSteps\.length - 1\] \?\? current;/.test(rv), 'open tab: the last asked for, else the first unfinished step');
ok(/const pickTab = \(n: number\) => \{[\s\S]{0,400}if \(n !== 1 && holdProduct\) setProductOk\(run\.id\);\s*setPicked\(\[n\]\);/.test(rv), 'a tab opens only its own step; any other tab releases step 1');
ok(/<section ref=\{box\} hidden=\{!open\}/.test(rv) && /const \[seen, setSeen\] = useState\(open\);/.test(rv), 'other tabs stay mounted, only hidden (instant switch)');
ok(!/toggleStep/.test(rv), 'no accordion toggle left');
ok(/if \(!phoneWidth && !picked\) setPicked\(\[tabStep\]\);/.test(rv), 'computer: the tab shown stays pinned');
ok((rv.match(/setPicked\(\(p\) => \(phoneWidth \? \[\d\] : p\)\);/g) || []).length === 2, 'My files (hook reused, clips added): a computer stays on its tab');
ok(/onClose=\{\(\) => \{ gen\.closeOutOfHooks\(\); \/\*[^*]*\*\/ setPicked\(\[4\]\); \}\}/.test(rv), 'out of hooks, closed: back to Generate, not an empty Demo');
ok(/const stayOnComputer = \(p: number\[\] \| undefined\) => \(phoneWidth \? undefined : p\);/.test(rv), 'finished step: phones move on, a computer stays');
ok(!/setPicked\(undefined\)/.test(rv.replace(/onProductDone=\{\(\) => \{[^}]*\}\}/, '')), 'no finished step clears the tab on a computer (only the phone-only Next)');
ok((rv.match(/setPicked\(stayOnComputer\)/g) || []).length === 5, 'Analyze, hook picked, Send, Describe, character: stay');
ok(/setPicked\(\[5\]\);\s*void gen\.generate/.test(rv) && /phoneWidth \? undefined : \[5\]\)\);/.test(rv), 'only making the hook (Generate or upload) moves on, to Demo');
ok(/\{big && createPortal\(\s*<div role="dialog" aria-modal="true" aria-label="Like this"/.test(ed) && /max-w-\[min\(360px,calc\(\(100dvh-140px\)\*9\/16\)\)\]/.test(ed), '"Like this" pop-up: outside the bigger column, never taller than the screen');
ok(/describeReady: true \} \}\);\s*\/\/[^\n]*\n\s*setPicked\(stayOnComputer\);/.test(rv), 'Describe "Use this hook": phones move on, a computer stays');
ok(/cur\.script\?\.hookText \|\| cur\.hook\.text\);[\s\S]{0,300}setPicked\(\(p\) => \(p && p\[p\.length - 1\] !== 4 \? p : phoneWidth \? undefined : \[5\]\)\);/.test(rv), 'an uploaded hook goes to Demo, unless another tab was picked meanwhile');
ok(/role="tab" aria-selected=\{on\} aria-controls=\{`step-panel-\$\{i \+ 1\}`\} tabIndex=\{on \? 0 : -1\}/.test(rv) && /role="tabpanel" aria-labelledby=\{`step-tab-\$\{n\}`\}/.test(rv), 'tabs: linked panels, one Tab stop');
ok(/ArrowRight: \(active % last\) \+ 1, ArrowLeft: \(\(active \+ last - 2\) % last\) \+ 1, Home: 1, End: last/.test(rv), 'tabs: arrows wrap, Home and End');
{ const last = 6, to = (a) => ({ R: (a % last) + 1, L: ((a + last - 2) % last) + 1 }); ok([1,2,3,4,5,6].every((a) => to(a).R === (a === 6 ? 1 : a + 1) && to(a).L === (a === 1 ? 6 : a - 1)), 'tabs: arrow math for all 6'); }
ok(/el\.scrollTop = 0;\s*break;/.test(rv), 'a new tab starts at its top (nearest scroller only)');
ok(!/SuggestedHooks|SuggestedCharacters/.test(rv) && /"Upload a video" : "Describe your own"/.test(rv) && /Browse characters/.test(rv), 'hook and character steps: only their 3 buttons');

const box = ed.slice(ed.indexOf('// One box of choices'), ed.indexOf('// One row of 9:16 tiles'));
ok(/\n\s*Upload on your own\n/.test(box) && /\n\s*Get viral script\n/.test(box) && !/From My files|Plan it shot by shot|Check library/.test(box), 'Add your demo: 2 buttons, Upload on your own and Get viral script');
ok(/\{many && <div className="mt-3">\{many\}<\/div>\}/.test(ed) && /<div className=\"min-w-0 space-y-4\">\n\s*\{\/\*[^\n]*\*\/\}\n\s*\{many\}\n/.test(ed) && !/or upload multiple videos at once<\/span>/.test(ed) && (ed.match(/onClick=\{toggleMany\}/g) || []).length === 2 && /Upload several<\/span>/.test(ed), '"Upload several" (founder 2026-12-01): a quiet button before the slots and a tile next to Add clip in both modes, its row only when opened');
ok(/\n\s*Phone\n/.test(ed) && /\n\s*Computer\n/.test(ed) && /onFilesFor\?\.\(selected\.id\)/.test(ed), 'every slot: Phone, Computer, From My files');
ok(/\{brief && \(brief\.camera \|\| brief\.steps\?\.length \|\| brief\.example\) \? \(/.test(ed) && ed.indexOf('<ShotBrief clip={brief} />') < ed.indexOf('{clipSrc(selected) && selSeg ? <div className="p-3">{renderEditor(selSeg, (o) => { const id = selected.id; setWideId((w) => (o ? id : w === id ? null : w)); })}</div>'), 'what to film and Like this stay above the clip once filled');
ok(/onOwn=\{\(\) => \{ setViralNotice\(null\); save\(\{ demo: \{ \.\.\.run\.demo, mode: "clips", clips: \[\{ id: uid\(\), label: "Clip 1" \}\] \} \}\); \}\}/.test(rv), 'Upload on your own: one empty slot to start, no instructions');
ok(/Add your website or a description in step 1\./.test(rv) && /Pick a hook first \(step 2\)\./.test(rv) && /requestScript\(\);/.test(rv) && !/clips: shotList\(source, run\)\.map\(\(x\) => \(\{ \.\.\.x, id: uid\(\) \}\)\) \} \}\);\n\s*\}\}/.test(rv.slice(rv.indexOf('onClips={() => {'), rv.indexOf('onClips={() => {') + 300)), 'Get viral script: never placeholder shots; asks for step 1 or a hook, else writes the script');
const route = fs.readFileSync('src/app/api/runs/[id]/script/route.ts', 'utf8');
ok(/run\.product\?\.brief \?\? \(typed \?/.test(route) && /Add your website or a description in step 1\./.test(route), 'a script from the website, the description, or both');
ok(/const placeInSlots = /.test(rv) && /const slots = target \? \[target, \.\.\.rest\] : rest;/.test(rv) && /else \{\n\s*const seconds = clipSeconds\(c\.length\);\n\s*const count = demoClips/.test(rv), 'clips fill the chosen slot, then empty ones; extras become new slots');
ok(/const slot = target\?\.id \?\? null;[\s\S]{0,3000}placeInSlots\(got, slot\)/.test(rv) && /placeInSlots\(cs, target\)/.test(rv), 'phone and My files both start at the slot they were opened from');

// Founder 2026-11-27: uploading into a slot showed a second tile with the file name ("looks broken").
ok(/slot: slots\[i\]\?\.id/.test(ed) && /pending\.find\(\(p\) => p\.slot === c\.id\)/.test(ed) && /pending\.filter\(\(p\) => !p\.slot \|\| !clips\.some\(\(c\) => c\.id === p\.slot\)\)/.test(ed), 'an upload shows inside the slot it fills; only extras get their own tile');
ok(/>Uploading<\/p>/.test(ed) && !/leading-tight text-muted">\{p\.name\}<\/p>/.test(ed), 'an extra tile says Uploading, not the file name');
ok(/replace\(selected\.id, list\[0\]\)\.then\(\(ok\) => \(ok && list\.length > 1 \? takeMany\(list\.slice\(1\)\) : undefined\)\)/.test(ed) && /try \{ await onUpload\(id, f\); return true; \}/.test(ed), 'Computer on a filled slot replaces its clip');
ok(/clipSrc\(selected\) && replaceFor !== selected\.id \? \(/.test(ed) && /\n\s*Replace\n/.test(ed) && /setReplaceFor\(selected\.id\)/.test(ed), 'a filled slot shows only Replace; clicking it shows Phone, Computer, From My files');
ok(/onAddSlot\?\.\(nid\); setOpenId\(nid\)/.test(ed) && /onAddSlot=\{\(nid\) => insertClips\(\[\{ id: nid, label: `Clip \$\{demoClips/.test(rv), '+ Add clip adds an empty slot and opens it (its 3 ways in), not the file picker');
ok(/\{manyPhone && phonePanel\}/.test(ed) && !/border-2 border-dashed px-4 py-3/.test(ed) && /Upload several videos from/.test(ed) && /onPhoneFor\?\.\(undefined\)/.test(ed), '"Upload several" opens Phone (QR) or Computer, not the file picker straight away; no big dashed bar');
ok(/slim \? "grid-cols-\[60px_minmax\(0,1fr\)\]" : "grid-cols-\[196px_minmax\(0,1fr\)\]"/.test(ed) && /aria-label="Demo clips"/.test(ed) && /<GripVertical aria-hidden/.test(ed) && /e\.key === "ArrowUp"/.test(ed) && /Pick a clip on the left to edit it\./.test(ed) && /max-h-\[calc\(\(100dvh-290px\)\/var\(--step-zoom\)\)\] min-h-\[150px\]/.test(ed) && /keepFocus\.current = c\.id; onSwap/.test(ed) && /scrollIntoView\(\{ block: \"nearest\" \}\)/.test(ed), 'demo (founder 2026-12-07): clips in a vertical list with drag handles on the left, the open clip on the right; the list fits the zoomed screen');
ok(ed.indexOf('const listRef = useRef<HTMLOListElement>(null);') > 0 && ed.indexOf('const listRef = useRef<HTMLOListElement>(null);') < ed.indexOf('  if (!mode) {\n    // One box of choices') && /Drop a video here/.test(ed) && /Not added yet/.test(ed) && /of \$\{tiles\.length\} added/.test(ed) && !/onClick=\{\(\) => setOpenId\(null\)\} aria-label="Close"/.test(ed), 'demo list: its hooks run before the early return (no "Rendered more hooks" crash); empty clips: progress, "Not added yet", one drop box, no X');
ok(/const many = manyOpen && !openId \? \(/.test(ed) && /if \(open\) \{ setOpenId\(null\); setPhoneOpen\(false\); \}/.test(ed) && /onClick=\{\(\) => \{ setOpenId\(on \? openId : c\.id\); setManyOpen\(false\); \}\}/.test(ed) && /setOpenId\(nid\); setPhoneOpen\(false\); setManyOpen\(false\);/.test(ed), 'one panel at a time (founder 2026-12-01): Upload several closes the open clip; a clip or Add clip closes Upload several');
ok(/aria-label="Play the example bigger"/.test(ed) && /<MomentVideo example=\{example\} className="aspect-\[9\/16\] w-full bg-ink object-cover" \/>/.test(ed), 'clicking Like this plays it big, like a character');
ok(/fallbackExamples\?\.\[at\]/.test(ed) && /fallbackExamples=\{exampleShots\(source\)\}/.test(rv), 'older clips with no saved example take the reel\'s shot at their place');
// Founder 2026-11-27: at the end of the preview the sound kept playing (clock stuck at 0:09 / 0:09).
const prev = fs.readFileSync('src/components/run-preview.tsx', 'utf8');
ok(/held < 1 && !m\.v\.ended\) \{ held \+= dt; next = tNow\.current; \}/.test(prev) && /else if \(vt > tNow\.current && vt < tNow\.current \+ 0\.5\) \{ held = 0; next = vt; \}/.test(prev), 'a stopped or finished video never holds the preview clock: it reaches the end, stops, and the sound stops');
ok(/x\.label === selected\.label/.test(ed) && /return false; \} finally \{ setBusy\(null\); \}/.test(ed), 'borrowed example by the shot\'s name first; a failed replace stops the rest (Codex)');
// Founder 2026-12-08: the Demo step's clip was squeezed to 170px beside the list; it keeps 300px with the settings closed.
ok(/\$\{wide \|\| !onWide \? "@min-\[340px\]:grid-cols-\[minmax\(0,300px\)_minmax\(180px,1fr\)\]" : "@min-\[340px\]:grid-cols-\[minmax\(0,300px\)_auto\]"\} @min-\[600px\]:grid-cols-\[300px_minmax\(0,1fr\)\]/.test(ed) && !/grid-cols-\[170px_/.test(ed) && /\$\{open \|\| !stack \? "" : "@min-\[340px\]:@max-\[600px\]:flex-col"\}/.test(ed) && (ed.match(/stack=\{Boolean\(onWide\)\}/g) || []).length === 2, 'the clip keeps 300px open or closed: closed, the settings icons stack beside it; open, the settings take the room the slim list frees');
ok(/const slim = Boolean\(selected\) && wideId === selected\?\.id;/.test(ed) && /useEffect\(\(\) => \{ onWideRef\.current\?\.\(wide\); \}, \[wide\]\);/.test(ed) && ed.indexOf('const [wideId, setWideId] = useState<string | null>(null);') < ed.indexOf('  if (!mode) {\n    // One box of choices') && /\{!slim && <span className="min-w-0 flex-1">/.test(ed) && /title=\{slim \? `\$\{i \+ 1\}\. \$\{c\.label\}/.test(ed) && /aria-label="Add clip"/.test(ed) && /aria-label="Upload several"/.test(ed) && /aria-label="Start over"/.test(ed) && /h-8 min-w-\[96px\] flex-1 cursor-pointer/.test(ed) && /never wrap apart \(Codex 2026-12-08\)\. \*\/\}\n\s*<span className=\"flex shrink-0 items-center gap-2\">/.test(ed), 'settings open (founder 2026-12-08: only then): the list is a slim rail of numbered thumbnails (names on hover, buttons keep their names); sliders and numbers share a line');
ok(/" \(not added yet\)"/.test(ed) && /: slim \? <span aria-hidden className="absolute inset-0 flex items-center justify-center border border-dashed/.test(ed) && /\{slim \? <span className="sr-only">Uploading<\/span>/.test(ed), 'slim rail: an empty clip shows a dashed plus and says "not added yet" on hover; extra uploads fit (Codex)');
const rvq = fs.readFileSync('src/components/run-view.tsx', 'utf8');
ok(/flex aspect-square w-\[184px\] max-w-full shrink-0/.test(rvq), 'the phone QR shrinks to fit the settings column (Codex)');
const css = fs.readFileSync('src/app/globals.css', 'utf8');
ok(/--step-zoom: 1;/.test(css) && /@media \(min-width: 1900px\) and \(min-height: 1000px\) \{\n  :root \{\n    --step-zoom: 1\.15;/.test(css), 'step column: normal size on laptops, 15% bigger only on big screens (founder 2026-12-08)');
// Founder 2026-12-08 ("whatever fits all laptops", Codex size review): preview 320px on laptops (the phone is at most
// 258px wide, so it keeps its size), 400px from 1536px; 14px labels; 36px controls; bigger hit areas.
const rp = fs.readFileSync('src/components/run-preview.tsx', 'utf8');
const cl = fs.readFileSync('src/components/clip-layers.tsx', 'utf8');
ok(/xl:grid-cols-\[minmax\(0,1fr\)_320px\] 2xl:grid-cols-\[minmax\(0,1fr\)_400px\]/.test(rv) && /maxWidth: "min\(258px,/.test(rp), 'laptops: the preview column is 320px (phone unchanged), so the Demo clip keeps 300px with its settings open');
ok(/px-3 py-2 text-\[14px\] font-semibold transition-colors/.test(rv) && /text-\[14px\] font-medium text-text">\{r\.label\}/.test(ed) && /text-\[14px\] font-medium text-text">Flip/.test(ed) && /text-\[14px\] font-medium text-text">Place/.test(cl), 'tabs and setting names are 14px');
ok(/btn-primary h-9 w-9 shrink-0 p-0/.test(rp) && /relative h-8 min-w-0 flex-1 cursor-pointer touch-none/.test(rp) && /after:-inset-y-2 after:content-\['']/.test(ed) && /h-9 min-w-\[96px\] flex-1 cursor-pointer/.test(cl) && /flex h-9 shrink-0 items-center gap-1/.test(cl) && /h-9 w-14 rounded-lg border/.test(ed), 'easy to hit: 36px play, a 32px seek bar, a bigger Flip target, 36px dropdown, Crop and number boxes');
const EXPECTED = 52;
assert.equal(checks, EXPECTED, `step-ui-checks: ${checks} of ${EXPECTED}`);
console.log(`step-ui-checks: ${checks} checks pass`);
