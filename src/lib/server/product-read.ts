import "server-only";
import { beginAI, finishAI } from "@/lib/server/ai-budget";
import { GeminiError, geminiJSON } from "@/lib/server/gemini";
import { noPaidCalls, noPaidReply } from "@/lib/server/paid-guard";
import { socialSite } from "@/lib/site-name";
import type { ProductBrief, Run } from "@/lib/types";

/**
 * Step 1 "Your product": read the user's own website (Gemini opens the URL itself) and write a product brief:
 * what it is, who it is for, the features, the wow moment and the screens to show. Runs on the Analyze click
 * (POST /api/runs/[id]/product) and once after the free trial starts for the website given on /start
 * (src/lib/server/onboarding.ts). Needs a plan: beginAI checks the allowance.
 */
const PROMPT = `Open this website and read it: {URL}

It is usually a software product (an app, a website, a SaaS or an AI tool), but it can be anything a person sells or
offers online: a course, coaching, a community, a shop or a service. If it is not software, its own pages are the
product: the demo films the offer, what you get and how to join, on the phone or laptop screen. Its founder will
film a short-form marketing video: a hook, then a demo of the product on their laptop or phone screen. Write the brief they need, from what the site
actually says. Never invent features, prices, numbers or customers that are not on the site.

Answer with only this JSON, no other text:
{
  "name": "the product name",
  "oneLiner": "what it does, in under 12 words, plain words",
  "audience": "who it is for, specific",
  "problem": "the pain it removes, in the user's words",
  "features": ["3 to 6 concrete things you can do with it"],
  "wowMoment": "the single most impressive thing to show on screen, a visible result, with the real example the site shows",
  "demoFlow": ["3 to 6 concrete steps to film, in order, ending on the wow moment. Each one: the screen's name, the exact action with the button or field quoted as the site writes it, and what appears, e.g. Library: tap 'Use this hook' under the 5.6M-view reel (quote only words the site really shows)"],
  "uiWords": ["up to 20 exact words the product shows on screen, each quoted as the site writes it, then in brackets what it is and where, e.g. 'Use this hook' (button under each library reel), 'Viral library' (screen title), '5.6M' (view count on a library reel). Only real product UI, not the website's own menu (Log in, Pricing, FAQ)"]
}
If the site cannot be opened or offers nothing at all, answer {"name": ""}.`;

/** The brief for `input` (a website), saved on the run. Answers like the route: the updated run, or an error. */
export async function readProduct(who: string, run: Run, input: unknown): Promise<Response> {
  if (noPaidCalls(who)) return noPaidReply();
  let raw = typeof input === "string" ? input.trim() : "";
  if (raw && !/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let url: URL;
  try {
    url = new URL(raw);
    // Never a login, a token or a fragment to the AI or onto the video (Codex 2026-12-12).
    url.username = ""; url.password = ""; url.search = ""; url.hash = "";
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".") || raw.length > 500) throw new Error();
  } catch {
    return Response.json({ error: "Enter your website, e.g. yourapp.com" }, { status: 400 });
  }
  // A login wall: nothing to read, so no AI call and no daily read spent; the description box works instead.
  const social = socialSite(url.hostname);
  if (social) return Response.json({ error: `We can't open ${social} pages. Use your own website, or describe it in the box below.` }, { status: 422 });

  // `previous` lets the result land while the seller keeps editing other steps (migration 0017).
  const budget = await beginAI(who, run, "product", { url: url.toString(), previous: run.product ?? null });
  if (budget.response) return budget.response;
  let brief: ProductBrief;
  try {
    brief = await geminiJSON<ProductBrief>(PROMPT.replace("{URL}", () => url.toString()), { urlContext: true, temperature: 0.2 });
  } catch (e) {
    console.error("product brief", e);
    return Response.json({ error: e instanceof GeminiError ? "Couldn't read that site. Try again." : "Something went wrong." }, { status: 502 });
  }
  const list = (v: unknown, n: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, n).map((x) => x.trim().slice(0, 200)) : []);
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const clean: ProductBrief = {
    name: str(brief?.name, 80),
    oneLiner: str(brief?.oneLiner, 160),
    audience: str(brief?.audience, 200),
    problem: str(brief?.problem, 300),
    features: list(brief?.features, 6),
    wowMoment: str(brief?.wowMoment, 300),
    demoFlow: list(brief?.demoFlow, 6),
    // The product's real on-screen words, so the script can name exact buttons (founder 2026-11-27: very specific).
    uiWords: list(brief?.uiWords, 20).map((w) => w.slice(0, 120)),
  };
  if (!clean.name) return Response.json({ error: "Couldn't read that page. Check the link, or describe it in the box below." }, { status: 422 });
  // A new product makes the old script stale.
  return finishAI(who, run, "product", budget.token!, { product: { url: url.toString(), brief: clean, at: new Date().toISOString() }, script: null });
}
