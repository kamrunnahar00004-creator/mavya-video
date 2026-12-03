// Landing hero tabs (founder 2026-12-02): Hook | App demo | Result over one card the size of the Hook pair.
const assert = require('node:assert/strict');
const fs = require('node:fs');
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const ht = fs.readFileSync('src/components/hero-tabs.tsx', 'utf8');
const landing = fs.readFileSync('src/components/landing.tsx', 'utf8');
const pair = fs.readFileSync('src/components/hook-pair.tsx', 'utf8');

ok(/<HeroTabs pairs=\{PAIRS\} \/>/.test(landing) && !/<HookSlides/.test(landing), 'the landing hero shows the three tabs');
ok(/\{ id: "hook", label: "Hook" \},\s*\{ id: "demo", label: "App demo", hidden: true \},\s*\{ id: "result", label: "Result" \}/.test(ht) && /useState<Tab>\("hook"\)/.test(ht), 'Hook, App demo, Result; Hook open by default (nothing changes for people who do not tap)');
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
ok(/const left = Math\.min\(Math\.max\(x, 58\), Math\.max\(58, w - 58\)\);/.test(ht), 'tooltips stay inside the card (Codex)');
ok(/tabIndex=\{0\}/.test(ht) && /e\.key !== "ArrowLeft" && e\.key !== "ArrowRight"/.test(ht) && /onBlur=\{\(\) => setTip\(null\)\}/.test(ht) && /Math\.max\(12, \(v \/ max\) \* 100\)/.test(ht), 'keyboard: arrows through the visitors chart; bars clear on blur and are big enough to tap (Codex)');
ok(/aria-expanded=\{on\}/.test(ht) && /setOpen\(i === open \? -1 : i\)/.test(ht), 'tapping a shot opens it (again closes it)');
ok(/\{film\.map\(\(\[b, rest\]\) => \(/.test(ht) && !/steps: \[[^\]]*", "[^\]]*", "[^\]]*"\]/.test(ht) && /title="Do this"/.test(ht) && /title="How to film"/.test(ht) && /title="Text on screen"/.test(ht) && /Upload clip/.test(ht) && /Film on phone/.test(ht), 'each shot: Do this, How to film, Text on screen, Upload clip and Film on phone');
ok(/overflow-y-scroll/.test(ht), 'the shot list scrolls inside the card (the header stays)');
ok(/From a \{LIKE\.views\}-view reel/.test(ht) && />Film like this</.test(ht), '"Film like this", copied from a viral reel');
ok(!/grid-cols-\[1fr_78px\]/.test(ht) && !/usePhoneWidth/.test(ht) && /relative aspect-square w-full overflow-hidden bg-black sm:aspect-\[4\/3\]/.test(ht) && /object-contain/.test(ht) && !/object-\[center_45%\]/.test(ht) && /label=\{s\.title\} className="absolute inset-0" \/>/.test(ht) && /focus-visible:outline-offset-\[-3px\]/.test(ht) && /\[contain:inline-size\]/.test(ht), 'one layout on phones and computers: the whole clip uncropped on black on top of the open shot; nothing widens the card past the screen');
ok(!/One click\.\.\./.test(ht) && /One click and it made the hook for my app/.test(ht), 'text on screen in full sentences');
// Result
ok(/src="\/landing\/result-reel\.mp4"/.test(ht) && fs.existsSync('public/landing/result-reel.mp4') && fs.statSync('public/landing/result-reel.mp4').size < 2_000_000, 'the founder\'s reel, made light for the web');
ok(/aria-label="Instagram"/.test(ht) && /aria-label="Vercel"/.test(ht), 'Instagram and Vercel marks on the two cards');
ok(/aria-label=\{`\$\{d\}: \$\{v\.toLocaleString\(\)\} views`\}/.test(ht) && /onMouseEnter=\{\(e\) => show\(i, e\.currentTarget\)\}/.test(ht) && /onFocus=/.test(ht), 'hover, tap or focus a bar for its day\'s views');
ok(/setAt\(\{ i, px:/.test(ht) && /onTouchStart=/.test(ht), 'hover or touch the line for that day\'s visitors (measured on pick, never in render)');
ok(/prefers-reduced-motion: reduce/.test(ht), 'no autoplay for people who prefer reduced motion');
ok(!/[—–]/.test(ht), 'no em or en dashes');
ok(/items-start gap-12/.test(landing) && /lg:pt-\[96px\]/.test(landing), 'the headline stays put when a tab changes the right side\'s height');
ok(/click \*New video\*/.test(ht) && /\{bold\(st\)\}/.test(ht) && /text\.split\(\/\\\*\(\[\^\*\]\+\)\\\*\/g\)/.test(ht), 'Do this: the button names and key words are bold');
ok(/<FoldRow icon=\{<Smartphone \/>\} title="Do this"/.test(ht) && /<FoldRow icon=\{<Camera \/>\} title="How to film"/.test(ht) && /<FoldRow icon=\{<Type \/>\} title="Text on screen"/.test(ht) && /useState<Fold \| null>\(null\)/.test(ht) && /setFold\(null\); \}/.test(ht) && /aria-expanded=\{open\}/.test(ht), 'Do this, How to film, Text on screen open on tap with a preview when closed; all start closed, also on a new shot');
assert.equal(checks, 31);
console.log(`hero-tabs-checks: ${checks} checks pass`);
