// Editor group selection, delete-many, group paste and inserts (founder 2026-11-07: multi-select and CapCut keys).
// Regression checks for every case the founder and Codex's reviews raised that day. Offline; no browser.
const assert = require('node:assert/strict');
const path = require('node:path');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));

const adjust = load('src/lib/adjust.ts');
const studio = { DEFAULT_FONT: 'TikTok Sans' };
const client = load('src/lib/client.ts', { '@/lib/studio-data': studio });
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust });
const sound = load('src/lib/sound.ts');
const ops = load('src/lib/edit-ops.ts', { '@/lib/adjust': adjust, '@/lib/client': client, '@/lib/edit': edit, '@/lib/sound': sound });
const sel = load('src/lib/selection.ts', { '@/lib/sound': sound });
const { timeline } = edit;

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
// Values from the module sandbox (vm) have its own Array prototype: compare as JSON.
const eq = (a, b, msg) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), msg); };
const T = (id, start, end) => ({ id, text: id, start, end, x: 50, y: 20, size: 4.6, font: 'TikTok Sans', color: '#fff', style: 'outline' });
const media = (n) => `00000000-0000-4000-8000-00000000000${n}.mp4`;
const clip = (id, n, extra = {}) => ({ id, label: id, mediaId: media(n), name: id, seconds: 3, start: 0, end: 3, ...extra });
// A made hook (3 s) in front: only a made hook is on the timeline (founder 2026-12-03).
const hook = { mode: 'upload', text: '', clip: null, generated: { src: `/api/media/${media(0)}`, seconds: 3, at: '2026-11-07T00:00:00Z' }, start: 0, end: 3 };
const runOf = (clips, texts) => ({ id: 'r', title: 't', hook, demo: { clip: null, frame: 'none', mode: 'clips', clips }, texts });
const three = () => [clip('g', 1), clip('b', 2), clip('o', 3)];

// 1. Group selection: toggling, and the stale-group rule (Codex: select a group, add a sound, Delete removed the
//    old group instead of the sound).
{
  eq(sel.toggleInGroup(['t:a'], 't:b'), ['t:a', 't:b'], 'Ctrl-click adds');
  eq(sel.toggleInGroup(['t:a', 't:b'], 't:a'), ['t:b'], 'Ctrl-click again takes it out');
  const keys = ['t:a', 't:b'];
  eq(sel.activeGroup(keys, { selected: true, soundSelected: false, choosing: false, hasSounds: true }), keys, 'a group with a clip/text selected acts');
  eq(sel.activeGroup(keys, { selected: false, soundSelected: true, choosing: false, hasSounds: true }), [], 'a sound picked after the group: the group is inert');
  eq(sel.activeGroup(keys, { selected: true, soundSelected: false, choosing: true, hasSounds: true }), [], 'the sound chooser open over sounds: inert');
  eq(sel.activeGroup(keys, { selected: true, soundSelected: false, choosing: true, hasSounds: false }), keys, 'no sounds at all (the chooser is the empty state): the group still acts');
  eq(sel.activeGroup(['s:1', 's:2'], { selected: false, soundSelected: false, choosing: false, hasSounds: true }), ['s:1', 's:2'], 'a sound-only group acts');
  eq(sel.activeGroup(['t:a'], { selected: true, soundSelected: false, choosing: false, hasSounds: false }), [], 'one key is not a group');
}

