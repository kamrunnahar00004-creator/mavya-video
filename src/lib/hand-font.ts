import { Caveat } from "next/font/google";

/**
 * The handwritten note font (home "see the result", /start "Make viral reels like this"). One shared instance, so the
 * home page and /start use one file: two calls with different options made two files of the same font, and home
 * downloaded both (2026-12-22, about 100 KB instead of 50).
 * No preload (Codex 2026-12-14): the note is never the page's main content, and on /start it only shows on laptops.
 */
export const hand = Caveat({ subsets: ["latin"], weight: "700", display: "swap", preload: false });
