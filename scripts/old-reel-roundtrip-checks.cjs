// Desktop plan D0 (Codex 2027-01-02): every old reel opens in the one new editor. Fields only the old computer editor
// makes (layers, hidden trimmed layers, overlapping videos on top, crop, place, rotate, zoom keyframes, piece ids and
// their own looks, gaps, speed, volume, sound timing) must survive an unrelated phone edit, the save check, a reload
// (JSON), Undo (the editor's snapshot stack), and reach both export paths unchanged (one spec: the export route's "sources"
// answer is what the browser renders and the same segments go to the server).
const assert = require('node:assert/strict'), path = require('node:path');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));
const adjust = load('src/lib/adjust.ts'), L = load('src/lib/layers.ts');
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust, '@/lib/layers': L });
const sound = load('src/lib/sound.ts');
const client = load('src/lib/client.ts', { '@/lib/studio-data': { DEFAULT_FONT: 'TikTok Sans' } });
const ops = load('src/lib/edit-ops.ts', { '@/lib/edit': edit, '@/lib/adjust': adjust, '@/lib/client': client, '@/lib/sound': sound });
const layersOut = load('src/lib/export-layers.ts', { '@/lib/client': client, '@/lib/edit': edit });
const phoneLib = load('src/lib/phone-editor.ts', { '@/lib/edit': edit, '@/lib/adjust': adjust });
const valid = load('src/lib/server/run-validation.ts', { '@/lib/client': { AVATAR_TONES: [['#000', '#fff']] }, '@/lib/layers': L });
let render = null; // ESM: loaded in main
const J = (x) => JSON.stringify(x);
let n = 0; const check = async (name, fn) => { try { await fn(); n++; } catch (e) { console.error(`old-reel: ${name}`); throw e; } };

const M = (k) => `0f8b2c1e-1111-4222-8333-9444555566${String(k).padStart(2, '0')}`;
const keys = [{ t: 0.5, zoom: 10, panX: 0, panY: 0 }, { t: 2.5, zoom: 45, panX: 20, panY: -10 }];
const layer = (id, kind, k, at, end, extra = {}) => ({ id, kind, mediaId: `${M(k)}.${kind === 'video' ? 'mp4' : 'png'}`, name: `${id}.${kind === 'video' ? 'mp4' : 'png'}`, at, end, from: 0, x: 10, y: 10, w: 40, ratio: 16 / 9, ...(kind === 'video' ? { seconds: 8 } : {}), ...extra });
const NOW = '2027-01-02T12:00:00.000Z';
const old = {
  id: 'run-old', updatedAt: NOW,
  hook: { mode: 'avatar', text: 'wait what', clip: null, avatarIndex: 0, variationIndex: null, generated: { src: `/api/media/${M(1)}.mp4`, seconds: 5, at: NOW }, start: 0.2, end: 4.8,
    parts: [{ id: 'h1', start: 0.2, end: 2 }, { id: 'h2', start: 2.5, end: 4.8, adjust: { brightness: 12, keys } }], adjust: { contrast: 8, zoom: 5 }, layers: [layer('hl', 'image', 2, 0.5, 2)] },
  demo: { clip: null, frame: 'none', mode: 'clips', clips: [
    // The computer's kind of clip: cropped and moved, turned, own keyframes, two pieces with their own looks, a gap,
    // speed and volume, two videos on top that overlap, a photo, and one layer trimmed out of view (past its end).
    { id: 'c1', label: 'Old clip', mediaId: `${M(3)}.mp4`, seconds: 12, start: 1, end: 9, gap: 0.4, group: 'c1',
      place: { x: 8, y: 14, w: 70, ratio: 16 / 9, crop: [0.1, 0.05, 0.15, 0.1] },
      adjust: { speed: 1.25, volume: 60, rotate: 90, flip: true, keys },
      parts: [{ id: 'pa', start: 1, end: 4, adjust: { saturation: -20, brightness: 5, keys: [{ t: 2, zoom: 30, panX: 5, panY: 5 }] } }, { id: 'pb', start: 5, end: 9, adjust: { warmth: 15, brightness: 20 } }],
      layers: [layer('v1', 'video', 4, 0.5, 3), layer('v2', 'video', 5, 2, 4.5, { x: 30 }), layer('p1', 'image', 6, 1, 2), layer('hid', 'image', 7, 9, 11)] },
    { id: 'c2', label: 'Plain clip', mediaId: `${M(8)}.mp4`, seconds: 6, start: 0, end: 6 },
  ] },
  texts: [{ id: 'hook', text: 'wait what', start: 0, end: 3, x: 50, y: 30, size: 9, font: 'TikTok Sans', color: '#ffffff', style: 'classic' }, { id: 't2', text: 'on c2', start: 11, end: 13, x: 50, y: 70, size: 7, font: 'TikTok Sans', color: '#ffffff', style: 'classic' }],
  sounds: [{ id: 's1', kind: 'upload', src: `/api/media/${M(9)}.mp3`, name: 'beat', start: 3, at: 1.5, end: 12, length: 30, volume: 70, row: 0 }],
};