// 2. Delete-many: texts, pieces of one clip, pieces across clips, whole clips, the hook kept; magnet on and off.
{
  const split = { ...clip('g', 1), parts: [{ id: 'p1', start: 0, end: 1 }, { id: 'p2', start: 1, end: 2 }, { id: 'p3', start: 2, end: 3 }] };
  const run = runOf([split, clip('b', 2), clip('o', 3)], [T('ta', 3, 4), T('tb', 6, 9), T('tc', 9, 12)]);
  let out = ops.deleteSelection(run, null, ['tc'], [{ seg: 'g', part: 'p2' }]);
  eq(out.demo.clips.find((c) => c.id === 'g').parts.map((p) => p.id), ['p1', 'p3'], 'one piece of a clip goes, the others stay');
  ok(!out.texts.some((t) => t.id === 'tc'), 'a selected text goes');
  out = ops.deleteSelection(run, null, [], [{ seg: 'b', part: 'p0' }, { seg: 'o', part: 'p0' }]);
  eq(out.demo.clips.map((c) => c.id), ['g'], 'whole clips go');
  ok(!out.texts.some((t) => t.id === 'tb' || t.id === 'tc'), 'texts only on deleted clips go with them');
  out = ops.deleteSelection(run, null, [], [{ seg: 'hook', part: 'p0' }, { seg: 'b', part: 'p0' }]);
  ok(out.hook.generated && out.hook.removed === true, 'the hook can be deleted (founder 2026-11-19); it stays in the run, marked removed');
  eq(timeline({ ...run, ...out }, null).map((s) => [s.id, s.offset]), [['g', 0], ['o', 3]], 'magnet on: the video starts on the first demo clip');
  // Magnet off: deleting blue keeps orange in place (a gap takes blue's space).
  out = ops.deleteSelection(run, null, [], [{ seg: 'b', part: 'p0' }], true);
  const segs = timeline({ ...run, ...out }, null);
  ok(Math.abs(segs.find((s) => s.id === 'o').offset - 9) < 1e-9, 'magnet off: the clip after stays at 9 s');
  out = ops.deleteSelection(run, null, [], [{ seg: 'b', part: 'p0' }], false);
  ok(Math.abs(timeline({ ...run, ...out }, null).find((s) => s.id === 'o').offset - 6) < 1e-9, 'magnet on: the clip after moves up to 6 s');
}

