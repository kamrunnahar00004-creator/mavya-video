import type { CSSProperties } from "react";
import { CLASSIC_FACE, CLASSIC_FONT, CLASSIC_FONT_FILE, FONTS, SYSTEM_FONTS, lineHeightFor } from "@/lib/studio-data";
import { textLook } from "@/lib/text-styles";
import type { TextLayer } from "@/lib/types";
import { textLinesLoaded } from "@/lib/text-lines";

/**
 * Draws one on-screen text as a full-frame transparent PNG (720x1280, the export size) for the export, with the exact CSS the
 * preview uses (TextRender in run-preview.tsx): same size (percent of the frame height), position, box width and
 * style. The font is embedded (only the glyphs this text uses) so the drawing never falls back to another font.
 */
// The export frame (render/constraints.json): 1080x1920 since 2026-11-03, what Reels play at.
const W = 1080;
const H = 1920;

/** The built-in fonts are next/font copies of these Google families. */
const GOOGLE_NAME: Record<keyof typeof FONTS, string> = { anton: "Anton", montserrat: "Montserrat", poppins: "Poppins", bebas: "Bebas Neue", marker: "Permanent Marker", geist: "Geist" };

export const cssProperty = (k: string) => k.replace(/^Webkit/, "webkit").replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^webkit-/, "-webkit-");
export const textCss = (s: CSSProperties) =>
  Object.entries(s)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${cssProperty(k)}:${String(v).replace(/"/g, "'")}`)
    .join(";");
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/**
 * @font-face rules with the font files inlined: the whole font, as the editor shows it (a text= subset could differ in
 * width), fetched once per family and reused for every text of the export (2026-11-03: 15 texts took 49 s).
 */
const faces = new Map<string, Promise<string>>();
function fontFace(family: string, text: string): Promise<string> {
  const key = `${family}|${text}`;
  let face = faces.get(key);
  if (!face) {
    face = loadFace(family, text).catch((e) => { faces.delete(key); throw e; });
    if (faces.size > 500) faces.clear();
    faces.set(key, face);
  }
  return face;
}
/** Does a stylesheet block's unicode-range cover any letter of the text? */
function covers(block: string, text: string): boolean {
  const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1];
  if (!range) return true;
  const spans = range.split(",").map((r) => r.trim().replace(/^U\+/i, "").split("-").map((h) => parseInt(h.replace(/\?/g, "0"), 16)));
  return [...text].some((ch) => { const c = ch.codePointAt(0)!; return spans.some(([a, b]) => c >= a && c <= (b ?? a)); });
}
/** Each font file once per export, however many texts use it. */
const files = new Map<string, Promise<string>>();
function fontFile(url: string): Promise<string> {
  let file = files.get(url);
  if (!file) {
    file = fetch(url, { signal: AbortSignal.timeout(20_000) }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("font")))).then(toDataUrl);
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file;
}
async function loadFace(family: string, text: string): Promise<string> {
  for (const spec of [`${family}:wght@800`, family]) {
    const res = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(spec).replace(/%20/g, "+")}&display=block`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (!res?.ok) continue;
    let sheet = await res.text();
    // The blocks (Google labels each by script) this text's letters need, Latin always, as the editor's font has
    // them all: a Cyrillic caption keeps its font in the export too.
    const blocks = sheet.split(/(?=\/\* [\w-]+ \*\/)/);
    const used = blocks.filter((b) => /^\/\* latin(-ext)? \*\//.test(b) || covers(b, text));
    if (used.length) sheet = used.join("");
    const urls = [...new Set(sheet.match(/https:\/\/fonts\.gstatic\.com\/[^)'"]+/g) ?? [])];
    if (!urls.length) continue;
    const data = await Promise.all(urls.map((url) => fontFile(url).catch(() => null)));
    for (const [i, url] of urls.entries()) {
      if (!data[i]) throw new Error("The font couldn't load. Try again.");
      sheet = sheet.split(url).join(data[i]!);
    }
    return sheet;
  }
  throw new Error("The font couldn't load. Try again.");
}

/** The family name to draw with, and the @font-face rules it needs. */
async function fontFor(font: string, text: string): Promise<{ family: string; face: string }> {
  if ((SYSTEM_FONTS as readonly string[]).includes(font)) return { family: `"${font}", sans-serif`, face: "" };
  // Our own file, inlined the same way (same file and weight/width lock as the editor's globals.css face).
  if (font === CLASSIC_FONT) return { family: `"${CLASSIC_FONT}", sans-serif`, face: CLASSIC_FACE(await fontFile(new URL(CLASSIC_FONT_FILE, location.origin).href)) };
  const name = font in FONTS ? GOOGLE_NAME[font as keyof typeof FONTS] : font;
  return { family: `"${name}", sans-serif`, face: await fontFace(name, text) };
}

/** The drawn text cropped to what it covers, with where it sits on the 720x1280 frame (null: nothing drawn). */
export async function textPng(x: TextLayer): Promise<{ png: string; x: number; y: number } | null> {
  if (!x.text.trim()) return null;
  const look = textLook(x.style, x.color, x.second);
  const { family, face } = await fontFor(x.font, x.text);
  // The very lines the preview shows (textLines), never wrapped again here.
  const lines = await textLinesLoaded(x, look);
  const base: CSSProperties = { fontFamily: family, fontSize: `${(x.size / 100) * H}px`, fontWeight: 800, lineHeight: lineHeightFor(x.font), textAlign: "center", whiteSpace: "pre", display: "block" };
  const inner = look.box
    ? `<span style="${textCss({ ...base, lineHeight: 1.45 })}"><span style="${textCss({ ...look.text, ...look.box })}">${xml(lines)}</span></span>`
    : `<span style="${textCss({ ...base, ...look.text })}">${xml(lines)}</span>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${W}px;height:${H}px;margin:0">` +
    `<style>${xml(face)}</style>` +
    `<div style="position:absolute;left:${x.x}%;top:${x.y}%;transform:translate(-50%,-50%);width:88%">${inner}</div>` +
    `</div></foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  // Crop to the drawn pixels: the render server overlays a small image, not a full frame.
  const alpha = ctx.getImageData(0, 0, W, H).data;
  let [left, top, right, bottom] = [W, H, -1, -1];
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      if (!alpha[(py * W + px) * 4 + 3]) continue;
      if (px < left) left = px;
      if (px > right) right = px;
      if (py < top) top = py;
      bottom = py;
    }
  }
  if (right < 0) throw new Error("Text could not be drawn. Check its position and style.");
  const out = document.createElement("canvas");
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out.getContext("2d")!.drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return { png: out.toDataURL("image/png"), x: left, y: top };
}
