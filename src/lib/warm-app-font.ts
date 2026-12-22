/**
 * The app's font (Satoshi) is not preloaded (2026-12-22: no public page uses it, yet every page downloaded all 4
 * weights). The trial card is the last screen before the app, so it fetches them in the background, a moment after it
 * shows: the app's first screen then has them ready and never flashes the fallback font (Codex 2026-12-22).
 */
export const APP_FONT_WEIGHTS = [400, 500, 700, 900] as const;

export function warmAppFont(doc: Pick<Document, "documentElement" | "fonts"> = document, styleOf: (el: Element) => { getPropertyValue(name: string): string } = getComputedStyle): number {
  try {
    const family = styleOf(doc.documentElement).getPropertyValue("--font-satoshi").trim();
    if (!family || typeof doc.fonts?.load !== "function") return 0;
    for (const w of APP_FONT_WEIGHTS) doc.fonts.load(`${w} 1em ${family}`).catch(() => undefined);
    return APP_FONT_WEIGHTS.length;
  } catch {
    return 0;
  }
}
