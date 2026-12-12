// What is kept of the website or app name typed on /start. Pure, so the server and the screen use the same rule
// (the screen shows only what would be saved, so session recordings never see a pasted login; Codex 2026-12-12).
/** What they typed for their app: plain text, no control characters, at most 200 characters. */
export function cleanSite(value: unknown): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) : "";
}
/**
 * What is kept of what they typed, by allowing only safe shapes (Codex fuzzing 2026-12-12 beat every "strip the bad
 * parts" version): a link keeps only its host, read as typed (yourapp.com); an app name keeps only words
 * without link characters. A login, a token, a query, a fragment or an encoded link can never be kept, so none
 * reaches Stripe's metadata or the AI. Anything else: nothing.
 */
const LINKISH = /[:/@%?#\\]/;
/** A plain host: dot-separated ASCII labels and a letter ending (no IP, no leading or trailing dot). */
const HOST = /^(?=.{4,200}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export function safeSite(value: unknown): string {
  if (typeof value !== "string" || value.length > 2000) return "";
  // Not cut to 200 before reading: a cut link can turn the end of a long login into a fake host (Codex 2026-12-12).
  // Backslashes read as slashes first, as the URL parser does (\x.example/rest is a path too; Codex 2026-12-12).
  const t = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().replace(/\\/g, "/");
  if (!t) return "";
  // Starting with a slash: a path, not a site (/x.example/rest would read as host x.example). Nothing is kept.
  if (t.startsWith("/")) return "";
  // One word with a dot or a link character: a link. Only its host is kept.
  if (!/\s/.test(t) && (LINKISH.test(t) || t.includes("."))) {
    // Plain ASCII only: a look-alike slash (U+2215) would otherwise turn a path into an encoded host.
    if (/[^\x21-\x7e]/.test(t)) return "";
    // Read by hand, not by the URL parser: the parser repairs extra slashes and decodes %-escapes, which can turn
    // a piece of a path into a host (https:///x.example/p, https://%E2%88%95x.example; Codex 2026-12-12).
    const scheme = /^https?:\/\//i.exec(t);
    if (!scheme && /^[a-z][a-z0-9+.-]*:/i.test(t)) return "";
    const authority = t.slice(scheme ? scheme[0].length : 0).split(/[/?#]/)[0];
    const host = authority.slice(authority.lastIndexOf("@") + 1).replace(/:\d{1,5}$/, "").toLowerCase().replace(/^(?:www\.)+/, "");
    return HOST.test(host) ? host : "";
  }
  // A name: plain words only. Any link character anywhere means a broken link, so nothing is kept (keeping the words
  // before it could keep a piece of a login, like "user.name<tab>@host"; Codex 2026-12-12).
  if (LINKISH.test(t)) return "";
  return t.slice(0, 200).trim();
}
/** A website to read: only the front page of a plain host (yourapp.com gives https://yourapp.com/); a typed name: null. */
export function siteUrl(site: string): string | null {
  const host = safeSite(site);
  return HOST.test(host) ? `https://${host}/` : null;
}
