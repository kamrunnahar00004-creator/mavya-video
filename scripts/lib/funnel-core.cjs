// Funnel counting (founder 2026-12-24, "one table" from the marketing-engineer playbook): signups by source, then how
// many opened checkout, started a trial, paid, or failed to pay. Pure: scripts/funnel.mjs fetches the rows, this counts
// them, scripts/funnel-checks.cjs tests it. Visits are not here: they come from Clarity.

/** Where an account came from: utm_source (plus campaign when set), "fb (no utm)" for a bare fbclid, else "none". */
function sourceOf(user) {
  const s = user?.app_metadata?.signup_source;
  if (!s) return "none";
  // Meta sends one campaign as "A | B", "A+|+B", or an unfilled "campaign.name" (ad preview): all count as one row.
  const camp = (s.utm_campaign ?? "").replace(/\+/g, " ").replace(/\s+/g, " ").trim();
  const real = camp && !/^\{*campaign\.name\}*$/i.test(camp);
  // utm_content = the ad's name (founder 2026-12-24: new ads carry utm_content={{ad.name}}, e.g. H02_fired_ugc_girlie).
  const ad = (s.utm_content ?? "").replace(/\+/g, " ").trim();
  const realAd = ad && !/^\{*ad\.name\}*$/i.test(ad);
  if (s.utm_source) return [s.utm_source, real ? camp : "", realAd ? ad : ""].filter(Boolean).join(" / ");
  return s.fbclid ? "fb (no utm)" : "none";
}

/**
 * What a Stripe subscription means for the funnel. "paid" = a real charge went through (everPaid: an invoice with
 * amount_paid > 0), whatever the status is now. incomplete / incomplete_expired never started (Codex 2026-12-24).
 */
function stageOf(sub) {
  if (!sub || sub.status === "incomplete" || sub.status === "incomplete_expired") return null;
  const paid = Boolean(sub.everPaid);
  return {
    started: true,
    paid,
    failed: sub.status === "past_due" || sub.status === "unpaid",
    cancelled: sub.status === "canceled",
    trial: sub.status === "trialing",
  };
}

/** Furthest stage first: paid, then failed, then trial, then cancelled. */
const rankOf = (st) => (!st ? -1 : st.paid ? 4 : st.failed ? 3 : st.trial ? 2 : 1);

/**
 * users: Supabase auth users ({id, created_at, app_metadata}). sessions: Stripe checkout sessions ({client_reference_id}).
 * subs: Stripe subscriptions ({status, metadata.user_id, everPaid}). since: ISO date; only accounts made from then count.
 * exclude: user ids to leave out (founder test accounts).
 */
function funnel({ users, sessions, subs, since, exclude = [], known = {} }) {
  const skip = new Set(exclude);
  const opened = new Set(sessions.map((s) => s.client_reference_id).filter(Boolean));
  const subBy = new Map();
  for (const s of subs) {
    const u = s.metadata?.user_id;
    if (!u) continue;
    // A user with several subscriptions counts once, by their furthest stage.
    const prev = subBy.get(u);
    if (rankOf(stageOf(s)) > rankOf(prev ? stageOf(prev) : null)) subBy.set(u, s);
  }
  const rows = new Map();
  const total = { source: "TOTAL", signups: 0, checkout: 0, trial: 0, paid: 0, failed: 0, cancelled: 0 };
  for (const u of users) {
    if (skip.has(u.id) || !u.created_at || u.created_at < since) continue;
    const src = sourceOf(u);
    const r = rows.get(src) ?? { source: src, signups: 0, checkout: 0, trial: 0, paid: 0, failed: 0, cancelled: 0 };
    const stage = stageOf(subBy.get(u.id));
    const bump = (k) => { r[k] += 1; total[k] += 1; };
    bump("signups");
    if (opened.has(u.id) || stage) bump("checkout");
    if (stage) bump("trial"); // "trial" column = started (every plan starts with the trial)
    if (stage?.paid) bump("paid");
    if (stage?.failed) bump("failed");
    if (stage?.cancelled) bump("cancelled");
    rows.set(src, r);
  }
  // Deleted accounts (founder 2026-12-28: moo's trial must count): gone from Auth, but their Stripe checkouts and
  // subscriptions remain. Each still counts as a signup; its source comes from `known` (by user id) when we know it.
  const live = new Set(users.map((u) => u.id));
  const gone = new Set([...opened, ...subBy.keys()].filter((id) => !live.has(id) && !skip.has(id)));
  for (const id of gone) {
    const src = known[id] ?? "deleted account (source unknown)";
    const r = rows.get(src) ?? { source: src, signups: 0, checkout: 0, trial: 0, paid: 0, failed: 0, cancelled: 0 };
    const stage = stageOf(subBy.get(id));
    const bump = (k) => { r[k] += 1; total[k] += 1; };
    bump("signups");
    bump("checkout");
    if (stage) bump("trial");
    if (stage?.paid) bump("paid");
    if (stage?.failed) bump("failed");
    if (stage?.cancelled) bump("cancelled");
    rows.set(src, r);
  }
  return [...[...rows.values()].sort((a, b) => b.signups - a.signups), total];
}

/** Fixed-width table for the terminal. */
function table(rows) {
  const cols = ["source", "signups", "checkout", "trial", "paid", "failed", "cancelled"];
  const w = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c]).length)));
  const line = (vals) => vals.map((v, i) => (i === 0 ? String(v).padEnd(w[i]) : String(v).padStart(w[i]))).join("  ");
  return [line(cols), ...rows.map((r) => line(cols.map((c) => r[c])))].join("\n");
}

module.exports = { sourceOf, stageOf, funnel, table };
