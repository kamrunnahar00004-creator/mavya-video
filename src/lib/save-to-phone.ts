/**
 * "Save to phone" (founder 2026-12-01): on a phone, a video goes straight to Photos through the phone's own share
 * sheet (Save Video), ready for Instagram or TikTok. A plain download lands in the Files app, where people lose it.
 *
 * iPhone only opens the share sheet straight from a tap, so the video is fetched ahead (`prepare`, when the button
 * shows or the menu opens) and shared at once on the tap. Not ready yet, or no share sheet (desktop, some in-app
 * browsers): the normal download instead.
 */

const ready = new Map<string, { done: Promise<Blob | null>; stop: AbortController }>();
const blobs = new Map<string, Blob>();

/**
 * A phone with a share sheet that saves videos to Photos (iPhone: Save Video). Desktop browsers answer false (they
 * download instead). Android too (bug 2026-12-31, first H03 trial edw*: 4 taps on Save to phone, then gave up): its
 * share sheet lists apps but has no save option, so they closed it and nothing changed. A plain download there lands
 * in Downloads, which the Gallery shows, and the button says Downloaded.
 */
export function canSaveToPhone(): boolean {
  try {
    if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
    if (/Android/i.test(navigator.userAgent ?? "")) return false;
    if (!window.matchMedia("(pointer: coarse)").matches) return false;
    return navigator.canShare({ files: [new File([], "video.mp4", { type: "video/mp4" })] });
  } catch {
    return false;
  }
}

/** Starts fetching the video so a later tap can share it at once. Cheap to call again; nothing off phones. */
export function prepare(href: string): void {
  if (ready.has(href) || !canSaveToPhone()) return;
  const stop = new AbortController();
  const entry = { stop, done: Promise.resolve<Blob | null>(null) };
  entry.done = fetch(href, { signal: stop.signal })
    .then((r) => (r.ok ? r.blob() : null))
    .then((b) => {
      // Kept only while this is still the current entry: one evicted meanwhile never comes back (Codex 2026-12-01).
      if (b && ready.get(href) === entry) blobs.set(href, b);
      else if (!b && ready.get(href) === entry) ready.delete(href); // a failed load can be tried again
      return b;
    })
    .catch(() => { if (ready.get(href) === entry) ready.delete(href); return null; });
  ready.set(href, entry);
  // Only the latest few stay in memory (videos are megabytes each); an evicted load is stopped.
  if (ready.size > 4) {
    const oldest = ready.keys().next().value as string;
    ready.get(oldest)?.stop.abort();
    ready.delete(oldest);
    blobs.delete(oldest);
  }
}

/** The video fetched by `prepare`, if it is in already (the phone editor's Post shares it: one download, not two). */
export function preparedBlob(href: string): Blob | undefined {
  return blobs.get(href);
}

/** A normal download (desktop, or no share sheet). */
export function download(href: string, file: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = file;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Saves the video: the share sheet with the video when it is ready (Save Video puts it in Photos), else a download.
 * "cancelled" when they closed the sheet. Must run straight from a tap.
 */
export async function saveToPhone(href: string, file: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const blob = blobs.get(href);
  if (!blob || !canSaveToPhone()) {
    prepare(href);
    download(href, file);
    return "downloaded";
  }
  const name = /\.[a-z0-9]{2,4}$/i.test(file) ? file : `${file}.mp4`;
  try {
    await navigator.share({ files: [new File([blob], name, { type: blob.type || "video/mp4" })] });
    return "shared";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    download(href, file);
    return "downloaded";
  }
}

/**
 * The Save button's words (founder 2026-12-21: the first trial tapped "Download hook" twice because nothing changed
 * after a plain download). Shared to Photos: "Saved"; a plain download started: "Downloaded"; else what it will do.
 */
export function saveButtonLabel(s: { saved: boolean; downloaded: boolean; share: boolean }): string {
  return s.saved ? "Saved" : s.downloaded ? "Downloaded" : s.share ? "Save to phone" : "Download hook";
}
