/**
 * Pricing "Start free trial" button (founder 2026-12-07). An ad signup tapped the trial heading, the end-of-page
 * "Sign up" link and "Open app" for 50 minutes; each one led back to /pricing, and the plan buttons sat below the phone
 * screen. Now one button under the heading (and again at the end) starts the Starter trial checkout directly.
 * Founder 2026-12-12: Pricing only shows the prices; every trial button goes to /start.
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

  // Founder 2026-12-12: Pricing only shows the prices. Signed in with the trial still open: the button goes to /start
  // (pick a hook and a face, then the trial), so the hook is made as soon as the trial starts. No checkout from here.
  for (const cycle of ["monthly", "annual"]) {
    h.reset();
    const tree = h.render(B, { viewer: { kind: "none", trial: true }, cycle });
    ok(nodes(tree).some((x) => x.props.href === "/start") && !nodes(tree).some((x) => x.type === "button"), `${cycle}: trial button goes to /start`);
    ok(text(tree).includes("Start free trial"), `${cycle}: says Start free trial`);
    ok(text(tree).includes("3 days free, then $29/mo"), `${cycle}: shows the trial it starts (Starter monthly, on /start)`);
  }
  // The plan cards: trial still open, every card goes to /start; trial used, they pick a plan and pay here (no trial).
  {
    const P = h.api.PlanButton, plans = load("src/lib/plans.ts").PLANS;
    for (const plan of plans) {
      h.reset();
      const tree = h.render(P, { plan, cycle: "monthly", viewer: { kind: "none", trial: true } });
      ok(nodes(tree).some((x) => x.props.href === "/start") && !nodes(tree).some((x) => x.type === "button"), `${plan.id} card, trial open: goes to /start`);
      h.reset();
      ok(nodes(h.render(P, { plan, cycle: "monthly", viewer: { kind: "out" } })).some((x) => x.props.href === "/start"), `${plan.id} card, signed out: /start (pick first, sign in at Generate hook; founder 2026-12-13)`);
    }
    h.reset();
    const before = calls.length;
    const paid = nodes(h.render(P, { plan: plans[1], cycle: "monthly", viewer: { kind: "none", trial: false } })).find((x) => x.type === "button");
    ok(paid && text(paid).includes(`Choose ${plans[1].name}`), "trial used: Choose plan button");
    await paid.props.onClick();
    await new Promise((r) => setImmediate(r));
    const body = JSON.parse(calls.at(-1)[1].body);
    ok(calls.length === before + 1 && body.plan === plans[1].id && body.trial === false, "trial used: that plan's checkout, no trial");
    ok(nav.at(-1) === "https://checkout.fixture.invalid", "trial used: goes to Checkout");
  }
  // A second card tapped while another is opening Checkout stays usable (Codex 2026-12-12).
  {
    let release;
    const g = harness({ window: { location: { assign() {} } }, fetch: async () => { await new Promise((r) => { release = r; }); return Response.json({ error: "no" }, { status: 500 }); } });
    const plans = load("src/lib/plans.ts").PLANS, v = { kind: "none", trial: false };
    const first = nodes(g.render(g.api.PlanButton, { plan: plans[0], cycle: "monthly", viewer: v })).find((x) => x.type === "button").props.onClick();
    g.reset();
    nodes(g.render(g.api.PlanButton, { plan: plans[1], cycle: "monthly", viewer: v })).find((x) => x.type === "button").props.onClick();
    await new Promise((r) => setImmediate(r));
    const second = nodes(g.render(g.api.PlanButton, { plan: plans[1], cycle: "monthly", viewer: v })).find((x) => x.type === "button");
    ok(!second.props.disabled && text(second).includes(`Choose ${plans[1].name}`), "second card not stuck on Opening checkout");
    release(); await first;
  }

  // Signed out: sign up first, then /start.
  h.reset();
  const out = h.render(B, { viewer: { kind: "out" }, cycle: "monthly" });
  ok(nodes(out).some((x) => x.props.href === "/start"), "signed out: /start (pick first, sign in at Generate hook; founder 2026-12-13)");
  // Loading: same spot, disabled, so nothing jumps.
  const loading = nodes(h.render(B, { viewer: { kind: "loading" }, cycle: "monthly" })).find((x) => x.type === "button");
  ok(loading && loading.props.disabled, "loading: disabled placeholder");
  // Paying, past-due, trial used, or error: no trial button.
  for (const v of [{ kind: "plan", plan: "pro" }, { kind: "billing" }, { kind: "none", trial: false }, { kind: "error" }]) ok(h.render(B, { viewer: v, cycle: "monthly" }) === null, `no trial button for ${JSON.stringify(v)}`);

  // Founder 2026-12-12: no trial button under the heading (it looked odd); the Starter card and the end of the page keep
  // it, and the end no longer sends people to /studio as "Sign up".
  const src = fs.readFileSync("src/components/pricing-page.tsx", "utf8");
  ok(!/<PricingHeading viewer=\{viewer\} \/>\s*(\{\/\*[\s\S]*?\*\/\}\s*)?<TrialButton /.test(src), "no trial button right under the heading");
  ok((src.match(/<TrialButton /g) || []).length === 1, "trial button only at the end of the page");
  ok(!/href="\/studio"[^>]*>\s*Sign up/.test(src), "end of page: no Sign up link to /studio");
  ok(/viewer\.kind === "plan" \? \(\s*<Link href="\/studio"[^>]*>\s*Open app/.test(src), "end of page: paying accounts get Open app");
  ok(!/[–—]/.test(src.slice(src.indexOf("export function TrialButton"), src.indexOf("export function PlanButton"))), "no em or en dashes");

  // Founder 2026-12-14: no "Add promotion code" link on Checkout (people leave to look for a code).
  const bs = fs.readFileSync("src/lib/server/billing-state.ts", "utf8");
  ok(!/allow_promotion_codes/.test(bs) && /mode: "subscription", line_items/.test(bs), "Checkout has no promotion code link");
  console.log(`pricing-trial-button-checks: ${n} checks pass`);
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
