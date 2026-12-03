// The hook and the demo are independent (founder 2026-12-03): "a hook is just like any clip". With no hook made, the
// preview and the export start on demo clip 1 (no empty hook slot); the hook alone, the demo alone, or both export.
// Offline; no browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));

const adjust = load('src/lib/adjust.ts');
const client = load('src/lib/client.ts', { '@/lib/studio-data': { DEFAULT_FONT: 'TikTok Sans' } });
const edit = load('src/lib/edit.ts', { '@/lib/adjust': adjust });
const gen = load('src/lib/generation-edit.ts', { '@/lib/edit': edit, '@/lib/client': client, '@/lib/adjust': adjust });

let checks = 0;
const ok = (c, m) => { checks++; assert.ok(c, m); };
const eq = (a, b, m) => { checks++; assert.equal(JSON.stringify(a), JSON.stringify(b), m); };
const T = (id, start, end) => ({ id, text: id, start, end, x: 50, y: 20, size: 4.6, font: 'TikTok Sans', color: '#fff', style: 'outline' });
const clip = (id, n) => ({ id, label: id, mediaId: `00000000-0000-4000-8000-00000000000${n}.mp4`, name: id, seconds: 3, start: 0, end: 3 });
const made = { src: '/api/media/h.mp4', seconds: 4, at: '2026-12-03T00:00:00Z' };
// A library hook picked but not made: before, its 3 s source sat in front as a placeholder.
const picked = { mode: 'upload', text: 'my own line', clip: null, avatarIndex: null, variationIndex: null, start: 0, end: 3, face: { kind: 'character', id: 'olivia' }, textX: 40, textY: 70, color: '#ff0000' };
const source = { id: 'ref', mediaId: 'ref.mp4' };
const hook4 = { ...picked, generated: made, start: 0, end: 4 };
const runOf = (hook, clips, texts) => ({ id: 'r', title: 't', sourceRefId: 'ref', hook, demo: { clip: null, frame: 'none', mode: 'clips', clips }, ...(texts ? { texts } : {}) });
const ids = (segs) => segs.map((s) => [s.id, s.offset]);

// 1. The timeline: only a made hook is on it.
eq(ids(edit.timeline(runOf(picked, [clip('a', 1), clip('b', 2)]), source)), [['a', 0], ['b', 3]], 'no hook made: the video starts on demo clip 1 at 0 s');
eq(ids(edit.timeline(runOf(hook4, []), source)), [['hook', 0]], 'a hook and no demo: just the hook');
eq(ids(edit.timeline(runOf(hook4, [clip('a', 1)]), source)), [['hook', 0], ['a', 4]], 'both: the hook, then the demo');
eq(edit.timeline(runOf(picked, []), source), [], 'neither: nothing to play');
eq(ids(edit.timeline(runOf({ ...hook4, removed: true }, [clip('a', 1)]), source)), [['a', 0]], 'a hook deleted in the editor: the demo starts the video, as before');
ok(edit.hookIn(runOf(hook4, [])) && !edit.hookIn(runOf(picked, [])) && !edit.hookIn(runOf({ ...hook4, removed: true }, [])), 'hookIn: made and not deleted');
const step4 = edit.hookSegment(runOf(picked, [clip('a', 1)]), source);
ok(step4.id === 'hook' && step4.offset === 0 && step4.src === '/api/media/ref.mp4' && !step4.editable, 'step 4 still shows the picked hook as a clip (not on the timeline)');

// 2. Texts: a hook not made has no text on the timeline; its words and look wait on the hook.
eq(client.runTexts(runOf(picked, [clip('a', 1)])), [], 'no hook made: no hook text over the demo');
eq(client.runTexts(runOf(hook4, [])).map((t) => [t.id, t.text, t.end]), [['hook', 'my own line', 4]], 'a made hook (older run without texts): its text, as before');
const item = client.hookTextItem(picked, 'x', 2.5);
eq([item.x, item.y, item.color, item.end], [40, 70, '#ff0000', 2.5], 'the hook text keeps the place and look saved on the hook');

