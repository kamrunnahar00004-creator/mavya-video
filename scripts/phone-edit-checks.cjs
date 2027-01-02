// Founder 2027-01-02 (batch B): clip tools become Replace (Redo inside it for the hook), Edit (Brightness, Contrast,
// Color, Warmth, Zoom, Rotate, Fit, Flip), Split, Speed, Delete. Rotate turns the picture clockwise first (before the
// cover crop, flip and zoom) in the preview, the browser export and the server export. Fit shows the whole picture.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
const adjust = load('src/lib/adjust.ts'), L = load('src/lib/layers.ts');
const src = fs.readFileSync('src/components/phone-editor.tsx', 'utf8');
// The Edit panel is its own chunk (speed budget: the editor's shared chunks stay as before).
const panel = fs.readFileSync('src/components/phone-edit-panel.tsx', 'utf8');
const preview = fs.readFileSync('src/components/run-preview.tsx', 'utf8');
const desk = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
const bex = fs.readFileSync('src/lib/browser-export.ts', 'utf8');
const route = fs.readFileSync('src/app/api/runs/[id]/export/route.ts', 'utf8');
const valid = fs.readFileSync('src/lib/server/run-validation.ts', 'utf8');
const files = fs.readFileSync('src/lib/my-files.ts', 'utf8');
const view = fs.readFileSync('src/components/run-view.tsx', 'utf8');
let n = 0; const check = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`phone-edit: ${name}`); throw e; } };
const J = (x) => JSON.stringify(x);

