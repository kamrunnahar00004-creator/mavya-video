/**
 * Picking a viral hook while a made hook is in the video (founder 2026-12-07: "Invalid run sections" after selecting
 * the hook). The made hook keeps its own trim; the reel's moment goes to refStart/refEnd, which generation uses.
 */
const fs = require("node:fs"), { load } = require("./check-module.cjs");
let n = 0;
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } n++; };
const v = load("src/lib/server/run-validation.ts", { "@/lib/client": { AVATAR_TONES: [1, 2, 3] }, "@/lib/layers": { MAX_LAYERS: 8 } });
const made = { mode: "avatar", text: "hi", clip: null, generated: { src: "/api/media/11111111-1111-4111-8111-111111111111.mp4", seconds: 3, at: "2026-12-07T00:00:00Z" } };
ok(!v.validRunPatch({ hook: { ...made, source: "library", start: 5.2, end: 8.4 } }), "the old save (reel times on the 3 s made hook) is refused: the bug");
ok(v.validRunPatch({ hook: { ...made, source: "library", start: 0, end: 3, refStart: 5.2, refEnd: 8.4 } }), "the new save (made trim kept, reel moment apart) is accepted");
ok(!v.validRunPatch({ hook: { ...made, start: 0, end: 3, refStart: 4, refEnd: 2 } }), "a reel moment that ends before it starts is refused");
ok(v.validRunPatch({ hook: { mode: "avatar", text: "hi", clip: null, source: "library", start: 5.2, end: 8.4 } }), "no made hook yet: reel times on start/end, as before");
const rv = fs.readFileSync("src/components/run-view.tsx", "utf8");
ok(/\.\.\.\(hook\.generated \? \{ refStart: moment\.start, refEnd: moment\.end \} : \{ \.\.\.moment, refStart: undefined, refEnd: undefined \}\)/.test(rv), "picking a hook: made hook keeps its trim, the moment goes apart");
ok(/refStart: "refStart" in extra \? extra\.refStart : hook\.refStart \?\? \(hook\.generated \? undefined : hook\.start\)/.test(rv), "making the first hook keeps the reel moment for the next one");
ok(/applyGenerated\(g, "", \{ refStart: from\.hook\.refStart \?\? from\.hook\.start, refEnd: from\.hook\.refEnd \?\? from\.hook\.end,/.test(rv), "a hook from My files brings its own reel's moment");
ok(/start: hook\.refStart, end: hook\.refEnd, refStart: undefined, refEnd: undefined/.test(rv), "Replace puts the reel moment back on start/end");
const ge = fs.readFileSync("src/lib/generation-edit.ts", "utf8");
ok(/refStart: hook\.refStart \?\? \(hook\.generated \? undefined : hook\.start\), refEnd: hook\.refEnd \?\? \(hook\.generated \? undefined : hook\.end\)/.test(ge), "server-made hook keeps the reel moment too");
ok(/hook\.generated\s*\? <HookTiming [^>]*start=\{hook\.refStart \?\? 0\} end=\{hook\.refEnd \?\? 3\}/.test(rv), "Hook timing edits the reel moment once a hook is made");
const hg = fs.readFileSync("src/lib/server/hookgen.ts", "utf8");
ok(/run\.hook\.refStart \?\? run\.hook\.start \?\? 0/.test(hg) && /run\.hook\.refEnd \?\? run\.hook\.end/.test(hg), "generation cuts the reel at the stored moment");
console.log(`hook-pick-made-checks: ${n} checks pass`);