// 3. Making the hook after the demo: it goes in front, every demo text moves later by its length.
{
  const run = runOf(picked, [clip('a', 1), clip('b', 2)], [T('ta', 0, 2), T('tb', 3, 6)]);
  const out = gen.generationPatch(run, run, made, 'suggested line', ['stolen caption']);
  const next = { ...run, ...out };
  eq(ids(edit.timeline(next, source)), [['hook', 0], ['a', 4], ['b', 7]], 'the new hook is in front');
  eq(out.texts.map((t) => [t.id, t.start, t.end]), [['hook', 0, 4], ['ta', 4, 6], ['tb', 7, 10]], 'demo texts stay on their clips; the hook text covers the hook');
  eq(out.texts[0].text, 'my own line', 'the seller\'s own hook words are kept');
  eq([out.texts[0].x, out.texts[0].y, out.texts[0].color], [40, 70, '#ff0000'], 'in the look saved on the hook');
  const fresh = gen.generationPatch({ ...run, hook: { ...picked, text: 'stolen caption' } }, { ...run, hook: { ...picked, text: 'stolen caption' } }, made, 'suggested line', ['stolen caption']);
  eq(fresh.texts[0].text, 'suggested line', 'a placeholder hook line becomes the suggested one');
  ok(!out.hook.removed && out.hook.generated.src === made.src, 'the hook is in the video');
}
{
  const run = runOf(hook4, [clip('a', 1)], [T('hook', 0, 4), T('ta', 4, 6)]);
  const regen = { src: '/api/media/h2.mp4', seconds: 2, at: '2026-12-03T01:00:00Z' };
  const out = gen.generationPatch(run, run, regen, 'line');
  eq(out.texts.map((t) => [t.id, t.start, t.end]), [['hook', 0, 2], ['ta', 2, 4]], 'a new hook over a made one: texts re-time, as before');
}

// 4. Deleting: with no hook made, the only demo clip can go (as before the slot left); a made hook keeps one clip.
{
  const run = runOf(picked, [clip('a', 1)], [T('ta', 0, 2)]);
  const out = edit.removeDemoClip(run, 'a', run.texts);
  eq([out.demo.clips.length, out.texts.length], [0, 0], 'no hook made: the only demo clip and its text can go');
  const withHook = runOf({ ...hook4, removed: true }, [clip('a', 1)], []);
  eq(edit.removeDemoClip(withHook, 'a', []).demo.clips.length, 1, 'hook deleted: the last demo clip stays (something always plays)');
  const hookOnly = runOf(hook4, [], []);
  ok(!edit.removeDemoClip(hookOnly, 'hook', []).hook.removed, 'a made hook that is the only clip stays');
}

{
  // A hook text dragged onto demo clip 1, then the hook deleted: the text stays, no longer the hook's (Codex 2026-12-03).
  const run = runOf(hook4, [clip('a', 1)], [T('hook', 4.5, 6), T('ta', 4, 5)]);
  const out = edit.removeDemoClip(run, 'hook', run.texts);
  eq(out.texts.map((t) => [t.id, t.start, t.end]), [[edit.FREED_HOOK_TEXT, 0.5, 2], ['ta', 0, 1]], 'the moved hook text stays on its clip as a plain text');
  const inside = edit.removeDemoClip(runOf(hook4, [clip('a', 1)], [T('hook', 0, 4)]), 'hook', [T('hook', 0, 4)]);
  eq(inside.texts, [], 'a hook text on the hook goes with it, as before');
}

