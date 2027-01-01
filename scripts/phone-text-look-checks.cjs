// Founder 2027-01-02: the phone Edit text sheet changes a text's look, colour and font like Instagram (a row of
// ready looks, colour dots, a few fonts, "Same look for all texts"), on the video at once; the export draws the same.
const assert = require('node:assert/strict'), fs = require('node:fs'), { load } = require('./check-module.cjs');
const ts = load('src/lib/text-styles.ts', {}, {});
const sd = fs.readFileSync('src/lib/studio-data.ts', 'utf8');
const src = fs.readFileSync('src/components/phone-editor.tsx', 'utf8');
const rv = fs.readFileSync('src/components/run-view.tsx', 'utf8');
let n = 0; const check = (name, fn) => { fn(); n++; };

check('every look uses a real style; every font is one the picker and export know', () => {
  assert.equal(ts.PHONE_LOOKS.length, 6);
  for (const l of ts.PHONE_LOOKS) assert.equal(ts.stylePreset(l.style).id, l.style, l.id);
  assert.equal(ts.PHONE_COLORS.length, 8);
  assert.match(sd, /export const CLASSIC_FONT = "TikTok Classic";/);
  for (const f of ts.PHONE_FONTS.map((x) => x.id)) assert.ok(f === 'TikTok Classic' || new RegExp(`\\b${f}:|"${f}"`).test(sd), f);
});
check('a look sets style and colours, clears an old second colour, never the font', () => {
  const p = ts.lookPatch(ts.PHONE_LOOKS[0]);
  assert.equal(JSON.stringify(Object.keys(p).sort()), JSON.stringify(['color', 'second', 'style']));
  assert.equal(p.second, undefined);
  assert.equal(ts.lookPatch(ts.PHONE_LOOKS[1]).second, '#ffffff');
});
check('colour on a box colours the box, words turn readable; elsewhere colours the words', () => {
  assert.equal(JSON.stringify(ts.colorPatch('box-tiktok', '#ffe500', '#000000')), JSON.stringify({ second: '#ffe500', color: '#000000' }));
  assert.equal(JSON.stringify(ts.colorPatch('box-tiktok', '#000000', '#ffffff')), JSON.stringify({ second: '#000000', color: '#ffffff' }));
  assert.equal(JSON.stringify(ts.colorPatch('outline-classic', '#ff3b30', '#000000')), JSON.stringify({ color: '#ff3b30', second: '#000000' }));
  // Black words on a black outline would vanish: the outline turns automatic (white).
  const p = ts.colorPatch('outline-classic', '#000000', '#000000');
  assert.equal(p.color, '#000000'); assert.equal(p.second, undefined);
  assert.equal(ts.autoSecond('#000000'), '#ffffff');
});
check('the sheet knows which look a text is in (also old texts with no second colour)', () => {
  assert.equal(ts.lookOf({ style: 'outline-classic', color: '#FFFFFF' }), 'classic');
  assert.equal(ts.lookOf({ style: 'outline-classic', color: '#ffffff', second: '#000000' }), 'classic');
  assert.equal(ts.lookOf({ style: 'box-tiktok', color: '#000000', second: '#ffffff' }), 'white-box');
  assert.equal(ts.lookOf({ style: 'box-tiktok', color: '#ffffff', second: '#000000' }), 'dark-box');
  assert.equal(ts.lookOf({ style: 'outline-heavy', color: '#ffffff' }), null);
});
check('phone wiring: live on the video for a text that exists, kept until Add text for a new one, all texts in one undo', () => {
  const sheet = src.slice(src.indexOf('function TextSheet('), src.indexOf('function SaveScreen('));
  for (const w of ['>Look<', '>Color<', '>Font<', 'Same look for all texts']) assert.ok(sheet.includes(w), w);
  assert.match(sheet, /if \(cur\) onStyle\(patch, toAll\);\s*else setDraft/);
  // Codex 2027-01-02: a new text gets the whole look shown (not just tapped parts), also for "all texts".
  assert.match(sheet, /onSave\(words, \{ style: now\.style, color: now\.color, second: now\.second, font: now\.font \}, toAll\)/);
  assert.match(sheet, /now\.second \?\? autoSecond\(now\.color\)/);
  assert.match(src, /const targets = all \? texts : texts\.filter\(\(x\) => x\.id === id\);\s*if \(targets\.length\) act\(\(\) => \{ for \(const x of targets\) p\.onPatchText\(x\.id, patch\); \}\);/);
  assert.match(src, /p\.onAddText\(null, w, text, undefined, look\); if \(look && all\) for \(const x of texts\) p\.onPatchText\(x\.id, look\);/);
  assert.match(rv, /const made = look \? \{ \.\.\.item, \.\.\.look \} : item;/);
  // Full-size taps for the colour dots (44 px rows).
  assert.match(sheet, /<div className="grid grid-cols-8 pt-1">/);
  assert.ok(!/—|–/.test(sheet), 'no em or en dashes');
  // A look and a colour never share a name (both had "Yellow": a screen reader and the picture test tapped the wrong one).
  assert.match(sheet, /aria-label=\{`\$\{l\.label\} look`\}/);
  assert.match(sheet, /aria-label=\{`\$\{c\.label\} color`\}/);
});
check('a tall sheet scrolls on small phones', () => {
  assert.match(fs.readFileSync('src/components/phone-hook-step.tsx', 'utf8'), /absolute inset-x-0 bottom-0 max-h-\[88dvh\] overflow-y-auto overscroll-contain bg-panel/);
});
console.log(`phone-text-look-checks: ${n} checks pass`);