// The export route, as both paths get it (mode "sources" = the spec the browser renders; the same segments and sounds
// go to the render server). Links: the file's own key, so the spec compares by content.
const route = (run) => load('src/app/api/runs/[id]/export/route.ts', {
  'next/server': { after: () => {} }, '@/lib/export-layers': layersOut,
  '@/lib/server/billing-state': { billingRpc: async () => true },
  // The text images the browser uploaded: owned and finished (any chain of filters, then the rows for the ids asked).
  '@/lib/supabase/server': { createSupabaseAdminClient: () => ({ from: (table) => { let ids = []; const q = { select: () => q, eq: () => q, lte: () => q, in: (_k, v) => { ids = v; return q; }, then: (res) => res({ data: ids.map((id) => (table === 'media' ? { id } : { media_id: id })), error: null }) }; return q; } }) },
  '@/lib/server/export-jobs': { exportJob: async () => null }, 'node:crypto': require('node:crypto'),
  '@/lib/adjust': adjust, '@/lib/edit': edit, '@/lib/layers': L, '@/lib/sound': sound, '@/lib/copy-eta': { copyEta: () => 0 },
  '@/lib/server/store': { cloud: () => true, getRun: async () => run, libraryLink: async (_k, id) => `lib:${id}`, mediaAccess: async () => ({ size: 1000 }), mediaLink: async (id) => `media:${id}`, mediaUploadLink: async () => '', newUpload: async () => '' },
  '@/lib/server/who': { currentUser: async () => 'owner', signInFirst: () => new Response(null, { status: 401 }) },
  '@/lib/server/previews': { exportSource: async () => 'copy', masterKey: (id) => `master:${id}`, masterReady: async () => true, previewKey: (id) => `preview:${id}`, previewReady: async () => true, requestPreview: async () => {} },
  '@/lib/server/r2': { signedGet: async (k) => `signed:${k}`, signedPut: async () => '' },
  '../../../../../../render/render.mjs': render,
}, { RENDER_URL: 'https://fixture.invalid', RENDER_SECRET: 'fixture-only' });
const post = (run, body) => route(run).POST(new Request('http://fixture/api/runs/x/export', { method: 'POST', body: J(body) }), { params: Promise.resolve({ id: run.id }) });
async function specOf(run) {
  const r = await post(run, { mode: 'sources', snapshot: run.updatedAt });
  assert.equal(r.status, 200, `export answered ${r.status}`);
  return (await r.json()).spec;
}
const clip = (run, id) => edit.demoClips(run).find((c) => c.id === id);
const OLD_FIELDS = (c) => J({ place: c.place, adjust: c.adjust, parts: c.parts, layers: c.layers, gap: c.gap, start: c.start, end: c.end, group: c.group });
const saveAndReload = (run) => { assert.ok(valid.validRunPatch({ hook: run.hook, demo: run.demo, texts: run.texts, sounds: run.sounds }), 'the save check takes it'); return JSON.parse(J(run)); };

