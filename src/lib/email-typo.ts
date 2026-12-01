/**
 * "Did you mean you@gmail.com?" under the signup email (founder 2026-12-01: ad visitors type on phones, and a typo
 * like "gmial.com" means no receipts, no reset email, no "finish on your computer" link). Only well-known mail
 * domains are suggested, so a real company domain is never "corrected". Returns null when nothing looks wrong.
 */
const TYPO_ENDINGS = ["con", "cmo", "cm", "co", "om", "comm", "ocm", "vom", "xom", "c", "cpm", "coom", "clm"];
const DOMAINS = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com", "aol.com", "me.com", "msn.com", "proton.me", "protonmail.com", "googlemail.com", "ymail.com", "mail.com", "gmx.com", "email.com"];

/** Edits needed to turn a into b (insert, delete, change, or swap two neighbours), stopping early past 2. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

export function suggestEmail(input: string): string | null {
  const typed = input.trim();
  const at = typed.lastIndexOf("@");
  if (at < 1 || at === typed.length - 1) return null;
  const local = typed.slice(0, at); // kept exactly as typed; only the domain is fixed
  const domain = typed.slice(at + 1).toLowerCase();
  if (DOMAINS.includes(domain)) return null;
  // "gmail" with no ending, or a wrong ending (gmail.con, gmail.co): the name part alone matches a known domain.
  // Only for typo endings, never real country ones (yahoo.co.uk, hotmail.fr stay as typed).
  const [name, ...rest] = domain.split(".");
  const sameName = DOMAINS.find(d => d.split(".")[0] === name);
  if (sameName && (rest.length === 0 || (rest.length === 1 && TYPO_ENDINGS.includes(rest[0])))) return `${local}@${sameName}`;
  let best: string | null = null;
  let bestScore = 3;
  let tie = false;
  for (const d of DOMAINS) {
    const score = distance(domain, d);
    if (score < bestScore) { best = d; bestScore = score; tie = false; }
    else if (score === bestScore) tie = true;
  }
  // Two mail domains equally close (email.com is one edit from mail.com and gmail.com): unsure, suggest nothing.
  if (tie && bestScore === 1) return null;
  // One edit only (gnail, hotmial, yaho): two would turn real company domains into mail ones (acme.com into me.com).
  if (!best || bestScore !== 1) return null;
  return `${local}@${best}`;
}
