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
ok(bytes < 3_000_000, `all 50 previews stay light (${(bytes / 1e6).toFixed(1)} MB < 3 MB)`);
ok(/<LibraryStrip \/>\s*\n\s*\{\/\* What a hook \+ demo video is/.test(landing) && landing.indexOf('<LibraryStrip />') > landing.indexOf('<HeroTabs'), 'sits between the hero and the explainer');
ok(/>Pick a hook that already went viral\.</.test(ls) && !/296|hand-picked reels/.test(ls), 'heading only, no library count (founder)');
ok(/border-y border-line bg-panel/.test(ls) && !/bg-accent py|bg-\[#0c1117\]/.test(ls), 'white band with hairline edges, not blue or black (founder)');
ok(/const row = \[\.\.\.HOOKS, \.\.\.HOOKS\]/.test(ls) && /@keyframes hooks-drift \{ to \{ transform: translateX\(-50%\); \} \}/.test(ls) && !/animation-play-state/.test(ls), 'loops without a seam and never stops, not even on hover (founder: continuous)');
ok(/aria-hidden=\{i >= HOOKS\.length \|\| undefined\}/.test(ls), 'the repeated copy is hidden from screen readers');
ok(/muted loop playsInline preload="none"/.test(ls) && /new IntersectionObserver/.test(ls) && /else v\.pause\(\)/.test(ls) && /prefers-reduced-motion: reduce/.test(ls), 'previews load and play only near the screen, pause off it, never autoplay with reduced motion');
ok(/motion-safe:animate-\[hooks-drift/.test(ls) && /overflow-x-auto/.test(ls), 'reduced motion: no drift, scroll by hand');
ok(/href="\/studio"/.test(ls) && /Browse hooks/.test(ls), '"Browse hooks" opens the studio');
ok(!/[—–]/.test(ls), 'no em or en dashes');
assert.equal(checks, 12);
console.log(`library-strip-checks: ${checks} checks pass`);
