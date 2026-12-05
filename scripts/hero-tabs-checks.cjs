// Landing hero tabs (founder 2026-12-02): Hook | App demo | Result over one card the size of the Hook pair.
const assert = require('node:assert/strict');
const fs = require('node:fs');
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const ht = fs.readFileSync('src/components/hero-tabs.tsx', 'utf8');
const landing = fs.readFileSync('src/components/landing.tsx', 'utf8');
const pair = fs.readFileSync('src/components/hook-pair.tsx', 'utf8');

ok(/<HeroTabs pairs=\{PAIRS\} \/>/.test(landing) && !/<HookSlides/.test(landing), 'the landing hero shows the three tabs');
ok(/\{ id: "hook", label: "Hook" \},\s*\{ id: "demo", label: "App demo", hidden: true \},\s*\{ id: "result", label: "Result" \}/.test(ht) && /useState<Tab>\("result"\)/.test(ht), 'Hook, App demo, Result in that order; Result open by default (founder 2026-12-05)');
ok(/const SHOWN = TABS\.filter\(\(t\) => !t\.hidden\)/.test(ht) && /\{SHOWN\.map\(/.test(ht) && !/\{TABS\.map\(/.test(ht) && /SHOWN\.length === 3 \? "grid-cols-3" : "grid-cols-2"/.test(ht) && /function ScriptDemo\(/.test(ht), 'App demo hidden, not deleted: only Hook and Result show, two columns (founder 2026-12-03)');
ok(/aria-pressed=\{tab === t\.id\}/.test(ht) && /bg-accent text-white/.test(ht), 'the open tab is Mavya blue, the others white');
ok(/\{tab === "demo" && <ScriptDemo \/>\}/.test(ht) && /\{tab === "result" && <Result \/>\}/.test(ht), 'App demo and Result mount only when open, so only their videos load');
ok(/<div className=\{tab === "hook" \? "contents" : "hidden"\}><HookSlides pairs=\{pairs\} \/><\/div>/.test(ht), 'Hook stays mounted while hidden: a picked example survives the other tabs (Codex)');
ok(/max-w-\[560px\]/.test(ht) && /className="flex w-full flex-col items-center gap-5"/.test(pair), 'bigger: up to 560 px, the Hook pair fills it');
ok(/const FRAME = "w-full aspect-\[9\/8\]/.test(ht) && /FRAME\.replace\("aspect-\[9\/8\]", "aspect-\[3\/5\] sm:aspect-\[3\/4\]"\)/.test(ht), 'App demo and Result are the Hook pair\'s size (two 9:16 halves)');
// App demo
ok(/Viral scripts, remade for your app\. Shot by shot\./.test(ht) && /My app: <b className="text-text">mavya\.app<\/b>/.test(ht) && /href="https:\/\/mavya\.app"/.test(ht), 'headline, then My app: mavya.app with a link');
ok((ht.match(/title: "/g) ?? []).length === 4 && /at: \[0\.1, 3\.27\]/.test(ht) && /at: \[15\.27, 16\.75\]/.test(ht), 'four shots, each with its labelled moment of the library reel');
ok(/const LIKE = \{ src: "\/landing\/film-like-this\.mp4"/.test(ht) && fs.existsSync('public/landing/film-like-this.mp4') && fs.statSync('public/landing/film-like-this.mp4').size < 2_500_000, '"Film like this" plays a real library reel filmed on a laptop, at 720 x 1280 and light enough for the web');
ok(/const end = Math\.min\(at\[1\] - 0\.05, \(el\.duration \|\| at\[1\] \+ 1\) - 0\.08\);/.test(ht) && /raf = requestAnimationFrame\(tick\)/.test(ht) && /el\.addEventListener\("ended", onEnd\)/.test(ht) && /el\.addEventListener\("play", onPlay\)/.test(ht) && /el\.addEventListener\("pause", onPause\)/.test(ht) && /const onEnd = \(\) => \{ el\.currentTime = at\[0\]; if \(seen\) void el\.play\(\)/.test(ht), 'only that shot\'s moment loops, checked every frame; the last shot restarts at the end of the file, also with reduced motion; the frame check runs only while playing (Codex)');
ok((ht.match(/new IntersectionObserver/g) ?? []).length === 2, 'both videos pause off screen (Codex)');
ok(/<LikeThis at=\{s\.at\} label=\{s\.title\}/.test(ht) && /e\.intersectionRatio >= 0\.25/.test(ht) && /Example of how to film/.test(ht), 'each open shot plays its own moment; click to play or pause; named for screen readers (Codex)');
ok(/aria-expanded=\{on\}/.test(ht) && /setOpen\(i === open \? -1 : i\)/.test(ht), 'tapping a shot opens it (again closes it)');
ok(/\{film\.map\(\(\[b, rest\]\) => \(/.test(ht) && !/steps: \[[^\]]*", "[^\]]*", "[^\]]*"\]/.test(ht) && /title="Do this"/.test(ht) && /title="How to film"/.test(ht) && /title="Text on screen"/.test(ht) && /Upload clip/.test(ht) && /Film on phone/.test(ht), 'each shot: Do this, How to film, Text on screen, Upload clip and Film on phone');
ok(/overflow-y-scroll/.test(ht), 'the shot list scrolls inside the card (the header stays)');
ok(/From a \{LIKE\.views\}-view reel/.test(ht) && />Film like this</.test(ht), '"Film like this", copied from a viral reel');
ok(!/grid-cols-\[1fr_78px\]/.test(ht) && !/usePhoneWidth/.test(ht) && /relative aspect-square w-full overflow-hidden bg-black sm:aspect-\[4\/3\]/.test(ht) && /object-contain/.test(ht) && !/object-\[center_45%\]/.test(ht) && /label=\{s\.title\} className="absolute inset-0" \/>/.test(ht) && /focus-visible:outline-offset-\[-3px\]/.test(ht) && /\[contain:inline-size\]/.test(ht), 'one layout on phones and computers: the whole clip uncropped on black on top of the open shot; nothing widens the card past the screen');
ok(!/One click\.\.\./.test(ht) && /One click and it made the hook for my app/.test(ht), 'text on screen in full sentences');
// Result
ok(/src: "\/landing\/result-reel\.mp4"/.test(ht) && /src={REEL\.src}/.test(ht) && fs.existsSync('public/landing/result-reel.mp4') && fs.statSync('public/landing/result-reel.mp4').size < 2_000_000, 'the founder\'s reel, made light for the web');
ok(/<Seg label="Hook"/.test(ht) && /<Seg label="Your app demo"/.test(ht) && /hookEnd: 2/.test(ht), 'the reel shows its two parts as it plays: Hook, then Your app demo');
ok(/>Reel insights</.test(ht) && /id="ig-g"/.test(ht) && /src="\/landing\/result-reel\.webp"/.test(ht) && /500 users from 1 reel\?\?<br \/>Nov 26/.test(ht), 'Instagram card: logo, "Reel insights", the reel\'s own cover and caption');
ok(/>20\.2K</.test(ht) && /<Ring nonFollowers=\{0\.99\} \/>/.test(ht) && /Followers<\/span><b className="ml-auto font-semibold">1%/.test(ht) && /Non-followers<\/span><b className="ml-auto font-semibold">99%/.test(ht), '20.2K views in the ring; followers 1%, non-followers 99% (founder 2026-12-05)');
ok(/Math\.max\(0\.01, c \* \(1 - nonFollowers\) - gap\)/.test(ht), 'a tiny ring slice never goes negative (a negative dash drew the whole ring purple)');
ok(/Active subscribers/.test(ht) && /const SUBS = \[[^\]]*, 58\];/.test(ht) && /\[60, 45, 30, 15, 0\]/.test(ht), 'Stripe-style card: active subscribers line rising to 58, 5 grid lines');
ok(/min-h-\[60px\] flex-1/.test(ht) && /onMouseMove=\{\(e\) => pick\(e\.clientX\)\}/.test(ht) && /\{subDay\(at\)\}/.test(ht) && /\{SUBS\[at\]\}/.test(ht) && /setAt\(Math\.min\(last, Math\.max\(0,/.test(ht), 'subscribers chart fills the card (no empty gap); hover, tap or arrows show the date and count');
ok(/grid grid-rows-\[auto_1fr\]/.test(ht), 'the Instagram card takes its own height so the ring is never cut off');
ok(/FRAME\.replace\("aspect-\[9\/8\]", "aspect-\[3\/4\] sm:aspect-\[9\/8\]"\)\} grid grid-cols-2/.test(ht) && /flex flex-col items-start gap-2 sm:flex-row/.test(ht), 'phones: the Result card is taller so the subscribers chart fits, and the ring legend sits under the ring (99% was clipped at 360 px)');
ok(!/EXAMPLE/.test(ht) && !/48,231|3,142/.test(ht), 'no EXAMPLE tags and none of the old made-up stats');
ok(/prefers-reduced-motion: reduce/.test(ht), 'no autoplay for people who prefer reduced motion');
ok(!/[—–]/.test(ht), 'no em or en dashes');
ok(/items-start gap-12/.test(landing) && /lg:pt-\[96px\]/.test(landing), 'the headline stays put when a tab changes the right side\'s height');
ok(/click \*New video\*/.test(ht) && /\{bold\(st\)\}/.test(ht) && /text\.split\(\/\\\*\(\[\^\*\]\+\)\\\*\/g\)/.test(ht), 'Do this: the button names and key words are bold');
ok(/<FoldRow icon=\{<Smartphone \/>\} title="Do this"/.test(ht) && /<FoldRow icon=\{<Camera \/>\} title="How to film"/.test(ht) && /<FoldRow icon=\{<Type \/>\} title="Text on screen"/.test(ht) && /useState<Fold \| null>\(null\)/.test(ht) && /setFold\(null\); \}/.test(ht) && /aria-expanded=\{open\}/.test(ht), 'Do this, How to film, Text on screen open on tap with a preview when closed; all start closed, also on a new shot');
ok(/bottom-0 h-\[72px\] bg-gradient-to-t from-black\/85/.test(ht), 'a dark fade sits behind the Hook / Your app demo bars so the video under them never looks like a broken line');
assert.equal(checks, 36);
console.log(`hero-tabs-checks: ${checks} checks pass`);