check('rotOf: only 0 / 90 / 180 / 270, clockwise, any old value folded in', () => {
  assert.equal(adjust.rotOf(undefined), 0); assert.equal(adjust.rotOf({ rotate: 90 }), 90);
  assert.equal(adjust.rotOf({ rotate: 450 }), 90); assert.equal(adjust.rotOf({ rotate: -90 }), 270); assert.equal(adjust.rotOf({ rotate: 100 }), 90);
  assert.equal(adjust.NO_ADJUST.rotate, 0);
  assert.equal(adjust.isAdjusted({ rotate: 90 }), true);
});
check('turned shape: 90 / 270 swap the sides, 180 keeps them', () => {
  assert.equal(adjust.turnedRatio(16 / 9, 90), 9 / 16); assert.equal(adjust.turnedRatio(16 / 9, 180), 16 / 9); assert.equal(adjust.turnedRatio(2, 270), 0.5);
});
check('turnBox: on its side the video is the box turned (it covers the box after the turn)', () => {
  assert.equal(adjust.turnBox(0, 0.5625), undefined);
  assert.equal(J(adjust.turnBox(180, 0.5625)), J({ transform: 'rotate(180deg)' }));
  const b = adjust.turnBox(90, 9 / 16);
  // 9:16 frame: the element is 16:9 of the frame's size, centred, then turned.
  assert.ok(Math.abs(parseFloat(b.width) - 177.7778) < 0.01 && Math.abs(parseFloat(b.height) - 56.25) < 0.01);
  assert.ok(Math.abs(parseFloat(b.left) + 38.8889) < 0.01 && Math.abs(parseFloat(b.top) - 21.875) < 0.01);
  assert.equal(b.transform, 'rotate(90deg)'); assert.equal(b.maxWidth, 'none');
  assert.equal(adjust.turnBox(270, 1).transform, 'rotate(270deg)');
});
check('Fit: the whole picture, as big as fits, centred (wide, tall, same shape)', () => {
  // 16:9 in a 9:16 frame: full width, 31.64% tall, centred.
  const w = L.placeFit(16 / 9); assert.equal(w.w, 100); assert.equal(w.x, 0);
  const wb = L.boxOf(w); assert.ok(Math.abs(wb.h - 31.640625) < 0.02 && Math.abs(wb.y - (100 - wb.h) / 2) < 0.02);
  // A very tall picture (1:4): full height, narrower.
  const t = L.boxOf(L.placeFit(0.25)); assert.ok(Math.abs(t.h - 100) < 0.2 && t.w < 50 && Math.abs(t.x - (100 - t.w) / 2) < 0.02);
  // The frame's own shape fills it.
  const f = L.boxOf(L.placeFit(9 / 16)); assert.ok(Math.abs(f.w - 100) < 0.01 && Math.abs(f.h - 100) < 0.01);
  assert.equal(w.crop, undefined);
});
check('ffmpeg turn filters (helper and server match): clockwise transpose, 180 as both flips', () => {
  assert.equal(J(adjust.turnFilters(90)), J(['transpose=1'])); assert.equal(J(adjust.turnFilters(180)), J(['hflip', 'vflip']));
  assert.equal(J(adjust.turnFilters(270)), J(['transpose=2'])); assert.equal(J(adjust.turnFilters(0)), J([]));
});
check('saved, exported and compared: validation, the export spec, My files plain check', () => {
  assert.match(valid, /optional\(v\.rotate, \(n\) => \[0, 90, 180, 270\]\.includes\(n as number\)\)/);
  assert.equal((route.match(/rotate: rotOf\((a|own)\)/g) ?? []).length, 2);
  assert.match(files, /!look\.flip && !look\.rotate && /);
  // A quarter turn exports from the whole original (the working copy is cut to 9:16), tone-mapped if HDR.
  assert.match(route, /const quarter = s\.editable && s\.parts\.some\(\(p\) => rotOf\(\{ \.\.\.s\.adjust, \.\.\.p\.adjust \}\) % 180 !== 0\);/);
  assert.match(route, /const upload = s\.editable && \(s\.place \|\| quarter\) && s\.id !== "hook"/);
  assert.match(route, /\.\.\.\(upload \? \{ whole: true \} : \{\}\)/);
  assert.match(fs.readFileSync('render/render.mjs', 'utf8'), /const tone = \(pl \|\| seg0\.whole\) && src\?\.hdr \? \[TONEMAP\] : \[\];/);
});
check('an Edit whose clip Undo took away closes (Redo never pops it open)', () => {
  const ed = fs.readFileSync('src/components/phone-editor.tsx', 'utf8');
  assert.match(ed, /if \(to && sheet\?\.kind === "edit" && sheet\.id !== "hook" && !to\.demo\.clips\?\.some\(\(c\) => c\.id === sheet\.id\)\) setSheet\(null\);/);
  assert.ok(/freshEdit\(prev\);\n\s*p\.onRestore\(prev\);/.test(ed) && /freshEdit\(next\);\n\s*p\.onRestore\(next\);/.test(ed));
});
check('computer Place, Crop and Reset all respect a phone turn (no stretched export)', () => {
  // Verification 2027-01-02: a box built from the file's own shape stretched a turned clip in both exports.
  assert.match(desk, /const clipRatio = \(seg: Seg, a: Partial<Adjust> \| undefined = seg\.adjust\) => \{ const r = ratios\[seg\.src \?\? ""\]; return r \? turnedRatio\(r, rotOf\(a\)\) : null; \};/);
  assert.equal((desk.match(/const ratio = clipRatio\(selSeg, selAdj\);/g) || []).length, 2);
  // Reset all keeps a phone turn (no Rotate there; undoing it would leave the box the wrong shape, Codex).
  assert.match(desk, /\{isAdjusted\(\{ \.\.\.value, rotate: 0 \}\) && \(\n\s*<button type="button" onClick=\{\(\) => onChange\(\{ \.\.\.NO_ADJUST, rotate: value\?\.rotate \?\? 0 \}\)\}/);
  assert.match(desk, /open \|\| isAdjusted\(\{ \.\.\.value, rotate: 0 \}\) \? "border-accent/);
});
check('preview, desktop and browser export all turn first (the look sits on the box)', () => {
  assert.match(preview, /const rot = s\.editable \? rotOf\(own\) : 0;/);
  // One tree for every editable clip: a turn, Fit or Reset never swaps the video (no reload, no black flash).
  assert.match(preview, /if \(s\.place \|\| s\.editable\) \{/);
  assert.match(preview, /<div className="absolute" style=\{s\.place \? cropPlacement\(s\.place\) : FULL_PICTURE\}>/);
  assert.match(preview, /\{player\(turnBox\(rot, s\.place \? s\.place\.ratio : FRAME_RATIO\)\)\}/);
  assert.match(desk, /rot \? turnBox\(rot, FRAME_RATIO\) : look/);
  assert.match(desk, /turnedRatio\(v\.videoWidth \/ v\.videoHeight, rotOf\(seg\.adjust\)\)/);
  assert.match(bex, /const rot = \(\(\(track\.rotation \+ turned\) % 360\) \+ 360\) % 360;/);
  assert.match(bex, /const dw = turned % 180 \? track\.displayHeight : track\.displayWidth/);
});
check('phone tools: clip Replace, Edit, Split, Speed, Delete; hook Replace (Make it again inside), Edit, Speed', () => {
  assert.match(src, /label: "Replace", lead: true, on: \(\) => openFiles\(seg\.id, "phone"\) \},\n\s*\{ icon: SlidersHorizontal, label: "Edit", on: \(\) => openEdit\(seg\.id\) \},\n\s*\{ icon: SplitSquareHorizontal, label: "Split"/);
  assert.match(src, /label: "Edit", on: \(\) => openEdit\("hook"\)/);
  assert.doesNotMatch(src, /label: "Redo"/);
  assert.match(src, /name="Make it again" sub="Same hook and face, made again" on=\{\(\) => setSheet\(\{ kind: "redo" \}\)\}/);
  for (const w of ['Brightness', 'Contrast', 'Color', 'Warmth', 'Zoom']) assert.match(panel, new RegExp(`label: "${w}", icon: `));
  for (const w of ['Rotate', 'Fit', 'Flip']) assert.match(panel, new RegExp(`className="h-5 w-5" />${w}</button>`));
});
check('Edit: one undo step per visit, merged changes, Undo starts it again, Fit follows a turn', () => {
  assert.match(src, /const once = \(fn: \(\) => void\) => \{ if \(editSnap\.current\) return fn\(\); editSnap\.current = true; act\(fn\); \};/);
  assert.match(src, /const before = adjustOf\(s\);\n\s*const next = \{ \.\.\.before, \.\.\.patch \};/);
  assert.match(src, /const freshEdit = \(to\?: Snap\) => \{\n    editSnap\.current = false; editLive\.current = \{\}; editBase\.current = \{\}; editGen\.current\+\+;/);
  assert.match(src, /freshEdit\(prev\);\n\s*p\.onRestore\(prev\);/);
  assert.match(src, /freshEdit\(next\);\n\s*p\.onRestore\(next\);/);
  // Rotate never waits (fast taps all count); a fitted box takes the other shape; Fit drops a late answer.
  assert.match(src, /adjustNow\(s, \{ rotate \}, pl \? \(\) => p\.onFit\(s\.id, placeFit\(1 \/ pl\.ratio\)\) : undefined\);/);
  assert.doesNotMatch(src.slice(src.indexOf('const rotateSeg'), src.indexOf('const fitSeg')), /await/);
  assert.match(src, /if \(gen !== editGen\.current\) return;/);
  // Pieces cut on the computer get the change; a moving zoom is not a dead slider; another clip moves Edit to it.
  assert.match(src, /p\.onPieceAdjust\(s\.id, part\.id, next\);/);
  assert.match(panel, /This zoom moves\. Change it on a computer\./);
  assert.match(src, /const EditPanel = dynamic\(\(\) => import\("@\/components\/phone-edit-panel"\)/);
  assert.match(src, /if \(id\) \{ freshEdit\(\); setSheet\(\{ kind: "edit", id \}\); return; \}/);
  assert.match(view, /onPieceAdjust=\{livePieceAdjust\}/);
  // Codex pass 2: a piece's own moving zoom or look counts; the desktop fullscreen keeps one video element.
  assert.match(src, /moving=\{editSeg\.parts\.some\(\(_, k\) => fullAdjust\(pieceAdjust\(editSeg, k\)\)\.keys\.length > 0\)\}/);
  assert.match(src, /changed=\{Boolean\(editSeg\.place\) \|\| editSeg\.parts\.some\(\(_, k\) => looksChanged\(pieceAdjust\(editSeg, k\)\)\)\}/);
  assert.match(desk, /const wrapped = boxed \|\| Boolean\(rot\);/);
  assert.match(desk, /return \(\) => \{ cancelAnimationFrame\(raf\); if \(t0\) t0\.style\.transform = ""; \};/);
  assert.match(view, /onFit=\{livePlace\}/);
});

check('phone Volume (founder 2027-01-02): a Volume row in Edit for a shot, 0 to 100%, Mute, none on the silent hook', () => {
  // A 7th tool button did not fit a 320 px phone (measured: 43 px each, "Replace" needs 46 px), so it lives in Edit.
  assert.doesNotMatch(src, /label: "Volume"/);
  // Step 1 like the computer (a 5% step moved a level set there, Codex).
  assert.match(panel, /<input type="range" min=\{0\} max=\{100\} step=\{1\} value=\{vol\} aria-label="Volume"/);
  assert.match(panel, /onClick=\{\(\) => \(vol === 0 \? setVolume\(unmuteTo\) : setVolume\(0, vol\)\)\}/);
  assert.match(panel, /aria-label=\{vol === 0 \? "Unmute" : "Mute"\}/);
  // Unmute's level: this shot's level at Mute or the slider's last above 0; Undo / Redo never change it; another shot
  // gets 100 (Codex passes 1 and 2).
  assert.match(panel, /const setVolume = \(v: number, keep = v\) => \{ if \(keep > 0\) setLoud\(\(m\) => \(\{ \.\.\.m, \[sound\?\.id \?\? ""\]: keep \}\)\); onChange\(\{ volume: v \}\); \};/);
  // One per clip, by id (a name moves on a reorder): a change on Shot 2 keeps Shot 1's (Codex passes 3 and 4).
  assert.match(panel, /const unmuteTo = loud\[sound\?\.id \?\? ""\] \?\? 100;/);
  assert.doesNotMatch(panel, /loud\[name\]|\[name\]: keep/);
  assert.match(panel, /\{sound && \(/);
  assert.match(panel, /\{sound\?\.mixed \? "Mixed" : `\$\{vol\}%`\}/);
  assert.match(src, /sound=\{editSeg\.id === "hook" \? null : soundOf\(editSeg\)\}/);
  // What each piece really plays at: a piece muted on the computer never shows as 100% (Codex).
  assert.match(src, /const vs = s\.parts\.map\(\(_, k\) => fullAdjust\(pieceAdjust\(s, k\)\)\.volume\);\n\s*return \{ id: s\.id, v: vs\.length \? Math\.max\(\.\.\.vs\) : fullAdjust\(s\.adjust\)\.volume, mixed: new Set\(vs\)\.size > 1 \};/);
  // It goes through adjustNow: live, one undo step per visit, and onto pieces cut on the computer.
  assert.match(src, /onChange=\{\(patch\) => adjustNow\(editSeg, patch\)\}/);
  // The same 0 to 100 the computer editor, the save check and both exports use.
  assert.equal(adjust.ADJUST_ROWS.find((r) => r.key === 'volume').max, 100);
  assert.match(valid, /volume: \[0, 100\]/);
  assert.match(route, /volume: s\.editable \? a\.volume \/ 100 : 0,/);
  assert.match(route, /return \{ start: p\.start, end: p\.end, volume: own\.volume \/ 100,/);
  assert.match(preview, /volume=\{now && s\.editable \? fullAdjust\(own\)\.volume \/ 100 : 0\}/);
  assert.match(bex, /const volume = own\.volume \?\? seg\.volume;\n\s*if \(volume <= 0\) continue;/);
  assert.match(bex, /mix\[c\]\[at \+ i\] \+= part\[c\]\[i\] \* volume;/);
  // Plain words, no dashes.
  assert.doesNotMatch(panel.slice(panel.indexOf('{sound && (')), /[\u2013\u2014]/);
});

(async () => {
  // The server export, for real: a wide clip with a red corner at its top left, turned. Clockwise 90: the corner
  // goes top right; 180: bottom right; 270: bottom left (as CSS rotate() and the browser shader turn it).
  const { plan, countArgs, countFrames, stepArgs, turn } = await import(path.join(process.cwd(), 'render/render.mjs'));
  assert.equal(J(turn(90)), J(adjust.turnFilters(90))); assert.equal(J(turn(-90)), J(adjust.turnFilters(270))); n++;
  const ff = path.join(process.cwd(), 'node_modules/ffmpeg-static/ffmpeg');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-edit-'));
  try {
    execFileSync(ff, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=640x360:r=30:d=1', '-vf', 'drawbox=x=0:y=0:w=120:h=120:c=red:t=fill,format=yuv420p', '-c:v', 'libx264', '-crf', '10', '-preset', 'veryfast', `${dir}/wide.mp4`]);
    // 180 keeps the shape: a tall clip, so the frame shows all of it.
    execFileSync(ff, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=360x640:r=30:d=1', '-vf', 'drawbox=x=0:y=0:w=120:h=120:c=red:t=fill,format=yuv420p', '-c:v', 'libx264', '-crf', '10', '-preset', 'veryfast', `${dir}/tall.mp4`]);
    const W = 360, H = 640;
    const at = (buf, x, y) => { const i = (y * W + x) * 3; return [buf[i], buf[i + 1], buf[i + 2]]; };
    const red = (p) => p[0] > 180 && p[1] < 80 && p[2] < 80;
    for (const [rot, corner] of [[90, 'tr'], [180, 'br'], [270, 'bl']]) {
      const spec = { width: W, height: H, fps: 30, total: 1, segments: [{ url: 'x', gap: 0, speed: 1, volume: 0, look: { rotate: rot }, pieces: [{ start: 0, end: 1 }] }], sounds: [], overlays: [] };
      const step = plan(spec)[0], file = rot === 180 ? { file: `${dir}/tall.mp4`, hasAudio: false, duration: 1, width: 360, height: 640, hdr: false } : { file: `${dir}/wide.mp4`, hasAudio: false, duration: 1, width: 640, height: 360, hdr: false };
      execFileSync(ff, countArgs(spec, step, file, `${dir}/count.txt`));
      const args = stepArgs(spec, step, file, `${dir}/p${rot}.mkv`, countFrames(fs.readFileSync(`${dir}/count.txt`, 'utf8')), undefined);
      execFileSync(ff, args);
      const buf = execFileSync(ff, ['-v', 'error', '-i', `${dir}/p${rot}.mkv`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 24 });
      // Turned, each clip is tall (360x640), the frame's own shape: nothing cropped, the corner stays whole.
      const spots = { tl: at(buf, 10, 10), tr: at(buf, W - 10, 10), bl: at(buf, 10, H - 10), br: at(buf, W - 10, H - 10) };
      check(`server export turned ${rot}: the red corner is ${corner}, no other corner`, () => {
        for (const [k, p] of Object.entries(spots)) assert.equal(red(p), k === corner, `${k} ${p}`);
      });
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  // The server export, for real: a clip's own sound at 100%, 50% and 0% (Volume in phone Edit).
  const vdir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-volume-'));
  try {
    const { pieceHasSound } = await import(path.join(process.cwd(), 'render/render.mjs'));
    execFileSync(ff, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=360x640:r=30:d=1', '-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', `${vdir}/clip.mp4`]);
    execFileSync(ff, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=1', '-ac', '2', '-ar', '48000', '-f', 'f32le', `${vdir}/sound.f32`]);
    const file = { file: `${vdir}/clip.mp4`, hasAudio: true, duration: 1, width: 360, height: 640, hdr: false };
    const rms = (vol, own) => {
      const spec = { width: 360, height: 640, fps: 30, total: 1, segments: [{ url: 'x', gap: 0, speed: 1, volume: vol, look: null, pieces: [{ start: 0, end: 1, ...(own === undefined ? {} : { volume: own }) }] }], sounds: [], overlays: [] };
      const step = plan(spec)[0];
      const has = pieceHasSound(spec, step, file);
      execFileSync(ff, countArgs(spec, step, file, `${vdir}/count.txt`));
      const out = `${vdir}/v${vol}-${own}.mkv`;
      execFileSync(ff, stepArgs(spec, step, file, out, countFrames(fs.readFileSync(`${vdir}/count.txt`, 'utf8')), has ? `${vdir}/sound.f32` : undefined));
      const raw = execFileSync(ff, ['-v', 'error', '-i', out, '-vn', '-f', 'f32le', '-ac', '1', '-ar', '48000', '-'], { maxBuffer: 1 << 24 });
      const f = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
      let sq = 0; for (const x of f) sq += x * x;
      return { has, rms: Math.sqrt(sq / Math.max(1, f.length)) };
    };
    const full = rms(1), half = rms(0.5), none = rms(0), piece = rms(1, 0.25);
    check('server export: Volume 50% halves the clip sound, 0% is silent, a piece keeps its own level', () => {
      assert.ok(full.has && full.rms > 0.05, `full ${full.rms}`);
      assert.ok(Math.abs(half.rms / full.rms - 0.5) < 0.03, `half ${half.rms / full.rms}`);
      assert.ok(!none.has && none.rms < 1e-4, `none ${none.rms}`);
      assert.ok(Math.abs(piece.rms / full.rms - 0.25) < 0.03, `piece ${piece.rms / full.rms}`);
    });
  } finally { fs.rmSync(vdir, { recursive: true, force: true }); }
  // Memory check (founder 2027-01-02): the phone harness keeps a long edit session page that fails when memory,
  // page parts or listeners keep growing once garbage is cleared.
  check('phone harness has the long edit session memory page', () => {
    const shots = fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8');
    assert.ok(shots.includes('["edit-heap"') && shots.includes('sel.startsWith("heap:")') && shots.includes('HeapProfiler.collectGarbage') && shots.includes('Memory.getDOMCounters') && shots.includes('did not make every edit') && shots.includes('could not clear garbage') && shots.includes("return 'all'"));
    assert.ok(fs.readFileSync('scripts/browser/phone.sh', 'utf8').includes('cccc-4ccc-8ccc-ccccccccccc'));
  });
  // Pages that change a reel use their own copy per phone size (a MATRIX run saw another size's edits, 2027-01-02).
  check('phone pages that change a reel use a per-size copy', () => {
    const shots = fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8'), sh = fs.readFileSync('scripts/browser/phone.sh', 'utf8');
    for (const page of ['edit-drag-trim', 'edit-drag-undo', 'edit-reorder', 'edit-reorder-hold', 'edit-reorder-touch', 'edit-reorder-swipe', 'edit-kind', 'edit-kind-web', 'edit-heap', 'edit-rotate', 'edit-adjust', 'edit-adjust-undo', 'edit-rotate-fast', 'edit-volume', 'edit-volume-redo']) {
      const m = new RegExp(`\\["${page}", "([^"]+)"`).exec(shots);
      assert.ok(m && m[1].endsWith('{n}'), `${page} uses a per-size reel`);
    }
    assert.ok(sh.includes('[f"d00{j}-4d00-8d00-d000000000{j}" for j in range(1, 7)]') && sh.includes('"6601-4660-8660-66000000000"') && sh.includes('"6602-4660-8660-66000000000"') && sh.includes('"eeee-4eee-8eee-eeeeeeeeeee"') && sh.includes('"ffff-4fff-8fff-fffffffffff"'));
  });
  // The white line goes anywhere (founder 2027-01-02): ruler tap jumps, the white dot drags (same scroll rule).
  check('timeline line: tap the ruler to jump, drag the white dot to move', () => {
    const ed = fs.readFileSync('src/components/phone-editor.tsx', 'utf8');
    assert.ok(ed.includes('<div data-ruler className="relative h-[22px] cursor-pointer"'));
    assert.match(ed, /const x = e\.clientX - inner\.getBoundingClientRect\(\)\.left - half;\n\s*fromScroll\.current = false;\n\s*onScrub\(Math\.min\(Math\.max\(x \/ PX, 0\), Math\.max\(total - 0\.001, 0\)\)\);/);
    assert.ok(ed.includes('aria-label="Drag to move the white line"') && ed.includes('el.scrollLeft = g.s0 + (e.clientX - g.x0);') && ed.includes('onClick={onRulerTap}'));
    // Past the end the time stops changing: never a stuck flag that skips the next jump (Codex).
    assert.equal((ed.match(/if \(Math\.abs\(t - time\) < 1e-6\) return;\n\s*fromScroll\.current = true;\n\s*onScrub\(t\);/g) || []).length, 2);
    assert.ok(ed.includes('e.preventDefault(); fromScroll.current = false; onScrub(Math.min(Math.max(time + (e.key'));
    const shots = fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8');
    assert.ok(shots.includes('["edit-line-ruler"') && shots.includes('["edit-line-drag"'));
  });
  // D0 (Codex 2027-01-02): Split keeps the piece's own look and zoom keyframes on both halves, and splits the stored
  // layers (a layer trimmed out of view survives).
  check('split: both halves keep a piece look + keys; stored layers split, hidden one kept', () => {
    const E = load('src/lib/edit.ts', { '@/lib/adjust': adjust, '@/lib/layers': L });
    const look = { brightness: 20, keys: [{ t: 2, zoom: 10, panX: 0, panY: 0 }, { t: 6, zoom: 40, panX: 0, panY: 0 }] };
    const lay = (id, at, end) => ({ id, kind: 'image', mediaId: 'a1b2c3d4-0000-4000-8000-000000000000', at, end, from: 0, x: 0, y: 0, w: 50, h: 50 });
    const run = { hook: { mode: 'avatar', text: '', clip: null, removed: true }, demo: { clip: null, frame: 'none', mode: 'clips', clips: [
      { id: 'c1', label: 'Demo', mediaId: 'm', seconds: 10, start: 0, end: 4, parts: [{ id: 'pa', start: 0, end: 4, adjust: look }], layers: [lay('l1', 1, 3), lay('l2', 5, 7)] }] } };
    const out = E.splitDemoClip(run, 'c1', 2, 'c2', 'pb').demo.clips;
    const pieces = (c) => E.partsOf(c);
    assert.deepEqual(pieces(out[0])[0].adjust, look, 'first half keeps the look');
    assert.deepEqual(pieces(out[1])[0].adjust, look, 'second half keeps the look and keyframes');
    assert.equal(J([pieces(out[1])[0].start, pieces(out[1])[0].end]), J([2, 4]));
    const ids = (c) => (c.layers ?? []).map((l) => [l.id, l.at, l.end]);
    assert.equal(J(ids(out[0])), J([['l1', 1, 2]]));
    assert.ok(ids(out[1]).some(([id, at, end]) => id === 'l2' && at === 3 && end === 5), 'a layer past the clip end is kept: ' + J(ids(out[1])));
    // A styled clip never cut before (its one piece is "p0"): both halves still keep the look (Codex).
    const plain = { ...run, demo: { ...run.demo, clips: [{ ...run.demo.clips[0], parts: [{ id: 'p0', start: 0, end: 4, adjust: look }] }] } };
    const two = E.splitDemoClip(plain, 'c1', 2, 'c2', 'pb').demo.clips;
    assert.deepEqual([pieces(two[0])[0].adjust, pieces(two[1])[0].adjust], [look, look]);
    assert.equal(E.storeParts([{ id: 'p0', start: 0, end: 2 }]).parts, undefined, 'a plain single piece still stores no list');
  });
  // D0 (Codex 2027-01-02): a clip-wide Edit on a clip whose pieces have their own looks keeps their difference.
  check('piece looks: clip edit shifts own looks by the same amount, inherited stays inherited', () => {
    const before = { brightness: 0, contrast: 5 };
    const piece = { brightness: 20, warmth: -10 };
    assert.equal(J(adjust.pieceLook(piece, { brightness: 10 }, before)), J({ brightness: 30, warmth: -10 }), 'moves by +10, not set to 10');
    assert.equal(J(adjust.pieceLook(piece, { contrast: 15 }, before)), J(piece), 'a look the piece does not hold stays inherited');
    assert.equal(adjust.pieceLook({ brightness: 45 }, { brightness: 20 }, before).brightness, 50, 'clamped to the slider range');
    assert.equal(J(adjust.pieceLook(piece, { rotate: 90, flip: true, volume: 40 }, before)), J({ ...piece, rotate: 90, flip: true, volume: 40 }), 'turn, flip, volume: one value for the whole clip');
    const keyed = { zoom: 10, keys: [{ t: 1, zoom: 30, panX: 0, panY: 0 }] };
    assert.equal(J(adjust.pieceLook(keyed, { brightness: 5 }, before).keys), J(keyed.keys), 'zoom keyframes survive an unrelated edit');
    assert.ok(src.includes('const step = pieceStep(editBase.current[k], cur, patch, before);') && src.includes('piecesTo(s, patch, outright ? null : before)'), 'the phone uses the shared rule');
    // Consecutive slider moves in one visit: +20 (45 clamps at 50), then back to 0 gives 45 again; contrast after keeps it.
    let st = adjust.pieceStep(undefined, { brightness: 45 }, { brightness: 20 }, { brightness: 0 });
    assert.equal(st.next.brightness, 50);
    st = adjust.pieceStep(st.visit, st.next, { brightness: 0 }, { brightness: 20 });
    assert.equal(st.next.brightness, 45, 'back to the old value, not 30');
    st = adjust.pieceStep(st.visit, st.next, { contrast: 10 }, { brightness: 0 });
    assert.equal(J([st.next.brightness, st.next.contrast]), J([45, undefined]));
    // From the visit's start, not the live value: past the limit and back gives the old value (Codex).
    assert.equal(adjust.pieceLook({ brightness: 45 }, { brightness: 0 }, { brightness: 0 }).brightness, 45);
    assert.ok(src.includes('editBase.current[k] = step.visit;') && src.includes('editLive.current = {}; editBase.current = {};'));
    assert.ok(src.includes('fit={Boolean(editSeg.place) && !customPlace(editSeg.place)}'), 'Fit is not lit on a hand-made crop');
  });
  // D0 (Codex 2027-01-02): Turn / Fit / Reset on a place cropped or moved on the computer replace it with the whole
  // picture, say so, are one undo step (the place lives in the run snapshot), and Reset zeroes every piece's look.
  check('custom place: one shared rule, a toast on Turn / Fit / Reset, Undo restores, Reset outright', () => {
    const fit = L.placeFit(16 / 9);
    assert.equal(L.customPlace(undefined), false);
    assert.equal(L.customPlace(fit), false, 'a plain Fit is not custom');
    assert.equal(L.customPlace({ ...fit, x: fit.x + 10 }), true, 'moved');
    assert.equal(L.customPlace({ ...fit, w: fit.w - 20 }), true, 'resized');
    assert.equal(L.customPlace({ ...fit, crop: [0.1, 0, 0, 0] }), true, 'cropped');
    assert.ok(src.includes('if (customPlace(pl)) setToast("Turned. The whole clip shows now.");'));
    // Fit shows the whole picture (never back to full screen, which cuts a wide clip); Reset says full screen (Codex).
    assert.ok(src.includes('setToast("The whole clip shows now.");\n      return once(() => p.onFit(s.id, placeFit(pl.ratio)));'));
    assert.ok(src.includes('adjustNow(s, patch, s.place ? () => p.onFit(s.id, undefined) : undefined, true);\n    if (customPlace(s.place)) setToast("Reset. Back to full screen.");'));
    assert.ok(src.includes('next = { ...cur, ...patch };\n        delete editBase.current[k];'), 'Reset sets pieces outright');
    const shots = fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8');
    assert.ok(shots.includes('["edit-place-undo"') && shots.includes('["edit-place-reload"'), 'a real browser run: Fit, Undo, reload');
    assert.match(src, /return \{ hook: r\.hook, demo: r\.demo, texts: x,/, 'Undo snapshots hold the clips, so their place comes back');
    assert.ok(!/Math\.abs\(boxOf\(pl\)\.x/.test(src), 'no second copy of the rule in the phone editor');
  });
  // Live messy test 2027-01-02: a phone turned sideways (844 px wide) left the editor for "Your hook is ready". The
  // studio now asks "is this a phone, held either way"; /start keeps the width rule. Editor sheets get a plain X.
  check('sideways phone stays in the editor; editor sheets have a close X, /start sheets unchanged', () => {
    const use = fs.readFileSync('src/lib/use-phone.ts', 'utf8');
    assert.ok(use.includes('export const PHONE_QUERY = "(max-width: 47.99rem)";'), 'the width rule is unchanged');
    // The device screen decides, not the window: a tablet or touch laptop with a short window is not a phone (Codex).
    assert.ok(use.includes('(window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 768)'));
    assert.ok(src.includes('[@media(orientation:landscape)_and_(pointer:coarse)_and_(max-height:500px)]:flex') && src.includes('Turn your phone upright'), 'sideways: asks to turn it back');
    assert.ok(use.includes('window.addEventListener("resize", change);'), 'a foldable opening is read again');
    const shots = fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8');
    assert.ok(shots.includes('["edit-turn-phone"') && shots.includes('if (sel.startsWith("view:")) {'), 'a real browser turn');
    assert.ok(view.includes('const phoneWidth = usePhoneDevice();') && !view.includes('usePhoneWidth'), 'the studio uses the device rule');
    for (const f of ['src/components/phone-next.tsx', 'src/components/runs-list.tsx']) assert.ok(!fs.readFileSync(f, 'utf8').includes('usePhoneDevice'), f + ' keeps the width rule');
    const hook = fs.readFileSync('src/components/phone-hook-step.tsx', 'utf8');
    assert.ok(hook.includes('x = false }') && hook.includes('aria-label={`Close ${title}`}'));
    assert.equal((src.match(/<Sheet x /g) || []).length, 5, 'every editor sheet has the X');
    for (const f of ['src/components/phone-hook-step.tsx', 'src/components/phone-face-step.tsx', 'src/components/phone-generate.tsx']) assert.ok(!/<Sheet x /.test(fs.readFileSync(f, 'utf8')), f + ': /start sheets unchanged');
  });
  // Desktop plan D0 safety net: the computer matrix (7 sizes, 767/768 and 1023/1024 edges, zoom 125%) checks the real
  // page size; speed-ab has a hard 411 KB script ceiling and times the phone editor; a turn mid-edit keeps everything.
  check('D0 harness: desktop matrix sizes, real viewport, speed ceiling, phone editor timing, turn mid-edit', () => {
    const shots = fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8');
    for (const d of ['"d1024", 1024, 768', '"d2560", 2560, 1440', '"e767", 767, 900', '"e768", 768, 900', '"e1023", 1023, 768', '"z125", 1152, 720, 1.25']) assert.ok(shots.includes(d), d);
    assert.ok(shots.includes('if (iw !== W || ih !== H || pr !== DZ) say(`phone: ${name} page is ${iw} x ${ih} at ${pr}x, asked ${W} x ${H} at ${DZ}x`)'), 'the page is really the size and zoom asked');
    assert.ok(shots.includes('if (DESKTOP) await send("Emulation.setDeviceMetricsOverride", { width: vw, height: vh, deviceScaleFactor: DZ, mobile: false });'), 'a computer resize stays a computer');
    assert.ok(shots.includes('String((k % 6) + 1)') && fs.readFileSync('scripts/browser/phone.sh', 'utf8').includes('set DESK_STRICT=${DESK_STRICT:-}'));
    assert.ok(!shots.includes('{ width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }'), 'no forced 1440 x 900');
    assert.ok(shots.includes('["desk-home"') && shots.includes('["desk-editor"') && shots.includes('["edit-turn-busy"'));
    const ab = fs.readFileSync('scripts/browser/speed-ab.mjs', 'utf8');
    assert.ok(ab.includes('const CEIL = { jsKB: Number(process.env.JS_CEIL_KB ?? 411) };') && ab.includes('async function phoneRun(base)') && ab.includes('phoneEdMs: [1.25, 200], phoneJsKB: [1.15, 40]'));
    assert.ok(ab.includes("(await ev(`/Edit your reel/.test(document.body.innerText)`))) return { ms: null, kb: null };"), 'an editor already open fails the run');
    assert.ok(fs.readFileSync('package.json', 'utf8').includes('node scripts/old-reel-roundtrip-checks.cjs'), 'old reel round trip runs in npm test');
  });
  // Desktop plan D1: the computer home is the phone home laid out wide, behind ?newdesk=1 until D6 (live computer users
  // keep the old screens). The flag is per browser; phones never read it and keep their own home untouched.
  check('D1: new computer home behind ?newdesk=1, phone home unchanged', () => {
    const mk = (search, stored) => { const m = new Map(stored ? [['mavya-new-desktop', stored]] : []); return { URLSearchParams, window: { location: { search } }, localStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }, m }; };
    const flag = (g) => load('src/lib/desk-flag.ts', { react: { useSyncExternalStore: () => false } }, {}, g);
    let g = mk('?newdesk=1'); assert.equal(flag(g).readNewDesktop(), true); assert.equal(g.m.get('mavya-new-desktop'), '1');
    g = mk('', '1'); assert.equal(flag(g).readNewDesktop(), true, 'remembered in this browser');
    g = mk('?newdesk=0', '1'); assert.equal(flag(g).readNewDesktop(), false, '?newdesk=0 turns it off');
    g = mk('?x=1'); assert.equal(flag(g).readNewDesktop(), false, 'off by default');
    assert.equal(flag({ URLSearchParams, window: { location: { search: '' } }, localStorage: { getItem() { throw Error('blocked'); } } }).readNewDesktop(), false, 'blocked storage stays off');
    const list = fs.readFileSync('src/components/runs-list.tsx', 'utf8'), home = fs.readFileSync('src/components/phone-home.tsx', 'utf8');
    assert.ok(list.includes('{phone || newDesk ? <PhoneHome wide={!phone} '), 'phones always get the phone home, computers only with the flag');
    assert.ok(home.includes('const shown = wide ? "" : "md:hidden";') && home.includes('data-phone-home={wide ? "wide" : ""}'));
    assert.ok(home.includes('grid-cols-[repeat(auto-fill,minmax(150px,1fr))]'), 'covers never shrink below 150 px');
    assert.ok(home.includes('<span className="absolute right-1.5 top-1.5"><ReelMenu dark run={r} ') && !home.includes('top-1.5 z-10"><ReelMenu dark run={r} '), 'a card menu is never covered by the next card');
    const shots = fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8');
    assert.ok(shots.includes('["desk-home-new", "/studio?newdesk=1"'), 'a real browser page for it');
  });
  // Desktop plan D2: with the flag, a computer walks the phone's 4 steps (no 6 tabs); the flow follows the flag, the layout
  // follows the screen. Wide pieces read WideCtx, which only PhoneWizard provides, so /start and phones never change.
  check('D2: computer steps = phone steps behind the flag, wide layout only through WideCtx', () => {
    assert.ok(view.includes('const newFlow = phoneWidth || newDesk;') && view.includes('wide={!phoneWidth}'));
    assert.equal((view.match(/\bphoneWidth\b/g) || []).length, 5, 'phoneWidth only picks the layout (definition, comment, newFlow, shell, wide)');
    assert.ok(view.includes('const stayOnComputer = (p: number[] | undefined) => (newFlow ? undefined : p);'), 'a step done moves on like a phone');
    assert.ok(view.includes('{newFlow ? (\n        <PhoneWizard'), 'the new flow renders the wizard');
    const wiz = fs.readFileSync('src/components/phone-wizard.tsx', 'utf8'), hk = fs.readFileSync('src/components/phone-hook-step.tsx', 'utf8'), fc = fs.readFileSync('src/components/phone-face-step.tsx', 'utf8');
    assert.ok(wiz.includes('return <WideCtx.Provider value={Boolean(p.wide)}><Wizard {...p} /></WideCtx.Provider>;'), 'one tree either way: crossing 768 px never remounts the steps (Codex)');
    assert.ok(hk.includes('const [opener] = useState(() =>'), 'the opener is read before Close takes focus (Codex)');
    assert.ok(fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8').includes('["desk-wiz-2-preview-focus"'), 'a real browser close gives focus back');
    assert.ok(wiz.includes('const video = screen === 4 || screen === 5;') && wiz.includes('"aspect-[9/16] max-w-full overflow-hidden"'), 'a full video stays phone-shaped');
    const body = wiz.slice(wiz.indexOf('  if (screen === 4) return'), wiz.indexOf('function TopBar('));
    assert.deepEqual([...body.matchAll(/return (?!frame\()(\(|<)[^\n]*/g)].map((m) => m[0].slice(0, 30)), ['return <>{p.editor({ back: () '], 'every step screen is framed; only the editor keeps the card');
    assert.ok(hk.includes('${wide ? "grid-cols-5" : "grid-cols-3"}') && fc.includes('${wide ? "grid-cols-6" : "grid-cols-3"}'));
    assert.ok(hk.includes('className={wide ? "relative flex aspect-[9/16]') && hk.includes('{!wide && <button type="button" autoFocus onClick={close} aria-label="Close"'), 'preview and sheets become centered boxes');
    const ctx = fs.readFileSync('src/components/wide-context.ts', 'utf8');
    assert.ok(ctx.includes('export const WideCtx = createContext(false);'));
    for (const f of fs.readdirSync('src/app/start', { recursive: true }).filter((x) => /\.tsx?$/.test(x))) assert.ok(!fs.readFileSync(path.join('src/app/start', f), 'utf8').includes('WideCtx'), '/start never turns wide: ' + f);
    const shots = fs.readFileSync('scripts/browser/phone-shots.mjs', 'utf8');
    assert.ok(shots.includes('for (const w of ["wiz-1", "wiz-2", "wiz-2-preview", "wiz-2-sort", "wiz-3", "wiz-4-confirm", "wiz-5", "making", "edit-empty"]) {') && shots.includes(`!document.querySelector('[role="tablist"]')`));
    assert.ok(shots.includes('fakeBusy = name0.replace(/^desk-/, "").startsWith("making");') && shots.includes('"wiz-3": `/3 of 4/`'), 'each computer page proves its own step (Codex)');
    assert.ok(hk.includes('if (opener?.isConnected) opener.focus();') && shots.includes('["desk-wiz-2-preview-tab"'), 'the computer preview keeps Tab inside and gives focus back (Codex)');
  });
  console.log(`phone-edit-checks: ${n} checks pass`);
})().catch((e) => { console.error(e); process.exit(1); });
