// Landing sections shipped 2026-12-29 (founder): proof row, walkthrough (lazy), comparison, phone sticky button.
// Speed numbers behind these rules: Lighthouse on a production build, phone and desktop both 100 (live was 80 / 99).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const read = (f) => fs.readFileSync(f, 'utf8');
const landing = read('src/components/landing.tsx');
const proof = read('src/components/proof-row.tsx');
const lazy = read('src/components/script-section-lazy.tsx');
const walk = read('src/components/script-section.tsx');
const compare = read('src/components/compare-section.tsx');
const sticky = read('src/components/sticky-cta.tsx');

// Page order: hero (with proof row), walkthrough, library, comparison, FAQ, last call, sticky button.
const order = ['<ProofRow />', '<LazyScriptSection />', '<LibraryStrip />', '<CompareSection />', 'id="faq"', '<StickyCta />'].map((x) => landing.indexOf(x));
ok(order.every((i) => i > 0) && order.every((i, k) => k === 0 || i > order[k - 1]), 'landing order: proof row, walkthrough, library, comparison, FAQ, sticky button');
ok(!/<HowItWorks \/>|<HookDemoExplainer/.test(landing), 'old How it works and explainer sections are off the landing');

// Proof row: the fan is a move plus a turn around each card's own centre. A turning point far below the cards
// (transform-origin 50% 260%) cost ~0.6 s of first paint on desktop and ~1.2 s of blocking time on phones.
ok(!/transformOrigin/.test(proof) && /const FAN = \["translate\(-26\.4px, 2\.6px\) rotate\(-11deg\)", "none", "translate\(26\.4px, 2\.6px\) rotate\(11deg\)"\]/.test(proof), 'proof row fan: no far transform-origin (speed, 2026-12-29)');
ok(/155M\+/.test(proof) && /Replit/.test(proof) && /OpenArt/.test(proof) && /Figma/.test(proof), 'proof row: 155M+ views, Replit, OpenArt, Figma');

