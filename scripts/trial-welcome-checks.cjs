// First trial follow-ups (founder 2026-12-21). ste* (the first Meta trial) tapped "Download hook" twice because nothing
// changed after a plain download, waited ~11 s on a dark "Making your hook" screen, and got no sign the trial started.
// 1 Download feedback, 2 the making screen no longer waits for the big editor file, 3 "You're in!" once after checkout.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const read = (f) => fs.readFileSync(f, 'utf8');

// 1 The Save button says what happened.
{
  const g = { navigator: {}, document: {}, window: { matchMedia: () => ({ matches: false }) }, fetch: async () => ({ ok: false }), File: class {}, DOMException, AbortController };
  const s = load('src/lib/save-to-phone.ts', {}, {}, g);
  eq(s.saveButtonLabel({ saved: false, downloaded: false, share: false }), 'Download hook', 'before the tap, no share sheet: Download hook');
  eq(s.saveButtonLabel({ saved: false, downloaded: false, share: true }), 'Save to phone', 'before the tap, share sheet: Save to phone');
  eq(s.saveButtonLabel({ saved: false, downloaded: true, share: false }), 'Downloaded', 'after a plain download: Downloaded (the bug: it kept saying Download hook)');
  eq(s.saveButtonLabel({ saved: true, downloaded: false, share: true }), 'Saved', 'shared to Photos: Saved');
  const next = read('src/components/phone-next.tsx');
  ok(/r === "downloaded"\) setDownloaded\(true\)/.test(next), 'a plain download marks the button Downloaded');
  ok(next.includes('{label}') && /saved \|\| downloaded \? <Check/.test(next), 'the hook-ready button shows the label and a check after a download');
  const gen = read('src/components/phone-generate.tsx');
  ok(gen.includes('h.saved || h.downloaded ? <Check') && gen.includes('"Save just the hook to phone"'), 'the phone ready screen shows a check after saving or downloading');
}

// 2 The making screen is small: GenerateProgress has its own file and nothing loads the editor file for it.
{
  const gp = read('src/components/generate-progress.tsx');
  ok(/export function GenerateProgress/.test(gp) && !gp.includes('editor-tools'), 'GenerateProgress lives in its own file, without the editor');
  ok(gp.split('\n').length < 60, 'and that file stays small');
  // The phone making screen (phone plan 2027-01-01) is its own small file too: phone-generate.tsx, no editor.
  const pg = read('src/components/phone-generate.tsx');
  ok(!pg.includes('editor-tools') && !pg.includes('next/dynamic') && pg.split('\n').length < 260, 'the phone making screen is small and loads no editor');
  ok(read('src/components/phone-wizard.tsx').includes('from "@/components/phone-generate"'), 'the wizard shows it straight away');
  for (const f of ['src/components/phone-wizard.tsx', 'src/components/run-view.tsx']) {
    const s = read(f);
    if (f.endsWith('run-view.tsx')) ok(s.includes('import { GenerateProgress } from "@/components/generate-progress";'), `${f}: GenerateProgress comes from the small file`);
    ok(!/import\("@\/components\/editor-tools"\)\.then\(\(?m\)? => m\.GenerateProgress\)/.test(s), `${f}: no longer waits for the editor file to show it`);
  }
  ok(!read('src/components/phone-wizard.tsx').includes('next/dynamic'), 'the phone steps load nothing extra for the making screen');
}

// 3 "You're in!" once, straight from a fresh trial checkout.
{
  const w = load('src/lib/welcome.ts', {}, {}, { URLSearchParams, URL });
  eq(w.hasWelcome('?welcome=1'), true, 'the mark is read');
  eq(w.hasWelcome('?welcome=0'), false, 'only the exact mark');
  eq(w.hasWelcome(''), false, 'no mark, no welcome');
  eq(w.withoutWelcome('https://mavya.app/studio/abc?welcome=1'), '/studio/abc', 'taken off the address after reading');
  eq(w.withoutWelcome('https://mavya.app/studio/abc?x=2&welcome=1#t'), '/studio/abc?x=2#t', 'the rest of the address stays');
  const copy = Object.values(w.WELCOME_COPY).join(' ');
  eq(w.WELCOME_COPY.title, "You're in! 🎉", 'the founder-approved title');
  ok(copy.includes('Nothing is charged today.'), 'says nothing is charged today');
  ok(!/[\u2013\u2014]/.test(copy), 'no em or en dashes (founder rule)');
  ok(!/publish-ready/i.test(copy), 'never "publish-ready"');
  const route = read('src/app/checkout/return/route.ts');
  ok(/const welcome = Boolean\(started && sub && fresh && result !== "duplicate" && sub\.status === "trialing" && sub\.trial_end\);/.test(route), 'only a fresh trial checkout that started its first hook gets the mark, and never on a repeat visit (Codex)');
  ok(route.includes('`/studio/${started.runId}${welcome ? `?${WELCOME_PARAM}=1` : ""}`'), 'the mark rides on the way into that first video');
  const rv = read('src/components/run-view.tsx');
  ok(rv.includes('window.history.replaceState(window.history.state, "", withoutWelcome(window.location.href));'), 'the video page takes the mark off the address (no welcome on refresh)');
  ok(rv.includes('{welcome && <WelcomeNote />}') && rv.includes('welcome={welcome}'), 'computer: card above the step tabs; phone: on the making screen');
  const wz = read('src/components/phone-wizard.tsx');
  ok(wz.includes('welcome={p.welcome}') && read('src/components/phone-generate.tsx').includes('{welcome && <div className="mb-5"><WelcomeNote phone /></div>}'), 'the phone making screen shows the welcome');
  ok(read('src/components/phone-generate.tsx').includes('{welcome && <p role="status"') && /welcome=\{p\.welcome\} onRedo=\{p\.onRedo\}/.test(wz), 'hook already done before the page opened: the ready screen carries the welcome (Codex)');
  ok(/const startGenerate = \(note\?: string\) => \{\s*\/\/[^\n]*\n\s*setWelcome\(false\);/.test(rv), 'Redo or Generate clears it: the first hook only (Codex)');
}

// 4 Straight from checkout, the making screen shows at once (not only after the first generation check answers).
{
  const rv = read('src/components/run-view.tsx');
  ok(/const arriving = welcome && !gen\.checked && !gen\.busy && !hook\.generated;/.test(rv), 'arriving from checkout counts as making until the first check answers');
  ok(/const makingSince = welcome && welcomeAt \? welcomeAt : gen\.startedAt;/.test(rv), 'welcome hook keeps one progress clock');
  ok(/const giveUp = setTimeout\(\(\) => setChecked\(true\), 15_000\);/.test(rv) && /clearTimeout\(giveUp\); abort\.abort\(\);/.test(rv), 'a stuck first check stops holding the making screen after 15 s');
  ok(/gen=\{\{ \.\.\.gen, busy: making, startedAt: makingSince \}\}\s*onGenerate=\{startGenerate\}/.test(rv), 'computer hook step shows making while arriving, not a Generate button');
  ok(/\.finally\(\(\) => \{ clearTimeout\(giveUp\); if \(!abort\.signal\.aborted\) setChecked\(true\); \}\)/.test(rv), 'the first check marks itself answered, busy or not (a failed start never leaves a fake making screen)');
  ok(rv.includes('gen={{ busy: making, error: gen.error, startedAt: makingSince }}'), 'the phone steps get the making state');
  ok(rv.includes('hookCover={making && !hook.generated ?'), 'the computer preview too');
}

console.log(`trial-welcome-checks: ${checks} passed`);
