/**
 * What is still uploading into each video on a phone (phone editor; Codex 2027-01-01): shot ids, "hook" for a filmed
 * hook, "up:<id>" for clips going in at the end, "files:<id>" for clips from My files still loading. Outside React, so
 * leaving the editor and coming back (it unmounts) still knows, and Save never starts before they land.
 */
const byRun = new Map<string, readonly string[]>();
const listeners = new Set<() => void>();
const NONE: readonly string[] = [];

export function uploadsFor(runId: string): readonly string[] {
  return byRun.get(runId) ?? NONE;
}

export function markUploads(runId: string, keys: string[], on: boolean): void {
  const now = uploadsFor(runId);
  const next = on ? [...now, ...keys] : now.filter((k) => !keys.includes(k));
  if (next.length === now.length && next.every((k, i) => k === now[i])) return;
  if (next.length) byRun.set(runId, next);
  else byRun.delete(runId);
  listeners.forEach((fn) => fn());
}

export function subscribeUploads(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
