// Landing "Pick a hook" slideshow (founder 2026-12-05): 50 library hooks on a white band between the hero and the explainer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const ls = fs.readFileSync('src/components/library-strip.tsx', 'utf8');
const landing = fs.readFileSync('src/components/landing.tsx', 'utf8');

const hooks = [...ls.matchAll(/\["([\w-]+)", "([\d.]+[MK])"\]/g)];
ok(hooks.length === 50 && new Set(hooks.map((h) => h[1])).size === 50, '50 different hooks');
ok(hooks.every((h) => fs.existsSync(`public/landing/hooks/${h[1]}.mp4`) && fs.existsSync(`public/landing/hooks/${h[1]}.webp`)), 'every hook has its preview loop and poster');
const bytes = hooks.reduce((n, h) => n + fs.statSync(`public/landing/hooks/${h[1]}.mp4`).size + fs.statSync(`public/landing/hooks/${h[1]}.webp`).size, 0);
// Founder 2026-12-14: sharp 400 x 712 tiles (were 200 x 356, blurry on phones). Only the ~9 tiles on screen load a video.
ok(bytes < 5_000_000, `all 50 previews stay light (${(bytes / 1e6).toFixed(1)} MB < 5 MB)`);
ok(hooks.every((h) => fs.statSync(`public/landing/hooks/${h[1]}.mp4`).size < 160_000 && fs.statSync(`public/landing/hooks/${h[1]}.webp`).size < 30_000), 'each tile is at most ~160 KB video and ~30 KB still');
{ const b = fs.readFileSync(`public/landing/hooks/${hooks[0][1]}.webp`); ok(b.readUInt16LE(26) === 400 && b.readUInt16LE(28) === 712, 'stills are 400 x 712, sharp on 2x and 3x phone screens'); }
ok(hooks.findIndex((h) => h[1] === "DeDo3iHKIKh") > 10, 'the same girl as the sister hook is not right next to it');
ok(/<LibraryStrip \/>\s*\n\s*\{\/\* What a hook \+ demo video is/.test(landing) && landing.indexOf('<LibraryStrip />') > landing.indexOf('<HeroTabs'), 'sits between the hero and the explainer');
ok(/>Pick a hook that already went viral\.</.test(ls) && !/296|hand-picked reels/.test(ls), 'heading only, no library count (founder)');
ok(/border-y border-line bg-panel/.test(ls) && !/bg-accent py|bg-\[#0c1117\]/.test(ls), 'white band with hairline edges, not blue or black (founder)');
ok(/\[\.\.\.HOOKS, \.\.\.HOOKS\]/.test(ls) && /const half = a && b \? b\.offsetLeft - a\.offsetLeft : 0;/.test(ls) && /if \(pos >= half\) pos -= half;/.test(ls) && !/animation-play-state/.test(ls), 'loops without a seam (jumps back exactly one copy) and never stops, not even on hover (founder: continuous)');
ok(!/hooks-drift|animate-\[/.test(ls) && /el\.scrollLeft = pos;/.test(ls) && /ref=\{scroller\} className="mt-10 overflow-x-auto/.test(ls), 'the drift scrolls the row, never one 14,000 px animated layer (founder 2026-12-14: blank on iPhone SE)');
ok(/if \(onScreen && !document\.hidden\) raf = requestAnimationFrame\(tick\)/.test(ls) && /heldUntil = performance\.now\(\) \+ 2000/.test(ls), 'drifts only on screen and in a visible tab; a swipe pauses it for 2 s');
ok(/aria-hidden=\{i >= HOOKS\.length \|\| undefined\}/.test(ls), 'the repeated copy is hidden from screen readers');
ok(/new IntersectionObserver/.test(ls) && /if \(e\.isIntersecting\) next\.add\(i\); else next\.delete\(i\);/.test(ls) && /prefers-reduced-motion: reduce/.test(ls), 'previews play only on screen and never with reduced motion');
ok(/overflow-x-auto/.test(ls) && (ls.match(/prefers-reduced-motion: reduce/g) || []).length === 2, 'reduced motion: no drift, scroll by hand');
ok(/href="\/studio"/.test(ls) && /Browse hooks/.test(ls), '"Browse hooks" opens the studio');
ok(!/[—–]/.test(ls), 'no em or en dashes');
ok(/\{live\.has\(i\) && <video /.test(ls) && (ls.match(/<video /g) ?? []).length === 1 && /<img src=\{`\/landing\/hooks\/\$\{code\}\.webp`\} alt="" loading="lazy"/.test(ls), 'speed: tiles are still images; only tiles on screen get a video (100 video players at once froze phones for about 2 s)');
ok(/const row = near \? \[\.\.\.HOOKS, \.\.\.HOOKS\] : \[\]/.test(ls) && /rootMargin: "400px 0px"/.test(ls) && /requestIdleCallback\(\(\) => setNear\(true\)/.test(ls) && /min-h-\[240px\]/.test(ls), 'speed: the 100 tiles are drawn only when the band is near the screen and the page is idle; an empty row holds the height (about 1 s of freeze on phones)');
ok(/window\.addEventListener\("pointercancel", up\)/.test(ls) && /el\.addEventListener\("touchcancel", up\)/.test(ls), 'a cancelled touch resumes the drift (Codex 2026-12-14)');
assert.equal(checks, 20);
console.log(`library-strip-checks: ${checks} checks pass`);
