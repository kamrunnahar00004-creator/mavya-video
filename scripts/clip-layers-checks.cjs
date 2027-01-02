// Photos and videos on top of a clip ("Add photos/videos", founder 2026-11-29): the box math (shape kept, crop, presets,
// snapping), timing on the clip's own clock, the saved shape, the timeline, and both export paths' wiring. Offline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
let checks = 0;
const ok = (c, m) => { checks++; assert.ok(c, m); };
const eq = (a, b, m) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), m); };
const near = (a, b, m, tol = 0.02) => { checks++; assert.ok(Math.abs(a - b) <= tol, `${m} (${a} vs ${b})`); };

const L = load('src/lib/layers.ts');
const adjust = load('src/lib/adjust.ts');
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust, '@/lib/layers': L });
const valid = load('src/lib/server/run-validation.ts', { '@/lib/client': { AVATAR_TONES: [['#000', '#fff']] }, '@/lib/layers': L });

const VID = '0f8b2c1e-1111-4222-8333-944455556666.mp4';
const IMG = '0f8b2c1e-1111-4222-8333-944455556667.png';

finish('clip-layers-checks', 174, () => checks, async () => {
  // Adding one: over the whole clip, centred, its own shape.
  const land = L.newLayer({ mediaId: VID, kind: 'video', name: 'screen.mp4', ratio: 16 / 9, seconds: 20 }, 4, 'a');
  eq([land.at, land.end, land.from, land.w], [0, 4, 0, 60], 'a video over a 4 s clip: the whole clip, 60% wide');
  near(L.boxOf(land).h, (60 * 9 / 16) / (16 / 9), 'its height follows its shape (never stretched)');
  near(land.x + land.w / 2, 50, 'centred across');
  near(land.y + L.boxOf(land).h / 2, 50, 'centred down');
  const tall = L.newLayer({ mediaId: IMG, kind: 'image', name: 'p.png', ratio: 9 / 16 }, 3, 'b');
  near(L.boxOf(tall).h, 60, 'a tall photo is no taller than 60% of the frame', 0.1);
  eq(L.newLayer({ mediaId: VID, kind: 'video', name: 'v', ratio: 1, seconds: 2 }, 5, 'c').end, 2, 'a video shorter than the clip shows for its own length');

  // Presets: split screen and full, cropped from the centre to fill exactly.
  const top = L.placePreset(land, 'top');
  const tb = L.boxOf(top);
  eq([tb.x, tb.y, tb.w], [0, 0, 100], 'Top half: the top of the frame, full width');
  near(tb.h, 50, 'Top half: exactly half the height');
  ok(top.crop[0] > 0 && top.crop[0] === top.crop[2] && top.crop[1] === 0, 'a wide video is cut evenly from both sides to fit');
  eq(L.presetOf(top), 'top', 'the Top half button shows as on');
  near(L.boxOf(L.placePreset(land, 'bottom')).y, 50, 'Bottom half starts at the middle');
  const portrait = L.placePreset(L.newLayer({ mediaId: VID, kind: 'video', name: 'v', ratio: 9 / 16 }, 3, 'd'), 'full');
  ok(portrait.crop === undefined && L.presetOf(portrait) === 'full', 'Full: a 9:16 video fills the frame with nothing cut');

  // Moving snaps to the frame's centre and edges; Alt does not.
  const moved = L.moveLayer(land, { x: land.x, y: land.y }, 0.8, 0);
  near(moved.layer.x + moved.layer.w / 2, 50, 'its centre snaps onto the frame centre');
  eq(moved.guides.v, 50, 'with a guide line there');
  const free = L.moveLayer(land, { x: land.x, y: land.y }, 0.8, 0, false);
  near(free.layer.x, land.x + 0.8, 'Alt: no snapping');
  const edge = L.moveLayer(land, { x: land.x, y: land.y }, -19.2, 0);
  eq([edge.layer.x, edge.guides.v], [0, 0], 'its left edge snaps to the frame edge');
  const far = L.moveLayer(land, { x: land.x, y: land.y }, -500, 0);
  ok(far.layer.x + far.layer.w >= far.layer.w * 0.2 - 0.01, 'a fifth of it always stays on screen');

  // Resizing from a corner keeps its shape; the opposite corner stays.
  const big = L.resizeLayer(land, 'se', 10, 0, false).layer;
  near(big.w, 70, 'dragging the corner right makes it wider');
  near(L.boxOf(big).h / big.w, L.boxOf(land).h / land.w, 'same shape');
  eq([big.x, big.y], [land.x, land.y], 'the top left corner stays put');
  const nw = L.resizeLayer(land, 'nw', -10, 0, false).layer;
  near(nw.x + nw.w, land.x + land.w, 'from the top left: the right edge stays');
  ok(L.resizeLayer(land, 'se', -500, 0, false).layer.w >= L.MIN_BOX, 'never smaller than the minimum');

  // Crop: the picture stays where it is, the side moves over it.
  const cl = L.cropLayer(land, 'l', 6);
  near(cl.x, land.x + 6, 'crop left: the left edge moves in');
  near(L.boxOf(cl).h, L.boxOf(land).h, 'crop left: the height stays');
  near(cl.x - cl.crop[0] * (cl.w / (1 - cl.crop[0])), land.x, 'crop left: the picture under it does not move');
  const ct = L.cropLayer(land, 't', 4);
  ok(ct.w === land.w && Math.abs(ct.y - (land.y + 4)) < 0.02 && Math.abs(L.boxOf(ct).h - (L.boxOf(land).h - 4)) < 0.05, 'crop top: the width stays, the top comes down');
  ok(L.cropLayer(land, 'r', -500).crop[2] <= 0.95, 'never cropped away entirely');

  // Timing on the clip's own clock.
  const v = { ...land, at: 1, end: 3, from: 2, seconds: 5 };
  eq(L.retimeLayer(v, { start: 1.5, end: 3.5 }, 4), { ...v, at: 1.5, end: 3.5 }, 'moving it keeps the same frames');
  eq([L.retimeLayer(v, { start: 1.5 }, 4).at, L.retimeLayer(v, { start: 1.5 }, 4).from], [1.5, 2.5], 'trimming its start starts later in its file (frames stay in place)');
  eq(L.retimeLayer(v, { start: -5 }, 4).at, 0, 'its start never goes before the clip');
  eq(L.retimeLayer({ ...v, from: 0.5 }, { start: 0 }, 4).at, 0.5, 'nor before its file\'s first frame');
  eq(L.retimeLayer(v, { end: 9 }, 4).end, 4, 'its end never goes past the clip');
  eq(L.retimeLayer({ ...v, seconds: 3 }, { end: 4 }, 4).end, 2, 'nor past its file\'s end');
  eq(L.cutLayer(v, 2, 'n').map((x) => [x.id, x.at, x.end, x.from]), [['a', 1, 2, 2], ['n', 2, 3, 3]], 'Cut: two halves, the second keeps playing the same frames');
  eq(L.fitLayers([v, { ...v, id: 'z', at: 5, end: 6 }], 2.5).map((x) => [x.id, x.end]), [['a', 2.5]], 'a clip trimmed shorter cuts what is over it; what no longer fits goes');
  near(L.layerFileAt(v, 2.5), 3.5, 'the file time follows the clip time');

  // The timeline carries each clip's layers; a split clip shares them out.
  const run = { hook: { mode: 'avatar', text: '', clip: null, avatarIndex: null, variationIndex: null, generated: { src: '/api/media/x.mp4', seconds: 3, at: 'a' }, layers: [{ ...tall, end: 9 }] }, demo: { clip: null, frame: 'none', clips: [{ id: 'd1', label: 'Demo', mediaId: VID, seconds: 4, start: 0, end: 4, layers: [v] }] } };
  const segs = edit.timeline(run, null);
  eq([segs[0].layers.length, segs[0].layers[0].end, segs[1].layers[0].id], [1, 3, 'a'], 'the hook and each demo clip carry their own, cut to their length');
  // A hook not made yet is not on the timeline (founder 2026-12-03); as a clip (step 4) it carries nothing on top.
  eq(edit.timeline({ ...run, hook: { ...run.hook, generated: undefined } }, null).map((x) => x.id), ['d1'], 'a hook not made yet: the video starts on the demo');
  eq(edit.hookSegment({ ...run, hook: { ...run.hook, generated: undefined } }, null).layers, [], 'a hook not made yet has none');
  const split = edit.splitDemoClip(run, 'd1', 2, 'd2', 'p9').demo.clips;
  eq([split[0].layers.map((x) => [x.at, x.end]), split[1].layers.map((x) => [x.at, x.end, x.from])], [[[1, 2]], [[0, 1, 3]]], 'Split: each half keeps its own part, the second on its own clock');

  // What may be saved.
  ok(valid.validRunPatch({ demo: { clip: null, frame: 'none', clips: [{ id: 'd1', label: 'Demo', mediaId: VID, layers: [v, { ...tall, id: 'p' }] }] } }), 'a valid photo and video are saved');
  ok(!valid.validRunPatch({ demo: { clip: null, frame: 'none', clips: [{ id: 'd1', label: 'Demo', layers: [{ ...v, kind: 'image' }] }] } }), 'a video file saved as a photo is refused');
  ok(!valid.validRunPatch({ hook: { mode: 'avatar', text: '', clip: null, layers: [{ ...v, crop: [0.6, 0, 0.6, 0] }] } }) && !valid.validRunPatch({ hook: { mode: 'avatar', text: '', clip: null, layers: Array.from({ length: L.MAX_LAYERS + 1 }, (_, i) => ({ ...v, id: `l${i}` })) } }), 'an impossible crop, or too many, is refused');

  // The button sits right beside the clip's settings button, and a selected layer gets its own settings there.
  const tools = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  const clx = fs.readFileSync('src/components/clip-layers.tsx', 'utf8');
  ok(/aria-label="Add photos\/videos"\s+title=\{full \? [\s\S]{0,80}: "Add photos\/videos"\}/.test(clx) && /<Camera className/.test(clx) && !/>\s*Add photos\/videos\s*</.test(clx) && (tools.match(/beside=\{addButton\}/g) ?? []).length === 2 && /key=\{`layer:\$\{layer\.id\}`\}[\s\S]{0,200}hide=\{layer\.kind === "image" \? \["speed", "volume"\] : \[\]\}/.test(tools) && /onLayers=\{\(layers\) => liveLayers\("hook", layers\)\}/.test(fs.readFileSync('src/components/run-view.tsx', 'utf8')), 'a camera icon (its name on hover) beside the settings button on every clip; a selected one has its own settings (a photo: no Speed or Volume)');
  ok(/>\s*Computer\s*</.test(clx.replace(/<[^>]*\/>/g, '')) && /Phone\s*<\/button>/.test(clx) && /My files\s*<\/button>/.test(clx) && /onFiles=\{onLayerFiles\}/.test(tools) && /if \(onTop\) \{\s*void addLayersFrom\(onTop,/.test(fs.readFileSync('src/components/run-view.tsx', 'utf8')) && /setLibraryTab\("uploads"\); setLibraryOpen\(true\)/.test(fs.readFileSync('src/components/run-view.tsx', 'utf8')), 'three ways in: Computer, Phone, My files (the real My files panel on the right, its picks go on top of that clip)');
  ok(!/LayerTools/.test(tools + clx) && /top=\{<LayerPlacement /.test(tools) && /\{top\}\s*<div className="flex items-center justify-between">\s*<span className="text-\[14px\] font-medium text-text">Flip<\/span>/.test(tools) && /label: "On top"[\s\S]*label: "Full"[\s\S]*label: "Top half"[\s\S]*label: "Bottom half"[\s\S]*Crop/.test(clx), 'no separate card: On top, Full, Top half, Bottom half and Crop sit first in its settings, above Flip and Volume');
  ok(/onDelete && \([\s\S]{0,120}aria-label="Delete it"/.test(tools) && /if \(e\.key !== "Delete" && e\.key !== "Backspace"\) return;[\s\S]{0,200}isContentEditable[\s\S]{0,800}deleteRef\.current\(layerSel\)/.test(tools), 'a trash button beside Flip, and the Delete key removes the selected one wherever the focus is (not while typing)');
  ok(!/#6d28d9|#efe9fe/.test(tools) && /bg-\[#243142\][\s\S]{0,200}style=\{\{ left: pct\(Math\.min\(l\.at, len\)\)/.test(tools) && /<Filmstrip src=\{`\/api\/media\/\$\{l\.mediaId\}`\}/.test(tools), 'its timeline row looks like a clip: dark, with its own frames, no purple');

  // Codex 2026-11-29 findings.
  const thin = L.newLayer({ mediaId: IMG, kind: 'image', name: 'thin.png', ratio: 0.1 }, 3, 't');
  const grown = L.resizeLayer(thin, 'nw', -70, 0, false).layer;
  ok(valid.validRunPatch({ hook: { mode: 'avatar', text: '', clip: null, layers: [grown] } }) && grown.y >= -300, `a thin photo grown from a top corner can still be saved (top at ${grown.y})`);
  const cutRun = { hook: { mode: 'avatar', text: '', clip: null, avatarIndex: null, variationIndex: null, generated: { src: '/api/media/x.mp4', seconds: 3, at: 'a' } }, demo: { clip: null, frame: 'none', clips: [{ id: 'd1', label: 'Demo', mediaId: VID, seconds: 4, start: 0, end: 4, parts: [{ id: 'p0', start: 0, end: 2 }, { id: 'p1', start: 2, end: 4 }], layers: [{ ...tall, at: 2.5, end: 4 }] }] } };
  const out = edit.moveClipPiece(cutRun, [], 'd1', 'p1', null, 'd9');
  eq([out.demo.clips[0].layers, out.demo.clips[1].layers.map((x) => [x.at, x.end])], [undefined, [[0.5, 2]]], 'a piece moved out as its own clip takes its photo along');
  eq(edit.remapLayers([{ ...tall, at: 2.5, end: 4 }], { parts: cutRun.demo.clips[0].parts, speed: 1 }, { parts: [cutRun.demo.clips[0].parts[1]], speed: 1 }).map((x) => [x.at, x.end]), [[0.5, 2]], 'deleting the piece before it moves it up with its frames');
  eq(edit.remapLayers([{ ...tall, at: 0, end: 1.5 }], { parts: cutRun.demo.clips[0].parts, speed: 1 }, { parts: [cutRun.demo.clips[0].parts[1]], speed: 1 }), undefined, 'one only over deleted frames goes');
  const tools2 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok(/layer && layers\.length < MAX_LAYERS && t < layer\.end - MIN_LAYER \+ 1e-9 \? cutLayer\(/.test(tools2) && /setLayers\(\[\.\.\.layersRef\.current, own\]\)/.test(tools2) && !/setLayers\(\[\.\.\.layers, l\]\)/.test(tools2), 'Cut never makes more than a clip can save; an upload finishing late adds to the latest list');
  const be = fs.readFileSync('src/lib/browser-export.ts', 'utf8');
  ok(/frameAt: async \(n\) => pipTime\(spec, frames, pip, n\)/.test(be) && /url === pip\.url && pip\.fallback && \(await t\.hasHighDynamicRange\(\)/.test(be) && /s\.layers\.filter\(l=>l\.kind==="video"\)/.test(fs.readFileSync('src/components/export-button.tsx', 'utf8')), 'a photo\'s zoom moves in the export; an HDR video exports from its tone-mapped copy, which Export waits for');

  // Codex 2026-11-29, second round.
  const six = { parts: [{ id: 'p0', start: 0, end: 6 }], speed: 1 };
  eq(edit.remapLayers([{ ...v, at: 0, end: 6, from: 0, seconds: 10 }], six, { parts: [{ id: 'p0', start: 2, end: 6 }], speed: 1 }).map((x) => [x.at, x.end, x.from]), [[0, 4, 2]], 'trimming the clip\'s front through a video on top: it starts 2 s later in its own footage, in step with the clip');
  const three = { id: 'd1', label: 'Demo', mediaId: VID, seconds: 6, start: 0, end: 6, parts: [{ id: 'p0', start: 0, end: 2 }, { id: 'p1', start: 2, end: 4 }, { id: 'p2', start: 4, end: 6 }] };
  const photos = Array.from({ length: 3 }, (_, i) => ({ ...tall, id: `ph${i}`, at: 0, end: 6, adjust: { keys: [{ t: 0, zoom: 0, panX: 0, panY: 0 }, { t: 6, zoom: 60, panX: 0, panY: 0 }] } }));
  const mv = edit.moveClipPiece({ ...cutRun, demo: { ...cutRun.demo, clips: [{ ...three, layers: photos }] } }, [], 'd1', 'p1', null, 'd9');
  eq([mv.demo.clips[0].layers.length, mv.demo.clips[1].layers.length], [6, 3], 'moving a middle piece out keeps every photo, on both sides of the join and on the moved piece');
  eq([mv.demo.clips[1].layers[0].from, mv.demo.clips[0].layers.map((x) => [x.at, x.from])[1]], [2, [2, 4]], 'each part keeps its own zoom clock: the moved photo from second 2, the part after the join from second 4');
  const vids = Array.from({ length: 6 }, (_, i) => ({ ...v, id: `vv${i}`, at: 0, end: 6, from: 0, seconds: 10 }));
  eq(edit.moveClipPiece({ ...cutRun, demo: { ...cutRun.demo, clips: [{ ...three, layers: vids }] } }, [], 'd1', 'p1', null, 'd9'), null, 'a move that would need more pieces than a clip can hold is refused, not lossy');
  ok(/ids\.length>300/.test(fs.readFileSync('src/app/api/runs/[id]/export/route.ts', 'utf8')) && /if \(l\.kind === "video" && !\(await previewReady\(l\.mediaId\)/.test(fs.readFileSync('src/app/api/runs/[id]/export/route.ts', 'utf8')), 'Export never sticks on Preparing with many overlays; a video on top always waits for its light copy');
  ok(/if \(onAddLayer\) onAddLayer\(own\);/.test(tools2) && (fs.readFileSync('src/components/run-view.tsx', 'utf8').match(/onAddLayer=\{\(l\) => liveLayers\(/g) ?? []).length === 2, 'a late upload is added to the run\'s latest list, even after its editor closed');

  const tools3 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  // Codex 2026-11-29, third round.
  eq(edit.remapLayers([{ ...v, at: 0.04, end: 3, from: 0 }], six, { parts: [{ id: 'p0', start: 0.01, end: 6 }], speed: 1 }).map((x) => x.at), [0.03], 'a tiny front trim moves it by exactly that (never snapped a frame early)');
  ok(/setUndoLayers\(\(u\) => \[\.\.\.u\.slice\(-49\), seg\.storedLayers\]\)/.test(tools3) && /if \(lastLayers && onLayers\) \{/.test(tools3), 'Undo of a clip change puts its photos and videos back exactly as they were');
  ok(/const own = whole \? \{ \.\.\.l, end: l\.kind === "video" && l\.seconds \? l\.seconds : 600 \} : l;/.test(tools3) && /<AddLayerButton count=\{seg\.storedLayers\.length\} clipLen=\{len\} onAdd=\{addLayer\}/.test(tools3), 'a late upload covers the whole clip as it is when it lands');
  eq(L.fitLayers([{ ...tall, end: 600 }], 6)[0].end, 6, 'stored longer, shown to the clip\'s end');

  // Codex 2026-11-29, fourth round.
  const edgeRun = { ...cutRun, demo: { ...cutRun.demo, clips: [{ ...three, layers: [{ ...tall, id: 'e', at: 1, end: 4.04 }] }] } };
  eq(edit.moveClipPiece(edgeRun, [], 'd1', 'p1', null, 'd9').demo.clips[0].layers.map((x) => [x.at, x.end]), [[1, 2], [2, 2.04]], 'moving a piece out keeps even a 40 ms sliver after the join (a visible frame)');
  ok(/const since = now\.filter\(\(x\) => !lastLayers\.some\(\(y\) => y\.id === x\.id\)\);/.test(tools3) && /setLayers\(\[\.\.\.back, \.\.\.since\]\)/.test(tools3), 'Undo of a trim never takes away a photo or video added after it, wherever its upload finished, even at the limit');
  eq([L.fitLayers([{ ...tall, at: 0, end: 0.04 }], 3).length, L.fitLayers([{ ...tall, at: 1, end: 1.001 }], 3).length], [1, 1], 'a 40 ms piece still shows; so does one of exactly 1 ms');
  eq(L.fitLayers([{ ...v, at: 1.0005, end: 1.1, from: 0.101, seconds: 0.102 }], 3), [], 'one that rounds to nothing is not kept');
  eq(L.fitLayers([{ ...tall, at: 0.0005000002, end: 0.0014999997 }], 3), [], 'nor an unchanged one under 1 ms');

  ok(/if \(seenLayers !== layerIds\) \{[\s\S]{0,260}if \(fresh\.length\) \{ setLayerSel\(fresh\[fresh\.length - 1\]\.id\)/.test(tools3), 'one that just arrived (My files, the phone) is selected, its settings open');

  // Codex 2026-11-29, UI rework review.
  const rv = fs.readFileSync('src/components/run-view.tsx', 'utf8');
  ok(/if \(!rootRef\.current\?\.offsetParent \|\| \(activeLayerEditor && activeLayerEditor !== editorId\.current\)\) return;/.test(tools3) && /useEffect\(\(\) => \{ if \(layerSel\) activeLayerEditor = editorId\.current; \}, \[layerSel\]\);/.test(tools3) && /const selectLayer = \(lid: string \| null\) => \{[\s\S]{0,140}if \(lid\) \{ activeLayerEditor = editorId\.current;/.test(tools3), 'one Delete press deletes in one editor only: the one on screen whose layer was selected last, however it got selected');
  const po = fs.readFileSync('src/lib/phone-owner.ts', 'utf8');
  ok(/if \(layerPhoneOwner\.current\) return placeLayerPhone\(layerPhoneOwner\.current, list\);/.test(rv) && (rv.match(/onClips=\{placePhoneClips\} onShown=\{\(on\) => layerPhoneShown\(/g) ?? []).length === 3 && /detail !== who\) close\(\)/.test(po) && /onOtherPhone\(`layer:\$\{seg\.id\}`, \(\) => setPhoneOpen\(false\)\)/.test(tools3) && /onOtherPhone\("demo", \(\) => \{ setPhoneOpen\(false\); setManyPhone\(false\); \}\)/.test(tools3) && (tools3.match(/claimPhone\("demo"\)/g) ?? []).length === 2, 'only one QR code is ever open (opening one closes the others), so a phone upload always goes where that one points');
  ok(/const saved = await patchRun\(id, \{ hook: next\.hook, demo: next\.demo/.test(rv) && /if \(!saved\) return null;/.test(rv) && !/const drop = \(r: Run\)/.test(rv) && /if \(!done\) return 0;/.test(rv) && /fresh\.filter\(\(x\) => inVideo\.has\(x\.mediaId\) \|\| done\.placed\.includes\(x\.mediaId\)\)\.forEach\(\(x\) => donePhone\.current\.add\(x\.key\)\)/.test(rv) && !/setTimeout\(r, 400\)/.test(rv), 'the phone inbox is cleared only for notes saved on top or already in the video; one that did not fit, or is still saving, stays');
  ok(/const take = made\.slice\(0, Math\.max\(0, MAX_LAYERS - list\.length\)\)/.test(rv) && /A clip holds up to \$\{MAX_LAYERS\} photos and videos\./.test(rv) && /return done\.added;/.test(rv) && /typeof went === "number" \? went : json\.clips!\.length/.test(rv) && /\.\.\.\[\.\.\.\(cur0\.hook\.layers \?\? \[\]\)/.test(rv), 'over the limit: only what fits is added and counted (toast and QR panel); a phone video on top is never placed again as a demo clip');
  ok(/aria-label="Close phone"/.test(tools3) && /reuse=\{Boolean\(layerPick\)(?: \|\| shotFiles)?\}/.test(rv) && /const inUse = !reuse && usedNow\.has/.test(fs.readFileSync('src/components/history-panel.tsx', 'utf8')) && (rv.match(/setLibraryOpen\(false\)/g) ?? []).length === 1 && /const closeLibrary = \(\) => \{ setLayerPick\(null\);[^}]*setLibraryOpen\(false\); \};/.test(rv), 'the QR panel has its own close; My files lets a file in use go on top; closing My files forgets the clip it was opened for');
  ok(/TABS\.filter\(\(t\) => \(only \? t\.id === only : \(!reuse \|\| t\.id === "uploads"\)/.test(fs.readFileSync('src/components/history-panel.tsx', 'utf8')), 'My files opened for a layer shows only Uploaded (no tab there can replace the demo or the hook)');

  ok(/if \(checking \|\| !root\.current\?\.offsetParent\) return;/.test(rv) && /\/\/ Closed or hidden while it was asking[^\n]*\n\s*if \(!alive \|\| !root\.current\?\.offsetParent\) return;/.test(rv), 'a hidden QR panel takes no upload, and one closed mid-check hands its answer to the next');
  ok(/const mine = list\.filter\(\(x\) => !layerPhone\.current\.has\(x\.key\) \|\| donePhone\.current\.has\(x\.key\)\);/.test(rv) && /await clear\(mine\.filter\(\(x\) => !placingPhone\.current\.has\(x\.key\) && !unsavedPhone\.current\.has\(x\.key\) && !gone\.has\(x\.key\)\)\.map/.test(rv) && /await clear\(mine\.filter\(\(x\) => fresh\.includes\(x\) \|\| \(!placingPhone\.current\.has\(x\.key\) && !unsavedPhone\.current\.has\(x\.key\)\)\)\.map\(\(x\) => x\.key\)\);/.test(rv), 'the demo QR never places or clears a phone note taken for a layer and not saved yet');
  ok(/phoneOpen && phoneSlot === selected\.id && phonePanel/.test(tools3), 'a slot\'s QR code shows only under the slot it fills');

  ok(/if \(!alive \|\| !root\.current\?\.offsetParent\) return;/.test(rv) && /retried\.length && \(await waitRunSaves\(id\)\)\) retried\.forEach\(\(x\) => donePhone\.current\.add\(x\.key\)\)/.test(rv) && /const target = phoneTarget\.current;\s*const slot = target\?\.id \?\? null;[\s\S]{0,3000}placeInSlots\(got, slot\);/.test(rv), 'a panel hidden mid-check takes nothing; a note saved on retry is cleared later; a demo upload fills the slot chosen when it came in');

  const mvx = fs.readFileSync('src/components/media-video.tsx', 'utf8');
  ok(/const show = \(\) => \{ if \(v\.paused && v\.currentTime < 0\.0005 && v\.readyState >= 2\) v\.currentTime = 0\.001; \};/.test(mvx) && /addEventListener\("loadeddata", show\)/.test(mvx) && /addEventListener\("seeked", show\)/.test(mvx), 'a paused video at 0.0 shows its first frame, not a blank poster (every clip editor and overlay)');
  ok(/const setRef = useCallback\(\(el: HTMLVideoElement \| null\) => \{[\s\S]{0,200}return \(\) => \{ own\.current = null; if \(typeof undo === "function"\) undo\(\); else ref\(null\); \};[\s\S]{0,300}\}, \[ref\]\);/.test(mvx), 'the video\'s ref stays stable and runs the caller\'s cleanup');
  ok(/if \(!v \|\| poster\) return;/.test(mvx), 'a poster the caller chose stays until Play');
  ok(/<Filmstrip src=\{`\/api\/media\/\$\{l\.mediaId\}`\}/.test(tools3) && /window\.addEventListener\("pointerdown", outside, true\)/.test(clx) && /<select\s+aria-label="Place"/.test(clx), 'overlay rows show their frames; the camera menu closes on any press outside it; places are one dropdown');

  // Speed (founder 2026-11-29: every clip the same, overlays too).
  const fast = { ...v, at: 1, end: 3, from: 2, seconds: 10, adjust: { speed: 2 } };
  eq([L.layerFileAt(fast, 2), L.layerSpeed({ ...tall, adjust: { speed: 2 } })], [4, 1], 'at 2x its footage runs twice as fast; a photo has no speed');
  eq(L.speedLayer({ ...v, at: 1, end: 3, from: 2, seconds: 10 }, 2, 4).end, 2, 'speeding up keeps the same frames: half as long on the clip');
  eq(L.speedLayer({ ...v, at: 1, end: 3, from: 2, seconds: 10 }, 0.5, 4).end, 5, 'slowing down: longer (stored past the clip, shown to its end)');
  eq([L.speedLayer(L.speedLayer({ ...v, at: 0, end: 2, from: 0, seconds: 10 }, 0.5, 3), 1, 3).end, L.speedLayer({ ...v, at: 0, end: 0.4, from: 0, seconds: 10 }, 2, 3).end], [2, 0.2], 'back to 1x gives back the same piece; speeding up a short one never adds footage');
  eq([L.retimeLayer(fast, { start: 1.5 }, 4).from, L.cutLayer(fast, 2, 'n')[1].from, L.fitLayers([{ ...fast, end: 9, seconds: 6 }], 9)[0].end], [3, 4, 3], 'trim, Cut and the file\'s end all count its speed');
  const rd = await import('../render/render.mjs');
  eq(rd.pipTime({ fps: 30 }, { from: 30 }, { from: 2, speed: 2 }, 60), 4, 'the export reads its frames at its speed');
  ok(/speed: layerSpeed\(l\)/.test(fs.readFileSync('src/app/api/runs/[id]/export/route.ts', 'utf8')) && /fillSound\(src\.map\(\(c\) => c\.subarray\(a, b\)\), Math\.round\(\(b - a\) \/ \(pip\.speed \?\? 1\)\)\)/.test(fs.readFileSync('src/lib/browser-export.ts', 'utf8')) && /hide=\{layer\.kind === "image" \? \["speed", "volume"\] : \[\]\}/.test(tools3) && /playbackRate = rate/.test(clx), 'its Speed shows in its settings, plays in the preview, and the export plays its picture and sound at that speed');

  ok(/const layersRef = useRef\(seg\.storedLayers\);/.test(tools3) && /shown && l\.at === shown\.at && l\.end === shown\.end && l\.from === shown\.from \? \{ \.\.\.l, at: x\.at, end: x\.end, from: x\.from \} : l/.test(tools3) && /speedLayer\(saved, speedOf\(own\), len\)/.test(tools3) && /setUndoLayers\(\(u\) => \[\.\.\.u\.slice\(-49\), seg\.storedLayers\]\)/.test(tools3), 'edits start from the saved overlay (its end may run past the clip), so a speed change and back, a move, Cut or Undo never shorten it');
  eq(edit.timeline({ ...run, demo: { ...run.demo, clips: [{ ...run.demo.clips[0], layers: [{ ...v, end: 9 }] }] } }, null)[1].storedLayers[0].end, 9, 'the timeline keeps the saved overlay beside the one cut to the clip');
  ok(/const r = retimeLayer\(shown, patch, len\);[\s\S]{0,400}moved \? \{ \.\.\.r, end: Math\.round\(\(r\.at \+ \(saved\.end - saved\.at\)\) \* 1000\) \/ 1000 \}/.test(tools3), 'dragging an overlay that runs past the clip moves it by the drag (clamped on what shows), keeping its saved length');
  ok(/\(patch\.end \?\? 0\) >= len - 0\.0005 \? \{ \.\.\.r, end: Math\.max\(saved\.end, r\.end\) \} : r;/.test(tools3), 'an end dragged to the clip\'s edge keeps the hidden tail; a trim short of it does not');
  ok(/const saved = dragBase\.current\.get\(lid\) \?\? layersRef\.current\.find/.test(tools3) && /if \(l\) dragBase\.current\.set\(lid, l\);/.test(tools3) && /onLayerTiming, setGuide, \(\) => onLayerBegin\?\.\(l\.id\), scale\);/.test(tools3), 'a drag in and back out keeps the tail (each step starts from the layer as it was when the drag began)');

  // The main clip's own place (founder 2026-11-29: every clip the same; Full by default, black around it otherwise).
  eq(L.placeClip(16 / 9, 'full'), undefined, 'Full is the default: no place saved, the clip covers the frame as always');
  const topPlace = L.placeClip(16 / 9, 'top');
  eq([topPlace.x, topPlace.y, topPlace.w, L.presetOf(topPlace)], [0, 0, 100, 'top'], 'Top half: the clip fills the top half (black below)');
  const freePlace = L.placeClip(9 / 16, 'free');
  ok(freePlace.w === 60 && freePlace.y === 20 && L.presetOf(freePlace) === null && !freePlace.crop, 'On top: a free box, centred, uncropped');
  eq(L.presetOf(L.fullPlace(16 / 9)), 'full', 'Crop starts from what shows (Full as a box)');
  ok(valid.validRunPatch({ hook: { mode: 'avatar', text: '', clip: null, place: topPlace } }) && !valid.validRunPatch({ hook: { mode: 'avatar', text: '', clip: null, place: { ...topPlace, crop: [0.6, 0, 0.6, 0] } } }), 'a clip\'s place is saved; an impossible one is refused');
  eq(edit.timeline({ ...run, demo: { ...run.demo, clips: [{ ...run.demo.clips[0], place: topPlace }] } }, null)[1].place, topPlace, 'the timeline carries the clip\'s place');
  // The server export really draws it: the clip in its box, black elsewhere (real ffmpeg).
  {
    const { execFileSync } = require('node:child_process');
    const os = require('node:os');
    const FF = require('ffmpeg-static');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'place-'));
    const src = path.join(dir, 'in.mp4');
    execFileSync(FF, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=0x00C800:s=640x360:r=30:d=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', src]);
    const spec2 = { width: 1080, height: 1920, fps: 30, total: 1, segments: [{ url: 'x', gap: 0, speed: 1, volume: 0, look: null, pieces: [{ start: 0, end: 1 }], place: { ...L.boxPixels(topPlace, 1080, 1920), crop: L.cropOf(topPlace) } }], sounds: [], overlays: [] };
    const st = rd.plan(spec2)[0];
    const crc = path.join(dir, 'c.txt');
    execFileSync(FF, rd.countArgs(spec2, st, { file: src, hasAudio: false, duration: 1 }, crc));
    const slots = rd.countFrames(fs.readFileSync(crc, 'utf8'));
    const out = path.join(dir, 'o.mkv');
    execFileSync(FF, rd.stepArgs(spec2, st, { file: src, hasAudio: false, duration: 1 }, out, slots));
    const px = (x, y) => [...execFileSync(FF, ['-v', 'error', '-ss', '0.5', '-i', out, '-frames:v', '1', '-vf', `crop=1:1:${x}:${y},format=rgb24`, '-f', 'rawvideo', '-'])];
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 45);
    const top = px(540, 400), bottom = px(540, 1500);
    fs.rmSync(dir, { recursive: true, force: true });
    ok(near(top, [0, 200, 0]) && near(bottom, [0, 0, 0]), `server export: the clip fills the top half, black below (${top} / ${bottom})`);
  }

  // Codex 2026-11-29, placement review.
  const tools4 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok(/<BoxFrame box=\{seg\.place \?\? FULL_BOX\}/.test(tools4) && /return video\(seg\.place \? "pointer-events-none absolute" : "absolute inset-0 h-full w-full object-cover", seg\.place \? cropPlacement\(b as Place\) : rot \? turnBox\(rot, FRAME_RATIO\) : look\);/.test(tools4), 'switching between Full and a place never reloads the clip\'s video (one tree)');
  ok(/const target = boxed \|\| rot \? v\?\.parentElement\?\.parentElement : v;/.test(tools4) && /<div className="absolute inset-0" style=\{wrapped \? style : undefined\}>/.test(tools4), 'fullscreen zooms and flips a placed clip\'s box picture, as the preview and exports do');
  ok(/removed: undefined, place: undefined \},/.test(fs.readFileSync('src/components/run-view.tsx', 'utf8')), 'a new hook video starts at Full (its shape may differ)');
  let wide = L.fullPlace(16 / 9);
  for (let k = 0; k < 20; k++) wide = L.cropLayer(L.cropLayer(wide, 'l', -10), 'r', 10);
  ok(L.boxOf(wide).w <= 300 && valid.validRunPatch({ hook: { mode: 'avatar', text: '', clip: null, place: wide } }), `uncropping never grows a box past what can be saved (${L.boxOf(wide).w.toFixed(0)}%)`);
  {
    const { execFileSync } = require('node:child_process');
    const os = require('node:os');
    const FF = require('ffmpeg-static');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tiny-'));
    const src = path.join(dir, 'in.mp4');
    execFileSync(FF, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=0x00C800:s=2x32:r=30:d=1', '-c:v', 'ffv1', src.replace('.mp4', '.mkv')]);
    fs.renameSync(src.replace('.mp4', '.mkv'), src);
    const spec3 = { width: 1080, height: 1920, fps: 30, total: 1, segments: [{ url: 'x', gap: 0, speed: 1, volume: 0, look: null, pieces: [{ start: 0, end: 1 }], place: { x: 100, y: 100, w: 20, h: 400, crop: [0.475, 0, 0.475, 0] } }], sounds: [], overlays: [] };
    const st = rd.plan(spec3)[0];
    const crc = path.join(dir, 'c.txt');
    execFileSync(FF, rd.countArgs(spec3, st, { file: src, hasAudio: false, duration: 1 }, crc));
    let made = true;
    try { execFileSync(FF, rd.stepArgs(spec3, st, { file: src, hasAudio: false, duration: 1 }, path.join(dir, 'o.mkv'), rd.countFrames(fs.readFileSync(crc, 'utf8'))), { stdio: 'pipe' }); } catch { made = false; }
    fs.rmSync(dir, { recursive: true, force: true });
    ok(made, 'the server export never crops a tiny clip down to nothing');
  }

  // Codex 2026-11-29, placement review round 2.
  ok(/removed: undefined, place: undefined \};/.test(fs.readFileSync('src/lib/generation-edit.ts', 'utf8')), 'an AI-generated hook starts at Full too');
  const bigBox = { ...L.placeClip(16 / 9, 'top'), w: 300, x: 80 };
  const shrunk = L.resizeLayer(bigBox, 'nw', 230, 0, false).layer;
  ok(Math.abs(shrunk.x) <= 300 && Math.abs(shrunk.y) <= 300, `a resize never lands where it cannot be saved (${shrunk.x}, ${shrunk.y})`);
  ok(/return v && v\.videoWidth && v\.videoHeight \? turnedRatio\(v\.videoWidth \/ v\.videoHeight, rotOf\(seg\.adjust\)\) : null;/.test(tools4) && /const ratio = mainRatio\(\); if \(!ratio\) return;/.test(tools4), 'no place is picked on a guessed shape');

  // Codex 2026-11-29, placement review round 3.
  const routeP = fs.readFileSync('src/app/api/runs/[id]/export/route.ts', 'utf8');
  ok(/const upload = s\.editable && \(s\.place \|\| quarter\) && s\.id !== "hook"/.test(routeP) && /fallback = await signedGet\(previewKey\(upload\), LINK_SECONDS\);[\s\S]{0,300}await mediaLink\(upload, LINK_SECONDS\);/.test(routeP) && /trackOf\(seg\.url, \(seg as \{ fallback\?: string \}\)\.fallback\)/.test(fs.readFileSync('src/lib/browser-export.ts', 'utf8')), 'a placed demo clip exports from its whole original (not the copy cut to 9:16), its light copy if this browser cannot decode it');
  const off = { ...L.placeClip(9 / 16, 'free'), x: -40 };
  eq(L.resizeLayer(off, 'se', -40, 0, false).layer, off, 'a resize never leaves the clip with less than a fifth on screen');
  ok(valid.validRunPatch({ hook: { mode: 'avatar', text: '', clip: null, place: L.fullPlace(12) } }), 'Crop on an extremely wide clip starts from a place that can be saved');

  // Codex 2026-11-29, placement review round 4.
  const edgeBox = { ...L.placeClip(9 / 16, 'free'), x: -48 };
  eq(L.cropLayer(edgeBox, 'r', -30), edgeBox, 'a crop never hides a placed clip off screen');
  ok(/const tone = \(pl \|\| seg0\.whole\) && src\?\.hdr \? \[TONEMAP\] : \[\];/.test(fs.readFileSync('render/render.mjs', 'utf8')) && /hdr: isHdr\(out\)/.test(fs.readFileSync('src/lib/server/fast-export.ts', 'utf8')) && /soundOf\(segUrl\.get\(st\.si!\) \?\? seg\.url\)/.test(fs.readFileSync('src/lib/browser-export.ts', 'utf8')), 'the server export tone-maps a placed HDR clip; the browser export takes its sound from the file its picture came from');

  ok(/if \(from === url && fallback && !signal\?\.aborted\) return null; throw error;/.test(fs.readFileSync('src/lib/browser-export.ts', 'utf8')) && /url = !mode && size > SERVER_ORIGINAL_MAX \? fallback : await mediaLink\(upload, LINK_SECONDS\);/.test(fs.readFileSync('src/app/api/runs/[id]/export/route.ts', 'utf8')), 'an original that will not download falls back to its light copy; a large one goes to the server export as its light copy');

  // The full editor (founder 2026-11-29: overlays and places there too, like CapCut).
  const tools5 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok(/\{ kind: "layer"; seg: string; id: string \}/.test(tools5) && /kind === "l" \? \{ kind: "layer", seg: a, id: b \}/.test(tools5), 'the full editor can select a photo or video on top');
  ok(/claimPhone\("editor"\)/.test(tools5) && /onOtherPhone\("editor", \(\) => setPhoneFor\(null\)\)/.test(tools5), 'the full editor\'s QR code also closes the others (one open at a time)');
  ok(/\{edit\?\.onSelectLayer && layerRows\.map\(\(row\) =>/.test(tools5) && /data-mode="move" onPointerDown=\{dragLayer\}/.test(tools5), 'its timeline has rows for them, on their clip\'s time, to drag and trim');
  ok(/edit\?\.onSelectLayer \? seg\.layers\.map\(\(l\) => \(\s*<LayerBox/.test(tools5) && /edit\.selPlaced === seg\.id/.test(tools5), 'its preview lets them, and a placed clip, be moved, resized and cropped');
  ok(/if \(selLayer && layerSeg\) \{\s*remember\(\);\s*dropLayer\(layerSeg, selLayer\.id\);/.test(tools5) && /The selected photo or video on top is cut, not the clip/.test(tools5) && /top=\{onPlace && selSeg\.editable && selSeg\.src \? <LayerPlacement box=\{selSeg\.place\}/.test(tools5) && /beside=\{cameraFor\(selSeg\)\}/.test(tools5), 'Delete and Cut work on them; a selected clip has its place row and camera button there too');
  ok(/onLayers=\{liveLayers\}/.test(fs.readFileSync('src/components/run-view.tsx', 'utf8')) && /className="fixed inset-0 z-\[45\] bg-black\/20"/.test(fs.readFileSync('src/components/run-view.tsx', 'utf8')) && /document\.querySelector\('\[role=dialog\]\[aria-label="Edit video"\]'\)/.test(tools5), 'the full editor saves them like the clip editor; My files opens above it; the clip editor behind it ignores its Delete key');

  // Codex 2026-11-29, full editor review.
  const t6 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok(/<div data-layer-frame className=\{`relative aspect-\[9\/16\] overflow-hidden rounded-2xl border border-line bg-\[#1c2633\]/.test(t6) && /onDelete: \(\) => edit\.onLayerDelete\?\.\(seg\.id, l\.id\)/.test(t6), 'in the full editor a box can be dragged on the preview, and Delete on its box deletes it');
  ok(/A selected photo or video on top: its own start or end moves to the playhead/.test(t6) && /if \(k\.startsWith\("l:"\)\) return pick\(fromKey\(k\)\);/.test(t6) && /toggleInGroup\(current\(\)\.filter\(\(x\) => !x\.startsWith\("l:"\)\), k\)/.test(t6), 'Q/W trim the selected photo or video, not the clip under it; it never joins a group');
  ok(/const seg = segsRef\.current\.find\(\(x\) => x\.id === segId\);/.test(t6) && /if \(savedLayers\(layerSeg\)\.length >= MAX_LAYERS/.test(t6) && /setMotion\(l\.adjust, ltNow\(\), patch\)/.test(t6) && /probing\.current\.has\(src\)/.test(t6), 'drags read the latest clips; Cut counts the saved list; keyframes at the playhead now; each file\'s shape read once');

  // Codex 2026-11-29, full editor review round 2.
  const t7 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  const rv7 = fs.readFileSync('src/components/run-view.tsx', 'utf8');
  ok(/Pressing the selected one again \(a crop handle\) keeps Crop mode\./.test(t7) && /dragBase\.current\.get\(`\$\{segId\}:\$\{id\}`\) \?\? seg\?\.storedLayers\.find/.test(t7), 'a crop handle keeps Crop mode; a drag in and back out keeps the saved tail (full editor)');
  ok(/if \(seenAdded\.current === added\) return;/.test(t7) && /lastState\.current = \{ run, texts, videoLen \}/.test(t7) && /setLayersAdded\(\(n\) => n \+ 1\);/.test(rv7) && /added=\{layersAdded\}/.test(rv7) && !/remember\(\); onLayerFiles\(seg\.id\)/.test(t7), 'overlays from My files or the phone are their own Undo step, taken when they land (not when the menu opens)');
  ok(/playback=\{\{ clock: playback, seg: \{ \.\.\.layerSeg, id: `layer:\$\{l\.id\}`/.test(t7) && /open\.current = true;\s*return \(\) => \{ open\.current = false; \};/.test(t7) && /<AddLayerButton count=\{savedLayers\(seg\)\.length\}/.test(t7) && /<AddLayerButton count=\{seg\.storedLayers\.length\}/.test(t7), 'its zoom row follows the playhead; the shape read survives React\'s double effects; the camera counts saved overlays');

  ok(/Crop mode belongs to what it was turned on for/.test(t7) && /const layerFileEnd = \(l: ClipLayer\) => Math\.max\(l\.from \+ 0\.001, layerFileAt\(l, l\.end\)\);/.test(t7), 'Crop mode never carries over to another selection; the zoom row and the preview use the same clock end');

  // Founder 2026-11-29: a click only selects (any clip); settings stay as they are; full screen only from its button.
  const t8 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok(/A click selects \(founder 2026-11-29\)[\s\S]{0,400}selectLayer\(null\);\s*setMainSel\(!seg\.place\);/.test(t8) && /aria-label="Play full screen" title="Play full screen"\s*className="absolute bottom-2 left-2/.test(t8), 'a click on the video selects the clip; full screen only from the button in the bottom-left corner');
  ok((t8.match(/open=\{settingsOpen\}\s*onOpen=\{setSettingsOpen\}/g) ?? []).length === 4 && !/key=\{`layer:\$\{layer\.id\}`\}\s*defaultOpen/.test(t8), 'the settings stay open or closed whatever is selected, in both editors (a click never opens them)');
  ok(/ring-\[3px\] ring-inset ring-accent/.test(t8) && /outline-\[3px\] outline-accent/.test(clx) && /onClick=\{edit && hit && seg\.src \? \(\) => \{ if \(panned\.current\) \{ panned\.current = false; return; \} edit\.onSelectClip\(/.test(t8), 'a thick selection border; in the full editor a click on the video selects that clip');

  const t9 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  const c9 = fs.readFileSync('src/components/clip-layers.tsx', 'utf8');
  ok(/if \(!seg\.place && seg\.parts\.length > 1\) setPick\(seg\.parts\[here\.i\]\.id\);/.test(t9) && /onSelect: \(\) => \{ if \(!edit\.cropping\) edit\.onSelectClip\(seg\.id, seg\.parts\[piece\]/.test(t9) && /window\.addEventListener\("click", swallow, \{ capture: true, once: true \}\)/.test(c9) && /aria-label=\{edit && hit && seg\.src \? `\$\{seg\.label\} \(the clip on screen\)`/.test(t9), 'a click on the video selects the piece on screen (both editors, placed too); a drag\'s release clicks nothing; the full preview works from the keyboard');

  const t10 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok((t10.match(/if \(seg\.parts\.length > 1\) setPick\(seg\.parts\[here\.i\]\.id\);/g) ?? []).length === 2 && /onSelect: \(\) => \{ if \(!edit\.cropping\) edit\.onSelectClip\(/.test(t10), 'the placed box and the keyboard pick the piece on screen too; a crop handle never switches the piece');

  // Founder 2026-11-29: smooth like CapCut, and the grab for zoomed boxes.
  const c11 = fs.readFileSync('src/components/clip-layers.tsx', 'utf8');
  const t11 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  const r11 = fs.readFileSync('src/components/run-view.tsx', 'utf8');
  ok(/if \(!raf\) raf = requestAnimationFrame\(apply\);/.test(c11) && /setDraft\(last\);/.test(c11) && /if \(last\) edit\.onChange\(last\);/.test(c11) && /<SnapGuides guides=\{lines\} \/>/.test(c11), 'a box drag redraws only the box, once per screen frame, and hands the change over once when let go');
  ok(/const mode = asked === "move" && zoomed && edit\.selected \? "pan" : asked === "box" \? "move" : asked;/.test(c11) && /aria-label="Move the box"/.test(c11) && /onPan: \(p\) => edit\.onChange\(\{ \.\.\.layer, adjust: setMotion\(layer\.adjust, file, p\) \}\)/.test(c11) && /pan=\{onPlace && seg\.place && motion\.zoom > 0 \?/.test(t11) && /onPanClip: \(segId: string, file: number/.test(t11), 'zoomed and selected: a drag moves the picture (overlays, a placed clip, the full editor too); the handle on top moves the box');
  ok(/q\.lists\.set\(clipId, layers\);\s*if \(!q\.raf\) q\.raf = requestAnimationFrame/.test(r11) && /if \(flushLayers\(\)\) await new Promise/.test(r11) && /rate \* \(1 \+ Math\.max\(-0\.1, Math\.min\(0\.1, drift \* 0\.6\)\)\)/.test(c11), 'layer changes redraw the page at most once per frame (flushed before export); overlay videos stay in step by speed, not jumps');

  const c12 = fs.readFileSync('src/components/clip-layers.tsx', 'utf8');
  const t12 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  const r12 = fs.readFileSync('src/components/run-view.tsx', 'utf8');
  ok(/adjustPieceAt\(here\.i, setMotion\(pieceAdjust\(seg, here\.i\), fileT, p\)\)/.test(t12) && /const partAt = Math\.max\(0, seg\.parts\.findIndex\(\(x\) => x\.id === partId\)\);/.test(t12), 'a grab changes the piece on screen, never another selected piece');
  ok(/<BoxFrame box=\{seg\.place\} label=\{`\$\{seg\.label\} \(the clip\)`\} live/.test(t12) && /if \(live && last\) edit\.onChange\(last\);/.test(c12) && /window\.addEventListener\("pointercancel", up\);/.test(t12), 'the full editor\'s placed clip follows its drag and has its grab; a cancelled touch stops listening');
  ok(/className="absolute left-1\/2 top-1\.5 z-10 flex h-6 w-6/.test(c12) && /if \(Math\.abs\(drift\) > 0\.25\)/.test(c12) && /Layer lists still waiting for their frame go into the copy saved now/.test(r12), 'the move handle is always on screen; a big drift jumps back at once; leaving the page saves a drop not yet drawn');

  const t13 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  const r13 = fs.readFileSync('src/components/run-view.tsx', 'utf8');
  ok(/adjustPieceAt\(i, setMotion\(base, at, panBy/.test(t13) && (t13.match(/window\.addEventListener\("pointercancel", up\);/g) ?? []).length >= 2 && /setTimeout\(\(\) => \{ panned\.current = false; \}, 0\);/.test(t13) && /onRestore=\{\(x\) => \{ dropQueuedLayers\(\); save\(/.test(r13) && /if \(e\.persisted && runRef\.current\) setRun\(runRef\.current\);/.test(r13), 'every grab changes the piece on screen; a grab released elsewhere swallows no later click; Undo is never undone by a queued change; back from the cache the page shows what was saved');

  const t14 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok(/const SELECT_RING = "pointer-events-none absolute inset-0 z-\[5\] rounded-\[inherit\] ring-\[3px\] ring-inset ring-accent";/.test(t14) && (t14.match(/\{on && <span aria-hidden className=\{SELECT_RING\} \/>\}/g) ?? []).length === 4 && /mainSelected=\{mainSel && !layerSel\}/.test(t14) && /setPick\(null\);\s*setMainSel\(false\);/.test(t14), 'a selected bar (the main clip, a piece, an overlay; both editors) has a thick border over its frames');

  // Founder 2026-11-30: a Cut's pieces stay on one row (they went to a new row); the main clip's bar selects it;
  // selected looks like CapCut (white frame, white tabs; no blue ring on timeline bars).
  eq(L.layerLanes([{ at: 0, end: 1.5 }, { at: 1.5, end: 3 }]), [0, 0], 'the two pieces of a Cut share a row');
  eq(L.layerLanes([{ at: 0, end: 2 }, { at: 1, end: 3 }, { at: 2, end: 3 }, { at: 0, end: 0.5 }]), [0, 1, 0, 1], 'overlapping ones go to another row; each takes the first free row');
  eq(L.layerLanes([]), [], 'no layers, no rows');
  eq(L.layerLanes([{ at: 0, end: 2 }, { at: 1, end: 2 }, { at: 2, end: 3 }]), [0, 1, 1], 'a Cut of an overlay on the second row keeps both pieces there');
  eq(L.layerLanes([{ at: 2, end: 4 }, { at: 0, end: 2 }, { at: 2, end: 4 }]), [0, 1, 1], 'a Cut never moves a half to another row (it stays where the whole one was)');
  ok((fs.readFileSync('src/components/editor-tools.tsx', 'utf8').match(/max-w-\[33%\] cursor-ew-resize/g) ?? []).length === 4, 'a very short bar can still be grabbed in the middle (its tabs take at most a third each)');
  const t16 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok(/setPick\(null\);\s*\/\/ Nothing stays selected[^\n]*\n\s*setMainSel\(false\);\s*jumpTo\(next, 0, 0\);/.test(t16) && (t16.match(/className="relative mx-4 min-w-0 truncate rounded bg-black\/60/g) ?? []).length === 2 && !/bg-\[#243142\] px-(4|3\.5) text-\[10\.5px\] font-bold text-white outline-none active:cursor-grabbing/.test(t16), 'deleting a piece leaves nothing selected; an overlay bar is as narrow as its time');
  const t15 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  ok(/onSelect=\{\(pid\) => \{ setPick\(pid\); selectLayer\(null\); setMainSel\(true\); \}\}/.test(t15), 'a click on the main clip\'s timeline bar selects the clip');
  ok(/laneRows\.map\(\(row, r\) =>/.test(t15) && /segLanes\.get\(g\.id\)\?\.\[k\] === row/.test(t15), 'both editors put photos and videos on top in packed rows');
  ok(!/ring-inset ring-accent`|"z-10 ring-2 ring-inset ring-accent"|\$\{on \? "ring-\[3px\] ring-inset ring-accent" : ""\}/.test(t15) && (t15.match(/\$\{tab\(on\)\}/g) ?? []).length === 6, 'selected bars: one blue frame with blue tabs (founder 2026-11-30: not white)');
  ok(/const tab = \(on: boolean\) => \(on \? "bg-accent" : "bg-ink"\);/.test(t15) && !/bg-white"\s*:\s*"bg-ink"|on \? "bg-white"/.test(t15), 'no white selection tabs or frames');

  // Founder 2026-11-30: the main clip works like a bar on top. Its timeline is the whole file (trimmed off = empty
  // space, the video stays only the pieces), every piece always has trim tabs, and an end drags back out.
  const t17 = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
  // Founder 2026-12-01 (second pass): no zoom while dragging (it made the tab jump away from the mouse). The clip fills
  // the bar except a thin faded strip at an end with footage to get back; the tab stays under the mouse.
  ok(/const scale = drag\?\.scale \?\? len;/.test(t17) && /const h0 = drag\?\.h0 \?\? 0;/.test(t17) && !/STRIP|hasHead|hasTail/.test(t17) && /fileLen=\{fileLen\}/.test(t17) && !/setView\(/.test(t17), 'the bar shows only what plays: no strips of removed footage (founder 2026-12-01: Cut and Delete must look gone); nothing zooms');
  ok(!/faded\("head"|faded\("tail"/.test(t17) && /drag\.side === "end" && drag\.tabS < drag\.p0\) out\.push\(faded\("cut"/.test(t17) && /bg-\[#243142\] opacity-35/.test(t17), 'only while dragging does what the drag cuts off show faded, where it was');
  ok((t17.match(/title="Drag to trim"/g) ?? []).length === 2 && /\{\(b - a\)\.toFixed\(1\)\} s/.test(t17) && (t17.match(/const s = p0 \+ \(v - from\);/g) ?? []).length === 2, 'tabs say Drag to trim; the new length shows; the tab moves with the mouse from where it was grabbed');
  ok(/Math\.max\(minA, atEdge - \(atEdge - minA\) \* Math\.min\(1, -s \/ reach\)\)/.test(t17) && /\(s - scale\) >= reach \? maxB : atEdge \+ \(maxB - atEdge\) \* \(\(s - scale\) \/ reach\)/.test(t17) && (t17.match(/\}, -scale \* 100, scale \* 100, true\);/g) ?? []).length === 2, 'footage comes back by dragging past the bar: 1:1 on it, then the room to the window edge holds the rest (exactly all at the edge)');
  ok(/window\.addEventListener\("pointercancel", up\)/.test(t17) && /window\.addEventListener\("blur", up\)/.test(t17) && /ev\.pointerId === id/.test(t17) && /done\?\.\(ev\?\.type === "pointerup"\);/.test(t17) && (t17.match(/onTrimEnd\(i, saved \? last : \[a, b\], !saved\)/g) ?? []).length === 2 && /if \(cancelled\) \{ seek\(t\); return; \}/.test(t17) && /useEffect\(\(\) => \(\) => dragEnd\.current\?\.\(\), \[\]\);/.test(t17), 'a cancelled or lost release saves nothing; unmount ends a drag');
  ok(/const snap = magnet\(\[\.\.\.pieces\.filter\(\(_, j\) => j !== i\)\.map\(\(o\) => o\.at \+ h0\)/.test(t17) && /setGuide\(sn !== null \? sn - h0 : null\)/.test(t17) && /Math\.max\(fs, Math\.min\(fe - 0\.05, Math\.round/.test(t17), 'shortening snaps to what is drawn, not the moving playhead; frames only from footage in play');
  ok(/\{pieces\.map\(\(q, i\) => \{\s*const \[a, b\] = draft/.test(t17) && !/\{sp && \(/.test(t17) && /Trim start of piece \$\{i \+ 1\}/.test(t17), 'every piece always has its trim tabs');
  ok(/const minA = q\.at - L, maxB = q\.at \+ q\.len \+ R;/.test(t17) && /const ns = Math\.abs\(a - span\.at\) < 1e-9 \? p\.start : rawS <= floor \+ 0\.001 \? floor : Math\.max\(floor, r\(rawS\)\);/.test(t17) && /const ne = Math\.abs\(b - span\.at - span\.len\) < 1e-9 \? p\.end : rawE >= ceil - 0\.001 \? ceil : Math\.min\(ceil, r\(rawE\)\);/.test(t17) && /const ceil = Math\.min\(fileLen, \.\.\.seg\.parts\.filter/.test(t17) && /if \(ns === p\.start && ne === p\.end\) \{ seek\(t\); return; \}/.test(t17), 'a trimmed piece grows back (end or start), never past the file');
  ok(/const canCut = \(cutAt - herePart\.start\) \/ speed >= 0\.1 - 1e-6 && \(herePart\.end - cutAt\) \/ speed >= 0\.1 - 1e-6;/.test(t17) && /\(r3\(file\) - p\.start\) \/ sp >= 0\.1 - 1e-6 && \(p\.end - r3\(file\)\) \/ sp >= 0\.1 - 1e-6/.test(t17) && /\(r3\(file\) - p\.start\) \/ sp < 0\.1 - 1e-6 \|\| \(p\.end - r3\(file\)\) \/ sp < 0\.1 - 1e-6\) return;/.test(t17) && !/\/ sp <= 0\.2|\/ sp > 0\.2|\/ speed > 0\.2/.test(t17), 'Cut works down to 0.1 s from a piece\'s ends: clip editor, Cut, Ctrl+B and Split All (founder 2026-12-01)');
  ok(/const end = Math\.max\(Math\.min\(hi, lo \+ 0\.3\), Math\.min\(hi, snapped \?\? raw\)\);/.test(t17), 'the full editor never lengthens a short piece when its end is dragged in (Codex 2026-12-01)');
  ok(/\.filter\(\(x\) => x >= endMin \+ h0 && x <= p0\)/.test(t17) && /b \+ \(s - p0\)\)\);/.test(t17), 'shortening never snaps past where it was grabbed; the tab moves smoothly (Codex 2026-12-01)');
  ok(/if \(file !== undefined && vref\.current\) vref\.current\.currentTime = Math\.max\(0, file\);/.test(t17) && /onTrim\(i, last, Math\.max\(q\.at, x\), \(q\.start \?\? 0\) \+ \(x - q\.at\) \* speed\);/.test(t17), 'the preview shows the frame under the tab, even footage being brought back (Codex 2026-12-01)');
  ok(/if \(playing \|\| trimming\.current\) return;/.test(t17) && /trimming\.current = true;\s*setDraft/.test(t17), 'the bar\'s own edges give all the footage back wherever the tab was grabbed; the paused sync never overwrites the trim preview (Codex 2026-12-01)');

  ok((t17.match(/focus-visible:!outline-offset-\[-2px\]/g) ?? []).length >= 4, 'focus outlines on the timeline bars and tabs are drawn inside them (outside they showed as a stray line)');
  ok(/const ceil = Math\.min\(fileLen \?\? qe, \.\.\.pieces\.filter\(\(o\) => o !== q && \(o\.start \?\? -1\) >= qe - 0\.001\)/.test(t17) && /const floor = Math\.max\(0, \.\.\.pieces\.filter/.test(t17), 'a piece grows back only into footage no other piece plays (no repeated seconds in the video)');
  ok((t17.match(/from \?\?= v;\s*if \(!moved && v === from\) return;\s*if \(!moved\) begin\("(start|end)", p0\);\s*moved = true;/g) ?? []).length === 2 && /Math\.min\(startMax, a \+ \(s - p0\)\)/.test(t17) && /aria-valuemax=\{round1\(startMax\)\}/.test(t17) && /const startMax = Math\.max\(a, b - 0\.3\), endMin = Math\.min\(b, a \+ 0\.3\);/.test(t17), 'a press on a tab alone trims nothing; a short piece is never nudged the wrong way');
  ok(/width: pctS\(Math\.max\(0, Math\.min\(x\.end, len\) - Math\.min\(x\.start, len\)\)\)/.test(t17) && /width: pctS\(Math\.max\(0, Math\.min\(l\.end, len\) - Math\.min\(l\.at, len\)\)\)/.test(t17) && /left: drag \? pctS\(Math\.max\(0, Math\.min\(scale, drag\.tabS\)\)\) : pct\(t\)/.test(t17), 'text and overlay bars are their true length beside a start strip; the playhead follows the trim tab (Codex 2026-12-01)');
  ok(/Math\.max\(1, e\.clientX - \(p0 \/ scale\) \* rect\.width - 2\)/.test(t17) && /Math\.max\(1, window\.innerWidth - 2 - \(e\.clientX \+ \(\(scale - p0\) \/ scale\) \* rect\.width\)\)/.test(t17) && /drag\.side === "start" && i < drag\.i \? -Math\.max\(0, drag\.p0 - drag\.tabS\)/.test(t17) && /left: pctS\(Math\.max\(0, Math\.min\(scale, tabA\)\)\)/.test(t17), 'all footage is reachable even with little room beside the bar; a growing start pushes earlier pieces left instead of covering them (Codex 2026-12-01)');
  // The export: on its own clip's frames only, drawn by the browser under the texts, with its sound.
  const render = await import('../render/render.mjs');
  const spec = { width: 1080, height: 1920, fps: 30, total: 7, segments: [{ gap: 0, speed: 1, pieces: [{ start: 0, end: 3 }] }, { gap: 0, speed: 1, pieces: [{ start: 0, end: 4 }] }], sounds: [], overlays: [] };
  eq([render.pipFrames(spec, null, { seg: 1, at: 1, end: 3 }), render.pipFrames(spec, null, { seg: 0, at: 0, end: 9 })], [{ from: 120, to: 180 }, { from: 0, to: 90 }], 'a layer shows on its own clip\'s frames, never past its clip');
  const browser = fs.readFileSync('src/lib/browser-export.ts', 'utf8');
  const route = fs.readFileSync('src/app/api/runs/[id]/export/route.ts', 'utf8');
  ok(/Photos and videos on top first \(under the texts\)[\s\S]*Texts on top, then one encoded frame/.test(browser) && /Videos on top play with their own sound/.test(browser) && /segments, sounds, overlays: \[\], pips(, \.\.\.noHook)? \}/.test(route) && /if \(pips\.length && !mode\) return Response\.json/.test(route) && /segments\.some\(s=>s\.layers\.length\)\)throw Error/.test(fs.readFileSync('src/components/export-button.tsx', 'utf8')), 'the browser export draws them under the texts with their sound; the server export (Safari) says to use Chrome, Edge or Firefox');
});