(async () => {
  render = { ...(await import('../render/render.mjs')) };
  await check('the old reel passes the save check and reloads unchanged', () => {
    assert.equal(J(saveAndReload(old)), J(old));
  });
  const before = await specOf(old);
  await check('server path: a reel with photos/videos on top is sent to the browser export (by design), not dropped', async () => {
    const r = await post(old, { snapshot: old.updatedAt, texts: layersOut.exportLayers(old).map((t, i) => ({ id: t.id, mediaId: `${M(50 + i)}.png`, x: 10, y: 10 })) });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /export in Chrome, Edge or Firefox/);
  });
  await check('export spec carries every old field (both paths share it)', () => {
    const s1 = before.segments[1];
    assert.equal(before.segments.length, 3);
    assert.ok(s1.place && s1.place.crop && s1.whole, 'placed + turned clip exports whole, with its box and crop');
    assert.equal(s1.gap, 0.4); assert.equal(s1.speed, 1.25); assert.equal(s1.volume, 0.6);
    assert.equal(J([s1.look.rotate, s1.look.flip, s1.look.keys]), J([90, true, keys]));
    assert.equal(J(s1.pieces.map((p) => [p.start, p.end, p.look?.saturation ?? null, p.look?.warmth ?? null, p.look?.keys?.length ?? null])), J([[1, 4, -20, 0, 1], [5, 9, 0, 15, 2]]), 'piece 2 has no keyframes of its own: it moves with the clip');
    assert.equal(J(before.pips.filter((p) => p.seg === 1).map((p) => [p.kind, p.at, p.end])), J([['video', 0.5, 3], ['video', 2, 4.5], ['image', 1, 2]]), 'overlapping videos and the photo; the hidden one does not draw');
    assert.equal(J(before.segments[0].pieces.map((p) => p.look?.brightness ?? null)), J([null, 12]), 'hook pieces keep their own look');
    assert.equal(J(before.sounds.map((x) => [x.at, x.start, x.volume, Math.round(x.dur * 100) / 100])), J([[1.5, 3, 0.7, 10.5]]), 'sound timing: from 1.5 s to its own end at 12 s');
    // Exact box and crop in output pixels (Codex: not just "some place").
    const pl = clip(old, 'c1').place;
    assert.equal(J(s1.place), J({ ...L.boxPixels(pl, before.width, before.height), crop: L.cropOf(pl) }));
    assert.equal(J(before.segments[1].pieces.map((p) => p.look.brightness)), J([5, 20]), 'pieces keep their own, different looks');
    // The texts drawn on top (real export layers, not stubbed): both texts, the hook text first.
    assert.equal(J(layersOut.exportLayers(old).map((t) => t.id)), J(['hook', 't2']));
  });
  // Unrelated phone edits, each on clip 2 or a text: clip 1 and the hook must come through untouched.
  const edits = [
    ['trim clip 2', (r) => ({ ...r, ...ops.partsChange(r, null, 'c2', [{ id: 'p0', start: 1, end: 5 }]) })],
    ['speed on clip 2', (r) => ({ ...r, demo: { ...r.demo, clips: edit.demoClips(r).map((c) => (c.id === 'c2' ? { ...c, adjust: { ...(c.adjust ?? {}), speed: 1.5 } } : c)) } })],
    ['split clip 2', (r) => ({ ...r, ...edit.splitDemoClip(r, 'c2', 3, 'c3', 'q1') })],
    ['edit a text', (r) => ({ ...r, texts: r.texts.map((t) => (t.id === 't2' ? { ...t, text: 'changed' } : t)) })],
  ];
  for (const [name, fn] of edits) {
    await check(`${name}: clip 1 and the hook unchanged through save, reload, undo/redo and export`, async () => {
      // Undo/Redo the phone way (src/lib/phone-editor.ts pushSnap): the edit pushes the old snapshot.
      const snap = (r) => ({ hook: r.hook, demo: r.demo, texts: r.texts, sounds: r.sounds, sourceRefId: null });
      const edited = fn(old);
      assert.notEqual(J(snap(edited)), J(snap(old)), 'the edit really changed something');
      let past = phoneLib.pushSnap([], snap(old));
      const next = saveAndReload(edited);
      assert.equal(OLD_FIELDS(clip(next, 'c1')), OLD_FIELDS(clip(old, 'c1')));
      assert.equal(J(next.hook), J(old.hook));
      // Undo gives the old reel back exactly (the editor's Redo itself is tested in the browser: edit-volume-redo,
      // edit-heap, edit-drag-undo).
      const undone = past[past.length - 1]; past = past.slice(0, -1);
      assert.equal(J(undone), J(snap(old)));
      assert.equal(past.length, 0);
      const after = await specOf({ ...next, updatedAt: NOW });
      assert.equal(J(after.segments.slice(0, 2)), J(before.segments.slice(0, 2)), 'hook and clip 1 export the same');
      assert.equal(J(after.pips.filter((p) => p.seg <= 1)), J(before.pips.filter((p) => p.seg <= 1)));
    });
  }
  // A phone Edit on clip 1 itself (the shared rule): its pieces keep their difference and keyframes, place and the
  // hidden layer stay.
  await check('phone Edit on the old clip: piece looks shift, keyframes, place and layers stay', async () => {
    const c = clip(old, 'c1');
    const patch = { brightness: 10 };
    const next = { ...old, demo: { ...old.demo, clips: edit.demoClips(old).map((x) => (x.id !== 'c1' ? x : { ...x, adjust: { ...x.adjust, ...patch }, parts: x.parts.map((p) => (p.adjust ? { ...p, adjust: adjust.pieceLook(p.adjust, patch, x.adjust) } : p)) })) } };
    const back = saveAndReload(next), nc = clip(back, 'c1');
    assert.equal(J([nc.place, nc.layers, nc.adjust.keys, nc.parts.map((p) => p.adjust.keys ?? null)]), J([c.place, c.layers, c.adjust.keys, c.parts.map((p) => p.adjust.keys ?? null)]));
    const s = (await specOf(back)).segments[1];
    assert.equal(J(s.pieces.map((p) => p.look.brightness)), J([15, 30]), 'each piece moves by the clip change and keeps its difference');
  });
  console.log(`old-reel-roundtrip-checks: ${n} checks pass`);
})().catch((e) => { console.error(e); process.exit(1); });
