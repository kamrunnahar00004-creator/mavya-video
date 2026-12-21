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
ok(/else later\(addScript, /.test(px) && /\["scroll", "pointerdown", "keydown", "touchstart"\]/.test(px) && /window\.setTimeout\(go, waitMs\)/.test(px) && /later\(addScript, fromAd\(\) \? 1000 : 5000\)/.test(px) && /document\.readyState === "complete"/.test(px) && /if \(done\) return;/.test(px), 'Meta script loads on the first scroll, tap or key press, or 5 s after the page loads (1 s for ad visitors), once (founder 2026-12-05: it froze phones about 0.9 s)');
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

const EXPECTED = 11;
assert.equal(checks, EXPECTED, `page-speed-checks: ${checks} of ${EXPECTED}`);
console.log(`page-speed-checks: ${checks} checks pass`);
