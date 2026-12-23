// A song shorter than its sound bar loops back in the editor preview (founder 2026-12-23: a 16.1 s song under a
// 19.6 s video went silent at 0:16 because the <audio> element had ended and nothing started it again). Offline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/components/run-preview.tsx'), 'utf8');
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };

// 1. soundAt maths (copied from run-preview.tsx, kept in step by check 2): wraps to the start point past the file end.
const m = /export function soundAt\([^]*?\n}\n/.exec(src);
ok(m, 'soundAt found in run-preview.tsx');
const js = m[0].replace(/export /, '').replace(/\(s: \{[^}]*\}, t: number\): number \| null/, '(s, t)').replace(/const (\w+): \w+ =/g, 'const $1 =');
const soundAt = new Function(`${js}; return soundAt;`)();
const s = { start: 0, length: 16.1, at: 0, end: 19.559 };
ok(Math.abs(soundAt(s, 10) - 10) < 1e-9, 'plays straight before the song ends');
ok(Math.abs(soundAt(s, 16.5) - (16.5 - 16.1)) < 0.06, `loops back after 16.1 s (got ${soundAt(s, 16.5)})`);
ok(soundAt(s, 19.6) === null, 'silent past the bar end');
ok(Math.abs(soundAt({ ...s, start: 4 }, 13) - (4 + ((13 - 0) % 12.1))) < 0.06, 'loops to its start point, not 0');

// 2. The player restarts the ended element when the loop seeks it back while playing.
const synced = /export function SyncedAudio[^]*?\n}\n/.exec(src)?.[0] ?? '';
ok(/a\.currentTime = at;\s*\/\/[^\n]*\n[^]*?if \(playing && a\.paused\) void a\.play\(\)/.test(synced), 'SyncedAudio plays again after seeking back while playing');

console.log(`sound-loop-checks: ${checks} checks passed`);