// 5. The wiring: export, the button, the page and the preview.
const route = fs.readFileSync('src/app/api/runs/[id]/export/route.ts', 'utf8');
ok(!route.includes('Generate the hook first'), 'export no longer needs a hook');
ok(/if \(!timeline\(run, null\)\.some\(\(s\) => s\.src\)\) return Response\.json\(\{ error: "Add a hook or a demo clip first\." \}/.test(route), 'export needs only something to play');
ok(/const at=hookIn\(run\)\?demoAt\(spec\):null/.test(route), 'no hook in the video: no separate demo part');
const save = fs.readFileSync('src/app/api/runs/[id]/route.ts', 'utf8');
ok(/const replaced = Boolean\(gone && body\?\.hook\?\.versions\?\.some\(\(v\) => v\.src === gone\.src && v\.at === gone\.at\)\);\s*if \(body\?\.hook && !body\.hook\.generated && current\.hook\.generated && !replaced\)/.test(save), 'Replace (the clip moved into the history) is saved; an early save still keeps the clip (Codex 2026-12-03)');
ok(save.includes('const own = hookIn(merged) || !texts.some((t) => t.id === "hook") ? texts : texts.map((t) => (t.id === "hook" ? { ...t, id: FREED_HOOK_TEXT } : t));') && save.includes('const contained = containTexts(own, timeline(merged, null));'), 'the server keeps no text as the hook\'s on a video with no hook; such a text stays as a plain one (Codex 2026-12-03)');
const button = fs.readFileSync('src/components/export-button.tsx', 'utf8');
ok(button.includes('"Add a hook or a demo clip first"') && !button.includes('Generate the hook and add a demo first'), 'the Export button says what it needs');
const view = fs.readFileSync('src/components/run-view.tsx', 'utf8');
ok(view.includes('const ready = hookIn(run) || demoClips(run).some((c) => clipSrc(c));'), 'Export is ready with a hook or a demo');
ok(/const noHook = hookIn\(run\) \? \{\} : \{ noHook: true \};/.test(route) && route.includes('overlays: [], pips, ...noHook }') && route.includes('overlays,...noHook};'), 'the render spec says when there is no hook');
ok(view.includes('const own = base?.text ?? hook.text;') && view.includes('const keep = Boolean(own) && ![DEFAULT_HOOK_TEXT, source?.recipe?.onScreenText?.[0]?.text, source?.title].includes(own);'), 'picking a hook keeps the seller\'s own line, also with no hook in the video');
ok(/\} else if \(cur && !line && next && placeholders\.includes\(cur\.hook\.text\)\) \{\s*\/\/[^\n]*\n\s*save\(\{ hook: \{ \.\.\.cur\.hook, text: next \} \}\);/.test(view), 'the script\'s hook line reaches a hook not made yet');
ok(view.includes('const own = hook.text && ![DEFAULT_HOOK_TEXT, source?.recipe?.onScreenText?.[0]?.text, source?.title].includes(hook.text) ? hook.text : "";') && view.includes(': hookTextItem(hook, blankText ? "" : own || text, end);'), 'Upload own hook keeps the seller\'s own line saved on the hook (Codex 2026-12-03)');
ok(view.includes('texts={hook.generated ? texts : []}') && view.includes('noTexts={!hook.generated}'), 'step 4 shows no texts before the hook is made (they would be demo texts)');
ok(/const rest = texts\.filter\(\(x\) => x\.id !== "hook"\);\s*save\(\{ hook: next, texts: hookIn\(run\) \? cutOutTexts\(rest, 0, hookSeg\.len\) : rest \}\);/.test(view), 'Replace takes the hook out of the video; later texts move up');
const preview = fs.readFileSync('src/components/run-preview.tsx', 'utf8');
ok(/const \{ file: at, i: piece \} = seg \? fileAt\(seg, time - seg\.offset\) : \{ file: 0, i: 0 \};/.test(preview) && preview.includes('Your hook and demo play here') && preview.includes('{!playing && seg && ('), 'the preview handles an empty video (no play button over its words)');
ok(!preview.includes('{seg.id === "hook" && hookCover}') && preview.includes('{!seg && hookCover}'), 'the hook being made shows its progress when nothing else plays; a demo keeps playing');
ok(preview.includes('const time = total > 0 ? Math.min(t, total - 0.001) : 0;') && (preview.match(/\/ total\) \* 100/g) || []).length === 1, 'an empty preview stays at 0 (no -Infinity% bar, Codex 2026-12-03)');
const tools = fs.readFileSync('src/components/editor-tools.tsx', 'utf8');
ok(/if \(!seg\) return <div[^>]*>Your hook and demo play here<\/div>;/.test(tools), 'the editor\'s video handles an empty video');
ok(tools.includes('{noTexts ? null : mine.length > 0 ? (') && tools.includes('disabled={videoLen <= 0}') && /if \(copied\.kind === "text"\) \{\s*\/\/[^\n]*\n\s*if \(videoLen <= 0\) return;/.test(tools), 'no text can be added to an empty video');

// 6. The browser export cuts no demo part from a video with no hook (Codex 2026-12-03: it cut clip 2 off as "the demo").
import('../render/render.mjs').then(({ demoAt }) => {
  const seg = (s) => ({ url: 'x', gap: 0, speed: 1, volume: 1, look: null, pieces: [{ start: 0, end: s }] });
  const spec = { width: 720, height: 1280, fps: 30, total: 5, segments: [seg(2), seg(3)], sounds: [], overlays: [] };
  ok(demoAt(spec) !== null, 'with a hook: the demo part starts after clip 1, as before');
  eq(demoAt({ ...spec, noHook: true }), null, 'no hook: no demo part');
  console.log(`hook-optional-checks: ${checks} checks pass`);
}).catch((e) => { console.error(e); process.exit(1); });
