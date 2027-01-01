import type { Reference } from "@/lib/types";

/**
 * Library reels by the kind of app they promote (phone plan 2027-01-01, founder-approved hook-step mockup). A free
 * keyword pass over each reel's summary: no AI, no backfill. Only the demo part counts (the hook line often talks about
 * money or jobs while the demo shows a video tool), and the first matching kind wins, in this order.
 */
export const HOOK_CATEGORIES = ["AI video", "App builders", "Marketing", "Money", "Photo", "Food", "Other"] as const;
export type HookCategory = (typeof HOOK_CATEGORIES)[number];

const RULES: [HookCategory, RegExp][] = [
  ["Food", /\b(recipes?|meals?|food|cook(ing)?|vegetarian|vegan|grocer(y|ies)|calorie|nutrition|diet)\b/i],
  ["App builders", /\b(replit|lovable|bolt(\.new)?|rork|cursor|v0|base44|bubble|figma make|vibe[- ]?cod\w*|coding|no[- ]code|build(s|ing)? (an? |her |his |their |a custom |an interactive )?(\w+ )?(app|website|site|game|tool|agent)|(app|website|site|game|calculator|quiz) built|built (in|on|with) \*{0,2}(replit|lovable|figma|bolt|rork|cursor))\b/i],
  ["Marketing", /\b(marketing|ads?|advertis\w*|competitors?|campaigns?|brand(ing)?|leads?|seo|spyglass|post performance|analy[sz]e (viral |post )?(videos?|posts?)|hooks? research|content plan\w*|scripts? for|carousels?|instagram posts?|virality|viral (posts?|videos?)|engagement)\b/i],
  ["AI video", /\b(videos?|ugc|avatars?|face[- ]?swap\w*|animat\w*|clips?|shorts|reels?|openart|arcads|vizard|capcut|kling|lip[- ]?sync|voiceover|talking head|video edit\w*|auto[- ]?edit\w*|footage|vlogs?|edit(ed|ing|ors?))\b/i],
  ["Photo", /\b(photos?|pose|posing|headshots?|selfies?|portrait|image edit\w*|photo edit\w*|camera roll|picsart|perpic)\b/i],
  ["Money", /\b(budget\w*|invest\w*|stocks?|trading|crypto|expenses?|finance|financial|bank\w*|savings?|tax(es)?|etsy|printables?|planners?|sell(ing)?|income)\b/i],
];

/** The part of the summary after the hook: from the first "then", "demonstrates", "demos" or "shows". */
export function demoPart(summary: string): string {
  const m = summary.search(/\b(then|demonstrat\w*|demos?|shows?|showcas\w*|walks? through|uses?|using|introduc\w*)\b/i);
  return m > 0 ? summary.slice(m) : summary;
}

export function hookCategory(r: Partial<Pick<Reference, "summary" | "caption" | "title">>): HookCategory {
  const text = demoPart(r.summary ?? "") || r.caption || r.title || "";
  // Only the demo part: the hook line talks about money or jobs whatever the app is (Codex).
  for (const [cat, re] of RULES) if (re.test(text)) return cat;
  return "Other";
}
