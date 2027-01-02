// Founder 2027-01-02 (batch C): "how do you also add the sound?" The phone Sound sheet: the viral reel's sound, a
// sound from the phone, one from My files (Music tab only), and a tip to add a trending sound in Instagram (Instagram
// lets you use its trending sounds only there). Each choice is one undo step; Save waits while a sound uploads.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
process.chdir(path.join(__dirname, '..'));
const src = fs.readFileSync('src/components/phone-editor.tsx', 'utf8');
const rv = fs.readFileSync('src/components/run-view.tsx', 'utf8');
const hp = fs.readFileSync('src/components/history-panel.tsx', 'utf8');
let n = 0; const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-sound: ${name}`); throw e; } };
const sheet = src.slice(src.indexOf('sheet?.kind === "sound"'), src.indexOf('</Sheet>', src.indexOf('sheet?.kind === "sound"')));
check('the sheet has the 3 ways plus the Instagram tip, in plain words', () => {
  assert.match(sheet, /Use the sound from the viral reel/);
  assert.match(sheet, />Upload a sound/);
  assert.match(sheet, />From My files/);
  assert.match(sheet, /Want a trending sound\? Add it in Instagram when you post\./);
  assert.doesNotMatch(sheet, /[\u2013\u2014]/);
});
check('upload: audio or video with sound, uploaded as a file of yours, a new row under the whole video, one undo step', () => {
  assert.match(src, /<input ref=\{soundInput\} type="file" accept="audio\/\*,video\/\*"/);
  assert.match(src, /const \{ mediaId \} = await uploadFile\(f, true\);/);
  assert.match(src, /const length = await audioLength\(src\);\s*if \(length === null\) \{ setToast\("This file has no sound we can play\."\); return; \}/);
  assert.match(src, /act\(\(\) => p\.onAddSound\(\{ id: uid\(\), kind: "upload", src,[^\n]*volume: 100 \}\)\);/);
  // Joins run-view's latest reel, never the editor's copy from when the upload started (Codex: left and reopened).
  assert.match(rv, /onAddSound=\{\(piece\) => \{\s*const cur = runRef\.current \?\? run;\s*const len = videoLength\(timeline\(cur, source\)\);\s*const now = soundPieces\(cur, len\);/);
  assert.doesNotMatch(src.slice(src.indexOf('const onSoundFile'), src.indexOf('const onSoundFile') + 1500), /latest\.current/);
});
check('Save waits while a sound uploads, and a failed upload says so', () => {
  assert.match(src, /const mark = \[`up:sound:\$\{uid\(\)\}`\];\s*setBusy\(mark, true\);/);
  assert.match(src, /finally \{\s*setBusy\(mark, false\);/);
  assert.match(src, /setToast\("Couldn't add your sound\. Try again\."\)/);
});
check('From My files opens only the Music tab, after the sheet closes; picking is one undo step', () => {
  assert.match(sheet, /onClick=\{\(\) => closeThen\(\(\) => p\.onSoundFiles\(\)\)\}/);
  assert.match(rv, /onSoundFiles=\{\(\) => \{ setLayerPick\(null\); setSoundFiles\(true\); setEditorFiles\(true\); setLibraryTab\("music"\); setLibraryOpen\(true\); \}\}/);
  assert.match(rv, /only=\{soundFiles \? "music" : undefined\}/);
  assert.match(rv, /onUseSound=\{\(p\) => \{\s*phoneEditorSnap\.current\?\.\(\);/);
  assert.match(rv, /setShotFiles\(false\); setSoundFiles\(false\);/);
  assert.match(hp, /const tab: Tab = only \?\? /);
  assert.match(hp, /TABS\.filter\(\(t\) => \(only \? t\.id === only :/);
});
console.log(`phone-sound-checks: ${n} checks pass`);
