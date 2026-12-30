// Page speed (founder 2026-11-26, before paid ads): Lighthouse showed Meta's script and Clarity as the largest blocks
// on a phone, the first row of videos loading lazily, and landing files re-downloaded each visit. Source checks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const read = (f) => fs.readFileSync(f, 'utf8');

const px = read('src/components/meta-pixel.tsx');
ok(/else later\(addScript, /.test(px) && /FIRST_TOUCH = \["scroll", "wheel", "touchmove"\] as const/.test(px) && !/FIRST_TOUCH = \[[^\]]*(pointerdown|touchstart|keydown)/.test(px) && /window\.setTimeout\(go, waitMs\)/.test(px) && /later\(addScript, fromAd\(\) \? 1000 : 5000\)/.test(px) && /document\.readyState === "complete"/.test(px) && /if \(done\) return;/.test(px), 'Meta script loads on the first scroll, tap or key press, or 5 s after the page loads (1 s for ad visitors), once (founder 2026-12-05: it froze phones about 0.9 s)');
ok(/has\("fbclid"\)/.test(px) && /try \{ sessionStorage\.setItem\(AD_KEY, "1"\); \} catch/.test(px) && /\n      return true;\n    \}/.test(px) && /sessionStorage\.getItem\(AD_KEY\) === "1"/.test(px), 'Ad visitors (fbclid, remembered for the tab) get the Meta script after 1 s so quick bounces still count as landing page views (founder 2026-12-05)');
ok(px.indexOf('fbq("init", id)') < px.indexOf('if (now) addScript') && /if \(added\) return;/.test(px), 'fbq is set up first, so events queue; the script is added once');
ok(/load\(id, Boolean\(signup \|\| conversion\)\)/.test(px) && /if \(!window\.fbq\) \{[\s\S]*?\}\n  if \(now\) addScript\(\);/.test(px), 'a signup or purchase loads it at once, even with an idle load pending (Codex)');
ok(/<Script id="clarity-init" strategy="lazyOnload">/.test(read('src/app/layout.tsx')), 'Clarity loads after the page');
{ // Clarity only on the live site: localhost tests filled it with ~31 fake "Direct" visits (founder 2026-12-21).
  const m = read('src/app/layout.tsx').match(/if\(\/(.+?)\/\.test\(location\.hostname\)\)\(function\(c,l,a,r,i,t,y\)/);
  const re = m && new RegExp(m[1].replace(/\\\\/g, '\\'));
  ok(re && re.test('mavya.app') && re.test('www.mavya.app'), 'Clarity runs on mavya.app and www.mavya.app');
  ok(re && !re.test('localhost') && !re.test('127.0.0.1') && !re.test('mavya-video-git-x.vercel.app') && !re.test('mavya.app.evil.com'), 'Clarity skips localhost, preview links and look-alike hosts');
}

const list = read('src/components/runs-list.tsx');
ok((list.match(/<Cover run=\{r\} first=\{i < 6\} \/>/g) || []).length === 2, 'grid and list: first 6 pictures load right away');
ok(/loading=\{first \? "eager" : "lazy"\}/.test(list) && /eager=\{first\}/.test(list), 'cover image and hook still follow it');
ok(/loading=\{eager \? "eager" : "lazy"\} fetchPriority=\{eager \? "high" : undefined\}/.test(read('src/components/thumb-img.tsx')), 'ThumbImg: eager, high priority only when asked');

const cfg = read('next.config.ts');
ok(/"\/landing\/:path\*", "\/characters\/:path\*"/.test(cfg) && /public, max-age=86400, stale-while-revalidate=3600/.test(cfg), 'landing and character files cached a day');

// Fonts (2026-12-22): home downloaded 355 KB of fonts, the app's Satoshi on pages that never use it and the hand font
// twice (two Caveat calls made two files). Satoshi is not preloaded; one shared hand font, never preloaded.
{
  const layout = read('src/app/layout.tsx');
  const sat = layout.slice(layout.indexOf('const satoshi = localFont('), layout.indexOf('});', layout.indexOf('const satoshi = localFont(')));
  ok(/preload: false/.test(sat) && [400, 500, 700, 900].every((w) => sat.includes(`{ path: "../fonts/Satoshi-${w}.woff2", weight: "${w}" }`)), 'Satoshi: all 4 weights kept, not preloaded');
  // The trial card fetches them in the background, so the app never opens in the fallback font (Codex 2026-12-22).
  const { warmAppFont } = require('./check-module.cjs').load('src/lib/warm-app-font.ts');
  const asked = [];
  const doc = { documentElement: {}, fonts: { load: (f) => { asked.push(f); return Promise.resolve([]); } } };
  ok(warmAppFont(doc, () => ({ getPropertyValue: () => " 'satoshi', 'satoshi Fallback'" })) === 4 && asked.join('|') === ["400", "500", "700", "900"].map((w) => `${w} 1em 'satoshi', 'satoshi Fallback'`).join('|'), 'warmAppFont asks for all 4 Satoshi weights by its CSS variable');
  ok(warmAppFont(doc, () => ({ getPropertyValue: () => '' })) === 0 && warmAppFont({ documentElement: {}, fonts: undefined }, () => ({ getPropertyValue: () => 'x' })) === 0 && warmAppFont(doc, () => { throw Error('no'); }) === 0, 'warmAppFont: no variable, no font API or an error = does nothing, never throws');
  const flow = read('src/components/start-flow.tsx');
  const trial = flow.slice(flow.indexOf('export function Trial('), flow.indexOf('function Perk('));
  ok(/useEffect\(\(\) => \{\n    const t = window\.setTimeout\(\(\) => warmAppFont\(\), 1500\);\n    return \(\) => window\.clearTimeout\(t\);\n  \}, \[\]\);/.test(trial), 'the trial card warms the app font 1.5 s after it shows, once');
  ok(/const geistSans = Geist\(\{ variable: "--font-geist-sans", subsets: \["latin"\] \}\);/.test(layout), 'Geist (landing text) still preloaded');
  const src = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (!f.includes('design-demo')) walk(f); } else if (/\.tsx?$/.test(e.name)) src.push(f); } };
  walk('src');
  const caveat = src.filter((f) => /\bCaveat\(/.test(read(f)));
  ok(caveat.length === 1 && caveat[0].endsWith(path.join('lib', 'hand-font.ts')) && /Caveat\(\{ subsets: \["latin"\], weight: "700", display: "swap", preload: false \}\)/.test(read('src/lib/hand-font.ts')), 'one hand font file: Caveat is made only in src/lib/hand-font.ts, never preloaded');
  ok(['src/components/hero-tabs.tsx', 'src/components/start-flow.tsx'].every((f) => read(f).includes('import { hand } from "@/lib/hand-font";')), 'home and /start share it');
}

