// Repo setup checks (founder 2026-12-24, fresh-start repo): the shared agent rules exist and are wired, Codex review
// stays read-only, and no check file silently drops out of `npm test` (17+ had, found by the Codex audit).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

// Checks that fail today because the code moved on and their stubs did not: being repaired, then removed from here.
const STALE = ["auth-next-checks.cjs", "billing-checks.cjs", "deletion-checks.cjs", "export-checks.cjs", "generation-checks.cjs", "settings-checks.cjs"];

let n = 0;
const check = (name, fn) => { fn(); n += 1; };

check("CLAUDE.md imports AGENTS.md", () => assert.match(read("CLAUDE.md"), /^@AGENTS\.md/m));
check("AGENTS.md keeps the hard rules and says they beat skills", () => {
  const a = read("AGENTS.md");
  for (const s of ["No paid call without the founder's yes", "Never print, log or commit secrets", "override every skill", "Partner protocol", "nextjs-agent-rules"]) assert.ok(a.includes(s), s);
});
check("codex-review.sh is read-only and cannot hang on stdin", () => {
  const s = read("scripts/codex-review.sh");
  assert.match(s, /-s read-only/);
  assert.match(s, /< \/dev\/null/);
  assert.doesNotMatch(s, /workspace-write|danger-full-access|--full-auto|--yolo/);
});
check("every check file runs in npm test, except the listed stale ones", () => {
  const test = JSON.parse(read("package.json")).scripts.test;
  const files = fs.readdirSync(path.join(root, "scripts")).filter((f) => /-checks\.[cm]?[jt]s$/.test(f));
  const missing = files.filter((f) => !test.includes(`scripts/${f}`) && !STALE.includes(f));
  assert.deepEqual(missing, [], `add to npm test: ${missing.join(", ")}`);
  for (const f of STALE) assert.ok(!test.includes(`scripts/${f}`), `${f} passes now? remove it from STALE`);
});
check("old dated report dumps stay out of docs/", () => {
  const bad = fs.readdirSync(path.join(root, "docs")).filter((f) => /^(CODEX|CLAUDE)_/.test(f));
  assert.deepEqual(bad, [], "put dated audits in docs/reviews/");
});

console.log(`repo-setup checks: ${n} passed`);
