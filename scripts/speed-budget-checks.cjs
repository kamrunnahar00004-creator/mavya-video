// Speed budgets (founder 2026-11-29: "make sure the export or the product or nothing is slow"). The editor redraws the
// timeline on every drag and every playhead frame, and both exports plan every frame, so the core math must stay fast
// on a big video: 40 clips, each with 6 photos or videos on top, 40 captions. Budgets are generous (several times what
// a laptop needs) so a busy machine never fails them, but anything that scales badly (a loop inside a loop) does.
// Offline. The browser side (page load, editor, export) is timed against the previous build by scripts/browser/speed-ab.sh.
const assert = require('node:assert/strict');
const path = require('node:path');
const { load, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
let checks = 0;
const ok = (c, m) => { checks++; assert.ok(c, m); };

const L = load('src/lib/layers.ts');
const adjust = load('src/lib/adjust.ts');
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust, '@/lib/layers': L });

const VID = '0f8b2c1e-1111-4222-8333-944455556666.mp4';
const layer = (k) => ({ id: `l${k}`, mediaId: VID, kind: 'video', name: 'v', at: k * 0.3, end: 2.5, from: 0, seconds: 30, ratio: 16 / 9, x: 20, y: 20, w: 60, adjust: { speed: 1 + (k % 2) * 0.5, keys: [{ t: 0, zoom: 0, panX: 0, panY: 0 }, { t: 2, zoom: 40, panX: 10, panY: 0 }] } });
const clips = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, label: `Clip ${i}`, mediaId: VID, seconds: 4, start: 0, end: 3, parts: [{ id: 'p0', start: 0, end: 1.5 }, { id: 'p1', start: 1.5, end: 3 }], layers: Array.from({ length: 6 }, (_, k) => layer(k)), ...(i % 3 ? { place: L.placeClip(16 / 9, 'top') } : {}) }));
const run = { hook: { mode: 'avatar', text: '', clip: null, avatarIndex: null, variationIndex: null, generated: { src: '/api/media/x.mp4', seconds: 3, at: 'a' }, layers: Array.from({ length: 6 }, (_, k) => layer(k)) }, demo: { clip: null, frame: 'none', mode: 'clips', clips } };
const texts = Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, text: 'x', start: i * 3, end: i * 3 + 2, x: 50, y: 20, size: 4.6, font: 'TikTok Sans', color: '#fff', style: 'outline' }));

/** Median time of `fn` over `n` runs, in milliseconds. */
function timeIt(fn, n) {
  const times = [];
  for (let i = 0; i < n; i++) { const t = process.hrtime.bigint(); fn(); times.push(Number(process.hrtime.bigint() - t) / 1e6); }
  times.sort((a, b) => a - b);
  return times[Math.floor(n / 2)];
}

finish('speed-budget-checks', 6, () => checks, async () => {
  const render = await import('../render/render.mjs');
  // The editor's timeline (every render of the editor builds it).
  const segs = edit.timeline(run, null);
  ok(segs.length === 41 && segs.every((s) => s.layers.length === 6), 'the big video builds (41 clips, 6 on top of each)');
  const tl = timeIt(() => edit.timeline(run, null), 200);
  ok(tl < 4, `the timeline of a big video builds in ${tl.toFixed(2)} ms (budget 4 ms; it runs on every edit)`);
  // What a drag on a layer bar does on every pointer move.
  const l = segs[5].layers[3];
  const drag = timeIt(() => { for (let k = 0; k < 60; k++) L.retimeLayer(l, { start: 0.5 + k * 0.01, end: 2 + k * 0.01 }, 3); }, 100);
  ok(drag < 2, `60 drag steps on a layer take ${drag.toFixed(2)} ms (budget 2 ms)`);
  // Re-timing every layer of every clip after their clips change (Cut, trim, Undo).
  const remap = timeIt(() => { for (const s of segs) edit.remapLayers(s.storedLayers, { parts: s.parts, speed: 1 }, { parts: s.parts.slice(-1), speed: 1 }); }, 50);
  ok(remap < 15, `re-timing all 246 layers takes ${remap.toFixed(2)} ms (budget 15 ms)`);
  // Both exports: the plan of the whole video and where each layer shows, before the first frame is drawn.
  const segments = segs.map((s) => ({ url: 'x', gap: 0, speed: 1, volume: 1, look: null, pieces: s.parts.map((p) => ({ start: p.start, end: p.end })), ...(s.place ? { place: { ...L.boxPixels(s.place, 1080, 1920), crop: L.cropOf(s.place) } } : {}) }));
  const total = render.planLength({ fps: 30, segments });
  const pips = segs.flatMap((s, i) => s.layers.map((x) => ({ seg: i, at: x.at, end: x.end, from: x.from, speed: L.layerSpeed(x) })));
  const spec = { width: 1080, height: 1920, fps: 30, total, segments, sounds: [], overlays: [], pips };
  const plan = timeIt(() => { const where = render.layout(spec); for (const p of pips) render.pipFrames(spec, where, p); }, 50);
  ok(plan < 10, `planning a big export with 246 layers takes ${plan.toFixed(2)} ms (budget 10 ms)`);
  // Per frame in the browser export: which layers show and at which file time (done for every one of ~3700 frames).
  const where = render.layout(spec);
  const frames = pips.map((p) => render.pipFrames(spec, where, p));
  const perFrame = timeIt(() => { for (let f = 0; f < 3690; f++) for (let k = 0; k < pips.length; k++) if (f >= frames[k].from && f < frames[k].to) render.pipTime(spec, frames[k], pips[k], f); }, 5);
  ok(perFrame < 60, `deciding the layers of all 3690 frames takes ${perFrame.toFixed(1)} ms in total (budget 60 ms)`);
});