const EXPECTED = 18;
assert.equal(checks, EXPECTED, `page-speed-checks: ${checks} of ${EXPECTED}`);
console.log(`page-speed-checks: ${checks} checks pass`);
// Bug 2026-12-30: a tap on "Make my viral reel" while the hero clips downloaded made /start wait 1.5 to 4 s on slow phones.
{
  const hp = require("fs").readFileSync(require("path").join(__dirname, "..", "src/components/hook-pair.tsx"), "utf8");
  const ok2 = hp.includes("if (leaving.current) return;")
    && hp.includes(`e.target.closest('a[href^="/start"]')`)
    && hp.includes('v.removeAttribute("src"); v.load();')
    && /setTimeout\(\(\) => \{ leaving\.current = false; if \(live\(\)\) start\(\); \}, 3000\)/.test(hp)
    && hp.includes('document.removeEventListener("click", leave, true);') && hp.includes('document.addEventListener("click", leave, true);') && !hp.includes('"pointerdown", leave')
    && hp.includes("const leaving = useRef(false);");
  if (!ok2) { console.error("FAIL: hero clips stop downloading on a tap to /start and resume after 3 s if still here"); process.exit(1); }
  console.log("PASS: hero clips stop downloading on a tap to /start and resume after 3 s if still here");
}
// Codex 2026-12-30: a cancelled tap, then a switch to the next example inside 3 s, left the clips stopped for good.
{
  const hp = require("fs").readFileSync(require("path").join(__dirname, "..", "src/components/hook-pair.tsx"), "utf8");
  if (!(hp.includes("if (resume) leaving.current = false;") && hp.includes("if (!live() || leaving.current) { stuck = 0; return; }"))) { console.error("FAIL: a stopped state never carries to the next example, watchdog paused while leaving"); process.exit(1); }
  console.log("PASS: a stopped state never carries to the next example, watchdog paused while leaving");
}
