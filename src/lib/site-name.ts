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
/** A typed app name to show back: up to 4 words of letters, numbers and ' & + ! . -, each at most 16 characters, 32 in
    all; no word that looks like a secret (bearer, token, key, password, or a long mix of letters and numbers). */
const SECRETISH = /^(?:bearer|token|key|apikey|api_key|password|passwd|secret|sk|pk)$/i;
function looksLikeName(s: string): boolean {
  if (s.length > 32 || !/^[\p{L}\p{N}][\p{L}\p{N} '&+!.-]*$/u.test(s)) return false;
  const words = s.split(" ");
  return words.length <= 4 && words.every((w) => w.length <= 16 && !SECRETISH.test(w) && !(w.length >= 10 && /\d/.test(w) && /\p{L}/u.test(w)));
}
/** Hosts where the app's own name is the first label (listavolt.lovable.app is "Listavolt", not "Lovable"). */
const PLATFORM = /\.(?:lovable\.app|vercel\.app|netlify\.app|replit\.app|replit\.dev|web\.app|firebaseapp\.com|github\.io|pages\.dev|onrender\.com|herokuapp\.com|framer\.website|framer\.app|webflow\.io|wixsite\.com|carrd\.co|glide\.page|bubbleapps\.io|base44\.app|bolt\.host|fly\.dev|railway\.app)$/;
/**
 * Their app's name for copy ("Make reels for Listavolt", founder 2026-12-31), from what safeSite kept: a typed name as
 * typed; a host as its name, capitalized (listavolt.lovable.app is "Listavolt", app.notion.so is "Notion", shop.co.uk
 * is "Shop"); nothing, or a name too long for one line, is "your app".
 */
export function appName(site: string): string {
  const s = safeSite(site);
  if (!s || s === "your app") return "your app";
  if (!HOST.test(s)) return looksLikeName(s) ? s : "your app";
  const labels = s.split(".");
  let name: string;
  if (PLATFORM.test(s) && labels.length >= 3) name = labels[0];
  else if (labels.length >= 3 && /^(?:co|com|net|org|ac|gov)$/.test(labels[labels.length - 2])) name = labels[labels.length - 3];
  else name = labels[labels.length - 2];
  return name.length <= 32 ? name.charAt(0).toUpperCase() + name.slice(1) : "your app";
}

/** Social sites the AI can't open (login walls): their name for the message, or null. klg* 2026-12-31 spent all 5
 *  daily reads on a Facebook link, each one failing. Subdomains count (m.facebook.com, www.instagram.com). */
const SOCIAL: [RegExp, string][] = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)(x\.com|twitter\.com)$/, "X"],
  [/(^|\.)threads\.(net|com)$/, "Threads"],
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
];
export function socialSite(host: string): string | null {
  const h = host.toLowerCase().replace(/\.$/, "");
  for (const [re, name] of SOCIAL) if (re.test(h)) return name;
  return null;
}
