// Checks for the funnel table (founder 2026-12-24): scripts/lib/funnel-core.cjs counts signups by source and stage.
const assert = require("node:assert/strict");
const { sourceOf, stageOf, funnel, table } = require("./lib/funnel-core.cjs");

const u = (id, at, src) => ({ id, created_at: at, app_metadata: src ? { signup_source: src } : {} });
let n = 0;
const check = (name, fn) => { fn(); n += 1; };

check("source: utm_source with campaign", () => assert.equal(sourceOf(u("a", "x", { utm_source: "fb", utm_campaign: "reel2" })), "fb / reel2"));
check("source: Meta's + spelling merges with the spaced one", () => assert.equal(sourceOf(u("a", "x", { utm_source: "meta", utm_campaign: "Mavya+|+Signups" })), "meta / Mavya | Signups"));
check("source: unfilled campaign.name falls back to the source", () => assert.equal(sourceOf(u("a", "x", { utm_source: "meta", utm_campaign: "campaign.name" })), "meta"));
check("source: ad name from utm_content gets its own row", () => assert.equal(sourceOf(u("a", "x", { utm_source: "meta", utm_campaign: "C", utm_content: "H02_fired_ugc_girlie" })), "meta / C / H02_fired_ugc_girlie"));
check("source: unfilled ad.name is dropped", () => assert.equal(sourceOf(u("a", "x", { utm_source: "meta", utm_campaign: "C", utm_content: "{{ad.name}}" })), "meta / C"));
check("source: bare fbclid", () => assert.equal(sourceOf(u("a", "x", { fbclid: "abc" })), "fb (no utm)"));
check("source: none", () => assert.equal(sourceOf(u("a", "x")), "none"));
check("stage: trialing is started, not paid", () => { const s = stageOf({ status: "trialing" }); assert.ok(s.started && s.trial && !s.paid); });
check("stage: active without a real charge is not paid", () => assert.equal(stageOf({ status: "active" }).paid, false));
check("stage: paid once then failed renewal counts as paid and failed", () => { const s = stageOf({ status: "past_due", everPaid: true }); assert.ok(s.paid && s.failed); });
check("stage: cancelled after paying stays paid", () => { const s = stageOf({ status: "canceled", everPaid: true }); assert.ok(s.paid && s.cancelled); });
check("stage: incomplete and incomplete_expired never started", () => { assert.equal(stageOf({ status: "incomplete" }), null); assert.equal(stageOf({ status: "incomplete_expired" }), null); });

const users = [
  u("old", "2026-12-01T00:00:00Z", { utm_source: "fb" }),
  u("a", "2026-12-17T00:00:00Z", { utm_source: "fb" }),
  u("b", "2026-12-18T00:00:00Z", { utm_source: "fb" }),
  u("c", "2026-12-19T00:00:00Z", { utm_source: "fb" }),
  u("d", "2026-12-20T00:00:00Z"),
  u("me", "2026-12-21T00:00:00Z", { utm_source: "fb" }),
];
const sessions = [{ client_reference_id: "a" }, { client_reference_id: "b" }, { client_reference_id: "b" }, { client_reference_id: "me" }];
const subs = [
  { status: "trialing", metadata: { user_id: "a" } },
  { status: "canceled", metadata: { user_id: "a" } }, // a's furthest stage is still trial
  { status: "past_due", metadata: { user_id: "c" } }, // no session row seen, still counts as checkout
];
const rows = funnel({ users, sessions, subs, since: "2026-12-16", exclude: ["me"] });
const fb = rows.find((r) => r.source === "fb");
const total = rows.at(-1);
check("funnel: accounts before since and excluded ids are left out", () => assert.equal(total.signups, 4));
check("funnel: a user opening checkout twice counts once", () => assert.equal(fb.checkout, 3));
check("funnel: trial and failed counted per user", () => { assert.equal(fb.trial, 2); assert.equal(fb.failed, 1); assert.equal(fb.paid, 0); });
check("funnel: several subscriptions count by the furthest stage", () => assert.equal(fb.cancelled, 0));
check("funnel: rows sorted by signups, TOTAL last", () => { assert.equal(rows[0].source, "fb"); assert.equal(total.source, "TOTAL"); });
check("table: header and one line per row", () => assert.equal(table(rows).split("\n").length, rows.length + 1));

// Deleted accounts (founder 2026-12-28: moo's trial must count): Stripe still has them, Auth does not.
{
  const gone = funnel({
    users: [{ id: "live", created_at: "2026-12-20T00:00:00Z", app_metadata: { signup_source: { utm_source: "meta" } } }],
    sessions: [{ client_reference_id: "moo" }, { client_reference_id: "test" }, { client_reference_id: "me-gone" }],
    subs: [{ status: "canceled", metadata: { user_id: "moo" }, everPaid: false }],
    since: "2026-12-16", exclude: ["me-gone"], known: { moo: "meta / H03" },
  });
  const by = Object.fromEntries(gone.map((r) => [r.source, r]));
  check("funnel: deleted account with a known source counts as signup, checkout, trial, cancelled", () => assert.deepEqual([by["meta / H03"].signups, by["meta / H03"].checkout, by["meta / H03"].trial, by["meta / H03"].cancelled], [1, 1, 1, 1]));
  check("funnel: deleted account without a known source gets its own row; excluded ones stay out", () => { assert.equal(by["deleted account (source unknown)"].signups, 1); assert.equal(by.TOTAL.signups, 3); });
  check("funnel: moo is in the known sources file as H03", () => assert.equal(require("./lib/funnel-known.json")["fdd04e76-9e20-4baf-a34c-a7047e331ee3"], "meta / Mavya | Signups | Nov 27 / H03_no_views_40"));
}

console.log(`funnel checks: ${n} passed`);
// Count reset 2026-12-29 12:00 UTC (founder: "start counting everything from zero again"): default since has a time, accounts before it are left out.
{
  const src = require("fs").readFileSync(require("path").join(__dirname, "funnel.mjs"), "utf8");
  if (!src.includes('arg("--since") ?? "2026-12-29T12:00"')) { console.error("FAIL: funnel default since is the 2026-12-29 12:00 UTC reset"); process.exit(1); }
  const r = funnel({ users: [{ id: "a", created_at: "2026-12-29T01:58:53Z", user_metadata: {} }, { id: "b", created_at: "2026-12-29T12:30:00Z", user_metadata: {} }], sessions: [], subs: [], since: "2026-12-29T12:00" });
  const total = r.at(-1).signups;
  if (total !== 1) { console.error("FAIL: sign-up before the reset time still counted, got " + total); process.exit(1); }
  console.log("PASS: funnel counts from the 2026-12-29 12:00 UTC reset");
}
