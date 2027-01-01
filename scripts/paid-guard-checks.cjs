// Founder 2027-01-01: the QA account used for live stress tests never starts a paid AI call (Gemini, fal/Kling).
const assert=require('node:assert/strict'),fs=require('node:fs'),{load}=require('./check-module.cjs');
const g=load('src/lib/server/paid-guard.ts',{},{});
assert.equal(g.noPaidCalls('a',''),false);
assert.equal(g.noPaidCalls('a',undefined),false);
assert.equal(g.noPaidCalls(null,'a'),false);
const A='6761b474-0000-4000-8000-000000000001',B='6761b474-0000-4000-8000-000000000002';
assert.equal(g.noPaidCalls(A,`${B}, ${A} ,x`),true);
assert.equal(g.noPaidCalls(A,B),false);
// Codex 2027-01-01: an id typed in capitals still blocks the (lowercase) Supabase id, and the other way round.
assert.equal(g.noPaidCalls(A,A.toUpperCase()),true);
assert.equal(g.noPaidCalls(A.toUpperCase(),A),true);
assert.equal(JSON.stringify(g.noPaidUsers(`${A},not-an-id, ${B}`)),JSON.stringify([A,B]));
const read=(p)=>fs.readFileSync(p,'utf8');
const call=(s)=>{const m=s.search(/geminiJSON(<[^(]*>)?\(/);assert.ok(m>-1,'gemini call found');return m;};
// Every route that reaches Gemini refuses a listed account before any AI work.
for (const p of ['src/app/api/runs/[id]/script/route.ts','src/app/api/runs/[id]/hook-text/route.ts']) {
  const s=read(p);assert.ok(s.indexOf('if (noPaidCalls(who)) return noPaidReply();')>-1&&s.indexOf('if (noPaidCalls(who)) return noPaidReply();')<call(s),p);
}
const posts=read('src/app/api/posts/app/route.ts');assert.ok(posts.indexOf('noPaidCalls(user.who)')>-1&&posts.indexOf('noPaidCalls(user.who)')<call(posts));
const product=read('src/lib/server/product-read.ts');assert.ok(product.indexOf('if (noPaidCalls(who)) return noPaidReply();')<call(product)&&product.includes('if (noPaidCalls(who)) return noPaidReply();'));
assert.ok(read('src/app/api/references/route.ts').includes('if (ref.owner === "user" && !noPaidCalls(who)) after(() => analyzeUpload(ref, who));'));
// Hook generation: the approved cache still serves; a cache miss fails (refunded) instead of calling fal.
const jobs=read('src/lib/server/generation-jobs.ts');
const reuse=jobs.indexOf('const reused = await reuseHook(job, who);'),guard=jobs.indexOf('if (noPaidCalls(who)) { await transition(job, "failed", NO_PAID_MESSAGE); return; }'),start=jobs.indexOf('task = await startHook(');
assert.ok(reuse>-1&&guard>reuse&&start>guard,'guard sits between the cache and the paid start');
// The only other paid callers stay behind those entry points.
const paid=['src/lib/server/gemini.ts','src/lib/server/hookgen.ts','src/lib/server/user-recipe.ts','src/lib/server/face-ref.ts','src/lib/server/hook-eval.ts'];
for (const p of paid) assert.ok(fs.existsSync(p),p);
const ev=read('src/lib/server/hook-eval.ts');assert.ok(/\.not\("user_id", "in", `\(\$\{\(blocked\.length \? blocked : \["00000000-0000-0000-0000-000000000000"\]\)\.join\(","\)\}\)`\)/.test(ev)&&ev.indexOf('if (noPaidCalls(row.user_id)) continue;')>-1&&ev.indexOf('if (noPaidCalls(row.user_id)) continue;')<ev.indexOf('await evalGeneration(row, judge)'),'the scoring cron skips test accounts');
assert.equal(JSON.stringify(g.noPaidUsers('------------------------------------,zzzzzzzz-0000-4000-8000-000000000001')),'[]','malformed ids never reach the query');
console.log('paid-guard checks passed');
