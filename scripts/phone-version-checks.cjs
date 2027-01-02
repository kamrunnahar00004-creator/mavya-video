// Phone version (founder 2026-12-01): a phone does three things (make a hook, My files, Content calendar); everything
// that edits happens on a computer. Save to phone uses the share sheet (Photos), the finish link is emailed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const read = (f) => fs.readFileSync(f, 'utf8');

(async () => {
  // Save to phone: share sheet with the fetched video on a phone; a download everywhere else.
  {
    const shared = [], downloads = [];
    let coarse = true, canShare = true, shareError = null, ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
    const doc = { body: { appendChild() {} }, createElement: () => { const a = { click() { downloads.push([a.href, a.download]); }, remove() {} }; return a; } };
    const nav = { get userAgent() { return ua; }, canShare: () => canShare, share: async (d) => { if (shareError) throw shareError; shared.push(d.files[0].name); } };
    const g = { navigator: nav, document: doc, window: { matchMedia: () => ({ matches: coarse }) }, fetch: async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'video/mp4' }) }), File: class { constructor(parts, name) { this.name = name; } }, DOMException, AbortController };
    const s = load('src/lib/save-to-phone.ts', {}, {}, g);
    eq(s.canSaveToPhone(), true, 'a phone with a share sheet for videos: Save to phone');
    coarse = false; eq(s.canSaveToPhone(), false, 'a mouse (desktop): download instead'); coarse = true;
    canShare = false; eq(s.canSaveToPhone(), false, 'no file sharing (some in-app browsers): download instead'); canShare = true;
    ua = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 [FB_IAB/FB4A;FBAV/450.0]'; eq(s.canSaveToPhone(), false, 'Android (Chrome or Facebook in-app): download, its share sheet has no save (bug 2026-12-31: 4 taps, nothing changed)'); ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
    eq(await s.saveToPhone('/api/media/a.mp4', 'Hook.mp4'), 'downloaded', 'not fetched yet: downloads at once (the tap must not wait)');
    eq(downloads.at(-1)[0], '/api/media/a.mp4', 'the download is the same file');
    await new Promise((r) => setTimeout(r, 10));
    eq(await s.saveToPhone('/api/media/a.mp4', 'Hook.mp4'), 'shared', 'fetched ahead: the share sheet opens with the video');
    eq(shared.at(-1), 'Hook.mp4', 'shared under its own name');
    s.prepare('/api/media/b.mp4'); await new Promise((r) => setTimeout(r, 10));
    eq(await s.saveToPhone('/api/media/b.mp4', 'My hook'), 'shared', 'a name without an ending');
    eq(shared.at(-1), 'My hook.mp4', 'gets .mp4');
    shareError = new DOMException('closed', 'AbortError');
    eq(await s.saveToPhone('/api/media/b.mp4', 'My hook'), 'cancelled', 'closing the sheet is a cancel, no download');
    shareError = new Error('blocked');
    const before = downloads.length;
    eq(await s.saveToPhone('/api/media/b.mp4', 'My hook'), 'downloaded', 'a share that fails falls back to a download');
    eq(downloads.length, before + 1, 'exactly one download');
  }

  // The finish-on-your-computer email.
  {
    const h = load('src/lib/server/handoff-email.ts', { '@/lib/server/welcome-email': { firstName: (m) => (m?.full_name ?? '').split(' ')[0] } });
    const mail = h.handoffEmail('Sam', 'Budget app hook', 'https://mavya.app/studio/r1');
    ok(/Your hook is ready/.test(mail.subject) && /computer/.test(mail.subject), 'subject: hook ready, finish on your computer');
    ok(mail.text.includes('https://mavya.app/studio/r1') && mail.html.includes('href="https://mavya.app/studio/r1"'), 'the link to this video, in text and HTML');
    ok(mail.text.includes('"Budget app hook"'), 'names the video');
    ok(h.handoffEmail('', 'Untitled video', 'x').text.includes('your video') && h.handoffEmail('', '', 'x').text.startsWith('Hey there,'), 'no title or name: plain words');
    ok(!/[—–]/.test(mail.subject + mail.text + mail.html + read('src/lib/server/handoff-email.ts') + read('src/components/phone-next.tsx')), 'no em or en dashes');
    ok(h.handoffEmail('<b>', '<script>', 'x').html.includes('&#60;script&#62;') && !h.handoffEmail('<b>', '<script>', 'x').html.includes('<script>'), 'HTML is escaped');
    const sent = [];
    const fetcher = async (url, init) => { sent.push(init); return { ok: true, status: 200 }; };
    eq(await h.sendHandoff({ id: 'u1', email: 'sam@x.com', user_metadata: { full_name: 'Sam Lee' } }, { id: 'r1', title: 'T' }, { RESEND_API_KEY: 'k' }, fetcher), true, 'sends with a key and an email');
    ok(sent[0].headers['idempotency-key'] === 'handoff/u1/r1', 'one per video per 24 h, no date in the key (Codex 2026-12-28: a second email just after midnight UTC)');
    eq(JSON.parse(sent[0].body).to[0], 'sam@x.com', 'to the account email only');
    eq(await h.sendHandoff({ id: 'u1', email: 'sam@x.com' }, { id: 'r1', title: 'T' }, {}, fetcher), false, 'no key: nothing sent');
    eq(await h.sendHandoff({ id: 'u1', email: 'not-an-email' }, { id: 'r1', title: 'T' }, { RESEND_API_KEY: 'k' }, fetcher), false, 'no valid email: nothing sent');
    let calls = 0;
    eq(await h.sendHandoff({ id: 'u1', email: 'sam@x.com' }, { id: 'r1', title: 'T' }, { RESEND_API_KEY: 'k' }, async () => { calls++; return { ok: calls > 1, status: 503 }; }, 0), true, 'a 503 is retried once');
    let n409 = 0;
    eq(await h.sendHandoff({ id: 'u1', email: 'sam@x.com' }, { id: 'r1', title: 'Renamed' }, { RESEND_API_KEY: 'k' }, async () => { n409++; return { ok: false, status: 409, json: async () => ({ name: 'invalid_idempotent_request' }) }; }, 0), true, 'Resend 409 (already sent today, renamed since): counts as sent, no retry (Codex)');
    eq(n409, 1, 'no retry on 409');
    let nu = 0;
    eq(await h.sendHandoff({ id: 'u1', email: 'sam@x.com' }, { id: 'r1', title: 'T' }, { RESEND_API_KEY: 'k' }, async () => { nu++; return { ok: false, status: 409, json: async () => { throw Error('bad'); } }; }, 0), false, 'a 409 that does not say the key was used is never claimed as sent (Codex)');
    eq(nu, 2, 'tried again once');
    let nc = 0;
    eq(await h.sendHandoff({ id: 'u1', email: 'sam@x.com' }, { id: 'r1', title: 'T' }, { RESEND_API_KEY: 'k' }, async () => { nc++; return nc === 1 ? { ok: false, status: 409, json: async () => ({ name: 'concurrent_idempotent_requests' }) } : { ok: true, status: 200 }; }, 0), true, 'another send still running (409 concurrent): tried again, not claimed as sent (Codex)');
    eq(nc, 2, 'one retry');
    eq(h.maskEmail('sam@gmail.com'), 's•••@gmail.com', 'masked address on screen');
    eq(h.maskEmail(''), null, 'no address: nothing');
    const route = read('src/app/api/runs/[id]/handoff/route.ts');
    ok(/const run = await getRun\(id, who\);\s*if \(!run\)/.test(route) && /user\.id !== who/.test(route) && !/request\.json/.test(route), 'only the owner\'s video, to the account\'s own email (never an address from the request)');
    ok(/if \(!run\.hook\.generated\) return Response\.json\(\{ sent: false, to: null \}\);/.test(route), 'no email before the hook is ready');
  }

  // Navigation: three tabs at the bottom on phones; My files is its own page, behind the paid gate like the rest.
  const tabs = read('src/components/mobile-tabs.tsx'), shell = read('src/components/app-shell.tsx');
  ok(/href: "\/studio", label: "Videos"/.test(tabs) && /href: "\/files", label: "My files"/.test(tabs) && /href: "\/posts", label: "Calendar"/.test(tabs), 'tabs: Videos, My files, Calendar');
  ok(/md:hidden/.test(tabs) && /<MobileTabs \/>/.test(shell), 'tabs on phones only, in the app frame');
  ok(/env\(safe-area-inset-bottom\)/.test(tabs), 'clear of the iPhone home bar');
  ok(/aria-current=\{on \? "page" : undefined\}/.test(tabs), 'the open tab is announced');
  ok(fs.existsSync('src/app/(app)/files/page.tsx') && /<HistoryPanel page refs=\{\[\]\} \/>/.test(read('src/components/files-view.tsx')), 'My files page: the same panel, no video open');
  ok(/APP_PAGES = \[[^\]]*"\/files"/.test(read('src/lib/supabase/session.ts')) && /"\/files\/:path\*"/.test(read('src/proxy.ts')), '/files is signed-in and paid only, like the rest of the app');
  const panel = read('src/components/history-panel.tsx');
  ok(/page \? "w-full" : "w-\[600px\]/.test(panel) && /page \? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : "grid-cols-3"/.test(panel), 'the page fills the width; two files per row on a phone');
  ok(!/flex-wrap gap-y-0/.test(panel) && /flex gap-3\.5 overflow-x-auto border-b/.test(panel) && /TAB_FADE\[`\$\{tabEdges\.start \? 1 : 0\}\$\{tabEdges\.end \? 1 : 0\}`\]/.test(panel) && /"00": "\[mask-image:/.test(panel) && /querySelector<HTMLElement>\("\[data-open\]"\)\?\.scrollIntoView\(\{ block: "nearest", inline: "center" \}\)/.test(panel), 'its tabs stay on one line (founder 2026-12-21); a fade on each side with more tabs, the open tab scrolls to the middle');
  ok(/onUse=\{onUseHook && \(\(\) => onUseHook\(r\)\)\}/.test(panel) && /\{onUseUpload && \(/.test(panel), 'no Use on the page (no video open)');
  ok(/const phone = open && Boolean\(download\) && canSaveToPhone\(\);/.test(panel) && /useEffect\(\(\) => \{ if \(phone && download\) prepare\(download\); \}, \[phone, download\]\);/.test(panel), 'the menu loads the video when it opens on a phone, then Save to phone');
  const list = read('src/components/runs-list.tsx');
  ok((list.match(/grid grid-cols-2 /g) ?? []).length === 2 && /p-4 md:p-6/.test(list), 'Videos: two side by side on a phone (one filled the screen)');
  ok(/\[@media\(hover:none\)\]:opacity-100/.test(list), 'the video menu shows on touch screens (it was hover only)');

  // The video page on a phone: steps 1 to 4 work; editing, demo, sound and export say "on your computer".
  const rv = read('src/components/run-view.tsx'), ed = read('src/components/editor-tools.tsx'), next = read('src/components/phone-next.tsx');
  ok(/phone=\{hook\.generated && !busy \? <PhoneHookReady runId=\{run\.id\} src=\{hook\.generated\.src\} title=\{run\.title\} \/> : undefined\}/.test(rv), 'hook ready: the phone panel under the hook');
  ok(/className=\{phone \? "contents max-md:hidden" : "contents"\}/.test(ed) && /\{phone && <div className="md:hidden">\{phone\}<\/div>\}/.test(ed), 'phones: no timeline under the hook, the panel instead');
  ok(/flex min-w-0 flex-col gap-3 \$\{phone \? "max-md:hidden" : ""\}/.test(ed) && /space-y-2 \$\{phone \? "max-md:hidden" : ""\}/.test(ed) && /\$\{phone \? "max-md:hidden " : ""\}flex w-full/.test(ed), 'phones: no settings, texts or Add text');
  ok(/title="Add your demo" phoneHidden/.test(rv) && /title="Add sound" phoneHidden/.test(rv) && /<PhoneLaterSteps \/>\s*<Block n=\{5\}/.test(rv) && /\$\{phoneHidden \? " max-md:hidden" : ""\}/.test(rv), 'phones: steps 5 and 6 become one "on your computer" line (placed before step 5, so desktop dividers stay)');
ok(/newFlow && want\.some\(\(n\) => n >= 5\) \? \[\.\.\.new Set\(\[\.\.\.want\.filter\(\(n\) => n < 5\), 4\]\)\] : want/.test(rv), 'phones: Generate (which opens step 5) keeps step 4 open, so the hook and Save to phone stay in view');
ok(/className="max-md:hidden flex items-center/.test(rv) || /className="max-md:hidden [^"]*" *>[\s\S]{0,80}My files/.test(rv), 'phones: no My files button in the video (its Use changes the demo or sound)');
ok(/const lock = Boolean\(phone\) && phoneWidth;/.test(ed) && /onPointerDown=\{lock \? undefined : panStart\}/.test(ed) && /lock \? "cursor-pointer \[&_\*\]:pointer-events-none"/.test(ed) && /\$\{lock \? " \[&_\*\]:pointer-events-none" : ""\}/.test(ed), 'phones: the hook plays on a tap; no caption drag, resize or pan, also in full screen (Codex 2026-12-01)');
ok(/if \(lock\) \{ phoneTap\(\); return; \}/.test(ed) && /if \(lock\) return phoneTap\(\);/.test(ed) && /lock && live && seg\.src && !cover && !playing &&/.test(ed), 'phones: a play sign while paused; a tap (or Enter) plays or pauses');
ok(/startWithSound\(vref\.current\);\s*setPlaying\(true\);/.test(ed) && /v\.muted = false;\s*void v\.play\(\)\.catch\(\(\) => \{ v\.muted = true;/.test(ed), 'play() runs inside the tap (iPhone refuses sound started later); refused, it plays muted (Codex)');
ok(/edit=\{onLayers && !lock \?/.test(ed) && /if \(!layerSel \|\| lock\) return;/.test(ed) && /\{live && seg\.src && !cover && !lock && \(/.test(ed), 'phones: photos and videos on top cannot be edited or deleted, not even by keyboard; no full screen (it would start sound outside the tap) (Codex)');
ok(/edit=\{onPlace && seg\.place && !lock \?/.test(ed) && /\{full && live && seg\.src && !lock && \(/.test(ed), 'phones: a placed hook has no edit box; a full screen opened before narrowing closes (Codex)');
ok(/const running = sending\.get\(runId\);\s*if \(running\) \{ void running\.then/.test(next), 'a video reopened while its email sends waits for the same answer (never stuck on Sending) (Codex)');
ok(/phoneTabs=\{newFlow(?: && !shotFiles)?(?: && !soundFiles)?\}/.test(rv) && /only=\{soundFiles \? "music" : undefined\}/.test(rv) && /PHONE_TABS: Tab\[\] = \["generated", "characters", "hooks"\]/.test(panel) && /only \?\? \(phoneTabs && !PHONE_TABS\.includes\(pickedTab\) \? "generated" : pickedTab\)/.test(panel), 'phones inside a video: My files shows only hooks, characters and generated hooks; from a shot only clips, from the Sound sheet only Music (batch C) (Codex)');
ok(/const timer = setTimeout\(go, 3000\);/.test(next) && /window\.addEventListener\("touchstart", go, \{ once: true, passive: true \}\);/.test(next) && /if \(started\) return; started = true;[\s\S]{0,120}prepare\(save\.href\)/.test(next) && !/^\s*prepare\(save\.href\);$/m.test(next), 'phones: the Save to phone copy loads 3 s later or on the first touch, so the hook plays first (founder 2026-12-05)');
ok(/\}, \[save\.href\]\);/.test(next) && /\}, \[runId, phoneWidth\]\);/.test(next) && /if \(alive\.current\) setMail\(m\)/.test(next), 'a rename while the email sends never leaves it stuck on Sending (Codex)');
  ok(/border-l border-line bg-raised p-6 max-md:hidden/.test(rv), 'phones: no full preview with Edit video');
  ok(/<div className="max-md:hidden">\s*<ExportButton/.test(rv), 'phones: no Export');
  ok(/bg-ink\/40 p-2 md:p-6/.test(rv) && /minmax\(112px,1fr\)\)\] gap-2\.5 sm:grid-cols/.test(read('src/components/source-picker.tsx')), 'the hook picker shows two hooks side by side on a phone');
  ok(/if \(!phoneWidth\) return;/.test(next) && /PHONE_QUERY = "\(max-width: 47\.99rem\)"/.test(read('src/lib/use-phone.ts')), 'the email only goes from a phone-sized screen (the panel is hidden on desktop)');
  ok(/tried\.add\(runId\);/.test(next), 'one email try per video per visit');
  ok(/prepare\(save\.href\);/.test(next) && /saveToPhone\(save\.href, save\.file\)/.test(next) && /fileDownload\(src, named\) \?\? \{ href: downloadHref\(src, named\)/.test(next), 'the hook loads ahead; a fallback download asks for an attachment (never opens the player) (Codex)');
ok(/if \(r === "shared"\) setSaved\(true\)/.test(next), '"Saved" only after the share sheet saved it');
ok(/if \(sentFor\.has\(runId\) \|\| tried\.has\(runId\)\) return;/.test(next) && /finally \{\s*sending\.delete\(runId\);/.test(next) && !/sentFor\.set\(runId, null\)/.test(next), '"sent" only after a real send; a failed try shows the button again (Codex)');
  ok(/setShare\(canSaveToPhone\(\)\)/.test(next) && /saveButtonLabel\(\{ saved, downloaded, share \}\)/.test(next) && /s\.share \? "Save to phone" : "Download hook"/.test(read('src/lib/save-to-phone.ts')), 'the button reads Save to phone only where it works (decided on the device)');
  ok(/We sent the link to \$\{mail\.to \?\? "your email"\}/.test(next) && /Email me the link/.test(next) && /Copy link/.test(next), 'link sent, or email it, or copy it');

  // Content calendar on a phone.
  const cal = read('src/components/scheduled-posts-view.tsx');
  ok(/max-md:mx-auto max-md:w-44/.test(cal), 'a smaller video, so the captions show');
  ok(/download && phone && <button[^\n]*saveToPhone\(download\.href, download\.file\)[^\n]*Save to phone/.test(cal), 'Save to phone on a phone');
  ok(/setDone\("failed"\)/.test(cal) && /Couldn't copy\. Select the text and copy it/.test(cal), 'a failed copy says so');

  // Landing and pricing on a phone (founder 2026-12-01: "not perfectly lining up").
  const chrome = read('src/components/marketing-chrome.tsx'), pricing = read('src/components/pricing-page.tsx');
  ok(/<div className="px-5 pt-3 md:px-3">/.test(chrome) && /rounded-xl border border-line bg-panel\/85 px-3 py-2\.5 md:px-5/.test(chrome), 'phones: the top bar lines up with the page (20px in, like the content and its boxes)');
  ok(/<div className="flex w-full flex-wrap items-center gap-4 sm:ml-auto sm:w-auto">\s*<span>© 2026 Mavya<\/span>/.test(chrome), 'phones: the footer links move to their own line together (Privacy never alone)');
  ok(/w-full text-\[13px\] sm:min-w-\[760px\]/.test(pricing) && /w-\[62px\] px-1 py-4/.test(pricing) && /text-\[11\.5px\] tabular-nums sm:px-4/.test(pricing), 'phones: Compare plans shows all three plans on screen, no sideways scroll');
  // The hook preview popup on a phone (founder 2026-12-01: stuck on the video, buttons off screen).
  const sp = read('src/components/source-picker.tsx');
  ok(/flex-col overflow-y-auto rounded-2xl bg-panel[^"]*md:flex-row md:overflow-hidden/.test(sp) && /h-\[58vh\] w-full border-0 md:h-\[min\(760px,94vh\)\] md:w-\[400px\]/.test(sp), 'phones: the video on top, the details below, one scrolling card');
  ok(/sticky top-0 z-10 flex shrink-0 items-center justify-between[^"]*md:hidden/.test(sp) && /sticky bottom-0 z-10 shrink-0 border-t border-line bg-panel p-3 md:hidden/.test(sp), 'phones: a close bar on top and Use this hook pinned at the bottom, always on screen');
  ok(/max-h-\[calc\(100dvh-16px\)\]/.test(sp), 'phones: the preview fits the visible screen (browser bars too), so its close and Use stay on screen (Codex)');
  // Calendar on a phone (founder 2026-12-01: "looks too dirty", Add videos "feels like endless scroll", Next not seen).
  ok(/max-md:order-3 max-md:grid max-md:w-full max-md:grid-cols-2 md:ml-auto/.test(cal) && /max-md:order-1 max-md:ml-auto/.test(cal) && /max-md:order-2 max-md:-ml-2 max-md:w-full md:ml-2/.test(cal), 'phones: title and counts, then the week, then two equal buttons');
  ok(/bg-panel\/95 px-2 py-2 max-md:hidden/.test(cal), 'phones: no day header with a second + (the day strip names the day)');
  ok(/className=\{`\$\{list\.length \? "md:hidden " : ""\}w-full cursor-pointer border border-dashed/.test(cal), 'phones: a day that has posts still gets its own + Add (the header + is hidden there) (Codex)');
  ok(/grid grid-cols-3 gap-2 md:max-h-\[60vh\] md:grid-cols-\[repeat\(auto-fill,minmax\(110px,1fr\)\)\] md:overflow-y-auto/.test(cal) && /space-y-1\.5 border border-line bg-raised p-2 text-\[12px\] md:max-h-\[260px\] md:overflow-y-auto/.test(cal), 'Add videos on a phone: three per row, no scroll inside the scroll');
  ok(/sticky bottom-0 z-10 flex items-center gap-3 border-t border-line bg-panel px-4 py-3 md:hidden/.test(cal) && /btn-primary w-full px-4 py-2\.5 text-\[14px\] max-md:hidden/.test(cal), 'Add videos on a phone: Next always on screen at the bottom');
  // The phone's steps (founder 2026-12-01): one full screen per step, like an app, built from the computer's own pieces.
  const wiz = read('src/components/phone-wizard.tsx');
  ok(/\{newFlow \? \(\s*<PhoneWizard/.test(rv) && /appStep=\{appStep\}/.test(rv) && /onClick=\{\(\) => void sendUpload\(\)\}/.test(rv) && /onSubmit=\{sendDescribe\}/.test(rv), 'phones: the steps screens; upload and describe send the same way as the computer (big look on phones)');
  ok(/\{productStep\}/.test(rv) && /\{hook\.source === "upload" && uploadPanel\}/.test(rv) && /\{hook\.source === "describe" && describePanel\}/.test(rv), 'the computer uses the very same pieces (one copy of the logic)');
  ok(/const auto = p\.gen\.busy \? 4 : p\.generated \? 5 : !p\.done\[1\] \? \(p\.productPassed \? 2 : 1\) : 3;/.test(wiz), 'opens on the screen that still needs something; reading the app does not jump ahead (Codex)');
  const ps = read('src/components/product-step.tsx');
  {
    const as = read('src/components/phone-app-step.tsx');
    ok(/if \(describe\) onWords\(about\.trim\(\)\);\s*else if \(typed\.kind === "link"\) onRead\(typed\.url\);\s*else if \(typed\.kind === "name"\) onWords\(typed\.name\);\s*onDone\(\);/.test(as) && /<form onSubmit=\{\(e\) => \{ e\.preventDefault\(\); void go\(\); \}\}>/.test(as), 'phone step 1 Continue (plan 2027-01-01): a typed link is read, a typed name or description is kept as the seller\'s words, then on; Enter does the same');
  }
  ok(/<button type="button" disabled=\{busy\} onClick=\{onDone\} className=\{QUIET\}>Skip for now<\/button>/.test(read('src/components/phone-app-step.tsx')) && !/canGoBack\s*\?[^:]*Skip/.test(read('src/components/phone-app-step.tsx')), 'step 1: a quiet Skip under Continue, always (founder 2026-12-21: never a must)');
  { const gen = fs.readFileSync('src/components/phone-generate.tsx', 'utf8');
    ok(/\{canRedo && <button type="button" onClick=\{openRedo\}/.test(gen) && /canRedo=\{stepDone\[1\] && Boolean\(hook\.face\) && !hook\.removed\}/.test(rv) && /onRedo=\{\(note\) => \{ if \(stepDone\[1\] && hook\.face && !hook\.removed\) startGenerate\(note\); \}\}/.test(rv) && /\{error && <p role="alert"/.test(gen), 'ready screen: Redo only when it can be made again, asks first, passes the reason; a failed Redo shows its error (Codex)'); }
  // Founder 2026-12-21: Upload and Describe look like /start, one bottom button uses the hook, and steps can be tapped.
  {
    const sp = read('src/components/source-picker.tsx');
    ok(/uploadPanel=\{phoneUploadPanel\}/.test(rv) && /describePanel=\{phoneDescribePanel\}/.test(rv) && /<UploadDrop big onAdded=\{setStaged\} \/>/.test(rv) && /"Tap to upload a video"/.test(sp), 'phone Upload: big tap box (no drag words), the /start look');
    ok(/\{onSubmit && !big && \(/.test(rv) && /hookAction=\{hook\.source === "upload"/.test(rv) && /ready: Boolean\(staged\) && !reading/.test(rv) && /ready: describeHas, busy: false, run: \(\) => \{ if \(describeText\.current\.trim\(\)\) sendDescribe\(describeText\.current\.trim\(\)\); \}/.test(rv), 'phone Upload/Describe: no small button inside; the big bottom button uses the video or the typed words');
    ok(/onClick=\{\(\) => \{ setToFace\(true\); p\.hookAction\?\.run\(\); \}\}/.test(wiz) && /disabled=\{!p\.hookAction\.ready\}/.test(wiz) && /if \(toFace && p\.done\[1\]\) \{\s*setToFace\(false\);\s*if \(screen === 2\) setMoved\(3\);/.test(wiz), 'hook screen bottom button runs Upload/Describe, then moves on to the face screen once the hook is in (Codex)');
    ok(!/StepBar|STEP_NAMES|onJump/.test(wiz) && /role="progressbar" aria-label=\{`Step \$\{step\} of \$\{SCREENS\}`\}/.test(wiz) && /\{step\} of \{SCREENS\}<\/span>/.test(wiz) && /width: `\$\{\(step \/ SCREENS\) \* 100\}%`/.test(wiz), 'top bar (phone plan 2027-01-01): "N of 4" and a progress bar filled to the step; the old step buttons are gone');
    ok(/if \(step === 1\) return frame\([\s\S]{0,200}<TopBar step=\{1\} onBack="home" \/>\s*\{cloneElement\(p\.appStep, \{ onDone: nextFromApp \}\)\}/.test(wiz) && !/jump\(/.test(wiz), 'step 1: back goes to the videos list, the app step moves on only through its own buttons (nextFromApp)');
    ok(/if \(inline\) onFace\(\{ kind: "photo", mediaId \}\)/.test(rv) && /"Tap to upload your photo"/.test(rv) && !/Use this photo<\/button>/.test(rv.slice(rv.indexOf('if (inline) {'), rv.indexOf('// Chosen: compact row'))), 'face Upload on phone: the uploaded photo is the pick, no extra button');
    ok(/onPending=\{\(t\) => \{ faceText\.current = t \?\? \"\"; setFacePending\(Boolean\(t\)\); \}\}/.test(rv) && /p\.facePending \? \(/.test(wiz) && />Use this person<ArrowRight/.test(wiz), 'face Describe on phone: typed words must be used before Make my hook (never the old character) (Codex)');
    ok(/\{!reading && <button type="button" onClick=\{\(\) => setStaged\(null\)\}/.test(rv), 'phone Upload: no Replace while the video is read (Codex race)');
    ok(/!p\.done\[1\] \? "Pick a hook first" : p\.faceMode === "upload"/.test(wiz), 'face screen reached by tapping, no hook yet: button says Pick a hook first');
  }
  ok(!/Uses 1 hook from your plan/.test(wiz), 'face screen: no "Uses 1 hook" line under Make my hook (founder 2026-12-21: says nothing new)');
  ok(/<Link href="\/studio" aria-label="Back to videos"/.test(wiz) && /<Link href="\/studio" aria-label="Mavya: back to videos"[^>]*><MavyaMark /.test(wiz) && (wiz.match(/<TopBar step=/g) || []).length === 5 && /pt-\[max\(4px,env\(safe-area-inset-top\)\)\]/.test(wiz) && /const btn = "flex h-11 w-11/.test(wiz), 'top bar: back arrow (step 1 and Making go to the videos list), logo to the videos list, 44px taps, clear of the notch');
  ok(/<Done top=\{<TopBar step=\{4\} onBack=\{\(\) => stepBack\(3\)\} dark \/>\}/.test(wiz) && /<Confirm top=\{<TopBar step=\{4\} onBack=\{\(\) => stepBack\(3\)\} \/>\}/.test(wiz) && /<TopBar step=\{4\} onBack="home" dark \/>/.test(wiz), 'ready screen: back goes to the face step to change the hook or the face; Making: back leaves to the videos list (it keeps making)');
  ok(/stepEntries\(at, screen\)/.test(wiz) && /screenForPop\(s, busy\.current\)/.test(wiz) && /window\.removeEventListener\("popstate", onPop\)/.test(wiz) && /mavyaStep === screen\) window\.history\.back\(\);\s*else go\(to\);/.test(wiz), 'phone back button / swipe goes one step back, same as the arrow; one history entry per step, never two');
  ok(/if \(\(brief \|\| reading\) && !editing && !error && big\) \{/.test(read('src/components/product-step.tsx')) && /reading \? "Reading your app" : "Your app"/.test(read('src/components/product-step.tsx')), 'step 1 on phone, app read: a picked card like Your hook, and the Describe your app label stays (founder 2026-12-21)');
  ok(/if \(text !== notes \|\| dirty\) \{[\s\S]{0,300}if \(\(text\.trim\(\) \|\| files\.length \|\| product\?\.brief\) && !newLink\) onSend\(text\);/.test(read('src/components/product-step.tsx')) && /\{!big && <button type="button" onClick=\{\(\) => \{ onSend\(text\)/.test(read('src/components/product-step.tsx')), 'step 1 on phone: no Send arrow in the box; Continue sends changed words (one button) (founder 2026-12-21)');
  {
    const ps2 = read('src/components/product-step.tsx');
    ok((ps2.match(/<SiteIcon url=\{product\?\.url\} \/>/g) || []).length === 1 && /setTried\(\{ origin, n: n \+ 1 \}\)/.test(ps2) && /n >= ICON_PATHS\.length\) return <Globe/.test(ps2) && /"\/icon\.svg"/.test(ps2) && /"\/favicon\.ico"\]/.test(ps2), "the phone app card shows the app's own logo from its site (usual places, sharpest first), else the globe (founder 2026-12-21)");
  }
  {
    const ps3 = read('src/components/product-step.tsx');
    ok(/<label htmlFor="product-url"[^>]*>Your website<\/label>/.test(ps3) && /: <span className="text-\[13\.5px\] text-soft">Optional<\/span>/.test(ps3) && /placeholder="e\.g\. yourapp\.com"/.test(ps3), 'step 1 on phone: "Your website" label like "Describe your app", italic e.g. hint inside (founder 2026-12-21)');
    ok(/<button type="button" onClick=\{\(\) => analyze\(\)\} disabled=\{reading\}/.test(ps3), 'step 1 on phone: Analyze only reads the link and stays (it used to submit the form and move on)');
  }
  // Codex round 1 (2026-12-21): the fixes stay.
  {
    const ps4 = read('src/components/product-step.tsx');
    const hp = read('src/components/history-panel.tsx');
    ok(/<form id=\{PRODUCT_FORM\} onSubmit=\{\(e\) => \{ e\.preventDefault\(\); continueOn\(\); \}\} className="space-y-6">/.test(ps4), 'app card on phone is inside the Continue form: changed words are sent there too');
    ok(/disabled=\{!p\.ready \|\| p\.faceBusy\}/.test(wiz) && /faceBusy=\{hook\.faceMode === "upload" && faceUploading\}/.test(rv) && /Uploading your photo/.test(wiz), 'no hook with the old face while a photo uploads');
    ok(/const seq = \+\+photoSeq\.current;[\s\S]{0,120}if \(seq !== photoSeq\.current\) return;/.test(rv) && /onFace=\{\(face\) => save\(\{ hook: \{ \.\.\.\(runRef\.current\?\.hook \?\? hook\), face \} \}\)\}/.test(rv), 'a late photo upload never overwrites a newer face, and keeps other hook changes');
    ok(/value=\{draft \?\? \(face\?\.kind === "described"/.test(rv) && /onDraft=\{setFaceDraft\}/.test(rv), 'face Describe: typed words stay when the seller goes back to faces and returns (they used to be cleared)');
    ok(/if \(seq !== undefined && seq !== hookUploadSeq\.current\) return;/.test(rv) && /await takeUpload\(mine, \+\+hookUploadSeq\.current\)/.test(rv) && /const go = \(n: number \| null\) => \{ setMoved\(n\); setToFace\(false\); \};/.test(wiz) && /if \(screen === 2\) setMoved\(3\);/.test(wiz), 'a hook upload still being read never replaces a newer hook or drags the seller to the face screen');
    ok(/value=\{draft \?\? \(face\?\.kind === "described" \? face\.text : ""\)\}/.test(rv) && /onSave=\{\(t\) => onDraft\?\.\(t\)\}/.test(rv), 'typed character words come back after leaving the face screen');
    ok(/describeText\.current = t; setDescribeHas\(Boolean\(t\.trim\(\)\)\)/.test(rv) && /faceText\.current = t \?\? ""; setFacePending\(Boolean\(t\)\)/.test(rv), 'typing in phone Describe boxes does not re-render the whole page per key');
    ok(/if \(\(text\.trim\(\) \|\| files\.length \|\| product\?\.brief\) && !newLink\) onSend\(text\);/.test(ps4), 'a new link plus words: one script, not two');
    ok(/reading \? <Loader2 className="h-5 w-5 animate-spin" \/> : <Globe className="h-5 w-5" \/>/.test(ps4) && /iconTried\.set\(origin, n \+ 1\)/.test(ps4), 'the computer card keeps the globe (no logo requests); the phone remembers which logo place worked');
    ok(/setTabEdges\(\(e\) => \(e\.start === start && e\.end === end \? e : \{ start, end \}\)\)/.test(hp) && /: "\[scrollbar-width:thin\]"\}/.test(hp) && /new ResizeObserver/.test(hp), 'My files tabs: scrolling re-renders only when a fade changes; the drawer keeps its thin scrollbar');
    ok(/min-w-11 whitespace-nowrap/.test(wiz), 'top bar fits at 320px wide: "N of 4" never wraps, the three parts stay 44px (step buttons gone 2027-01-01)');
    ok(/const fieldId = useId\(\);/.test(rv) && /<label htmlFor=\{fieldId\}/.test(rv), 'Describe boxes: the idea buttons are outside the label');
  }
  // Codex round 2 (2026-12-21): slow uploads and loads never undo a newer choice.
  {
    const ps5 = read('src/components/product-step.tsx');
    const sp5 = read('src/components/source-picker.tsx');
    const hp5 = read('src/components/history-panel.tsx');
    ok(/if \(seq === photoSeq\.current\) setBusy\(false\);/.test(rv) && /if \(seq === photoSeq\.current\) setError/.test(rv), 'an older photo upload finishing never unlocks Make my hook');
    ok(/useEffect\(\(\) => \(\) => \{ photoSeq\.current\+\+; \}, \[\]\);/.test(rv), 'leaving the face screen drops a photo upload still running');
    ok(/const seq = \+\+hookUploadSeq\.current;\s*let hook = latest \?\? hookNow;[\s\S]{0,600}if \(seq !== hookUploadSeq\.current\) return;/.test(rv), 'a library hook still loading never replaces a newer pick');
    ok(/sameSite\(product\.url, link\)/.test(ps5) && /export function sameSite/.test(ps5), 'Continue never reads the same site twice (example.com = https://example.com/)');
    ok(/onClick=\{\(\) => p\.onHookTab\("library"\)\}[^>]*>Back to viral hooks</.test(wiz) && /onOwn=\{\(kind\) => \{ hookUploadSeq\.current\+\+; save\(\{ hook: \{ \.\.\.hook, source: kind \} \}\); \}\}/.test(rv), 'upload or describe open from "Use your own" and go back to the grid (a switch drops an upload still being read)');
    ok(/if \(seq !== seqRef\.current\) return;\s*onAdded\(data\);/.test(sp5), 'an older video upload never replaces a newer one');
    ok(/const j = productJobRef\.current;/.test(rv) && /useEffect\(\(\) => \{ productJobRef\.current = productJob; \}, \[productJob\]\);/.test(rv), 'a script asked for after a wait sees the site read as it is now');
    ok(/for \(const t of row\.children\) watch\.observe\(t\);/.test(hp5), 'My files fades update when tab counts arrive');
  }
  // Codex round 3 (2026-12-21).
  {
    const ps6 = read('src/components/product-step.tsx');
    ok(/photoSeq\.current\+\+;\s*\/\/[^\n]*\n\s*setBusy\(false\);/.test(rv), 'picking a face during a photo upload never leaves Upload stuck on "Uploading"');
    ok(/if \(read === readSeq\.current\) setReading\(false\);\s*setStaged\(\(cur\) => \(cur\?\.id === mine\.id \? null : cur\)\);/.test(rv) && /onClick=\{\(\) => \{ hookUploadSeq\.current\+\+; save\(\{ hook: \{ \.\.\.hook, source: hook\.source === m \? undefined : m \} \}\); \}\}/.test(rv) && /onClick=\{\(\) => \{ hookUploadSeq\.current\+\+; setStaged\(null\); \}\}/.test(rv), 'computer: a hook upload being read never replaces a newer video or choice');
    ok(/const card = Boolean\(\(product\?\.brief \|\| reading\) && !editing && !error\);\s*const link = card \? "" : url\.trim\(\);/.test(ps6), 'Continue on the app card never reads an older typed link again');
    const top = rv.slice(rv.indexOf('export function RunView'), rv.indexOf("if (missing === id && createFailed?.id === id)"));
    ok(/const readSeq = useRef\(0\);/.test(top) && /const hookUploadSeq = useRef\(0\);/.test(top) && /const productJobRef = useRef\(productJob\);/.test(top), 'new refs sit above the early returns (hooks order)');
  }
  ok(/const applyGenerated = [^\n]*\n\s*\/\/[^\n]*\n\s*hookUploadSeq\.current\+\+;/.test(rv) && /const titleNow = \(\) => \(runRef\.current\?\.id === run\.id \? runRef\.current\.title : run\.title\);/.test(rv), 'Codex round 4: a late upload never replaces a hook from My files or undoes a rename');
  ok(/onClick=\{\(\) => \{ setUrl\(product\?\.url \?\? ""\); setEditing\(true\); \}\}/.test(read('src/components/product-step.tsx')), 'Codex round 5: Change opens with the site read last, never an older one');
  ok(/onClick=\{\(\) => \{ setUrl\(product\?\.url \?\? ""\); setEditing\(false\); \}\} className="text-\[14px\] font-semibold text-accent">Cancel<\/button>/.test(read('src/components/product-step.tsx')), 'Codex round 6: phone Change has a Cancel that keeps the read app');
  ok(/useEffect\(\(\) => \{ scroller\.current\?\.scrollTo\(0, 0\); \}, \[screen\]\);/.test(wiz) && /<div ref=\{scroller\} className="min-h-0 flex-1/.test(wiz), 'Codex round 7: each step opens at its top');
  ok(/generated=\{hook\.generated\}/.test(rv), 'a hook removed from the timeline is still ready on the phone (no new hook made by mistake) (Codex)');
  { const gen = fs.readFileSync('src/components/phone-generate.tsx', 'utf8');
    ok(/aria-label=\{muted \? "Sound on" : "Sound off"\}/.test(gen) && /onClick=\{toggle\} aria-label=\{paused \? "Play" : "Pause"\}/.test(gen), 'ready screen: plays muted at once, real sound and play/pause buttons (keyboard too)'); }
  ok(/const screen = p\.gen\.busy \? 4 :/.test(wiz), 'while the hook is made, the making screen always shows');
  ok(/\{!p\.picked && \(p\.hookTab === "library" \? p\.hookLibrary : \(/.test(wiz) && /onHookTab=\{\(t\) => \{ hookUploadSeq\.current\+\+; save\(\{ hook: \{ \.\.\.hook, source: t === "library" \? undefined : t \} \}\); \}\}/.test(rv) && /\{!\(step === 2 && !p\.picked && p\.hookTab === "library"\) && <div/.test(wiz), 'hook screen (plan 2027-01-01): the grid, no tabs and no bottom button; upload and describe saved like the computer buttons');
  ok(/className="sr-only" onChange=\{\(e\) => void upload/.test(rv) && /<PhoneFaceStep current=\{face \?\? null\}/.test(rv) && /Back to faces<\/button>/.test(rv) && !/\["characters", "Characters"\], \["upload", "Upload"\]/.test(rv), 'face screen (phone plan 2027-01-01): chips + Use your own tile, the faces right on the screen, a tap picks, a way back from upload/describe');
  ok(/disabled=\{!p\.done\[1\]\}/.test(wiz) && /disabled=\{!p\.ready \|\| p\.faceBusy\}/.test(wiz) && /ready=\{stepDone\[1\] && Boolean\(hook\.face\) && \(hook\.faceMode/.test(rv), 'Next needs a hook; Make my hook needs a hook and a character');
  ok(/onMake=\{\(\) => \{ setToFace\(false\); setMadeFrom\(p\.generated\?\.src \?\? null\); p\.onGenerate\(\); \}\}/.test(wiz) && /onClick=\{\(\) => go\(CONFIRM\)\}/.test(wiz) && /onGenerate=\{\(\) => startGenerate\(\)\}/.test(rv), 'Make my hook runs the same generate as the computer (hooks left, out-of-hooks popup)');
  ok(/\{gen\.outOfHooks && \(\s*<OutOfHooksDialog/.test(rv.slice(rv.indexOf('</>\n      )}'))), 'the out-of-hooks popup shows on phones too (outside the computer-only steps)');
  { const gen = fs.readFileSync('src/components/phone-generate.tsx', 'utf8');
    ok(/v\.muted = !v\.muted;/.test(gen) && /onClick=\{h\.save\}/.test(gen), 'ready screen: the sound tap itself turns sound on (iPhone); Save just the hook to phone'); }
  ok(/The rest is on your computer/.test(wiz) && /Add your app demo/.test(wiz) && /Text on screen/.test(wiz) && /Sound and music/.test(wiz) && /Trim, layout, export/.test(wiz), 'computer screen: a picture and four tiles, no paragraphs');
  ok(/export function useHandoff\(runId: string, src: string, title: string\)/.test(next) && /const h = useHandoff\(p\.runId, p\.src, p\.title\);/.test(wiz), 'the email link and Save to phone are the same code under the hook and on the steps');
  // Founder 2026-12-21 (first trial waited ~11 s on the making screen): it no longer waits for the editor file at all.
  ok(/import \{ Confirm, Done, Making as MakingScreen \} from "@\/components\/phone-generate";/.test(wiz) && !/next\/dynamic/.test(wiz) && !/editor-tools/.test(fs.readFileSync('src/components/phone-generate.tsx', 'utf8')), 'the making screen loads its small file, never the big editor file');
  ok(/if \(\/\^\\\/studio\\\/\[\^\/\]\+\/\.test\(pathname \?\? ""\)\) return null;/.test(read('src/components/mobile-tabs.tsx')) && /\/\^\\\/studio\\\/\[\^\/\]\+\/\.test\(pathname \?\? ""\) \? "hidden" : ""/.test(read('src/components/sidebar-body.tsx')), 'inside a video the steps take the whole phone screen (no top bar or tabs)');
  ok(!/[\u2014\u2013]/.test(wiz), 'no em or en dashes');
  ok(/productPassed=\{productOk === run\.id \|\| appStepPassed\(run\.id\)\}/.test(rv) && /passAppStep\(run\.id\); setProductOk/.test(rv) && /localStorage\.getItem\(`mavya-app-step:\$\{id\}`\)/.test(rv), 'app step: passed only by Next or Skip, remembered when the video reopens (Codex)');
  ok(/onClearHook=\{\(\) => \{ hookUploadSeq\.current\+\+; save\(\{ sourceRefId: null, hook: \{ \.\.\.hook, source: undefined, describeReady: false \} \}\); \}\}/.test(rv), 'Change clears the hook and any old description (Codex)');
  ok(/passAppStep\(run\.id\);\s*setProductOk\(run\.id\);\s*setPicked\(stayOnComputer\);\s*\}\}\s*onSave/.test(rv), 'sending app notes also remembers the app step (Codex)');
  ok(/No viral hooks to show right now\. Use your own\./.test(read('src/components/phone-hook-step.tsx')) && !/Loading hooks\.\.\./.test(rv), 'an empty library says so (never stuck on Loading)');
  // Bugs found 2026-12-31 with the QA demo account on a slowed Android phone (first H03 trial edw* came this way).
  ok(wiz.includes('const [hookWas, setHookWas] = useState(p.done[1]);') && wiz.includes('if (p.done[1] && screen === 2 && p.hookTab === "library") setMoved(3);'), 'picking a hook moves on to the face screen in one tap (was: a second identical "Use this hook" was needed)');
  ok(rv.includes('<div className={phoneWidth ? "fixed inset-0 z-30 flex flex-col overflow-hidden bg-bg" : `card flex h-full flex-col overflow-hidden ${newDesk ? "bg-bg" : ""}`}>') && read('src/components/route-skeleton.tsx').includes('${detail ? "max-md:fixed max-md:inset-0 max-md:z-30 max-md:rounded-none" : ""}'), 'phones: a video and its loading screen cover the whole screen, so the app bar leaving late never makes it jump (was 66 px)');
  {
    const ui = ['src/components/runs-list.tsx', 'src/components/run-view.tsx', 'src/components/phone-wizard.tsx', 'src/components/start-flow.tsx', 'src/components/landing.tsx'].map(read).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    ok(!/\bsteal\b/i.test(ui), 'no "steal" in the app or landing copy (founder ad-safe rule; the empty Videos screen said "Steal a hook")');
  }
  {
    const css = read('src/app/globals.css');
    const kf = css.slice(css.indexOf('@keyframes scanline'), css.indexOf('@keyframes scanline') + 200);
    ok(/transform: translateY\(calc\(-50% - 3rem\)\)/.test(kf) && /transform: translateY\(calc\(50% \+ 3rem\)\)/.test(kf) && !/\btop:/.test(kf), 'scan light moves with transform, never top (no layout work every frame)');
    ok(/\.scanline \{ visibility: hidden; \}/.test(css) && ['src/components/generate-progress.tsx', 'src/components/script-section.tsx'].every((f) => read(f).includes('<span aria-hidden className="scanline absolute inset-0" />')), 'scan light: full-box band in both places; hidden under less motion');
  }
  // edw* 2026-12-31: the computer screen's tiles looked tappable and did nothing (10 taps on "Add your app demo").
  const comp = wiz.slice(wiz.indexOf('function Computer('));
  ok(/<button key=\{label\} type="button" onClick=\{\(\) => \{ setTapped\(label\); requestAnimationFrame\(\(\) => note\.current\?\.scrollIntoView\(\{ block: "nearest" \}\)\); \}\}/.test(comp) && !/<div key=\{label\}/.test(comp), 'computer screen: every tile is a button that answers a tap and scrolls the answer into view (Codex)');
  ok(/\$\{tapped\} works on your computer, not on the phone yet\./.test(comp) && /<p ref=\{note\} role="status" className=\{tapped \? /.test(comp) && !/\{tapped && \(/.test(comp), 'computer screen: a tapped tile says it works on the computer, in a status line that is always mounted (Codex)');
  ok(/Open the link we emailed you on your computer\./.test(comp) && /We're emailing you the link now\. Open it on your computer\./.test(comp) && /Email yourself the link below, then open it on your computer\./.test(comp), 'computer screen: the tile note points at the emailed link, the one being sent, or at sending it (Codex)');
  assert.equal(checks, 164);
  console.log(`phone-version-checks: ${checks} checks pass`);
})().catch((e) => { console.error(e); process.exit(1); });
