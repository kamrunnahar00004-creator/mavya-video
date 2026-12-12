// Migration 0024 on a real (in-memory) Postgres. Founder 2026-12-13: after Replace the preview had no hook, but the
// downloaded video still had the old one: mavya_patch_run put the made hook back on every save without one. Offline.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let checks = 0;
const EXPECTED = 6;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table runs (id uuid primary key, user_id uuid not null, data jsonb not null, updated_at timestamptz);
  create table generations (id uuid primary key, user_id uuid, run_id uuid, state text, result jsonb, lease_token uuid, lease_until timestamptz, updated_at timestamptz);
`);
for (const m of ['0018_preserve_generated_hook.sql', '0019_edit_version_cas.sql', '0024_replace_hook.sql']) await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', m), 'utf8'));
const U = '00000000-0000-0000-0000-000000000001';
const R = '00000000-0000-0000-0000-0000000000aa';
const G = { src: '/api/media/g1.mp4', at: '2026-12-09T05:00:53.954334+00:00', seconds: 1.83 };
const OLD = { src: '/api/media/g0.mp4', at: '2026-11-22T08:42:03.084Z', seconds: 3 };
const seed = async (hook) => { await db.query('delete from runs'); await db.query('insert into runs values ($1,$2,$3,now())', [R, U, JSON.stringify({ hook, texts: [{ id: 'hook', text: 'old words' }], editVersion: 'v1' })]); };
const patch = async (p) => (await db.query('select public.mavya_patch_run($1,$2,$3,$4,true,$5,$6) as r', [U, R, JSON.stringify(p), 'v1', 's1', '[]'])).rows[0].r;
const hookNow = async () => (await db.query('select data->\'hook\' as h from runs')).rows[0].h;

// Replace: the clip moved into the history first, sent without generated.
await seed({ generated: G, versions: [OLD], text: 'old words' });
await patch({ hook: { text: 'new words', versions: [OLD, G], start: 0, end: 3 }, texts: [] });
let h = await hookNow();
ok(h.generated === undefined, 'Replace: the made hook is out of the saved video');
ok(h.versions.length === 2 && h.versions[1].src === G.src && h.text === 'new words', 'Replace: the hook stays in the history; the new words are kept');

// Replace when the history already held the current clip (picked back from My files).
await seed({ generated: G, versions: [OLD, G], text: 'x' });
await patch({ hook: { text: 'x', versions: [OLD, G, G] } });
ok((await hookNow()).generated === undefined, 'Replace of a hook picked from history: also out');

// A save made before a new clip landed (its history lacks the current clip): the clip is kept, only the words taken.
await seed({ generated: G, versions: [OLD], text: 'old words' });
await patch({ hook: { text: 'typed', versions: [OLD] }, texts: [{ id: 'hook', text: 'typed' }] });
h = await hookNow();
ok(h.generated?.src === G.src && h.text === 'typed', 'save from before the clip landed: clip kept, words taken (0019 guard still works)');

// Same src but another time: not the current clip, still guarded.
await seed({ generated: G, versions: [OLD], text: 'w' });
await patch({ hook: { text: 'w', versions: [OLD, { ...G, at: '2026-12-01T00:00:00Z' }] } });
ok((await hookNow()).generated?.src === G.src, 'history entry with the same file but another time: guarded');

// A save that carries the clip is written as sent.
await seed({ generated: OLD, versions: [], text: 'w' });
await patch({ hook: { text: 'w', generated: G, versions: [OLD] } });
ok((await hookNow()).generated?.src === G.src, 'a save with a clip: written as sent');

assert.equal(checks, EXPECTED, `replace-hook-sql-checks: ${checks} of ${EXPECTED}`);
console.log(`replace-hook-sql-checks: ${checks} checks pass`);
