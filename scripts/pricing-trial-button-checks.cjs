/**
 * Pricing "Start free trial" button (founder 2026-12-07). An ad signup tapped the trial heading, the end-of-page
 * "Sign up" link and "Open app" for 50 minutes; each one led back to /pricing, and the plan buttons sat below the phone
 * screen. Now one button under the heading (and again at the end) starts the Starter trial checkout directly.
 * Never creates real Checkout sessions: fetch and navigation are stubs.
 */
const assert = require("node:assert/strict"), { load } = require("./check-module.cjs");
const fs = require("node:fs");
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const jsx = (type, props) => ({ type, props: props ?? {} });
const nodes = (t) => (!t || typeof t !== "object" ? [] : [t, ...[t.props?.children].flat(Infinity).flatMap(nodes)]);
const text = (t) => nodes(t).flatMap((x) => [x.props?.children].flat(Infinity)).filter((c) => typeof c === "string").join("");

function harness(globals) {
  let states = [], index = 0;
  const react = { useState: (init) => { const i = index++; if (!(i in states)) states[i] = typeof init === "function" ? init() : init; return [states[i], (v) => { states[i] = typeof v === "function" ? v(states[i]) : v; }]; }, useEffect: () => {}, useRef: (v) => ({ current: v }), useCallback: (f) => f };
  const api = load("src/components/pricing-page.tsx", { react, "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" }, "@/components/pending-link": { default: "Link" }, "lucide-react": {}, "@/components/contact-dialog": {}, "@/components/marketing-chrome": {}, "@/lib/plans": load("src/lib/plans.ts") }, {}, globals);
  return { api, render(f, props) { index = 0; return f(props); }, reset() { states = []; } };
}

(async () => {
  const calls = [], nav = [];
  let answer = { ok: true };
  const h = harness({ window: { location: { assign: (u) => nav.push(u) } }, fetch: async (url, opts) => { calls.push([url, opts]); if (answer === "throw") throw Error("network"); return answer.ok ? Response.json({ url: "https://checkout.fixture.invalid" }) : Response.json({ error: "Card step unavailable" }, { status: 500 }); } });
  const B = h.api.TrialButton;

  // Signed in, trial still open: one tap opens Starter checkout in the chosen cycle.
  for (const cycle of ["monthly", "annual"]) {
    h.reset();
    await new Promise((r) => setTimeout(r, 5100)); // the one-checkout guard frees itself after a successful open
    const tree = h.render(B, { viewer: { kind: "none", trial: true }, cycle });
    const btn = nodes(tree).find((x) => x.type === "button");
    ok(btn && !btn.props.disabled, `${cycle}: button is live`);
    ok(text(tree).includes("Start free trial"), `${cycle}: says Start free trial`);
    ok(text(tree).includes(cycle === "annual" ? "3 days free, then $290/yr" : "3 days free, then $29/mo"), `${cycle}: shows the trial terms`);
    await btn.props.onClick();
    await new Promise((r) => setImmediate(r));
    const body = JSON.parse(calls.at(-1)[1].body);
    ok(calls.at(-1)[0] === "/api/billing" && body.action === "checkout" && body.plan === "starter" && body.cycle === cycle, `${cycle}: posts Starter checkout`);
    ok(nav.at(-1) === "https://checkout.fixture.invalid", `${cycle}: goes to Checkout`);
  }

  // Checkout failure shows an error and leaves the button usable.
  await new Promise((r) => setTimeout(r, 5100));
  for (const a of [{ ok: false }, "throw"]) {
    answer = a; h.reset();
    const before = nav.length;
    await nodes(h.render(B, { viewer: { kind: "none", trial: true }, cycle: "monthly" })).find((x) => x.type === "button").props.onClick();
    await new Promise((r) => setImmediate(r));
    const tree = h.render(B, { viewer: { kind: "none", trial: true }, cycle: "monthly" });
    ok(nav.length === before, "failed checkout does not navigate");
    ok(nodes(tree).some((x) => x.props.role === "alert"), "failed checkout shows an error");
    ok(!nodes(tree).find((x) => x.type === "button").props.disabled, "button usable again after a failure");
  }

  // A second tap anywhere on the page while Checkout is opening sends no second request (fresh module: the success
  // path above leaves the page navigating, so the guard stays set, as it should).
  {
    const c2 = [], n2 = [];
    let release;
    const g = harness({ window: { location: { assign: (u) => n2.push(u) } }, fetch: async (url, opts) => { c2.push([url, opts]); await new Promise((r) => { release = r; }); return Response.json({ url: "https://checkout.fixture.invalid" }); } });
    const first = nodes(g.render(g.api.TrialButton, { viewer: { kind: "none", trial: true }, cycle: "monthly" })).find((x) => x.type === "button").props.onClick();
    g.reset();
    const second = nodes(g.render(g.api.TrialButton, { viewer: { kind: "none", trial: true }, cycle: "monthly" })).find((x) => x.type === "button").props.onClick();
    await new Promise((r) => setImmediate(r));
    ok(c2.length === 1, "double tap: one checkout request");
    release(); await first; await second; await new Promise((r) => setTimeout(r, 20));
    ok(n2.length === 1, "double tap: one navigation");
  }

  // Signed out: sign up first, then back to /pricing.
  h.reset();
  const out = h.render(B, { viewer: { kind: "out" }, cycle: "monthly" });
  ok(nodes(out).some((x) => x.props.href === "/?auth=signup&next=%2Fpricing"), "signed out: sign up, then back to pricing");
  // Loading: same spot, disabled, so nothing jumps.
  const loading = nodes(h.render(B, { viewer: { kind: "loading" }, cycle: "monthly" })).find((x) => x.type === "button");
  ok(loading && loading.props.disabled, "loading: disabled placeholder");
  // Paying, past-due, trial used, or error: no trial button.
  for (const v of [{ kind: "plan", plan: "pro" }, { kind: "billing" }, { kind: "none", trial: false }, { kind: "error" }]) ok(h.render(B, { viewer: v, cycle: "monthly" }) === null, `no trial button for ${JSON.stringify(v)}`);

  // The page uses it under the heading and at the end, and the end no longer sends people to /studio as "Sign up".
  const src = fs.readFileSync("src/components/pricing-page.tsx", "utf8");
  ok(/<PricingHeading viewer=\{viewer\} \/>\s*<TrialButton /.test(src), "button sits right under the heading");
  ok((src.match(/<TrialButton /g) || []).length === 2, "button also at the end of the page");
  ok(!/href="\/studio"[^>]*>\s*Sign up/.test(src), "end of page: no Sign up link to /studio");
  ok(/viewer\.kind === "plan" \? \(\s*<Link href="\/studio"[^>]*>\s*Open app/.test(src), "end of page: paying accounts get Open app");
  ok(!/[–—]/.test(src.slice(src.indexOf("export function TrialButton"), src.indexOf("export function PlanButton"))), "no em or en dashes");

  console.log(`pricing-trial-button-checks: ${n} checks pass`);
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
