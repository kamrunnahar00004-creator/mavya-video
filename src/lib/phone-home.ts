import { runSteps } from "@/lib/edit";
import type { Run } from "@/lib/types";

/**
 * The phone home screen's rules (founder 2027-01-01, approved mockup; screen in src/components/phone-home.tsx): the big
 * card shows the newest reel and its one next step; the other reels are listed, grouped by app when there are 2+ apps.
 */

/** What the newest reel needs next, in plain words, by runSteps index. */
const NEXT_WORDS = ["tell us about your app", "pick a reel to copy", "add your face", "make your video", "add your app demo", "add a sound"] as const;

export type HomeStage = "started" | "half" | "ready";

/** started: no video made yet. half: the AI video is made, no finished reel yet. ready: a finished reel was exported. */
export function stageOf(r: Run): HomeStage {
  if ((r.exports?.length ?? 0) > 0) return "ready";
  return r.hook.generated ? "half" : "started";
}

/** The big card's words for the newest reel. */
export function heroCopy(r: Run): { title: string; sub: string; main: string } {
  const stage = stageOf(r);
  if (stage === "ready") return { title: "Your reel is ready", sub: "Save it, then post it on Instagram.", main: "Save to phone" };
  const steps = runSteps(r);
  const next = steps.findIndex((d) => !d);
  const sub = next < 0 ? "Next: save your finished reel." : `Next: ${NEXT_WORDS[next] ?? "keep going"}.`;
  return { title: stage === "half" ? "Your reel is half done" : "Your reel is started", sub, main: "Finish this reel" };
}

/** The list row's status words. */
export const rowStatus = (r: Run) => (stageOf(r) === "ready" ? "Ready to post" : "Not finished");

/** The app a reel is for: its product name, else its website, else none. */
export function appOf(r: Run): string | null {
  const name = r.product?.brief?.name?.trim();
  if (name) return name;
  try { return r.product?.url ? new URL(r.product.url).hostname.replace(/^www\./, "") : null; } catch { return null; }
}

/** Reels split by app when there are 2+ apps (reels with no app last, as "Other reels"); else one untitled group. */
export function groupsOf(reels: Run[]): [string | null, Run[]][] {
  const apps = [...new Set(reels.map(appOf).filter((a): a is string => Boolean(a)))];
  if (apps.length < 2) return [[null, reels]];
  const groups: [string | null, Run[]][] = apps.map((a) => [a, reels.filter((r) => appOf(r) === a)]);
  const other = reels.filter((r) => !appOf(r));
  if (other.length) groups.push(["Other reels", other]);
  return groups;
}