// 2b. Deleting the hook (founder 2026-11-19: "editor is a free thing. anyone can / should be able to edit anything").
{
  const run = runOf(three(), [T('hook', 0, 3), T('ta', 3, 5), T('tb', 7, 9)]);
  let out = edit.removeDemoClip(run, 'hook', run.texts);
  ok(out.hook.removed === true, 'the hook is marked removed, not lost');
  ok(!out.texts.some((t) => t.id === 'hook'), 'the hook text goes with the hook');
  eq(out.texts.map((t) => [t.id, t.start, t.end]), [['ta', 0, 2], ['tb', 4, 6]], 'magnet on: texts after it move up by the hook length');
  eq(timeline({ ...run, ...out }, null).map((s) => s.id), ['g', 'b', 'o'], 'the timeline starts on the first demo clip');
  out = edit.removeDemoClip(run, 'hook', run.texts, true);
  eq(timeline({ ...run, ...out }, null).map((s) => [s.id, s.offset]), [['g', 3], ['b', 6], ['o', 9]], 'magnet off: the clips stay put, a gap takes the hook');
  const alone = runOf([], [T('hook', 0, 3)]);
  out = edit.removeDemoClip(alone, 'hook', alone.texts);
  ok(!out.hook.removed && timeline({ ...alone, ...out }, null).length === 1, 'the only clip on the timeline is never deleted');
  out = ops.deleteSelection(alone, null, [], [{ seg: 'hook', part: 'p0' }]);
  ok(!out.hook.removed, 'delete-many keeps the only clip too');
  const lone = { ...runOf([clip('g', 1)], [T('ta', 0, 2)]), hook: { ...hook, removed: true } };
  out = edit.removeDemoClip(lone, 'g', lone.texts);
  eq(timeline({ ...lone, ...out }, null).map((s) => s.id), ['g'], 'hook deleted: the last demo clip is never deleted either');
  const back = { ...run, hook: { ...run.hook, removed: undefined } };
  eq(timeline(back, null)[0].id, 'hook', 'clearing removed (Undo, a new hook) puts the hook back in front');

  // Codex 2026-11-19: a hook generated after the hook was deleted comes back in front; demo captions move after it
  // and are never retimed as if the first demo clip were the old hook.
  const gen = load('src/lib/generation-edit.ts', { '@/lib/edit': edit, '@/lib/studio-data': studio, '@/lib/client': client, '@/lib/adjust': adjust });
  const deleted = { ...run, ...edit.removeDemoClip(run, 'hook', run.texts) };
  const patched = gen.generationPatch(deleted, deleted, { src: '/api/media/new.mp4', seconds: 2, at: 'now' }, 'new hook');
  ok(!patched.hook.removed, 'a new generated hook is shown again');
  eq(patched.texts.map((t) => [t.id, t.start, t.end]), [['hook', 0, 2], ['ta', 2, 4], ['tb', 6, 8]], 'demo captions move later by the new hook, the hook caption sits on it');
  eq(timeline({ ...deleted, ...patched }, null)[0].id, 'hook', 'the new hook is first on the timeline');

  // Codex 2026-11-19: putting the hook back after a magnet-off delete fills the gap it left (no black space, captions stay).
  const held = { ...run, ...edit.removeDemoClip(run, 'hook', run.texts, true) };
  const room = edit.roomForHook(held, 3, held.texts);
  const restored = { ...held, ...room, hook: { ...held.hook, removed: undefined } };
  eq(timeline(restored, null).map((s) => [s.id, s.offset]), [['hook', 0], ['g', 3], ['b', 6], ['o', 9]], 'restored hook fills the gap, clips stay put');
  eq(restored.texts.map((t) => [t.id, t.start]), [['ta', 3], ['tb', 7]], 'captions stay on their clips');
  const room2 = edit.roomForHook(deleted, 3, deleted.texts);
  eq(room2.texts.map((t) => [t.id, t.start]), [['ta', 3], ['tb', 7]], 'magnet-on delete: putting it back pushes everything by the hook length');

  // Captions: with the hook deleted, the opening words are the first seconds' texts (not the old hook window).
  const sp = load('src/lib/scheduled-posts.ts');
  ok(sp.hookWords([T('AI UGC copied a viral hook', 0, 2.4), T('later', 4, 6)], null) === 'AI UGC copied a viral hook', 'no hook: the first 3 s of texts are the caption hook words');
}

// 3. Group paste placement (Codex: non-adjacent clips; a layer before the first clip; between clips; no clips).
{
  // Green (3-6) and orange (9-12) copied; pasted at the end (anchor 12): copies at 12-15 and 15-18.
  const place = sel.groupPlacer([{ lo: 3, len: 3 }, { lo: 9, len: 3 }], 3, 12);
  ok(place(9) === 15, `orange's caption (9) lands on the orange copy at ${place(9)}`);
  ok(place(4) === 13, 'inside the first copy');
  ok(place(7) === 15, `between the copies (7): ${place(7)}, never past the next copy's start (15)`);
  ok(place(2) === 11, 'before the first copied clip it keeps its distance');
  ok(sel.groupPlacer([{ lo: 3, len: 3 }], 3, 1)(0) === 0, 'never below 0');
  ok(sel.groupPlacer([], 3, 1)(6) === 4, 'no clips: same spacing from the playhead');
}

// 4. Pasted sounds keep their rows apart (Codex: overlapping copies on one row cut each other short).
{
  const rowFor = sel.pastedRows([0, 1], [0, 1]);
  ok(rowFor(0) === 2 && rowFor(1) === 3, 'two copied rows become two new rows after the existing ones');
  const pieces = [
    { id: 'a', at: 6, end: 12, row: rowFor(0), start: 0 },
    { id: 'b', at: 8, end: 12, row: rowFor(1), start: 0 },
  ];
  ok(sound.pieceEnd(pieces, 0, 20) === 12 && sound.pieceEnd(pieces, 1, 20) === 12, 'both pasted sounds keep their full length');
}

