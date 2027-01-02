// Founder 2027-01-02 (batch E): screenshots into demo shots, "how the biggest apps do that step, copy it exactly".
// One tap spot per screenshot (Arcade / Supademo), a ready look (Control / StoreCut), a slow zoom toward the tap with
// a tap circle (Screen Studio). In code, no AI, no paid call. Each screenshot becomes a normal mp4 clip in the browser,
// so trim, speed, texts and every export path treat it like a filmed clip.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
const S = load('src/lib/screenshot-shot.ts');
const src = fs.readFileSync('src/components/phone-editor.tsx', 'utf8');
const page = fs.readFileSync('src/components/phone-screenshots.tsx', 'utf8');
const lib = fs.readFileSync('src/lib/screenshot-shot.ts', 'utf8');
let n = 0; const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`screenshot-shot: ${name}`); throw e; } };
const spec = (x = {}) => ({ iw: 1170, ih: 2532, tap: { x: 0.5, y: 0.5 }, look: 'plain', len: 2.5, payoff: false, seed: 1, ...x });
const close = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} vs ${b}`);

check('zoom: 1.0 at the start, about 1.12 at the end, 1.6 on the payoff (measured on the top demos)', () => {
  close(S.cameraAt(0, spec()).z, 1);
  close(S.cameraAt(2.5, spec()).z, 1.12);
  close(S.cameraAt(3, spec({ len: 3, payoff: true })).z, 1.6);
  // Smooth: never jumps more than 1% between frames.
  let prev = 1;
  for (let i = 1; i <= S.frames(2.5); i++) { const z = S.cameraAt(i / 30, spec()).z; assert.ok(z - prev < 0.01 && z >= prev); prev = z; }
});
check('the camera moves toward the tap, and the tap circle shows about 40% in', () => {
  const s = spec({ tap: { x: 0.2, y: 0.8 } });
  const r = S.screenRect('plain', s.iw, s.ih);
  const a = S.cameraAt(0, s), b = S.cameraAt(s.len, s);
  assert.ok(b.fx < a.fx && b.fy > a.fy);
  assert.equal(S.cameraAt(0.2, s).ring, null);
  const ring = S.cameraAt(s.len * S.TAP_AT + 0.05, s).ring;
  assert.ok(ring && ring.a > 0.5);
  close(ring.x, r.x + 0.2 * r.w); close(ring.y, r.y + 0.8 * r.h);
  assert.equal(S.cameraAt(s.len * S.TAP_AT + 0.7, s).ring, null);
});
check('tall screenshots fill the frame (plain) or sit in a phone; wide ones are a close-up of the screen', () => {
  const tall = S.screenRect('plain', 1170, 2532);
  assert.ok(tall.w >= S.W - 0.5 && tall.h >= S.H - 0.5);
  const phone = S.screenRect('device', 1170, 2532);
  assert.ok(phone.h < S.H && phone.x > 0);
  const web = S.screenRect('plain', 2880, 1800);
  // Big enough to read on a phone (live reels 2027-01-02: at 44% the laptop words were unreadable).
  assert.ok(web.w > S.W && web.h >= S.H * 0.65 && web.h < S.H * 0.75);
  assert.ok(S.screenRect('device', 2880, 1800).h >= S.H * 0.5);
  const laptop = S.screenRect('device', 2880, 1800);
  assert.ok(laptop.h < web.h);
});
check('a wide plain shot never shows past the screen edge, even with a tap at the very edge', () => {
  for (const x of [0, 1]) {
    const s = spec({ iw: 2880, ih: 1800, tap: { x, y: 0.5 } });
    const r = S.screenRect('plain', s.iw, s.ih);
    for (let i = 0; i <= S.frames(s.len); i++) {
      const c = S.cameraAt(i / 30, s);
      const half = S.W / 2 / c.z;
      assert.ok(c.fx - half >= r.x - 0.5 && c.fx + half <= r.x + r.w + 0.5, `frame ${i}`);
    }
  }
});
check('shot lengths follow the shot they fill: 2 to 3.5 s, the payoff at least 3 s, default 2.5 s', () => {
  assert.equal(S.shotLen(undefined, false), 2.5);
  assert.equal(S.shotLen(1.2, false), 2);
  assert.equal(S.shotLen(6, false), 3.5);
  assert.equal(S.shotLen(2, true), 3);
  assert.equal(S.frames(2.5), 75);
});
check('the drift is small (a hand holding the phone, not shaking)', () => {
  for (let i = 0; i <= 90; i++) { const c = S.cameraAt(i / 30, spec({ len: 3, seed: 3 })); assert.ok(Math.abs(c.rot) <= 0.6 && Math.abs(c.dx) <= 6 && Math.abs(c.dy) <= 6); }
});
check('the clip is a silent 1080x1920 30 fps H.264 mp4, made in the browser (no server, no AI)', () => {
  assert.match(lib, /new CanvasSource\(canvas, \{ codec: "avc"/);
  assert.match(lib, /new File\(\[buf\], `\$\{base\}\.mp4`, \{ type: "video\/mp4" \}\)/);
  assert.doesNotMatch(lib, /fetch\(|addAudioTrack/);
  assert.match(lib, /typeof VideoEncoder === "undefined"/);
  // The picture behind a framed shot stays faint (it read as a ghost copy of the screen).
  assert.match(lib, /c\.globalAlpha = 0\.1;/);
});
check('editor: Screenshots on every empty shot; baking runs inside the uploading mark, then the normal upload', () => {
  assert.match(src, /onShots=\{\(id\) => void openShots\(id\)\}/);
  assert.match(src, /onShots=\{\(\) => void openShots\(slotClip\.id\)\}/);
  assert.match(src, />Screenshots<\/button>/);
  assert.match(src, /<input ref=\{shotsInput\} type="file" accept="image\/\*" multiple/);
  // Made clips go through placeVideos: busy marks first, then bake, then upload (Save waits the whole time).
  assert.match(src, /const picked = one \? files\.slice\(0, 1\) : files;\s*const ups = await uploadInOrder\(make \? await make\(picked\) : picked\);/);
  assert.match(src, /setBusy\(mark, true\);\s*try \{\s*const picked/);
  assert.match(src, /void placeVideos\(picks\.map\(\(x\) => x\.file\), id, true, make\);/);
  // A phone that can't make them is told, never stuck.
  assert.match(src, /if \(!\(await canBake\(\)\)\) \{ setToast\(/);
});
check('payoff only on the last shot (one picture for an early shot never pushes in to 1.6)', () => {
  assert.match(src, /const payoff = k === count - 1 && \(count >= 2 \|\| slots\[k\] === clips\[clips\.length - 1\]\?\.id\);/);
});
check('tap page: one tap per screenshot, one look for all, previews drawn by the same code as the clip', () => {
  assert.match(page, /onPointerDown=\{setTap\}/);
  assert.match(page, /drawFrame\(c, img, Math\.min\(t, len\), spec\)/);
  assert.match(page, /prefers-reduced-motion: reduce/);
  assert.match(page, /\{last \? `Make \$\{pics!\.length\} clip/);
  assert.doesNotMatch(page + lib, /[\u2013\u2014]/);
});
check('the tap spot is in view when the circle shows, even at the very edge, on every look and shape (Codex)', () => {
  for (const [iw, ih] of [[1170, 2532], [2880, 1800], [1080, 1080]]) for (const look of ['plain', 'device']) for (const tap of [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0.02, y: 0.97 }, { x: 0.5, y: 0.5 }]) for (const payoff of [false, true]) {
    const s = spec({ iw, ih, look, tap, payoff, len: payoff ? 3 : 2.5 });
    for (let i = 0; i <= S.frames(s.len); i++) {
      const t = i / 30, c = S.cameraAt(t, s);
      if (!c.ring) continue;
      const vx = (c.ring.x - c.fx) * c.z + S.W / 2, vy = (c.ring.y - c.fy) * c.z + S.H / 2;
      assert.ok(vx >= -1 && vx <= S.W + 1 && vy >= -1 && vy <= S.H + 1, `${iw}x${ih} ${look} ${JSON.stringify(tap)} t=${t}: ${vx},${vy}`);
    }
  }
});
check('a tall plain shot never shows past the picture (it covers the frame)', () => {
  for (const tap of [{ x: 0, y: 0 }, { x: 1, y: 1 }]) {
    const s = spec({ tap, payoff: true, len: 3 }), r = S.screenRect('plain', s.iw, s.ih);
    for (let i = 0; i <= 90; i++) { const c = S.cameraAt(i / 30, s); const hx = S.W / 2 / c.z, hy = S.H / 2 / c.z; assert.ok(c.fx - hx >= r.x - 0.5 && c.fx + hx <= r.x + r.w + 0.5 && c.fy - hy >= r.y - 0.5 && c.fy + hy <= r.y + r.h + 0.5); }
  }
});
check('memory: each clip lets go of its picture, canvas and (on failure) encoder before the next (Codex)', () => {
  assert.match(lib, /img\.close\(\);\s*canvas\.width = 0;\s*canvas\.height = 0;/);
  assert.match(lib, /await output\.cancel\(\)\.catch/);
  assert.match(page, /if \(live\) raf = requestAnimationFrame\(tick\)/);
  assert.match(page, /urls\.forEach\(\(u\) => URL\.revokeObjectURL\(u\)\)/);
});
check('the screenshot page opens alone (open sheets share one Back step) and skips shots still uploading (Codex)', () => {
  assert.match(src, /closeThen\(\(\) => setShotPics\(\{ files, id \}\)\);/);
  assert.match(src, /const shotSlots = \(id: string \| null, up: readonly string\[\]\) => \[\.\.\.\(id \? \[id\] : \[\]\), \.\.\.empty\.map\(\(c\) => c\.id\)\.filter\(\(x\) => x !== id && !up\.includes\(x\)\)\];/);
  // While rendering it uses the drawn busy list, never the live ref (React: no refs during render).
  assert.match(src, /plan=\{shotPlan\(shotPics\.id, shotPics\.files\.length, busy\)\}/);
});
console.log(`screenshot-shot-checks: ${n} checks pass`);
