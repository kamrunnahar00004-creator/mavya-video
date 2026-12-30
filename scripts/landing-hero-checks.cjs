// Landing hero says plainly what Mavya does (founder, 2026-11-24).
const fs = require("fs");
const assert = require("assert");
const landing = fs.readFileSync("src/components/landing.tsx", "utf8");
const page = fs.readFileSync("src/app/page.tsx", "utf8");
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
// Founder 2026-12-05: clearer headline and subhead (what it does, for whom, no filming).
// Founder 2026-12-24: the "no views" angle for everyone (marketing brain H-landing). Both lines may wrap, balanced.
ok(/<span className="mb-5 ml-\[3px\] block w-fit origin-left -rotate-2 bg-ink[^"]*font-bold[^"]*text-white[^"]*">No users\?<\/span>/.test(landing), "hero: the pain is a short reel-caption sticker above the headline: No views? (founder 2026-12-29)");
// Founder 2026-12-29 (H-hero, docs/marketing-brain/log.md): the big line says what they get again (the pre 12-24 hero: 79% of signups opened Stripe vs 44% after).
ok(/<h1 className="text-\[clamp\(24px,calc\(9vw-4px\),38px\)\] font-semibold leading-\[1\.06\] tracking-\[-0\.02em\] sm:text-\[52px\] lg:text-\[clamp\(40px,3\.9vw,46px\)\]"/.test(landing), "hero size: phones scale up to 38px so the headline is 2 lines (founder 2026-12-29), 52px tablet, 46px max desktop: 64px was too big for the longer line (founder 2026-12-29)");
ok(landing.includes('<p className="mt-6 w-0 min-w-full text-balance'), "subhead no wider than the headline, even lines (founder 2026-12-29: not in line looked weird; now exactly the headline width)");
ok(/<span className="block"><span className="whitespace-nowrap">Make your app<\/span><br \/><span className="whitespace-nowrap text-accent">go viral<\/span>/.test(landing) && /<\/svg>Instagram\.\s*<\/span>/.test(landing) && /id="ig-h1"/.test(landing), "hero: Make your app go viral on [Instagram glyph] Instagram., only go viral in blue, the glyph in its own gradient (founder 2026-12-29)");
ok(!landing.includes("Remake any <span"), "12-29 morning headline gone");
ok(!landing.includes("Start with a <span"), "12-24 headline gone");
ok(landing.includes("An AI face (or yours) copies a viral hook. Then we show you exactly what to film for your app demo.") && !landing.includes("says the viral hook"), "subhead: founder wording 2026-12-30 (copies a viral hook, then we show what to film for the demo)");
ok(!landing.includes("Ready in 2 minutes.") && !landing.includes("Mavya writes your demo"), "old subheads gone");
ok(!landing.includes("The reel that started Mavya"), "no proof line under the button: the Result card beside it shows 20.2K (founder 2026-12-24: too much text)");
ok(!landing.includes("Turn your app demo") && !landing.includes("into a viral reel"), "old headline gone");
ok(!landing.includes("AI made building easy"), "old slogan gone from hero");
ok(page.includes('const TITLE = "Mavya: your app demo gets no views";') && page.includes('title: TITLE,'), "page title matches the hero");
ok(!/[–—]/.test(landing + page), "no em/en dashes");
ok(/<h1 className="[^"]*tracking-\[-0\.02em\]/.test(landing), "hero tracking -0.02em (pre 12-24 size)");
const pair = fs.readFileSync("src/components/hook-pair.tsx", "utf8");
// Three before/after pairs: the original viral hook and the founder's posted Mavya hook with its own subtitle (2026-11-24).
const pairs = [1, 2, 3];
ok(pairs.every((n) => landing.includes(`src: "/landing/pair${n}-before.mp4"`) && landing.includes(`src: "/landing/pair${n}-after.mp4"`)), "three before/after pairs");
for (const n of pairs) for (const f of [`pair${n}-before.mp4`, `pair${n}-before.webp`, `pair${n}-after.mp4`, `pair${n}-after.webp`]) ok(fs.existsSync("public/landing/" + f), f + " exists");
ok(["5M", "1.6M", "443K"].every((v) => landing.includes(`label: "Viral hook, ${v} views"`)), "view counts on each original");
ok(!/side\.caption|caption:/.test(pair + landing), "no typed subtitle over the Mavya hook: the posted one carries its own");
ok(landing.includes('href="/landing/pair3-before.webp" fetchPriority="high"') && landing.includes('href="/landing/pair3-after.webp" fetchPriority="high"'), "preloads first pair posters");
ok(/const PAIRS = \[\s*\{ before: \{ src: "\/landing\/pair3-before\.mp4"/.test(landing), "the black hoodie girl (the Meta ad face) is the first slide (founder 2026-12-14)");
ok(!landing.includes("20.2K views") && landing.split("label: MAVYA").length === 4, "every After caption says only Made with Mavya, no view count (founder 2026-12-29)");
ok(!landing.includes("lib-DcOiTp0xxTK.webp"), "old hero preload gone");
// Sync rules: the two hooks restart together and the copy follows the original's clock.
ok(/addEventListener\("ended", onEnd\)/.test(pair) && /currentTime = 0/.test(pair), "hooks restart in lockstep");
ok(!/\bloop\b/.test(pair.replace(/\/\*[\s\S]*?\*\//g, "")), "no independent loop attribute");
ok(/vb\.currentTime = va\.currentTime/.test(pair), "copy follows the original clock");
// Codex 2026-11-24: cross-pausing on "waiting" could freeze both; scroll jitter must not rewind.
ok(!/addEventListener\("waiting"/.test(pair), "no cross-pause on waiting");
ok(/visible && !was/.test(pair), "rewind only on re-entering view");
ok(/v\.preload = "auto"/.test(pair) && /v\.load\(\)/.test(pair), "files actually load before play");
// Slideshow: square dots pick a pair; each pair plays PLAYS_PER_PAIR times then the next shows.
ok(/export const PLAYS_PER_PAIR = 2;/.test(pair) && /plays >= PLAYS_PER_PAIR\) \{ finish\(\)/.test(pair), "advances after two plays");
ok(/<HookPair key=\{index\}/.test(pair), "each pair remounts so its sync state starts fresh");
ok(/aria-current=\{i === index\}/.test(pair) && /h-3 w-3 border-2 border-ink/.test(pair) && !/rounded/.test(pair), "square dots, current one marked");
// Codex 2026-11-24: a chosen example stays put; a failed clip does not strand the slideshow.
ok(/onClick=\{\(\) => setIndex\(i\)\}/.test(pair) && /onDone=\{\(\) => setIndex\(\(i\) => \(i \+ 1\) % pairs\.length\)\}/.test(pair) && !/setAuto|if \(auto\)/.test(pair), "the slideshow never stops: a picked dot jumps there and rotation carries on (founder 2026-12-14)");
ok(/addEventListener\("error", onError\)/.test(pair) && /const onError = \(\) => \{ errored = true; \};/.test(pair), "failed clip moves on");
// Each pair's clips must be the same length (within 0.1 s) or the lockstep restart cuts one short.
const dur = (f) => { const b = fs.readFileSync("public/landing/" + f); const i = b.indexOf("mvhd"); const v = b[i + 4]; const scale = v === 1 ? b.readUInt32BE(i + 24) : b.readUInt32BE(i + 16); const len = v === 1 ? Number(b.readBigUInt64BE(i + 28)) : b.readUInt32BE(i + 20); return len / scale; };
// Founder 2026-11-24: the posted pair 1 hook starts 2.13 s into the Kling clip, so the original is cut from there too.
ok(/1: Dd--YQOqo16 \(@creativeinezz\) from 2\.13 s/.test(landing), "pair 1 original offset matches the posted cut");
// Founder 2026-11-24: pair 2's Mavya side is the "Insta + App" reel (Olivia), not the POV reel that looks like the original.
ok(/2: DaFCnEnNxTM .* IG 17895093048620048/.test(landing) && Math.abs(dur("pair2-after.mp4") - 2.6) < 0.1, "pair 2 uses the Insta + App reel");
for (const n of pairs) ok(Math.abs(dur(`pair${n}-before.mp4`) - dur(`pair${n}-after.mp4`)) < 0.1, `pair ${n} clips equal length`);
// Square like the rest of the landing: ink border, hard offset shadow, no rounded corners (founder, 2026-11-24).
ok(/data-hook-pair className="[^"]*border-2 border-ink[^"]*shadow-\[6px_6px_0_var\(--ink\)\]/.test(pair) && !/keep-round|rounded-/.test(pair), "hook card is square");
// How it works, "Film your demo" step copy (founder, 2026-11-24).
ok(fs.readFileSync("src/components/how-it-works.tsx", "utf8").includes('body: "Get a viral script for your app, shot by shot. Film it on your phone in a minute."'), "film your demo copy");
ok(fs.readFileSync("src/components/how-it-works.tsx", "utf8").includes('body: "Hooks with millions of views. Pick your favorite."'), "find your hook copy");
const hiw = fs.readFileSync("src/components/how-it-works.tsx", "utf8");
ok(/window\.matchMedia\("\(min-width: 1024px\)"\)/.test(hiw) && /\{!wide \? \(\s*<ol className="mt-12 flex flex-col gap-16">\s*\{STEPS\.map\(\(s, i\) => <PhoneStep key=\{s\.key\} step=\{s\} n=\{i \+ 1\} \/>\)\}/.test(hiw), "How it works on phones: the standard stack, each step with its own screen under it (founder 2026-12-14)");
ok(/const running = wide && auto && !hovering && live;/.test(hiw), "phones never auto-rotate steps (no content jumping while reading)");
ok(/<Lock className="h-3 w-3 shrink-0 text-soft" \/><span className="min-w-0 truncate">\{url\}<\/span>/.test(hiw) && /min-w-0 flex-1 items-center/.test(hiw) && !/justify-center gap-1\.5 truncate/.test(hiw), "app window address bar: long URLs end in an ellipsis and keep the lock on phones (founder 2026-12-14: looked broken)");
ok(/function LibraryPanel\(\) \{\n  const live = useContext\(Live\);\n  const \[sel, pick\] = useState\(0\);/.test(hiw), "library step: main hook stays selected, no auto swapping (founder 2026-12-14)");
{ const css = fs.readFileSync("src/app/globals.css", "utf8"); ok(!/text-wrap:\s*(balance|pretty)/.test(css) && /text-wrap-style: pretty;/.test(css), "global p/h rules use the text-wrap-style longhand, so Tailwind truncate (nowrap) still works (2026-12-14)"); }
ok(/function CharacterPanel\(\) \{\n  const \[sel, pick\] = useState\(0\);/.test(hiw) && !/Performs the hook in place|Describe one/.test(hiw), "character step: just the face, Use / Your photo and the cast grid; no extra sentences, no swapping (founder 2026-12-14)");
ok(!/On screen: |<Facts |Viral script<\/p>|"Exposure"/.test(hiw) && /function SoundPanel\(\) \{\n  const \[sel, pick\] = useCycle\(SOUNDS\.length, 3200\);/.test(hiw), "step 3 has no script or adjust panel; only the sound step still rotates (founder 2026-12-14)");
ok(/LIBRARY\.slice\(0, 15\)/.test(hiw) && /\[mask-image:linear-gradient\(to_bottom,#000_45%,transparent\)\]/.test(hiw) && !/grid-cols-\[1fr_64px_56px\]/.test(hiw), "find your hook: a full library of cards fading out, not 5 (founder 2026-12-14)");
ok(/CAST_MORE\.slice\(0, 40\)\.map/.test(hiw) && /characters\/mini\/\$\{c\}\.webp/.test(hiw) && !/characters\/thumbs/.test(hiw) && fs.readdirSync("public/characters/mini").length >= 40, "character grid is full and fades out, from small stills (fewer bytes than before)");
ok(/>Edit video<\/h3>/.test(hiw) && /<Scissors className="h-3\.5 w-3\.5" \/>Cut/.test(hiw) && /bg-texttrack-tint/.test(hiw) && /the clips as film strips; the gaps are the cuts/.test(hiw) && [0,1,2,3,4,5].every((i) => fs.existsSync(`public/landing/demo-shot-${i}.webp`)), "step 3 looks like the real editor: clips, the whole video, timeline with text, cuts and sound (founder 2026-12-14)");
ok(hiw.includes('{ key: "demo", title: "Viral script + easy editor",'), "step 3 is named Viral script + easy editor (founder 2026-12-14)");
ok(/<span ref=\{head\} className="pointer-events-none absolute/.test(hiw) && /setSec\(Math\.floor\(v\.currentTime\)\)/.test(hiw) && !/setT\(v\.currentTime\)/.test(hiw), "editor playhead moves by ref; React redraws about once a second, not every frame (Codex 2026-12-14)");
ok(/aria-label="Video time" className="peer sr-only"/.test(hiw) && /aria-label=\{playing \? "Pause" : "Play"\}/.test(hiw) && /src=\{armed \? (DEMO|reel)\.src : undefined\}/.test(hiw) && /if \(!live \|\| paused\) v\.pause\(\);/.test(hiw) && /peer-focus-visible:outline-accent/.test(hiw), "editor works by keyboard: a real play button and a time slider (Codex 2026-12-14)");
ok(/text-left sm:h-\[640px\]">/.test(hiw) && /min-h-\[560px\] sm:h-\[640px\]/.test(hiw), "tablet: stacked screens have a fixed height, so nothing grows or shifts when they load (Codex 2026-12-14)");
ok(/LIBRARY\.slice\(0, 15\)/.test(hiw) && /CAST_MORE\.slice\(0, 40\)/.test(hiw) && (hiw.match(/aria-pressed=\{i === sel\}/g) ?? []).length >= 2, "only the thumbnails that show under the fade load; picked tiles say so to screen readers");
ok(/<span className="flex min-w-0 flex-1 items-center justify-between">\s*\{WAVE\.map/.test(hiw), "editor sound track runs to the end of the video (founder 2026-12-14)");
ok(/The sound's cover, empty like before/.test(hiw) && /className=\{`\$\{MEDIA\} flex flex-col items-center justify-center gap-4 ring-0/.test(hiw) && /<span className="btn-primary mt-4 h-9 w-fit px-4 text-\[13px\]">Use this sound<\/span>/.test(hiw) && !/Plays under the whole video/.test(hiw), "sound step: the empty cover in a proper frame, the button on its own row (founder 2026-12-14)");
ok(/rootMargin: "800px 0px"/.test(hiw) && /\{near \? \(/.test(hiw) && /loading="lazy"/.test(hiw), "phone screens are drawn only when scrolled near (step 2 is about 390 KB of cast pictures)");
ok(/const finish = \(\) => \{ if \(finished\) return; finished = true; done\.current\(\); \};/.test(pair) && /if \(plays >= PLAYS_PER_PAIR\) \{ finish\(\); return; \}/.test(pair) && !/setTimeout\(\(\) => done\.current\(\)/.test(pair), "one finish per pair: ended and the watchdog can never both advance (Codex 2026-12-14)");
ok(/if \(!live\(\) \|\| leaving\.current\) \{ stuck = 0; return; \}/.test(pair) && /if \(stuck >= \(errored \? 4 : loaded \? 8 : 30\)\) finish\(\);/.test(pair) && /clearInterval\(watchdog\)/.test(pair), "never stuck on a still: a failed, refused or hung clip moves on; offscreen or hidden time never counts (founder 2026-12-14)");
// Founder 2026-12-30: a tap on "Make my viral reel" must always feel answered: the top bar shows at once, even if /start is slow.
for (const f of ["src/components/landing.tsx", "src/components/script-section.tsx", "src/components/compare-section.tsx"]) {
  const src = fs.readFileSync(f, "utf8");
  ok(/Make my viral reel/.test(src) && /^import Link from "@\/components\/pending-link";/m.test(src) && !/from "next\/link"/.test(src), `${f}: Make my viral reel uses the link that starts the top bar on tap`);
}
console.log(`landing-hero-checks: ${n} passed`);
