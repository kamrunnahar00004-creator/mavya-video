/**
 * The one-time "You're in!" (founder 2026-12-21): shown on the first hook's video straight after a fresh trial checkout,
 * to confirm the trial started and nothing is charged today. The checkout return adds the mark; the video page reads
 * it once and takes it off the address, so a refresh or a shared link never shows it again.
 */
export const WELCOME_PARAM = "welcome";

export const WELCOME_COPY = {
  title: "You're in! 🎉",
  line: "Your free trial has started. Nothing is charged today.",
  next: "Next: add your app demo, and your video is done.",
} as const;

/** True when the address carries the mark (read once on the video page). */
export function hasWelcome(search: string): boolean {
  return new URLSearchParams(search).get(WELCOME_PARAM) === "1";
}

/** The same address without the mark (kept: every other part of it). */
export function withoutWelcome(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(WELCOME_PARAM);
  return url.pathname + url.search + url.hash;
}