// 5. Inserting clips moves the sounds after the insert point like the texts (Codex: sounds stayed behind).
{
  const moved = sound.shiftSounds([{ id: 'a', at: 0, end: 12, start: 0 }, { id: 'b', at: 6, end: 9, start: 1 }, { id: 'c', at: 9, start: 0 }], 6, 3);
  eq(moved.map((p) => [p.at, p.end, p.start]), [[0, 12, 0], [9, 12, 1], [12, undefined, 0]], 'from the insert point on they move by the inserted length; a sound playing across it stays');
}

// 6. The real insert (edit-ops insertClipsChange, what the editor saves): texts and sounds after the insert point
//    move with what comes after; a sound playing across it stays; inserting at the end moves nothing.
{
  const run = { ...runOf(three(), [T('tb', 6, 9)]), sounds: [{ id: 'all', at: 0, end: 12, start: 0 }, { id: 'sb', at: 6, end: 9, start: 0, row: 1 }] };
  let r = run;
  for (const c of [clip('n1', 4), clip('n2', 5)]) r = { ...r, ...ops.insertClipsChange(r, [c], 1 + ['n1', 'n2'].indexOf(c.id)) };
  eq(r.demo.clips.map((c) => c.id), ['g', 'n1', 'n2', 'b', 'o'], 'two inserts in one paste keep their order');
  eq(r.texts.map((t) => [t.start, t.end]), [[12, 15]], "blue's caption moved 6 s");
  eq(r.sounds.map((p) => [p.id, p.at, p.end]), [['all', 0, 12], ['sb', 12, 15]], "blue's sound moved 6 s; the sound across the insert point stayed");
  const end = ops.insertClipsChange(run, [clip('n3', 4)]);
  ok(end.sounds === undefined && end.texts[0].start === 6, 'inserting at the end moves nothing');
}

// 7. The real group paste layers (selection pasteGroupLayers, what the editor applies): rows apart, full lengths,
//    texts onto their clips' copies, existing sounds after the insert point moved.
{
  let n = 0;
  const existing = [{ id: 'e0', at: 0, end: 12, start: 0, row: 0 }, { id: 'e1', at: 9, end: 12, start: 0, row: 1 }];
  const group = { clips: [{ lo: 3, len: 3 }, { lo: 9, len: 3 }], base: 3, texts: [T('tc', 9, 12)], sounds: [{ p: { id: 's0', at: 3, start: 0, row: 0 }, len: 3 }, { p: { id: 's1', at: 4, start: 0, row: 5 }, len: 2 }] };
  const out = sel.pasteGroupLayers(group, { anchor: 6, from: 6, existing, explicitSounds: true, newId: () => 'new' + n++ });
  eq(out.texts.map((x) => [x.t.id, x.start, x.end]), [['tc', 9, 12]], "orange's caption lands on the orange copy (6 + 3)");
  const pasted = out.sounds.filter((p) => p.id.startsWith('new'));
  ok(new Set(pasted.map((p) => p.row)).size === 2 && pasted.every((p) => p.row >= 2), `copied rows get new rows of their own (${pasted.map((p) => p.row)})`);
  const all = out.sounds;
  ok(pasted.every((p) => { const i = all.indexOf(p); return Math.abs(sound.pieceEnd(all, i, 30) - p.end) < 1e-9; }), 'every pasted sound plays its full length');
  eq(all.filter((p) => !p.id.startsWith('new')).map((p) => [p.id, p.at]), [['e0', 0], ['e1', 15]], 'the existing sound after the insert point moved by the pasted clips (6 s)');
  ok(sel.pasteGroupLayers({ ...group, sounds: [] }, { anchor: 6, from: 6, existing, explicitSounds: true, newId: () => 'x' }).sounds === null, 'no copied sounds: sounds untouched');
}

console.log(`editor-checks: ${checks} checks pass`);
