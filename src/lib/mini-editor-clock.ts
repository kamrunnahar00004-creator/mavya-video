/**
 * Timing for the card screen's mini editor (src/components/mini-editor.tsx), kept apart so it is tested on its own.
 * Founder 2026-12-27: the caption must change on the exact frame its clip starts, and the page must never get slower.
 */

/** The last mark at or before `time` (marks sorted ascending, first one 0). */
export function markAt(marks: readonly number[], time: number): number {
  let m = marks[0] ?? 0;
  for (const x of marks) if (x <= time) m = x; else break;
  return m;
}

/** One animation frame: what the screen shows now, and whether React has to redraw (only when it changed). */
export function clockStep(marks: readonly number[], time: number, last: { mark: number; sec: number }) {
  const mark = markAt(marks, time);
  const sec = Math.floor(time);
  return { mark, sec, changed: mark !== last.mark || sec !== last.sec };
}

/** The reel is fetched and plays only when wanted, motion is allowed, it is on screen and the page has finished loading. */
/** Playhead place for a time. The line slides by its own width as it goes, so at the last frame its right edge sits exactly on
    the timeline's end and never past it (founder 2026-12-27: it went a little beyond the clips). */
export function headAt(time: number, total: number) {
  const p = Math.min(100, Math.max(0, (time / total) * 100));
  return { left: `${p}%`, transform: `translateX(-${p}%)` };
}
export const shouldLoad = (s: { motion: boolean; near: boolean; idle: boolean }) => s.motion && s.near && s.idle;
export const shouldPlay = (s: { motion: boolean; near: boolean; idle: boolean; want: boolean }) => s.want && shouldLoad(s);

/** A play() refused by the browser (autoplay blocked) stops the reel; one cut short by scrolling away or pausing does not. */
export const playRefused = (error: unknown, alive: boolean) => alive && (error as { name?: string } | null)?.name === "NotAllowedError";

/** Runs `go` once the page has fully loaded and the browser is really idle (no time limit that could force it while the
    page is busy; Codex 2026-12-27). Safari, which has no idle callback, waits 1.2 s after load. Returns a stop. */
export function afterLoadIdle(go: () => void): () => void {
  let id = 0, t = 0;
  const idle = () => { if (window.requestIdleCallback) id = window.requestIdleCallback(go); else t = window.setTimeout(go, 1200); };
  if (document.readyState === "complete") idle(); else window.addEventListener("load", idle, { once: true });
  return () => { window.removeEventListener("load", idle); if (id && window.cancelIdleCallback) window.cancelIdleCallback(id); window.clearTimeout(t); };
}

/** The editor box: one fixed size, shared with the empty box that holds its place before its code loads, so nothing
    on the page moves when it appears or when a caption wraps (founder 2026-12-27: no slowness, no jumps). */
export const EDITOR_BOX = "flex h-[288px] w-full flex-col overflow-hidden border border-line bg-bg text-text shadow-[0_8px_20px_-14px_rgba(15,23,42,0.45)] lg:h-[356px]";
