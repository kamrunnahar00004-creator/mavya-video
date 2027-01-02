// Phone editor (phone plan 2027-01-01, Phase 7; founder-approved editor mockup). Behavior checks on the real rules in
// src/lib/phone-editor.ts, plus the wiring: its own chunk, the wizard screen, undo through run-view's restore, free
// shot slots (never a new script), the preview clock shared with the watch-only preview, copy rules.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let n = 0;
const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-editor: ${name}`); throw e; } };
const read = (f) => fs.readFileSync(f, 'utf8');
const clipSrc = (c) => c.src ?? (c.mediaId ? `/api/media/${c.mediaId}` : null);
const ed = load('src/lib/phone-editor.ts', { '@/lib/edit': { clipSrc, demoClips: (r) => r.demo.clips ?? [] }, '@/lib/adjust': { speedOf: (a) => a?.speed ?? 1 } });
const steps = load('src/lib/phone-steps.ts');
const src = read('src/components/phone-editor.tsx');
const wiz = read('src/components/phone-wizard.tsx');
const rv = read('src/components/run-view.tsx');
const prev = read('src/components/run-preview.tsx');
const plain = (x) => JSON.parse(JSON.stringify(x));

const snap = (k) => ({ hook: { k }, demo: { k }, texts: [], sounds: [] });
check('undo keeps at most UNDO_MAX steps, oldest dropped first', () => {
  let s = [];
  for (let i = 0; i < ed.UNDO_MAX + 5; i++) s = ed.pushSnap(s, snap(i));
  assert.equal(s.length, ed.UNDO_MAX);
  assert.equal(s[0].hook.k, 5);
});
check('the same state twice adds one undo step, not two', () => {
  const a = snap(1);
  const s = ed.pushSnap(ed.pushSnap([], a), { ...a, sounds: [] });
  assert.equal(s.length, 1);
});
check('shot numbers follow the script order, filled or not; cut halves share a number', () => {
  const clips = [{ id: 'a' }, { id: 'b', group: 'b' }, { id: 'b2', group: 'b' }, { id: 'c' }];
  assert.deepEqual(['a', 'b', 'b2', 'c', 'x'].map((id) => ed.shotNumber(clips, id)), [1, 2, 2, 3, 0]);
});
check('empty shots are the ones with no video yet, in order', () => {
  const run = { demo: { clips: [{ id: 'a', mediaId: 'm.mp4' }, { id: 'b' }, { id: 'c', src: '/x.mp4' }, { id: 'd' }] } };
  assert.deepEqual(plain(ed.emptyShots(run).map((c) => c.id)), ['b', 'd']);
  assert.equal(ed.hasDemo(run), true);
  assert.equal(ed.hasDemo({ demo: { clips: [{ id: 'b' }] } }), false);
});
check('scroll and time map both ways; past the end stays inside the video', () => {
  assert.equal(ed.scrollFor(2), 2 * ed.PX);
  assert.equal(ed.timeFor(ed.PX * 3, 10), 3);
  assert.ok(ed.timeFor(99999, 10) < 10);
  assert.equal(ed.timeFor(-50, 10), 0);
  assert.equal(ed.timeFor(100, 0), 0, 'an empty video stays at 0');
});
check('play row clock shows tenths', () => {
  assert.equal(ed.clockTenths(0), '0:00.0');
  assert.equal(ed.clockTenths(7.25), '0:07.2');
  assert.equal(ed.clockTenths(65.99), '1:05.9');
  assert.equal(ed.clockTenths(-1), '0:00.0');
});
check('a pick that undo or delete took away is dropped', () => {
  const segs = [{ id: 'hook' }, { id: 'c1' }];
  const texts = [{ id: 't1' }];
  assert.deepEqual(plain(ed.pickAlive({ kind: 'clip', id: 'c1' }, segs, texts)), { kind: 'clip', id: 'c1' });
  assert.equal(ed.pickAlive({ kind: 'clip', id: 'gone' }, segs, texts), null);
  assert.equal(ed.pickAlive({ kind: 'hook' }, [{ id: 'c1' }], texts), null);
  assert.equal(ed.pickAlive({ kind: 'text', id: 'nope' }, segs, texts), null);
  assert.equal(ed.toolsFor(null), 'main');
  assert.equal(ed.toolsFor({ kind: 'clip', id: 'c1' }), 'clip');
});
check('split only inside a clip, never a sliver at its edges, never the hook before it is made', () => {
  const seg = { offset: 6, len: 2, editable: true };
  assert.equal(ed.canSplitAt(seg, 7), true);
  assert.equal(ed.canSplitAt(seg, 6.05), false);
  assert.equal(ed.canSplitAt(seg, 7.95), false);
  assert.equal(ed.canSplitAt(seg, 9), false);
  assert.equal(ed.canSplitAt({ ...seg, editable: false }, 7), false);
  assert.equal(ed.canSplitAt(undefined, 7), false);
});
check('texts at the same time go on separate rows; empty texts are not shown', () => {
  const rows = ed.textRows([{ id: 'a', text: 'x', start: 0, end: 6 }, { id: 'b', text: 'y', start: 1, end: 3 }, { id: 'c', text: 'z', start: 6, end: 8 }, { id: 'd', text: '  ', start: 0, end: 1 }]);
  assert.deepEqual(plain(rows.map((r) => [r.t.id, r.row])), [['a', 0], ['b', 1], ['c', 0]]);
});
check('speeds stay inside the computer slider (0.5 to 2)', () => {
  for (const v of ed.SPEEDS) assert.ok(v >= 0.5 && v <= 2);
  assert.ok([...ed.SPEEDS].includes(1));
});
check('editor is its own chunk: run-view loads it with dynamic(), never a static import', () => {
  assert.match(rv, /const PhoneEditor = dynamic\(\(\) => import\("@\/components\/phone-editor"\)/);
  assert.doesNotMatch(rv, /import \{[^}]*PhoneEditor[^}]*\} from "@\/components\/phone-editor"/);
  assert.doesNotMatch(src, /from "@\/components\/editor-tools"/, 'never pulls in the computer editor file');
  assert.doesNotMatch(wiz, /phone-editor/, 'the wizard gets the editor as a prop, so its own file stays small');
});
check('Ready opens the editor; back walks to Ready; history knows screen 8', () => {
  assert.equal(steps.EDIT, 8);
  assert.equal(steps.screenForPop(8, false), 8);
  assert.equal(steps.screenForPop(9, false), 1);
  assert.deepEqual([...steps.stepEntries(5, 8)], [8]);
  assert.match(wiz, /onDemo=\{\(\) => go\(p\.editor \? EDIT : 6\)\}/);
  assert.match(wiz, /screen === EDIT && p\.generated && p\.editor\) return <>\{p\.editor\(\{ back: \(\) => stepBack\(5\),/);
});
check('undo goes through run-view restore (hook, demo, texts and sounds at once)', () => {
  assert.match(rv, /editor=\{\(nav\) => \(\s*<PhoneEditor[\s\S]*?onRestore=\{\(x\) => \{ dropQueuedLayers\(\); save\(\{ hook: x\.hook, demo: x\.demo, texts: x\.texts, sounds: x\.sounds, sound: null \}\); \}\}/);
  assert.match(src, /const act = \(fn: \(\) => void\) => \{\s*setPast\(\(s\) => pushSnap\(s, snap\(\)\)\);\s*setFuture\(\[\]\);/);
});
check('no shots yet: the script shots go in as free slots, never a new script (no paid call)', () => {
  const at = rv.indexOf('onStartShots={(kind) => {');
  assert.ok(at > 0);
  const block = rv.slice(at, at + 600);
  assert.match(block, /if \(demoClips\(cur\)\.length\) return;/);
  assert.match(block, /shotList\(source, next\)/);
  assert.doesNotMatch(block, /requestScript|writeScript|fetch\(/);
});
check('one clock for both previews (the editor never drifts from the watch-only preview)', () => {
  assert.match(prev, /export function usePreviewClock\(total: number, playing: boolean, setPlaying/);
  assert.match(prev, /const \{ t, setT, masterRef \} = usePreviewClock\(total, playing, setPlaying\);/);
  assert.match(src, /usePreviewClock\(total, playing, setPlaying\)/);
});
check('filmstrips are still pictures, never one video per frame', () => {
  const strip = src.slice(src.indexOf('function Strip('), src.indexOf('function Tools('));
  assert.doesNotMatch(strip, /<video/);
});
check('film it opens the camera; from your phone allows several', () => {
  assert.match(src, /accept="video\/\*" capture="environment"/);
  assert.match(src, /accept="video\/\*" multiple/);
});
check('copy: no dashes, no Claude, no hook counts, no publish-ready', () => {
  for (const f of [src, read('src/lib/phone-editor.ts')]) {
    const text = [...f.matchAll(/>([^<>{}]+)</g)].map((m) => m[1]).join(' ') + [...f.matchAll(/"([^"]*[a-z][^"]*)"/g)].map((m) => m[1]).join(' ');
    assert.doesNotMatch(text, /[\u2013\u2014]/);
    assert.doesNotMatch(text, /Claude|publish-ready|hooks? left/i);
  }
});
check('text bars and tools are big enough to tap (32 px and up)', () => {
  assert.match(src, /className="absolute flex h-8 items-center/);
  assert.match(src, /min-h-\[60px\] flex-col/);
});

check('uploads: the undo step is taken when the videos land, never before; a failed upload leaves history alone (Codex)', () => {
  // The videos go in through placeVideos (uploads and screenshots made into clips, 2027-01-02).
  const at = src.indexOf('const placeVideos = async');
  assert.ok(at > 0 && /await placeVideos\(files, id, many\);/.test(src));
  const body = src.slice(at, at + 2600);
  assert.ok(body.indexOf('await uploadInOrder') < body.indexOf('act(() => p.onPlace'), 'placed after the upload');
  assert.match(body, /catch \{\s*setToast\("Couldn't add your clip\. Try again\."\);/);
  assert.doesNotMatch(body.slice(0, body.indexOf('await uploadInOrder')), /act\(/, 'no undo step before the upload lands');
  assert.match(src, /const latest = useRef\(\{ run, texts, total \}\);/, 'the undo snapshot reads the latest video');
});
check('a shot already uploading takes nothing more (two uploads could land out of order; Codex)', () => {
  assert.match(src, /if \(id && busyRef\.current\.includes\(id\)\) return;/);
  assert.match(src, /disabled=\{busy\.includes\(c\.id\)\}/);
});
check('Replace and Film it take one video for that shot; From your phone takes all picked', () => {
  assert.match(src, /const one = Boolean\(id\) && \(!many \|\| files\.length === 1\);/);
  assert.match(src, /label: "Replace", lead: true, on: \(\) => openFiles\(seg\.id, "phone"\) \}/);
  assert.match(src, /onPhone=\{\(\) => openFiles\(slotClip\.id, "phone", true\)\}/);
  assert.match(rv, /onPlace=\{\(cid, c\) => \(demoClips\(runRef\.current \?\? run\)\.some\(\(x\) => x\.id === cid\) \? placeClip\(cid, c, undefined, undefined, true\) : placeInto\(\[c\], \[\]\)\)\}/);
  assert.match(rv, /onPlaceMany=\{\(cs, slots\) => placeInto\(cs, slots\)\}/);
});
check('uploads run at most 3 at once and come back in the order picked', () => {
  const fn = src.slice(src.indexOf('async function uploadInOrder'), src.indexOf('/** What plays at the playhead'));
  assert.match(fn, /Math\.min\(3, files\.length\)/);
  assert.match(fn, /out\[i\] = await clipFromFile\(files\[i\]\)/);
});
check('playing redraws only the scroll: the rows are memoized with stable handlers (Codex)', () => {
  assert.match(src, /const Track = memo\(function Track/);
  for (const h of ['scrub', 'pickOn', 'openSlot', 'addClip']) assert.match(src, new RegExp(`const ${h} = useCallback\\(`));
});
check('a clip landing under a scrolled line moves the preview to the line (Codex)', () => {
  assert.match(src, /if \(lastTotal\.current === total\) return;[\s\S]*?const t = timeFor\(el\.scrollLeft, total\);[\s\S]*?onScrub\(t\);/);
});
check('Bigger / Smaller step through sizes inside the computer range', () => {
  assert.equal(ed.nextSize(3.4, 1), 4.2);
  assert.equal(ed.nextSize(3.4, -1), 2.6);
  assert.equal(ed.nextSize(3.0, 1), 3.4, 'between steps goes to the next step up');
  assert.equal(ed.nextSize(12, 1), 12);
  assert.equal(ed.nextSize(2.6, -1), 2.6);
  for (const v of ed.TEXT_SIZES) assert.ok(v >= 2 && v <= 12);
});
check('a new text sits on the clip under the playhead, at most 2 s, never a sliver, never past the clip', () => {
  const segs = [{ offset: 0, len: 6 }, { offset: 6, len: 2 }];
  assert.deepEqual(plain(ed.textWindow(segs, 1)), [1, 3]);
  assert.deepEqual(plain(ed.textWindow(segs, 7)), [7, 8]);
  assert.deepEqual(plain(ed.textWindow(segs, 7.9)), [7.5, 8]);
  assert.deepEqual(plain(ed.textWindow(segs, 99)), [7.5, 8]);
  assert.equal(ed.textWindow([], 0), null);
});
check('texts: only the picked one drags; a drag is one undo step; empty words take a text away', () => {
  assert.match(src, /onPatch=\{x\.id === moving \? onMove : undefined\}/);
  assert.match(src, /window\.addEventListener\("pointerup", end\);\s*window\.addEventListener\("pointercancel", end\);/);
  assert.match(prev, /window\.addEventListener\("pointercancel", up\);/, 'a cancelled touch ends the text drag (Codex)');
  assert.match(src, /if \(!text\) \{ act\(\(\) => p\.onRemoveText\(id\)\);/);
});
check('sound: volume and remove save the whole line; the viral sound comes back free', () => {
  assert.match(rv, /onPieces=\{\(sounds\) => save\(\{ sounds, sound: null \}\)\}/);
  assert.match(src, /kind: "hook", src: viral, name: soundName\(src\), refId: src\.id, at: 0, end: total/);
});

check('bulk uploads go only into the shots picked when they started; a shot gone meanwhile gets the clip at the end (Codex)', () => {
  assert.match(src, /act\(\(\) => \{ placed = p\.onPlaceMany\(ups, wait\); \}\);/);
  const fn = rv.slice(rv.indexOf('const placeInto = '), rv.indexOf('const placePhoneClips = async'));
  assert.match(fn, /if \(i < slots\.length && free\(slots\[i\]\)\) \{ placeClip\(slots\[i\], c\);/);
  assert.match(fn, /insertClips\(\[/);
});
check('volume saves however the slider moved (touch cancel, keys, screen reader) and when the sheet closes (Codex)', () => {
  const fn = src.slice(src.indexOf('function Volume('), src.indexOf('function TextSheet('));
  assert.match(fn, /onChange=\{\(e\) => \{/);
  assert.match(fn, /timer\.current = setTimeout\(flush, 400\);/);
  assert.match(fn, /useEffect\(\(\) => \(\) => flushRef\.current\(\), \[\]\);/);
  assert.doesNotMatch(fn, /onPointerUp|onKeyUp/);
});
check('every text can be reached: the Text sheet lists them all (a third at the same time hides on the rows; Codex)', () => {
  assert.match(src, /all=\{sheet\.id \? \[\] : texts\.filter\(\(x\) => x\.text\.trim\(\)\)\}/);
  assert.match(src, /Your texts/);
});

check('trim moves only the outer edges, stays inside the file, never shorter than MIN_TRIM', () => {
  const one = [{ id: 'p0', start: 1, end: 3 }];
  assert.deepEqual(plain(ed.trimParts(one, 0.5, 2.5, 6)), [{ id: 'p0', start: 0.5, end: 2.5 }]);
  assert.deepEqual(plain(ed.trimParts(one, -1, 9, 6)), [{ id: 'p0', start: 0, end: 6 }]);
  const squeezed = ed.trimParts(one, 2.9, 2.9, 6)[0];
  assert.ok(squeezed.end - squeezed.start >= ed.MIN_TRIM - 1e-9);
  const cut = [{ id: 'a', start: 0, end: 2 }, { id: 'b', start: 3, end: 5 }];
  const t = plain(ed.trimParts(cut, 0.4, 4.5, 6));
  assert.deepEqual(t, [{ id: 'a', start: 0.4, end: 2 }, { id: 'b', start: 3, end: 4.5 }], 'middle edges stay');
  assert.deepEqual(plain(ed.trimParts([], 0, 1, 2)), []);
});
check('an unchanged trim adds no undo step', () => {
  // Drag to trim (batch A, the Trim sheet is gone): an unchanged drag saves nothing.
  assert.match(src, /if \(JSON\.stringify\(next\) !== JSON\.stringify\(seg\.parts\)\) onTrim\(d\.id, next, d\.edge\);/);
  assert.match(src, /if \(Math\.abs\(dx\) < 1\) return;/);
  assert.match(rv, /onParts=\{\(cid, parts\) => setParts\(cid, parts\)\}/);
});
check('change the hook: free ways say Free; ways that make a new hook say so, with no counts, and go through Confirm', () => {
  assert.match(src, /name="Use a hook you made before" sub="Free\. From My files"/);
  assert.match(src, /name="Upload your own" sub=\{busy\.includes\("hook"\) \? "Adding your video\.\.\." : "Free\. A hook you filmed"\}/);
  assert.match(src, /name="Pick another viral hook" sub="Makes a new hook\. Your shots stay" on=\{\(\) => closeThen\(\(\) => p\.nav\.step\(2\)\)\}/);
  assert.match(src, /window\.addEventListener\("popstate", \(\) => setTimeout\(fn, 0\), \{ once: true \}\);/, 'moves only after the sheet entry is gone');
  assert.match(src, /name="Change the face" sub="Makes a new hook\. Same hook, someone else" on=\{\(\) => closeThen\(\(\) => p\.nav\.step\(3\)\)\}/);
  assert.doesNotMatch(src, /Uses \d|\d+ hooks?/);
  assert.match(wiz, /step: \(n\) => go\(n\)/);
});
check('Redo from the editor (Replace > Make it again) asks first (the same Redo sheet as Ready) and only when the hook can be made again', () => {
  assert.match(src, /import \{ RedoSheet \} from "@\/components\/phone-generate";/);
  // Batch B: inside Replace (Make it again), not its own tool.
  assert.match(src, /\{p\.nav\.redo && run\.hook\.generated && <HookRow icon=\{Sparkles\} name="Make it again"/);
  assert.match(wiz, /redo: p\.canRedo \? p\.onRedo : undefined/);
});
check('own filmed hook: goes in first, then the AI hook leaves the timeline (kept for Undo); never an empty video', () => {
  const block = rv.slice(rv.indexOf('onOwnHook={(c) => {'), rv.indexOf('onOwnHook={(c) => {') + 2000);
  assert.ok(block.indexOf('insertClipsChange(cur') < block.indexOf('removeDemoClip(mid, "hook"'), 'inserted before the hook leaves');
  assert.match(block, /save\(\{ \.\.\.change, \.\.\.\(sounds \? \{ sounds \} : \{\}\), hook: gone\.hook, demo: gone\.demo, texts: gone\.texts \}\);/);
  assert.match(src, /act\(\(\) => p\.onOwnHook\(c\)\);/);
});
check('a hook made before comes from My files (free; no new hook is made)', () => {
  assert.match(rv, /onHookFiles=\{\(\) => \{ setLayerPick\(null\); setEditorFiles\(true\); setLibraryTab\("generated"\); setLibraryOpen\(true\); \}\}/);
});

check('Done on Trim without moving never stretches a short piece (Codex)', () => {
  const short = [{ id: 'a', start: 1, end: 1.2 }];
  assert.deepEqual(plain(ed.trimParts(short, 1, 1.2, 6)), short);
  const cut = [{ id: 'a', start: 0, end: 0.1 }, { id: 'b', start: 3, end: 3.15 }];
  assert.deepEqual(plain(ed.trimParts(cut, 0, 3.15, 6)), cut);
});
check('own filmed hook: sounds after the hook land back on the same clips (Codex)', () => {
  const snd = load('src/lib/sound.ts');
  // Hook 0..3, a demo sound at 3; a 5 s filmed hook goes in at 3 (sound to 8), then the AI hook leaves (back by 3).
  const inserted = snd.shiftSounds([{ id: 'v', at: 0, end: 9 }, { id: 'd', at: 3, end: 6 }], 3, 5);
  const after = plain(snd.shiftSounds(inserted, 3, -3));
  assert.deepEqual(after.map((x) => [x.id, x.at]), [['v', 0], ['d', 5]], 'the demo sound starts where the demo now starts (after the 5 s video)');
  assert.match(rv, /const sounds = change\.sounds && hookLen \? shiftSounds\(change\.sounds, hookLen, -hookLen\) : change\.sounds;/);
});
check('one filmed hook upload at a time (Codex)', () => {
  assert.match(src, /if \(busyRef\.current\.includes\("hook"\)\) return;/);
  assert.match(src, /disabled=\{busy\.includes\("hook"\)\}/);
});
check('a late volume save never brings back a removed sound and uses the latest line (Codex)', () => {
  assert.match(src, /if \(removedSounds\.current\.has\(id\)\) return;/);
  assert.match(src, /const now = soundPieces\(latest\.current\.run, latest\.current\.total\);/);
  assert.match(src, /removedSounds\.current\.add\(s0\.id\)/);
});
check('trim counts the clip speed (Codex; now drag to trim, batch A)', () => {
  assert.match(src, /const sp = before\.editable \? speedOf\(before\.adjust\) : 1;/);
});
check('a failed Redo shows its message in the editor (Codex)', () => {
  assert.match(wiz, /error: p\.gen\.error \}\)\}<\/>;/);
  assert.match(src, /\{p\.nav\.error && <p role="alert"/);
});

check('What to film: a page with its own Back entry; the next shot is open; only the open shot plays', () => {
  const fn = src.slice(src.indexOf('function FilmPage('), src.indexOf('/** An empty shot:'));
  assert.match(fn, /const close = useSheetHistory\(onClose, box\);/);
  assert.match(fn, /useState<string \| null>\(\(\) => shots\.find\(\(c\) => !filled\(c\)\)\?\.id \?\? null\)/);
  assert.match(fn, /<LikeThis ex=\{c\.example\} play=\{open\}/);
  assert.doesNotMatch(fn, /Ask how to film/, 'the ask box stays hidden until the AI brain is set up');
  const like = src.slice(src.indexOf('function LikeThis('), src.indexOf('function FilmPage('));
  assert.match(like, /autoPlay=\{play\}/);
  assert.match(like, /preload=\{play \? "auto" : "metadata"\}/);
});
check('From My files for a shot: Uploads on the phone, that shot first, one Undo step (Codex plan 7c)', () => {
  assert.match(rv, /onShotFiles=\{\(cid\) => \{ filesTarget\.current = cid; setLayerPick\(null\); setShotFiles\(true\); setEditorFiles\(true\); setLibraryTab\("uploads"\); setLibraryOpen\(true\); \}\}/);
  assert.match(rv, /phoneTabs=\{phoneWidth && !shotFiles && !soundFiles\}/);
  assert.match(rv, /reuse=\{Boolean\(layerPick\) \|\| shotFiles\}/);
  assert.match(rv, /const closeLibrary = \(\) => \{ setLayerPick\(null\); setShotFiles\(false\); setSoundFiles\(false\); setEditorFiles\(false\); setLibraryOpen\(false\); \};/);
  const up = rv.slice(rv.indexOf('const target = filesTarget.current;'), rv.indexOf('const target = filesTarget.current;') + 600);
  assert.ok(up.indexOf('phoneEditorSnap.current?.()') < up.indexOf('placeInSlots(cs, target)'));
  assert.match(rv, /onUseGenerated=\{\(g, from\) => \{\s*phoneEditorSnap\.current\?\.\(\);/);
  assert.match(src, /ref\.current = \(\) => \{ setPast\(\(st\) => pushSnap\(st, snap\(\)\)\); setFuture\(\[\]\); \};/);
});
check('My files opens only after the sheet or page closed (it sits under them otherwise)', () => {
  assert.match(src, /onFiles=\{\(\) => \{ const id = slotClip\.id; closeThen\(\(\) => p\.onShotFiles\(id\)\); \}\}/);
  assert.match(src, /onFiles=\{\(id\) => closeThen\(\(\) => p\.onShotFiles\(id\)\)\}/);
  assert.match(src, /if \(!sheet && !page\) return fn\(\);/);
});

// Codex round 4 (2027-01-01).
check('Undo brings back the viral reel with the old hook (sourceRefId in the undo step)', () => {
  const a = { hook: 1, demo: 1, texts: 1, sounds: [], sourceRefId: 'r1' };
  assert.equal(ed.sameSnap(a, { ...a, sourceRefId: 'r2' }), false);
  assert.equal(ed.sameSnap(a, { ...a }), true);
  assert.equal(ed.sameSnap({ ...a, sourceRefId: undefined }, { ...a, sourceRefId: null }), true);
  assert.match(src, /sounds: soundPieces\(r, len\), sourceRefId: r\.sourceRefId \?\? null \}/);
  assert.match(rv, /sound: null, \.\.\.\(x\.sourceRefId !== undefined \? \{ sourceRefId: x\.sourceRefId \} : \{\}\) \}\); \}\}/);
});
check('a sound brought back by Undo or Redo can change volume again', () => {
  const undo = src.slice(src.indexOf('const undo = () => {'), src.indexOf('// Files: one hidden picker'));
  assert.equal((undo.match(/removedSounds\.current\.clear\(\);/g) || []).length, 2);
  assert.ok(src.indexOf('const removedSounds = useRef') < src.indexOf('const undo = () => {'));
});
check('What to film stops the editor first', () => {
  assert.match(src, /const openPage = \(\) => \{ setPlaying\(false\); setPage\(true\); \};/);
  assert.doesNotMatch(src, /setPage\(true\)\}/);
});
check('sheets and pages take focus when they open (no keyboard left on the screen underneath)', () => {
  const hs = read('src/components/phone-hook-step.tsx');
  const fn = hs.slice(hs.indexOf('export function useSheetHistory('), hs.indexOf('/** A bottom sheet'));
  assert.match(fn, /if \(el && !el\.contains\(document\.activeElement\)\) \{/);
  assert.match(fn, /\(first \?\? el\)\.focus\(\{ preventScroll: true \}\);/);
});
check('My files over the phone editor has its own Back entry', () => {
  assert.match(rv, /\{editorFiles && <BackEntry onClose=\{closeLibrary\} box=\{libraryBox\} \/>\}/);
  assert.match(rv, /onHookFiles=\{\(\) => \{ setLayerPick\(null\); setEditorFiles\(true\);/);
  assert.match(rv, /function BackEntry\(.*\) \{\s*useSheetHistory\(onClose, box\);\s*return null;/);
});
check('a My files pick goes to the shot it was opened for, even if another pick starts while it loads', () => {
  const at = rv.indexOf('const target = filesTarget.current;');
  assert.ok(at > 0 && at < rv.indexOf('void Promise.all(assets.map((asset) => clipFromAsset', at));
});
check('My files rows are big enough to tap on a phone', () => {
  const hp = read('src/components/history-panel.tsx');
  assert.ok((hp.match(/max-md:min-h-11/g) || []).length >= 2, 'chip and name line');
  assert.match(hp, /max-md:h-11 max-md:w-11|max-md:h-11 w-11/);
});

// Save (phone plan 7h).
const exb = read('src/components/export-button.tsx');
check('one export: the computer button and the phone Save share useExport', () => {
  assert.match(exb, /export function useExport\(/);
  assert.match(exb, /= useExport\(\{ run, beforeExport, onToast, onDone \}\);/);
  assert.match(src, /const exp = useExport\(\{ run, beforeExport: p\.beforeExport, onToast: setSaveError, onDone: p\.onExported \}\);/);
  assert.match(rv, /beforeExport=\{/);
  assert.match(rv, /onExported=\{/);
});
check('Save waits for clips being prepared and starts in an effect, never while rendering', () => {
  assert.match(src, /useEffect\(\(\) => \{\s*if \(!ready \|\| !wantSave\.current\) return;\s*wantSave\.current = false;\s*void startRef\.current\(\);\s*\}, \[ready\]\);/);
  assert.doesNotMatch(src, /^\s*if \(wantSave/m);
});
check('a reel saved before the edits never shows as this save', () => {
  const fn = src.slice(src.indexOf('const startSave = () => {'), src.indexOf('const startRef'));
  assert.ok(fn.indexOf('exp.setDone(null)') > fn.indexOf('if (exp.busy) {'));
  assert.ok(fn.indexOf('exp.setDone(null)') < fn.lastIndexOf('launch();'));
});
check('the screen stays on while saving', () => {
  assert.match(src, /wakeLock\.request\("screen"\)/);
  assert.match(src, /if \(!exp\.busy \|\|/);
});
check('Save screen: order of states and honest copy', () => {
  const fn = src.slice(src.indexOf('function SaveScreen('), src.indexOf('function LikeThis('));
  assert.match(fn, /useSheetHistory\(onClose, box\)/);
  assert.ok(fn.indexOf('error && !exp.busy && !done') < fn.indexOf('done && !exp.busy'));
  assert.match(fn, /Couldn&apos;t save your reel/);
  assert.match(fn, /Your reel is ready to post/);
  assert.match(fn, /Saved in My files/);
  // Founder 2027-01-01: the share sheet lists every app, so the button says Share, not one app.
  assert.match(fn, /<Share2 className="h-5 w-5" \/>Share<\/button>/);
  assert.doesNotMatch(fn, /Post on Instagram/);
  assert.match(fn, /Save to phone/);
  assert.match(fn, /Make another reel/);
  assert.doesNotMatch(fn, /saved to Photos|publish-ready|A few seconds/i);
  assert.doesNotMatch(fn.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), /[\u2013\u2014]/);
  assert.match(fn, /navigator\.canShare\(\{ files: \[f\] \}\)/);
  // globals.css colours every h2 dark, unlayered, so it beats Tailwind: on this dark screen each h2 is white inline
  // (bug seen 2027-01-01).
  assert.equal((fn.match(/<h2 /g) || []).length, (fn.match(/<h2 style=\{\{ color: "#fff" \}\}/g) || []).length);
});
check('Save is off until the video has a clip', () => {
  assert.match(src, /const canSave = segs\.some\(\(x\) => x\.src\) && busy\.length === 0;/);
  assert.match(src, /disabled=\{!canSave\} onClick=\{\(\) => \{ setPlaying\(false\); setSaveOpen\(true\); startSave\(\); \}\}/);
});

// Codex round 5 (2027-01-01).
check('My files for the hook opens only after the hook sheet closed (its Back entry is not popped by the sheet)', () => {
  assert.match(src, /name="Use a hook you made before" sub="Free\. From My files" on=\{\(\) => closeThen\(\(\) => p\.onHookFiles\(\)\)\}/);
});
check('an export that found clips still being prepared waits and starts again by itself', () => {
  assert.match(src, /if \(wasBusy\.current && !exp\.busy && exp\.preparing && !exp\.done\) wantSave\.current = true;/);
  assert.ok(src.indexOf('wasBusy.current = exp.busy') < src.indexOf('if (!ready || !wantSave.current) return;'), 'armed before the start effect runs');
  assert.match(exb, /still being prepared\/\.test\(said\)\)\{if\(alive\.current\)\{setProgress\(null\);setClear\(null\);/);
});
check('Post shares the copy Save to phone fetched on iPhone (one download), and a failed share downloads', () => {
  const fn = src.slice(src.indexOf('function SaveScreen('), src.indexOf('function LikeThis('));
  assert.match(fn, /if \(canSaveToPhone\(\)\) \{ prepare\(href\); return; \}/);
  assert.match(fn, /const blob = preparedBlob\(href\);/);
  assert.match(fn, /if \(e instanceof DOMException && e\.name === "AbortError"\) return;\s*\}\s*\}\s*download\(href, `\$\{name\}\.mp4`\);/);
  assert.match(read('src/lib/save-to-phone.ts'), /export function preparedBlob\(href: string\): Blob \| undefined \{\s*return blobs\.get\(href\);/);
});

// Check your shots (founder-approved editor mockup 0d).
check('swapShots trades only the videos; each shot keeps its place, label and example', () => {
  const clips = [
    { id: 'a', label: 'Open the app', example: { code: 'x', start: 1, end: 2 }, mediaId: 'm1', name: 'one.mp4', seconds: 5, start: 0, end: 5, gap: 1 },
    { id: 'b', label: 'Tap the button', example: { code: 'x', start: 3, end: 4 }, mediaId: 'm2', name: 'two.mp4', seconds: 3, start: 0.5, end: 2, parts: [{ id: 'p', start: 0.5, end: 2 }] },
    { id: 'c', label: 'Result', mediaId: 'm3', seconds: 2, start: 0, end: 2 },
  ];
  const out = plain(ed.swapShots(clips, 'a', 'b'));
  assert.deepEqual(out.map((c) => c.id), ['a', 'b', 'c']);
  assert.equal(out[0].label, 'Open the app');
  assert.equal(out[0].example.start, 1);
  assert.equal(out[0].mediaId, 'm2');
  assert.equal(out[0].start, 0.5);
  assert.equal(out[0].parts.length, 1);
  assert.equal(out[0].gap, 1, 'a gap is where the shot sits, not its video');
  assert.equal(out[1].mediaId, 'm1');
  assert.equal(out[1].parts, undefined, 'a cut moves with its video');
  assert.equal(out[1].label, 'Tap the button');
  assert.deepEqual(out[2], clips[2]);
  assert.equal(ed.swapShots(clips, 'a', 'a'), clips);
  assert.equal(ed.swapShots(clips, 'a', 'zz'), clips);
});
check('Check your shots shows only 2+ filled, unsplit shots that still exist', () => {
  const clips = [{ id: 'a', mediaId: 'm' }, { id: 'b', mediaId: 'n' }, { id: 'c' }, { id: 'd', mediaId: 'o', group: 'g' }];
  assert.deepEqual(plain(ed.shotsToCheck(clips, ['a', 'b'])), ['a', 'b']);
  assert.deepEqual(plain(ed.shotsToCheck(clips, ['a', 'c'])), [], 'one filled shot: nothing to check');
  assert.deepEqual(plain(ed.shotsToCheck(clips, ['a', 'd', 'gone'])), []);
});
check('Check your shots opens after a multi-pick, over nothing else, and a swap is one Undo step', () => {
  assert.match(src, /act\(\(\) => \{ placed = p\.onPlaceMany\(ups, wait\); \}\);[\s\S]{0,300}setCheck\(placed\);/, 'the shots the clips really went in');
  assert.match(rv, /if \(i < slots\.length && free\(slots\[i\]\)\) \{ placeClip\(slots\[i\], c\); placed\.push\(slots\[i\]\); \}/);
  assert.match(rv, /\}\);\s*return placed;\s*\};/);
  assert.match(src, /\{shotsToCheck\(clips, check\)\.length > 0 && !page && !sheet && \(/);
  assert.match(src, /onSwap=\{\(a, b\) => act\(\(\) => \{\s*const \{ run: r, texts: x \} = latest\.current;\s*const demo = \{ \.\.\.r\.demo, clips: swapShots\(demoClips\(r\), a, b\) \};/);
  const fn = src.slice(src.indexOf('function CheckShots('), src.indexOf('function LikeThis('));
  assert.match(fn, /useSheetHistory\(onClose, box\)/);
  assert.match(fn, /Tap two to swap\./);
  assert.match(fn, /Looks right/);
  assert.match(fn, /<LikeThis ex=\{c\.example\} play=\{on\}/, 'only the picked shot plays');
  assert.doesNotMatch(fn, /best 2 seconds/, 'Mavya does not cut clips to their best part');
});

// Codex round 6 (2027-01-01).
check('Save and its auto-start wait for every upload, clips going in at the end too', () => {
  assert.match(src, /const mark = \[\.\.\.wait, `up:\$\{uid\(\)\}`\];\s*setBusy\(mark, true\);/);
  assert.match(src, /setBusy\(mark, false\);/);
  assert.match(src, /const ready = !exp\.preparing && !exp\.busy && busy\.length === 0;/);
  assert.match(src, /if \(exp\.preparing \|\| busyRef\.current\.length\) \{ wantSave\.current = true; return; \}/);
  assert.ok(src.indexOf('const busy = useSyncExternalStore') < src.indexOf('const exp = useExport'));
});
check('a failed share says what really happened (a download, not saved to the phone)', () => {
  assert.match(src, /setNote\("Downloaded\. Find it in your downloads, then share it\."\);/);
  assert.doesNotMatch(src, /Saved\. Open Instagram/);
});

// Codex round 7 (2027-01-01).
check('a failed upload throws only after every running upload ended (uploading never clears early)', () => {
  const fn = src.slice(src.indexOf('async function uploadInOrder('), src.indexOf('/** What plays at the playhead'));
  assert.match(fn, /while \(next < files\.length && !failed\)/);
  assert.match(fn, /try \{ out\[i\] = await clipFromFile\(files\[i\]\); \} catch \(error\) \{ failed \?\?= \{ error \}; \}/);
  assert.ok(fn.indexOf('await Promise.all') < fn.indexOf('if (failed) throw'));
});
check('Check your shots: grid centred for 2 or 3 shots, picked ring drawn over the video', () => {
  const fn = src.slice(src.indexOf('function CheckShots('), src.indexOf('function LikeThis('));
  assert.match(fn, /gridTemplateColumns: `repeat\(\$\{Math\.min\(4, ids\.length\)\}, minmax\(0, 150px\)\)`/);
  assert.match(fn, /grid justify-center/);
  assert.ok(fn.indexOf('<video') < fn.indexOf('border-[3px] border-[#4da3ff]'), 'ring after the video, so on top');
});

// Full Codex review (2027-01-01).
const up = load('src/lib/phone-uploads.ts');
check('uploads are kept outside the editor, per video: leaving and coming back still knows (and My files picks count)', () => {
  let heard = 0;
  const off = up.subscribeUploads(() => heard++);
  assert.equal(up.uploadsFor('r1').length, 0);
  up.markUploads('r1', ['c3', 'up:1'], true);
  const a = up.uploadsFor('r1');
  assert.deepEqual(plain(a), ['c3', 'up:1']);
  assert.equal(up.uploadsFor('r1'), a, 'same list until it changes (no endless redraws)');
  assert.equal(up.uploadsFor('r2').length, 0, 'per video');
  up.markUploads('r1', ['c3'], false);
  assert.deepEqual(plain(up.uploadsFor('r1')), ['up:1']);
  up.markUploads('r1', ['nope'], false);
  assert.equal(heard, 2, 'no change, no news');
  up.markUploads('r1', ['up:1'], false);
  assert.equal(up.uploadsFor('r1').length, 0);
  off();
  assert.match(src, /const busy = useSyncExternalStore\(subscribeUploads, \(\) => uploadsFor\(run\.id\), \(\) => uploadsFor\(""\)\);/);
  assert.doesNotMatch(src, /useState<string\[\]>\(\[\]\);\s*\/\/ Off while/);
  assert.match(rv, /const loading = `files:\$\{uid\(\)\}`;\s*markUploads\(id, \[loading\], true\);/);
  assert.match(rv, /\.finally\(\(\) => markUploads\(id, \[loading\], false\)\);/);
});
check('Save tapped again after edits during a save queues a new one; the last reel never shows as it', () => {
  assert.match(src, /if \(contentKey\(latest\.current\.run\) !== savedOf\.current\) \{ wantSave\.current = true; setQueued\(true\); \}/);
  assert.match(src, /startRef\.current = \(\) => \{ setQueued\(false\); setSaveError\(null\); exp\.setDone\(null\); launch\(\); \};/);
  const ss = src.slice(src.indexOf('function SaveScreen('), src.indexOf('function LikeThis('));
  assert.match(ss, /const f = \(file\?\.of === done\.src \? file\.f : null\) \?\?/, 'a newer reel never shares the last one');
  const fn = src.slice(src.indexOf('function SaveScreen('), src.indexOf('function LikeThis('));
  assert.match(fn, /error && !exp\.busy && !done && !queued \?/);
  assert.match(fn, /done && !exp\.busy && !queued \?/);
  assert.match(fn, /\{done && !queued && <video src=\{done\.src\}/, 'no older reel playing behind a queued save');
});
check('a filmed hook that lands after the hook changed never takes the new hook off', () => {
  assert.match(src, /const was = hookKey\(p\.currentRun\(\)\);/);
  assert.match(rv, /currentRun=\{\(\) => runRef\.current \?\? run\}/);
  assert.match(src, /if \(hookKey\(p\.currentRun\(\)\) !== was\) setToast\("The hook changed meanwhile\. Your video is in My files\."\);\s*else act\(\(\) => p\.onOwnHook\(c\)\);/);
});
check('moveTexts: texts stay on the clip they start on when clips change length', () => {
  const before = [{ id: 'hook', offset: 0, len: 2 }, { id: 'a', offset: 2, len: 5 }, { id: 'm', offset: 7, len: 2 }, { id: 'b', offset: 9, len: 1 }];
  const after = [{ id: 'hook', offset: 0, len: 2 }, { id: 'a', offset: 2, len: 1 }, { id: 'm', offset: 3, len: 2 }, { id: 'b', offset: 5, len: 5 }];
  const texts = [
    { id: 'h', start: 0.2, end: 1.8 },
    { id: 'onm', start: 7.5, end: 8.5 },
    { id: 'ona', start: 3, end: 6 },
  ];
  const out = plain(ed.moveTexts(texts, before, after));
  assert.deepEqual(out[0], texts[0], 'hook text untouched');
  assert.deepEqual([out[1].start, out[1].end], [3.5, 4.5], 'a text on the shot between moves with it');
  assert.ok(out[2].start >= 2 && out[2].end <= 3 && out[2].end > out[2].start, 'kept inside a clip that got shorter');
  assert.match(src, /const moved = moveTexts\(x, timeline\(r, p\.source\), timeline\(\{ \.\.\.r, demo \}, p\.source\)\);/);
});
check('Check your shots stops the player and shows stills, not a video per clip', () => {
  assert.match(src, /if \(placed\.length >= 2\) setPlaying\(false\);\s*setCheck\(placed\);/);
  const fn = src.slice(src.indexOf('function CheckShots('), src.indexOf('function LikeThis('));
  assert.match(fn, /<ThumbImg src=\{src\}/);
  assert.doesNotMatch(fn, /<video/);
});
check('useExport works out the upload list only when the video changes (not every frame)', () => {
  assert.match(exb, /const uploads=useMemo\(\(\)=>exportUploads\(/);
  assert.match(exb, /\.join\(","\),\[run\]\);/);
});
check('leaving the editor for step 2 or 3 adds an entry, so Back comes back to the editor', () => {
  assert.match(wiz, /if \(from === EDIT && \(screen === 2 \|\| screen === 3\)\) \{ window\.history\.pushState\(\{ mavyaStep: screen \}, ""\); return; \}/);
  assert.ok(wiz.indexOf('shown.current = screen;') < wiz.indexOf('const at = (window.history.state'));
});
check('My files face pick from the editor is one Undo step; a saved app forgets the old site read', () => {
  assert.match(rv, /onUseFace=\{\(face\) => \{\s*phoneEditorSnap\.current\?\.\(\);/);
  const use = rv.slice(rv.indexOf('onUseApp={async (app) => {'), rv.indexOf('onNewApp={async () => {'));
  assert.match(use, /takeApp\(u\);[\s\S]*productJobRef\.current = null;\s*setProductJob\(null\);/);
});

check('every tool row (shot, hook, text) has Close back to the main tools (live test 2027-01-01)', () => {
  const clip = src.slice(src.indexOf('{!editSeg && tools === "clip" && seg && ('), src.indexOf('{!editSeg && tools === "hook" && ('));
  assert.match(clip, /\{ icon: X, label: "Close", on: \(\) => setPick\(null\) \}/);
  const hook = src.slice(src.indexOf('{!editSeg && tools === "hook" && ('), src.indexOf('{!editSeg && tools === "text" && pickedText && ('));
  assert.match(hook, /label: "Close"/);
});

check('tapping a shot or a text moves the white line onto it when it is elsewhere, never when unpicking (live test 2027-01-01, Codex)', () => {
  const segs = [{ id: 'hook', offset: 0, len: 3 }, { id: 'a', offset: 3, len: 2.5 }, { id: 'b', offset: 5.5, len: 0.06 }];
  const texts = [{ id: 't', start: 4, end: 5 }];
  assert.equal(ed.seekForPick({ kind: 'clip', id: 'a' }, null, segs, texts, 1), 3.05);
  assert.equal(ed.seekForPick({ kind: 'clip', id: 'a' }, null, segs, texts, 4), null, 'already on it');
  assert.equal(ed.seekForPick({ kind: 'clip', id: 'a' }, { kind: 'clip', id: 'a' }, segs, texts, 0.5), null, 'unpicking never jumps');
  assert.equal(ed.seekForPick({ kind: 'hook' }, { kind: 'clip', id: 'a' }, segs, texts, 4), 0.05);
  assert.equal(ed.seekForPick({ kind: 'text', id: 't' }, null, segs, texts, 0), 4.05);
  assert.equal(ed.seekForPick({ kind: 'text', id: 't' }, null, segs, texts, 4.5), null);
  assert.equal(ed.seekForPick({ kind: 'clip', id: 'b' }, null, segs, texts, 0), 5.53, 'a tiny clip: its middle');
  assert.equal(ed.seekForPick({ kind: 'clip', id: 'gone' }, null, segs, texts, 0), null);
  assert.equal(ed.seekForPick(null, null, segs, texts, 0), null);
  assert.equal(ed.samePick({ kind: 'text', id: 't' }, { kind: 'text', id: 't' }), true);
  assert.equal(ed.samePick({ kind: 'text', id: 't' }, { kind: 'clip', id: 't' }), false);
  const on = src.slice(src.indexOf('const pickOn = useCallback('), src.indexOf('const openSlot = useCallback('));
  assert.match(on, /const \{ segs: all, texts: words, time: now, pick: old \} = here\.current;/);
  assert.match(on, /setPick\(\(cur\) => \(samePick\(cur, x\) \? null : x\)\);/);
  assert.match(on, /const to = seekForPick\(x, old, all, words, now\);\s*if \(to !== null\) \{ setPlaying\(false\); setT\(to\); \}/);
  assert.ok(src.includes('useEffect(() => { here.current = { segs, texts, time, pick }; });'));
});

check('no black boxes (live test 2027-01-01 verifier): loading clip, Like this after swap, Trim, Save screen', () => {
  const player = src.slice(src.indexOf('function Player('), src.indexOf('function Sounds('));
  // Codex 2027-01-01: no stand-in clip in a gap or past the end (export shows those black; the clock must not follow
  // a paused video there).
  assert.match(player, /const seg = segAt\(segs, time\);/);
  assert.ok(!/tail/.test(player));
  // A clip's picture sits under its video, before the video in the page (so the video covers it).
  assert.ok(player.indexOf('<ThumbImg key={still}') > -1 && player.indexOf('<ThumbImg key={still}') < player.indexOf('<SegmentVideos'));
  const like = src.slice(src.indexOf('function LikeThis('), src.indexOf('function FilmPage('));
  assert.ok(!/key=\{play/.test(like), 'Like this keeps one player');
  assert.match(like, /if \(play\) void el\.play\(\)\.catch\(\(\) => undefined\);\s*else el\.pause\(\);/);
  // The finished reel shows whole on tall phones (Pixel 7 cut the hook text at both sides).
  assert.match(src, /<video src=\{done\.src\} muted loop playsInline autoPlay className="absolute inset-0 h-full w-full object-contain object-top" \/>/);
});

check('the start card fits a small player (iPhone SE, live test 2027-01-01): one-line buttons, smaller words', () => {
  assert.match(src, /className="@container absolute inset-x-0 bottom-0 p-3"/);
  assert.match(src, /whitespace-nowrap text-\[15\.5px\] font-bold \[border-color:#fff\] \[box-shadow:2px_2px_0_#fff\] @max-\[240px\]:min-h-11 @max-\[240px\]:gap-1 @max-\[240px\]:text-\[12\.5px\]">/);
  assert.match(src, /whitespace-nowrap text-\[14px\] font-bold @max-\[240px\]:gap-1 @max-\[240px\]:text-\[12px\]"/);
});

console.log(`phone-editor: ${n} checks pass`);