// Walkthrough: never part of the first load. Client only, loaded on first scroll / touch within a screen, or when the
// page is quiet if it peeks above the fold. The shell has the walkthrough's exact height so nothing moves.
ok(/dynamic\(\(\) => import\("@\/components\/script-section"\)/.test(lazy) && /ssr: false/.test(lazy), 'walkthrough is loaded client only, after the page');
ok(/\["scroll", "touchmove", "keydown", "wheel"\]/.test(lazy) && !/const evs = \[[^\]]*(pointerdown|touchstart)/.test(lazy) && /rootMargin: "100% 0px"/.test(lazy), 'walkthrough loads after the first scroll or touch, within a screen of it');
ok(/requestIdleCallback\(load/.test(lazy) && /2500\)/.test(lazy) && /cancelIdleCallback/.test(lazy) && /removeEventListener\("load", later\)/.test(lazy), 'above the fold: loads once the page is quiet; timers and listeners cleaned up');
ok(/h-\[759px\][^"]*sm:h-\[767px\]/.test(lazy) && /h-\[640px\] overflow-hidden/.test(walk) && /grid h-\[52px\]/.test(walk), 'shell height = the real window (52 px bar + step bar + 640 px panel: 759 phone, 767 from 640 px)');
ok([lazy, walk].every((f) => f.includes('<span className="block">We market Mavya</span>') && f.includes('<span className="block">with only <span className="text-accent">Mavya.</span></span>') && f.includes('import { hand } from "@/lib/hand-font";') && f.includes("${hand.className} mb-3 -rotate-[4deg] whitespace-nowrap text-[24px]") && f.includes(`>{"here's how"}</span>`) && f.includes('<path d="M4 10c18-6 32 4 28 30" /><path d="M25 34l7 7 6-9" />') && !f.includes('↓') && !f.includes('Paste your app link.') && !f.includes('We market Mavya only with reels made in Mavya.')), 'walkthrough heading is only the made-in-Mavya proof in 2 lines everywhere, last Mavya blue (founder 2026-12-30), handwritten Here\'s how with the hero\'s curved arrow, small line cut, shell matches');
ok(/btn\.focus\(\)/.test(lazy) && /onFocusCapture/.test(lazy), 'keyboard focus on the shell button carries to the real button');

// Walkthrough behaviour.
ok(/: 1; \}\);/.test(walk) && /Math\.min\(STEPS\.length - 1, Math\.max\(0, Number\(m\[1\]\) - 1\)\)/.test(walk), 'opens on the Hook step (founder 2026-12-29); ?stepN is clamped, ?step0 / ?step9 do not crash');
ok(!/design-demo/.test(walk) && ['h03.mp4', 'h03.jpg', 'copy-link2.mp4', 'orig.mp4', 'made-hook-v2.mp4', 'viral-hook-v2.mp4', 'h03-shot-0.jpg', 'h03-shot-5.jpg'].every((f) => fs.existsSync('public/landing/walkthrough/' + f)), 'walkthrough files are in public/landing/walkthrough, never public/design-demo');
ok(/el\.addEventListener\("play", onPlay, true\)/.test(walk) && /v\.dataset\.offscreen = "1"/.test(walk), 'off screen nothing plays, even a video a step timer starts');
ok(/later\.current\.push\(window\.setTimeout\(\(\) => \{ setState\("done"\); ready\(\); \}, GEN_MS\)\)/.test(walk), 'Generate: its finish timer dies with the step');
ok(/hidden w-\[64px\] shrink-0 lg:flex/.test(walk) && /lg:aspect-\[9\/16\]/.test(walk) && /relative w-\[50%\] shrink-0 min-\[360px\]:w-\[44%\] sm:w-\[300px\] lg:w-\[330px\]/.test(walk), 'Post step fits phones and tablets: no icon rail below 1024 px, reel and insights share the width');
ok(/hidden border border-line bg-panel p-4 sm:block/.test(walk) && /flex-col items-center gap-5 sm:flex-row/.test(walk), 'Generate step fits phones: the video, then the button');

// Comparison: "Why pay $200 for a guess?", 3 columns on desktop, one table on phones (each row side by side).
ok(/Why pay \$200 for a <span className="text-accent">guess\?<\/span>/.test(compare), 'comparison headline (founder 2026-12-29)');
ok((compare.match(/label: "/g) || []).length === 5 && ['Cost', 'Ready in', 'Hook', 'Face', 'Demo'].every((l) => compare.includes(`label: "${l}"`)), 'five rows: Cost, Ready in, Hook, Face, Demo');
ok(/mavya: \["\$0\.63 or less", "per video: 10 hooks x 10 app demos = 100 unique videos"\]/.test(compare) && /mavya: \["4 minutes", "no back and forth"\]/.test(compare) && /mavya: \["Viral script", "every shot, caption and sound from a reel that already went viral"\]/.test(compare), 'founder wording for cost, time and demo');
ok(/md:hidden/.test(compare) && /r\.phone\[0\]/.test(compare) && /hidden md:grid md:grid-cols-3/.test(compare), 'phones get the side-by-side table, desktop the three cards');
ok(/href="\/start"[^>]*>Make my viral reel</.test(compare), 'the Mavya card ends in the main button');

// Sticky button: phones only, only when no other main button is on screen, keeps watching new buttons.
ok(/md:hidden/.test(sticky) && /data-sticky/.test(sticky) && /visible\.size === 0/.test(sticky), 'sticky button: phones only, hidden while another Make my viral reel is on screen');
ok(/new MutationObserver/.test(sticky) && /requestAnimationFrame\(\(\) => \{ raf = 0; scan\(\); \}\)/.test(sticky) && /matchMedia\("\(max-width: 767\.98px\)"\)/.test(sticky) && /mq\.addEventListener\("change", follow\)/.test(sticky) && /\}, \[phone\]\);/.test(sticky), 'new buttons are watched (batched per frame); nothing runs on desktop; a phone turned to portrait gets the bar (Codex 2026-12-29)');
ok(/\.blur\(\)/.test(sticky) && /tabIndex=\{on \? 0 : -1\}/.test(sticky), 'hidden bar never keeps keyboard focus');

// Copy rules on every new file.
for (const [name, src] of [['proof', proof], ['lazy', lazy], ['walk', walk], ['compare', compare], ['sticky', sticky], ['landing', landing]]) ok(!/[–—]/.test(src) && !/publish-ready/i.test(src), `${name}: no em or en dashes, never publish-ready`);

// Founder 2026-12-29 desktop/phone layout fixes
ok(/<span className="whitespace-nowrap">Make your app<\/span><br \/>/.test(landing) && !/<br className="max-sm:hidden" \/>/.test(landing), 'hero: always "Make your app" on line 1, "go viral on Instagram." from line 2');
ok(/lg:grid-cols-\[minmax\(0,1\.1fr\)_minmax\(0,1fr\)\]/.test(landing) && /lg:text-\[clamp\(40px,3\.9vw,46px\)\]/.test(landing), 'hero: wider text column and scaled desktop size so line 2 fits from 1024px');
ok(/text-balance text-\[14\.5px\] sm:text-wrap/.test(proof) && /on reels for <span/.test(proof) && !proof.includes('went viral for'), 'proof row: simple subline "on reels for Replit, OpenArt, Figma and more", one line wherever it fits (founder 2026-12-29)');
ok(/el\.getBoundingClientRect\(\)\.left - b\.getBoundingClientRect\(\)\.left/.test(walk) && !/el\.offsetLeft/.test(walk), 'walkthrough: open tab centred by measuring against the bar, not offsetLeft');
ok(/grid-cols-3 min-\[360px\]:grid-cols-4 sm:grid-cols-6"/.test(walk) && /truncate px-1\.5/.test(walk), 'hook and face steps: 3/4/6 a row, 4 on phones, 6 on desktop (founder 2026-12-29) so names and the own photo tile fit');
ok(/GRID_PICKS = .*slice\(1, 39\)/.test(walk) && /START_FACES\.slice\(1\), \.\.\.START_FACES\.slice\(1, 9\)/.test(walk) && walk.includes('<div className={`h-[640px] overflow-hidden ') && !/grid-cols-(7|8)"/.test(walk.split('PickStep')[1] || ''), 'hook and face steps: more tiles than fit, so a row is cut at the bottom on desktop too');
ok(/bottom-\[224px\] h-auto w-full object-contain object-top sm:bottom-0 sm:h-full sm:object-center lg:object-cover/.test(walk) && /bottom-0 hidden h-36 bg-gradient-to-t from-black\/60 to-transparent sm:block/.test(walk) && /bottom-0 hidden px-4 pb-4 sm:block/.test(walk), 'post step: whole reel shown below lg, never cut at the sides; under sm it ends above the Stripe window and has no caption');

ok(/<div className="w-fit max-w-full">\s*<h1 /.test(landing) && /<p className="mt-6 w-0 min-w-full text-balance/.test(landing), 'hero: subhead exactly as wide as the headline (founder 2026-12-29)');
ok(/text-\[clamp\(24px,calc\(9vw-4px\),38px\)\]/.test(landing), 'hero: phone size follows the screen so the headline is 2 lines (founder 2026-12-29)');
{ const pair = read('src/components/hook-pair.tsx'), lib = read('src/components/library-strip.tsx'), hdr = read('src/components/header-auth.tsx'), chrome = read('src/components/marketing-chrome.tsx'), css = read('src/app/globals.css');
// Founder 2026-12-29 "brutally check every layout": one CTA style everywhere, tap areas, rhythm, contrast
ok((compare.match(/btn-primary mt-6 h-\[52px\] w-full text-\[16px\]">Make my viral reel<ArrowRight/g) || []).length === 2 && (compare.match(/\$0 today\. 7 days free\. Cancel anytime\./g) || []).length === 2, 'compare: both CTAs 52px with the arrow and the trial note, like every other CTA');
ok(/btn-primary relative mt-8 h-\[52px\]/.test(landing), 'last call CTA 52px like the hero');
ok(/min-h-\[56px\] cursor-pointer list-none/.test(landing) && /<details key=\{f\.q\} className="group px-5">/.test(landing), 'FAQ: the whole row is the tap target');
ok(/sm:text-\[48px\]">Pick a hook/.test(lib) && /bg-panel py-20 sm:py-24/.test(lib) && /-my-3 inline-flex items-center gap-1\.5 py-3/.test(lib), 'library: heading size and padding like the other sections, 44px link');
ok(/max-w-\[1160px\] scroll-mt-20 px-5 py-20/.test(compare), 'compare: as wide as the other sections');
ok(/before:-inset-x-3 before:-inset-y-\[18px\]/.test(pair) && /px-2 pb-2\.5 pt-10 text-\[11px\] font-semibold text-white sm:px-3/.test(pair) && /flex gap-5" role="group"/.test(pair), 'hero dots: 44px tall tap area (8px box + 2x18px); hero captions smaller on phones so they fit');
ok(/-my-3 whitespace-nowrap py-3/.test(hdr) && (chrome.match(/-my-3 py-3 hover:text-text/g) || []).length === 3, 'Log in and footer links: 44px tap area');
ok(/--soft: #646f7e;/.test(css), 'text-soft passes 4.5:1 on the page background');
ok(walk.includes('\"grid gap-2 p-[6px] pr-0 grid-cols-3 min-[360px]:grid-cols-4 sm:grid-cols-6\"') && !walk.includes('min-[360px]:grid-cols-6'), 'walkthrough: hook tiles as big as face tiles, one shared grid (founder 2026-12-29)');
ok(/>No users\?<\/span>/.test(landing), 'hero sticker says No users? (founder 2026-12-29)');
ok(landing.includes('>Your next reel could bring your first users.</h2>') && !landing.includes('Start with a hook that already went viral'), 'last call ends on the outcome, not a repeat of the hook line (founder 2026-12-29)');
}
ok(walk.includes('<span className="truncate text-soft">Paste your website or type its name</span>') && walk.includes('whitespace-nowrap text-[15px] sm:text-[17px]') && walk.includes('w-[104px] shrink-0') && walk.includes('sm:w-[136px]') && walk.includes('caret inline-block h-[22px] shrink-0'), 'app step: placeholder stays on one line and cuts off with dots on phones, never wraps');
const EXPECTED = 51;
assert.equal(checks, EXPECTED, `landing-sections-checks: ${checks} of ${EXPECTED}`);
console.log(`landing-sections-checks: ${checks} checks pass`);
