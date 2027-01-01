import type { Run } from "@/lib/types";

/** One of the seller's apps, read from a past reel (phone step 1: "Which app is this reel for?"). */
export type SellerApp = { runId: string; name: string; url: string; oneLiner: string };

/** The same app whatever way its link was typed: no scheme, no www, no query, no trailing slash, any case. */
export function appKey(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
    return (u.hostname.replace(/^www\./i, "") + u.pathname.replace(/\/+$/, "")).toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

/**
 * The seller's apps, newest first, each once (phone plan 2027-01-01, Codex: lastProduct() only returns one). `rows` is
 * newest first already; only reels whose app was really read (a brief with a name) count.
 */
export function distinctApps(rows: { id: string; product?: Run["product"] | null }[], max = 6): SellerApp[] {
  const seen = new Set<string>();
  const out: SellerApp[] = [];
  for (const r of rows) {
    const p = r.product;
    const name = p?.brief?.name?.trim();
    if (!p?.url || !name) continue;
    const key = appKey(p.url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ runId: r.id, name: name.slice(0, 80), url: p.url, oneLiner: (p.brief.oneLiner ?? "").slice(0, 140) });
    if (out.length >= max) break;
  }
  return out;
}

/** What the seller typed in the one field: a website (read it) or an app name (no website, kept as their words). */
export function linkOrName(input: string): { kind: "empty" } | { kind: "link"; url: string } | { kind: "name"; name: string } {
  const v = input.trim();
  if (!v) return { kind: "empty" };
  // A link: no spaces, and a dot followed by at least 2 letters (datapulse.io, https://x.app/path, www.site.co.uk).
  if (!/\s/.test(v) && /^(https?:\/\/)?[^\s/.?#]+(\.[^\s/.?#]+)*\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(v)) return { kind: "link", url: v };
  return { kind: "name", name: v.slice(0, 200) };
}
