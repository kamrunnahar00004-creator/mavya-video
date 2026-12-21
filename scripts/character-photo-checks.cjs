// Character photos (founder 2026-11-08: Summer redone from a text description on a white wall). Checks the three copies
// of her photo are the new picture at the sizes the app uses, and that the hook cache never serves a clip made with
// her old photo (PHOTO_SINCE). Offline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const EXPECTED = 16;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const ff = require(path.join(process.cwd(), 'node_modules/ffmpeg-static'));
const size = (file) => { try { execFileSync(ff, ['-hide_banner', '-i', file], { stdio: 'pipe' }); } catch (e) { const m = String(e.stderr).match(/, (\d{3,4})x(\d{3,4})/); return m ? `${m[1]}x${m[2]}` : null; } return null; };

ok(size('public/characters/summer.jpg') === '768x1376', 'the photo sent to generation is 768x1376 like the others');
ok(fs.statSync('public/characters/summer.jpg').size > 250_000, 'and saved at full quality (it is what the hook is made from)');
ok(size('public/characters/thumbs/summer.jpg') === '300x538', 'thumbnail 300x538');
ok(size('public/characters/view/summer.webp') === '614x1100', 'view copy 614x1100');
const sha = (buf) => require('node:crypto').createHash('sha256').update(buf).digest('hex');
ok(sha(fs.readFileSync('public/characters/summer.jpg')) !== sha(execFileSync('git', ['show', '802e23b:public/characters/summer.jpg'], { maxBuffer: 1 << 26 })), 'the photo is not the 2026-11-07 one');

const chars = load('src/lib/characters.ts');
const since = Date.parse(chars.PHOTO_SINCE.summer);
ok(Number.isFinite(since) && since >= Date.parse('2026-11-08T06:00:00Z'), 'Summer has a photo-replaced time from 2026-11-08');
const jobs = fs.readFileSync('src/lib/server/generation-jobs.ts', 'utf8');
ok(/const since = PHOTO_SINCE\[hook\.face\.id\] \?\? "1970-01-01T00:00:00Z";/.test(jobs), 'the hook cache looks up the character\'s photo time');
ok(/\.eq\("input->hook->face->>id", hook\.face\.id\)\s*\n\s*\.gte\("created_at", since\)/.test(jobs), 'and reuses only clips made after it');

// The hook cache ignores the trim (founder 2026-11-08): a library hook always sends its whole hook clip to the model.
ok(/const same = \(\(data \?\? \[\]\) as unknown as ReuseRow\[\]\)\.slice\(0, REUSE_POOL\);/.test(jobs) && !/row\.start|row\.end|input->hook->start|input->hook->end/.test(jobs), 'the hook cache does not match on the trim');
const hookgen = fs.readFileSync('src/lib/server/hookgen.ts', 'utf8');
ok(/const clip = await libraryFile\("hooks", code, dir\);\s*\n\s*if \(clip\) return clip;/.test(hookgen), 'because a library hook always uses its whole library clip, whatever the trim');

// The hook cache serves only founder-approved clips (founder 2026-11-08).
const cache = load('src/lib/hook-cache.ts');
ok(JSON.stringify([...cache.APPROVED_HOOK_CLIPS]) === JSON.stringify(['e587ac8b-8c34-44ec-bce8-e2090ecd4bab', '24318634-f520-487c-a3e9-9f7d1c78be0d', '68079f04-d468-4882-b145-c5c878ec8075', '02711cc1-6b6e-4820-927d-26cd62a03103', 'a50ff688-667b-4827-a71b-d832b244a636', '3039ce55-7ab8-4c79-9846-1370660ac61b', '48ee5ebf-b5f6-4ef5-a29f-27b76a95e163']) && !cache.APPROVED_HOOK_CLIPS.includes('cc4afb16-d2cc-446f-b9fa-ba09688dc4df'), 'approved: only the 7 Kling 4.0 + face ref clips (founder 2026-11-26); the Kling 3.0 ones are out');
ok(/\.is\("note", null\)\.in\("id", \[\.\.\.APPROVED_HOOK_CLIPS\]\)/.test(jobs) && /if \(!APPROVED_HOOK_CLIPS\.length\) return null;/.test(jobs), 'the cache only serves approved clips');

// Wren, the founder's odd-look test character (2026-12-22): every file the app needs, same sizes as the others.
ok(size('public/characters/wren.jpg') === '768x1376' && size('public/characters/thumbs/wren.jpg') === '300x538' && size('public/characters/view/wren.webp') === '614x1100', 'Wren has the photo, thumbnail and view copy at the usual sizes');
ok(fs.existsSync('public/characters/faces/wren.jpg') && /"wren"/.test(fs.readFileSync('src/lib/characters.ts', 'utf8')), 'Wren is in the list with a ready face crop, so she adds no time to a hook');
// Wren's photo replaced 2026-12-22 (founder: realistic night café look makes the hook look real, the green-wig one looked AI).
ok(chars.PHOTO_SINCE.wren === '2026-12-21T23:20:00Z' && sha(fs.readFileSync('public/characters/wren.jpg')) !== sha(execFileSync('git', ['show', '34ed097:public/characters/wren.jpg'], { maxBuffer: 1 << 26 })), 'Wren has the new photo and a photo-replaced time, so old Wren hooks are never reused');
// The browser kept showing the old Wren for a day (founder 2026-12-22): replaced photos get a version in their links.
{ const w = chars.characterById('wren'), o = chars.characterById('olivia');
  ok(w.view === `/characters/view/wren.webp?v=${Date.parse(chars.PHOTO_SINCE.wren) / 1000}` && w.thumb.endsWith(`?v=${Date.parse(chars.PHOTO_SINCE.wren) / 1000}`) && w.src === '/characters/wren.jpg' && o.view === '/characters/view/olivia.webp', 'a replaced photo has a versioned view and thumb link; others and the generation photo stay plain'); }
if (checks !== EXPECTED) { console.error(`character-photo-checks: ${checks} checks ran, expected ${EXPECTED}`); process.exit(1); }
console.log(`character-photo-checks: ${checks} checks pass`);
