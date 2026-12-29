// Landing hero (founder 2026-11-26, before paid ads): the subtitle carries the selling point (a viral script rewritten
// for your app); the script card and avatars were removed (founder: cluttered, the video on the right shows it).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const s = fs.readFileSync('src/components/landing.tsx', 'utf8');

ok(/An AI face \(or yours\) says the viral hook\. Mavya rewrites the script and shows you what to film\./.test(s), 'subtitle: AI face says the hook, Mavya rewrites the script and shows what to film (founder 2026-12-29)');
ok(!/For your app<\/span>/.test(s) && !/My sister is actually nuts/.test(s), 'no script card: the video on the right explains it');
ok((s.match(/>\s*Make my viral reel\s*</g) || []).length === 2 && !/>\s*Make my hook\s*</.test(s) && !/>\s*Start free trial\s*</.test(s) && !/>\s*Sign up\s*</.test(s), 'hero and last call say Make my viral reel: the outcome, not the step (founder 2026-12-29, was Make my hook)');
ok((s.match(/free hooks/g) || []).length === 1 && /fake accounts for free hooks/.test(s), 'free hooks only in the card answer, about people abusing the trial; never offered (founder 2026-12-29)');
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
ok(/q: "Where do the hooks come from\?", a: "Reels that already went viral, with 155M\+ views between them\. Pick one, and Mavya makes it about your app\." \}/.test(s) && !/words are yours/.test(s) && !/358/.test(s), 'FAQ: Mavya makes the hook about your app; no small reel count (founder 2026-12-29)');
ok(/a: "Yes\. The viral sound comes with your hook as a 30 second preview/.test(s) && /Cancel during your 3 free days and you pay \$0\./.test(s) && /a: "No\. Pick an AI face, and every hook uses that same face/.test(s) && /a: "You do, 100%\. Post them on Instagram, TikTok and YouTube, or run them as ads\."/.test(s) && !/70 AI/.test(s), 'FAQ answers open on a yes or no, the trial cancel says $0, no face count (founder 2026-12-29)');
{ const qs = [...s.matchAll(/q: "([^"]+)"/g)].map((m) => m[1]);
  ok(JSON.stringify(qs.slice(0, 6)) === JSON.stringify(["Will people see it's AI?", "Do I have to show my face?", "Why do you need my card if it's free?", "I'm not a marketer. Will I know what to film?", "Will this work for my app?", "How much does one video cost?"]) && qs.length === 10, 'FAQ: the fears first (AI look, face, card, filming, fit, cost), 10 questions (founder 2026-12-29)'); }
ok(/one of the most realistic face swaps out there/.test(s) && /Every hook costs us real money to make, so the card stops people from making fake accounts for free hooks\./.test(s) && /less than \$0\.63\. A UGC creator charges about \$200\./.test(s), 'FAQ: founder wording for the AI look, the card and the cost (2026-12-29)');
ok(/<div className="mx-auto w-\[250px\] max-w-full">/.test(x) && /grid grid-cols-\[minmax\(0,1fr\)\] items-center/.test(x), "explainer phone shrinks to fit, so it stays centered on 320 px phones (founder 2026-12-14)");
{ const h = fs.readFileSync("src/components/header-auth.tsx", "utf8"); ok(/whitespace-nowrap py-3 text-\[14px\][^"]*">\s*Log in/.test(h) && /btn-primary whitespace-nowrap[^"]*">\s*Sign up/.test(h), "Log in and Sign up never wrap to two lines on small phones"); }
const EXPECTED = 22;
assert.equal(checks, EXPECTED, `landing-cta-checks: ${checks} of ${EXPECTED}`);
console.log(`landing-cta-checks: ${checks} checks pass`);
