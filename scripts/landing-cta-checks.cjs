// Landing hero (founder 2026-11-26, before paid ads): the subtitle carries the selling point (a viral script rewritten
// for your app); the script card and avatars were removed (founder: cluttered, the video on the right shows it).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const s = fs.readFileSync('src/components/landing.tsx', 'utf8');

ok(/An AI face \(or yours\) says a viral hook\. Mavya writes your demo and shows you how to film it\. You never go on camera\./.test(s), 'subtitle: AI face says the hook, Mavya writes the demo, never on camera (founder 2026-12-29, option B)');
ok(!/For your app<\/span>/.test(s) && !/My sister is actually nuts/.test(s), 'no script card: the video on the right explains it');
ok((s.match(/>\s*Make my hook\s*</g) || []).length === 2 && !/>\s*Start free trial\s*</.test(s) && !/free hooks/.test(s) && !/>\s*Sign up\s*</.test(s), 'hero and last call say Make my hook: the next page picks a hook (founder 2026-12-16, was Start free trial since 12-12); never "free hooks"');
ok(!/See pricing/.test(s) && !/href="\/pricing"/.test(s) && !/>\s*Billing\s*</.test(s), 'one button in the hero: no See pricing (founder 2026-12-14: 9 of 10 Meta visitors who tapped it left)');
ok((s.match(/>\$0 today\. 3 days free\. Cancel anytime\.</g) || []).length === 2 && !/3-day free trial\./.test(s) && !/AI faces/.test(s), 'under both buttons: $0 today. 3 days free. Cancel anytime. (founder 2026-12-16) No AI-face count');
ok(!/FACES|landing\/faces/.test(s), 'no avatar row');
ok(!/[–—]/.test(s), 'no em or en dashes');

const x = fs.readFileSync('src/components/hook-demo-explainer.tsx', 'utf8');
ok(/const WHY = \["fastest", "cheapest", "easiest"\]/.test(x) && /<RotatingWord words=\{WHY\} \/>/.test(x) && !/What’s a/.test(x), 'explainer heading: the fastest / cheapest / easiest way to go viral (founder 2026-11-26)');
ok(/<span className="sr-only">The fastest way to go viral<\/span>/.test(x) && /<span aria-hidden className="block sm:whitespace-nowrap">\s*The <RotatingWord/.test(x), 'one line from sm up; screen readers read one sentence, not the rotating words');
ok(/mq\.addEventListener\("change", follow\)/.test(x) && /if \(still\) return;\s*const id = setInterval\(\(\) => setI\(\(n\) => \(n \+ 1\) % words\.length\), 2500\)/.test(x) && /const shown = still \? 0 : i;/.test(x), 'changes every 2.5 s; still under reduced motion, followed live');
ok(/style=\{\{ width: widths\[shown\] \|\| undefined \}\}/.test(x) && /inline-grid overflow-hidden/.test(x) && !/delay-/.test(x.slice(x.indexOf('function RotatingWord'), x.indexOf('const MX_HOOKS'))), 'one move: words and width on the same curve, no staged delays; the slot clips, so no overlap');
ok(/>Hook \+ demo videos:<\/span> a scroll-stopping face/.test(x) && !/videos are the/.test(x), 'the line under the heading names the format');
ok(/<span className="flex items-center gap-x-4 max-sm:flex-col max-sm:gap-y-3 sm:gap-x-8">\s*<span className=\{op\}>=<\/span>/.test(x), '"= 100" wraps as one piece on a phone');
ok(/<div className="max-w-\[600px\] max-lg:mx-auto max-lg:text-center">/.test(x) && /max-sm:flex-col max-sm:gap-y-3 sm:gap-x-8 max-lg:justify-center/.test(x), "fastest way to go viral: centered and lined up on phones (founder 2026-12-14)");
ok(/<span className=\{op\}>×<\/span>\s*<Hand cards=\{MX_DEMOS\}/.test(x), '× travels with the demos');
ok(/q: "Where do the hooks come from\?", a: "Reels that already went viral\. Pick one, and Mavya makes it about your app\." \}/.test(s) && !/words are yours/.test(s), 'FAQ: Mavya makes the hook about your app; never "the words are yours" (sounds like work, founder 2026-12-14)');
ok(/a: "Yes\. You get a 30 second preview of the song/.test(s) && /Cancel during your 3 free days and you pay \$0\./.test(s) && /a: "Never\. Pick from 70 AI characters/.test(s) && /a: "You do, 100%\./.test(s), 'FAQ answers open on a yes, the trial cancel says $0 (founder 2026-12-14)');
ok(/<div className="mx-auto w-\[250px\] max-w-full">/.test(x) && /grid grid-cols-\[minmax\(0,1fr\)\] items-center/.test(x), "explainer phone shrinks to fit, so it stays centered on 320 px phones (founder 2026-12-14)");
{ const h = fs.readFileSync("src/components/header-auth.tsx", "utf8"); ok(/whitespace-nowrap text-\[14px\][^"]*">\s*Log in/.test(h) && /btn-primary whitespace-nowrap[^"]*">\s*Sign up/.test(h), "Log in and Sign up never wrap to two lines on small phones"); }
const EXPECTED = 19;
assert.equal(checks, EXPECTED, `landing-cta-checks: ${checks} of ${EXPECTED}`);
console.log(`landing-cta-checks: ${checks} checks pass`);
