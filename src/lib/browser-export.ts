"use client";
import { ALL_FORMATS, AudioBufferSource, BlobSource, BufferSource, BufferTarget, EncodedPacketSink, EncodedVideoPacketSource, Input, Mp4OutputFormat, Output, Quality, VideoSample, VideoSampleSink, VideoSampleSource, canEncodeAudio, canEncodeVideo, type InputVideoTrack } from "mediabunny";
import { demoAt, exposurePower, contrastGamma, layout, pipFrames, pipTime, plan, textFrames, type Look, type Spec, type SpecPip } from "../../render/render.mjs";
import { frameSchedule, frameTimes, mediaOrigin } from "../../render/frames.mjs";
import { fillSound } from "../../render/sound.mjs";
import { levelMix } from "../../render/loudness.mjs";

/**
 * Export in the user's browser (founder 2026-11-04: CapCut exports in seconds, so ours must not take minutes). The
 * very job the server would render (render/render.mjs: same plan, same frame choice, same look formulas, same text
 * timing), drawn with WebGL and encoded by the browser's own H.264 encoder at 1080x1920.
 * Chrome, Edge and Firefox 130+ (Safari is not tested yet: it uses the server export).
 */

export type BrowserText = { png: string; x: number; y: number; start: number; end: number; owner?: { seg: number; gap: boolean } | null };

/**
 * Picture quality (founder 2026-11-05: an uploaded iPhone clip must come out looking like the original).
 *
 * Measured in Chrome 156 on Windows through this very file (docs/CODEX_QUALITY_REPORT_2026-11-05_UPLOADED_CLIPS.md, in git history before 2026-12-24):
 * fed canvas (RGBX) frames, the hardware H.264 encoder ignores the bitrate. Asked for 10 Mbps it gave 6.7, asked for 30
 * it gave 7.4, so iPhone clips scored VMAF 92 against the original. Asked for a fixed quality instead (quantizer
 * mode, QP 20) it scored 98.6 to 99.7 (VMAF 95 and up: no visible difference), at 23 to 39 Mbps. Chrome's software
 * encoder (OpenH264) rejects quantizer mode but honours a bitrate: 20 Mbps scored 97.1 to 98.1.
 *
 * So: the hardware encoder at QP 20; where quantizer mode is unsupported or fails, the software encoder at 22 Mbps;
 * failing both, the hardware encoder at a bitrate (the old path, the lowest quality). QP stays 20 for the whole video:
 * a file too large to save in My files can still be downloaded (Codex 2026-11-05: no untested quality loss for size).
 */
export const QP = 20;
const SOFT_BITRATE = 22e6;
/** The level the measured QP runs used: 5.1 allows the 40+ Mbps a sharp 1080x1920 frame can take. */
const LEVEL_51 = "avc1.640033";
/** One encoder setting to try, with a short label kept on the export job (which one a user's browser picked). */
type Picture = { label: string; quality: Quality; fullCodecString?: string; hardwareAcceleration?: "prefer-software" };
const PICTURES: Picture[] = [
  { label: `hw-qp${QP}`, quality: new Quality({ quantizer: QP }), fullCodecString: LEVEL_51 },
  { label: `hw-qp${QP}-auto`, quality: new Quality({ quantizer: QP }) },
  { label: `sw-${SOFT_BITRATE / 1e6}m`, quality: new Quality({ bitrate: SOFT_BITRATE, bitrateMode: "variable" }), hardwareAcceleration: "prefer-software" },
  { label: "hw-10m", quality: new Quality({ bitrate: 10e6, bitrateMode: "constant" }) },
  { label: "hw-14m-vbr", quality: new Quality({ bitrate: 14e6, bitrateMode: "variable" }) },
];
/**
 * Firefox (159, Windows, 2026-11-05) says it supports quantizer mode but ignores the value (QP 14, 16 and 20 gave the
 * same bytes, VMAF 92.6). Its software encoder at a constant 40 Mbps scored 97.5 (30 Mbps reached), 22 Mbps variable
 * 95.7. So Firefox skips QP.
 */
const FIREFOX_PICTURES: Picture[] = [
  { label: "ff-sw-40m", quality: new Quality({ bitrate: 40e6, bitrateMode: "constant" }), hardwareAcceleration: "prefer-software" },
  ...PICTURES.filter((p) => !p.label.startsWith("hw-qp")),
];
/** Every setting this browser says it supports, best first (the exact configuration the export uses). */
async function pictureSettings(width: number, height: number): Promise<Picture[]> {
  const list = firefox() ? FIREFOX_PICTURES : PICTURES;
  const ok = await Promise.all(list.map(({ quality, fullCodecString, hardwareAcceleration }) =>
    canEncodeVideo("avc", { width, height, quality, fullCodecString, hardwareAcceleration, latencyMode: "quality" }).catch(() => false)));
  return list.filter((_, i) => ok[i]);
}
/** A source file could not be downloaded or read: another encoder setting would not help. */
class SourceError extends Error {}
/** The app build that made the export, kept with the encoder label (Vercel exposes the commit to the browser). */
const BUILD = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7);
const RATE = 48000;

/**
 * AAC for the sound. Chrome and Edge have it built in; Firefox (159 on Windows, 2026-11-05) has no AAC encoder, so it
 * gets mediabunny's WASM one (FFmpeg's AAC encoder, loaded only when needed).
 */
let aacReady: Promise<void> | null = null;
const AAC = { numberOfChannels: 2, sampleRate: 48000, bitrate: 160e3 };
function ensureAac(): Promise<void> {
  aacReady ??= canEncodeAudio("aac", AAC).then(async (native) => {
    if (native) return;
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
    registerAacEncoder();
  });
  aacReady.catch(() => { aacReady = null; });
  return aacReady;
}

/** Firefox from version 130 (WebCodecs video encoding); Safari is not tested yet and uses the server export. */
const firefox = () => Number(/Firefox\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0) >= 130;

/** Chrome, Edge or Firefox with a working H.264 + AAC encoder at the export size. */
export async function browserExportSupported(width: number, height: number): Promise<boolean> {
  try {
    const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands ?? [];
    if (!brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)) && !firefox()) return false;
    if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined" || typeof AudioEncoder === "undefined" || typeof OffscreenCanvas === "undefined") return false;
    if (!new OffscreenCanvas(1, 1).getContext("webgl2")) return false;
    const [video, audio] = await Promise.all([
      pictureSettings(width, height).then((list) => list.length > 0),
      ensureAac().then(() => canEncodeAudio("aac", AAC)),
    ]);
    return video && audio;
  } catch {
    return false;
  }
}

// ---------- picture ----------

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;

// The look in render.mjs order: cover crop, flip, zoom window, exposure, contrast, saturation, warmth.
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D tex;
uniform int mode;          // 0 video, 1 text image, 2 photo or video on top (keeps a photo's transparency)
uniform vec4 crop;         // cover crop in display space: left, top, width, height (0..1)
uniform vec3 zoom;         // window left, window top, 1/zoom
uniform int flip, rot;
uniform float expo, contr, sat; uniform vec3 gains; uniform int useExpo, useContr;
float ex(float v) { return 1.0 - pow(max(1.0 - v, 0.0), expo); }
float co(float v) {
  if (contr < 0.0) return clamp(111.5 / 255.0 + (v - 111.5 / 255.0) * (1.0 + contr / 125.0), 0.0, 1.0);
  return v < 0.44 ? 0.44 * pow(v / 0.44, contr) : 1.0 - 0.56 * pow(max(1.0 - v, 0.0) / 0.56, contr);
}
void main() {
  if (mode == 1) { o = texture(tex, uv); return; }
  vec2 w = zoom.xy + uv * zoom.z;
  if (flip == 1) w.x = 1.0 - w.x;
  vec2 d = crop.xy + w * crop.zw;
  vec2 t = rot == 90 ? vec2(d.y, 1.0 - d.x) : rot == 180 ? 1.0 - d : rot == 270 ? vec2(1.0 - d.y, d.x) : d;
  vec4 px = texture(tex, t);
  vec3 c = px.rgb;
  if (useExpo == 1) c = vec3(ex(c.r), ex(c.g), ex(c.b));
  if (useContr == 1) c = vec3(co(c.r), co(c.g), co(c.b));
  float y = dot(c, vec3(0.213, 0.715, 0.072)); // CSS saturate(), as the preview draws it
  c = clamp(vec3(y) + (c - vec3(y)) * sat, 0.0, 1.0);
  float a = mode == 2 ? px.a : 1.0;
  o = vec4(clamp(c * gains, 0.0, 1.0) * a, a);
}`;

type GL = WebGL2RenderingContext;
function makeGl(canvas: OffscreenCanvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: true }) as GL | null;
  if (!gl) throw new Error("webgl2");
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  // The same place as the standard-range pass (makeYuv), which draws with this same buffer.
  gl.bindAttribLocation(prog, 0, "p");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "program");
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const texture = () => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  return { gl, prog, u, texture, video: texture() };
}

/**
 * Standard-range video (founder 2026-11-10: exports looked too contrasty and saturated in Windows Media Player).
 * Fed canvas frames, Chrome's hardware encoder wrote full-range YUV (0-255) with no colour description in the stream;
 * a player that ignores the full-range flag crushes the darks and adds ~11% saturation. CapCut, phones and our server
 * exports write standard (limited, 16-235) BT.709. So each finished frame is converted here, on the GPU, to exactly
 * that (I420: Y, then U, then V planes), and the encoder gets those bytes as they are: no encoder-chosen conversion.
 */
export const BT709_LIMITED: VideoColorSpaceInit = { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false };
const YUV_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D rgb;
uniform int W, H;
out vec4 o;
const vec3 K = vec3(0.2126, 0.7152, 0.0722);
vec3 px(int x, int y) { return texelFetch(rgb, ivec2(x, H - 1 - y), 0).rgb; }
// One byte of the I420 frame: the Y plane (W x H), then U, then V (W/2 x H/2 each).
float at(int b) {
  int plane = W * H, quarter = plane / 4;
  if (b < plane) return 16.0 + 219.0 * dot(px(b % W, b / W), K);
  int c = b - plane, v = c >= quarter ? 1 : 0;
  c -= v * quarter;
  int cx = (c % (W / 2)) * 2, cy = (c / (W / 2)) * 2;
  vec3 m = (px(cx, cy) + px(cx + 1, cy) + px(cx, cy + 1) + px(cx + 1, cy + 1)) * 0.25;
  float y = dot(m, K);
  return v == 0 ? 128.0 + 224.0 * (m.b - y) / 1.8556 : 128.0 + 224.0 * (m.r - y) / 1.5748;
}
void main() {
  int b = (int(gl_FragCoord.y) * (W / 4) + int(gl_FragCoord.x)) * 4;
  o = floor(clamp(vec4(at(b), at(b + 1), at(b + 2), at(b + 3)), 0.0, 255.0) + 0.5) / 255.0;
}`;

/**
 * Turns what the canvas shows into one standard-range BT.709 I420 frame (yuvFrame). The packed bytes come out in
 * I420 order: rows of W/4 RGBA pixels, H x 1.5 rows.
 */
function makeYuv(gl: WebGL2RenderingContext, W: number, H: number) {
  if (W % 8 || H % 2) throw new Error("frame size");
  const shader = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
    return sh;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, YUV_FS));
  gl.bindAttribLocation(prog, 0, "p");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "program");
  const tex = (w: number, h: number, format: number) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  };
  // RGB8: the canvas has no alpha (makeGl), and WebGL refuses to copy it into a texture that has one.
  const source = tex(W, H, gl.RGB8), packed = tex(W / 4, (H * 3) / 2, gl.RGBA8);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, packed, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("framebuffer");
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const bytes = new Uint8Array((W * H * 3) / 2);
  return {
    /** The canvas's current picture as I420 bytes (the returned array is reused for every frame). */
    read(main: WebGLProgram) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.useProgram(prog);
      gl.uniform1i(gl.getUniformLocation(prog, "rgb"), 0);
      gl.uniform1i(gl.getUniformLocation(prog, "W"), W);
      gl.uniform1i(gl.getUniformLocation(prog, "H"), H);
      gl.viewport(0, 0, W / 4, (H * 3) / 2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.readPixels(0, 0, W / 4, (H * 3) / 2, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      // A failed copy or draw would encode a black frame: stop instead (the next encoder setting is tried).
      if (gl.getError() !== gl.NO_ERROR) throw new Error("webgl yuv");
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(main);
      gl.viewport(0, 0, W, H);
      return bytes;
    },
  };
}

/** Smooth (ease in-out) keyframe value at file time F, as curve() in render.mjs. */
function curveAt<K extends { t: number }>(keys: K[], k: { [P in keyof K]: K[P] extends number ? P : never }[keyof K], F: number): number {
  if (F < keys[0].t) return keys[0][k] as number;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (F < b.t) {
      const P = (F - a.t) / Math.max(0.001, b.t - a.t);
      return (a[k] as number) + ((b[k] as number) - (a[k] as number)) * P * P * (3 - 2 * P);
    }
  }
  return keys[keys.length - 1][k] as number;
}

// ---------- sound ----------

/**
 * A file's sound as stereo at 48 kHz, or null when the file has no sound. A sound that exists but can't be decoded
 * throws, so the export falls back to the server instead of finishing silent.
 */
async function decodeSound(blob: Blob): Promise<Float32Array[] | null> {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack().then((t) => !!t, () => null);
  input.dispose();
  if (track === false) return null;
  const buf = await new OfflineAudioContext(2, RATE, RATE).decodeAudioData(await blob.arrayBuffer());
  const l = buf.getChannelData(0);
  if (buf.numberOfChannels > 1) return [l, buf.getChannelData(1)];
  // Mono to stereo at -3 dB per side, like ffmpeg's aformat on the server.
  const m = l.map((x) => x * Math.SQRT1_2);
  return [m, m];
}

// ---------- export ----------

const keyOf = (url: string) => url.split("?")[0];

/** What one export holds open, released however it ends. */
type Held = { output?: Output; inputs: Input[]; gl?: WebGL2RenderingContext; bitmaps: ImageBitmap[] };

/**
 * Renders the spec to an MP4 in the browser. onProgress gets 0..1. Each supported encoder setting is tried in turn
 * while the encoder itself fails (configure, encode or flush); the files are downloaded once for all tries. A source
 * that can't be downloaded or read, cancellation, or every setting failing throws.
 */
export async function browserExport(spec: Spec, textsReady: BrowserText[] | Promise<BrowserText[]>, onProgress: (p: number) => void, signal?: AbortSignal, /** Checks only: just this encoder setting (its label). */ only?: string): Promise<{ video: Blob; demo: Blob | null; encoder: string }> {
  const settings = (await pictureSettings(spec.width, spec.height)).filter((p) => !only || p.label === only);
  if (!settings.length) throw new Error("encoder");
  await ensureAac();
  // Download every file once, all at once; the picture starts as soon as the first clip is in.
  const blobs = new Map<string, Promise<Blob>>();
  for (const s of [...spec.segments, ...spec.sounds, ...(spec.pips ?? [])]) {
    const k = keyOf(s.url);
    if (blobs.has(k)) continue;
    const blob = fetch(s.url, { signal, cache: "no-store" }).then((res) => {
      if (!res.ok) throw new SourceError(`fetch ${res.status}`);
      return res.blob();
    }, (error) => { throw signal?.aborted ? error : new SourceError(String(error)); });
    blob.catch(() => undefined);
    blobs.set(k, blob);
  }
  const blobOf = (url: string) => {
    // A video on top's light copy is only downloaded when its original can't be decoded here.
    if (!blobs.has(keyOf(url))) {
      const blob = fetch(url, { signal, cache: "no-store" }).then((res) => {
        if (!res.ok) throw new SourceError(`fetch ${res.status}`);
        return res.blob();
      }, (error) => { throw signal?.aborted ? error : new SourceError(String(error)); });
      blob.catch(() => undefined);
      blobs.set(keyOf(url), blob);
    }
    return blobs.get(keyOf(url))!;
  };
  let last: unknown = null;
  for (const setting of settings) {
    const held: Held = { inputs: [], bitmaps: [] };
    try {
      return await render(spec, textsReady, onProgress, held, setting, blobOf, signal);
    } catch (error) {
      if (held.output && held.output.state !== "finalized") await held.output.cancel().catch(() => undefined);
      if (signal?.aborted || error instanceof SourceError) throw error;
      console.warn("browser export:", setting.label, "failed", error);
      last = error;
    } finally {
      for (const input of held.inputs) input.dispose();
      for (const bitmap of held.bitmaps) bitmap.close();
      held.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }
  throw last;
}

async function render(spec: Spec, textsReady: BrowserText[] | Promise<BrowserText[]>, onProgress: (p: number) => void, held: Held, setting: Picture, blobOf: (url: string) => Promise<Blob>, signal?: AbortSignal): Promise<{ video: Blob; demo: Blob | null; encoder: string }> {
  const { width: W, height: H, fps } = spec;
  const steps = plan(spec);
  const frameCount = Math.max(1, Math.round(spec.total * fps));
  // Where the demo starts (render.mjs demoAt): a key frame there lets its part be copied out as its own clip.
  const at = demoAt(spec), demoFrame = at === null ? -1 : Math.round(at * fps);

  // Sound: every piece and sound mixed like the server's final pass (summed), then set to one level (levelMix).
  const sounds = new Map<string, Promise<Float32Array[] | null>>();
  const soundOf = (url: string) => {
    const k = keyOf(url);
    if (!sounds.has(k)) sounds.set(k, blobOf(url).then(decodeSound));
    return sounds.get(k)!;
  };
  const total = Math.round(spec.total * RATE);
  const mix = [new Float32Array(total), new Float32Array(total)];
  const where = layout(spec);
  // Which file each video on top is read from (its original, or its light copy when the original can't be decoded).
  const pipUrl = new Map<number, string>();
  // Which file each clip's picture was read from (its original, or a placed clip's light copy).
  const segUrl = new Map<number, string>();
  const mixSound = async () => {
    let frame = 0;
    for (const st of steps) {
      const at = Math.round((frame / fps) * RATE), n = Math.round(st.len * RATE);
      frame += st.frames;
      if (st.kind !== "piece") continue;
      const seg = spec.segments[st.si!], own = seg.pieces[st.pi ?? 0] as { volume?: number };
      const volume = own.volume ?? seg.volume;
      if (volume <= 0) continue;
      // The same file its picture came from (a placed clip's light copy when the original couldn't be read).
      const src = await soundOf(segUrl.get(st.si!) ?? seg.url);
      if (!src) continue;
      const a = Math.max(0, Math.round(st.start! * RATE)), b = Math.min(src[0].length, Math.round(st.end! * RATE));
      if (b <= a) continue;
      // The piece's own sound stretched to exactly its planned length, never past its end (render/sound.mjs, the
      // same code the server runs).
      const part = fillSound(src.map((c) => c.subarray(a, b)), n);
      for (let c = 0; c < 2; c++) for (let i = 0; i < n && i < part[c].length && at + i < total; i++) mix[c][at + i] += part[c][i] * volume;
    }
    for (const s of spec.sounds) {
      if (s.dur <= 0.05 || s.volume <= 0) continue;
      const src = await soundOf(s.url);
      if (!src) continue;
      const start = Math.round(s.start * RATE), len = src[0].length;
      const rest = (len - start) / RATE;
      // Like the preview's soundAt: loop back to the start point, at least every 0.5 s (silence past the file's end).
      const loop = rest > 0 && rest < s.dur - 0.05 ? Math.round(Math.max(0.5, rest) * RATE) : 0;
      const at = Math.round(s.at * RATE), n = Math.round(s.dur * RATE);
      for (let c = 0; c < 2; c++) {
        for (let i = 0; i < n && at + i < total; i++) {
          const j = start + (loop ? i % loop : i);
          if (j >= len) { if (loop) continue; break; }
          mix[c][at + i] += src[c][j] * s.volume;
        }
      }
    }
    // Videos on top play with their own sound (founder 2026-11-29: like any video), from their start for as long as
    // they show; silent past their file's end.
    for (const [k, pip] of (spec.pips ?? []).entries()) {
      if (pip.kind !== "video" || pip.volume <= 0) continue;
      const src = await soundOf(pipUrl.get(k) ?? pip.url);
      if (!src) continue;
      const f = pipFrames(spec, where, pip);
      const at = Math.round((f.from / fps) * RATE), n = Math.round(((f.to - f.from) / fps) * RATE), a = Math.max(0, Math.round(pip.from * RATE));
      // At its speed: the stretch of its file it plays, fitted to its time on screen (render/sound.mjs, like the clips).
      const b = Math.min(src[0].length, a + Math.round(n * (pip.speed ?? 1)));
      if (b <= a) continue;
      const part = (pip.speed ?? 1) === 1 ? src.map((c) => c.subarray(a, b)) : fillSound(src.map((c) => c.subarray(a, b)), Math.round((b - a) / (pip.speed ?? 1)));
      for (let c = 0; c < 2; c++) for (let i = 0; i < n && i < part[c].length && at + i < total; i++) mix[c][at + i] += part[c][i] * pip.volume;
    }
  };

  // Picture.
  const canvas = new OffscreenCanvas(W, H);
  const { gl, prog, u, texture, video } = makeGl(canvas);
  held.gl = gl;
  const yuv = makeYuv(gl, W, H);
  gl.viewport(0, 0, W, H);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1i(u("tex"), 0);
  const texts = await textsReady;
  const overlays = await Promise.all(texts.map(async (t) => {
    const img = await createImageBitmap(await (await fetch(t.png)).blob(), { premultiplyAlpha: "premultiply" });
    held.bitmaps.push(img);
    const tex = texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    // Same frames as finalArgs (textFrames): only on the clip it belongs to; `to` here is the last frame shown.
    const f = textFrames(spec, where, t);
    return { tex, x: Math.round(t.x), y: Math.round(t.y), w: img.width, h: img.height, from: f.from, to: f.to - 1 };
  }));

  /** One picture's look on the shader: its crop (display space: left, top, width, height), flip, rotation and colour. */
  const setLook = (look: Required<Omit<Look, "keys">> & { keys?: Look["keys"] }, crop: [number, number, number, number], rot: number) => {
    gl.uniform4f(u("crop"), ...crop);
    gl.uniform1i(u("flip"), look.flip ? 1 : 0);
    gl.uniform1i(u("rot"), rot);
    gl.uniform1i(u("useExpo"), look.brightness ? 1 : 0);
    gl.uniform1f(u("expo"), exposurePower(look.brightness));
    gl.uniform1i(u("useContr"), look.contrast ? 1 : 0);
    gl.uniform1f(u("contr"), look.contrast < 0 ? Math.max(-50, look.contrast) : contrastGamma(look.contrast));
    gl.uniform1f(u("sat"), 1 + look.saturation / 50);
    const wa = Math.abs(look.warmth) / 50;
    const g = (look.warmth < 0 ? [0.81, 1.01, 1.52] : [1.7, 0.82, 0.21]).map((x) => 1 + (x - 1) * wa);
    gl.uniform3f(u("gains"), ...((look.warmth ? g : [1, 1, 1]) as [number, number, number]));
  };
  /** Zoom window at file time F (keyframes eased like the clips'). */
  const setZoom = (look: { zoom: number; panX: number; panY: number; keys?: Look["keys"] }, F: number) => {
    const keys = [...(look.keys ?? [])].sort((a, b) => a.t - b.t);
    const placed = keys.map((k) => ({ ...k, dx: (k.panX * k.zoom) / 1e4, dy: (k.panY * k.zoom) / 1e4 }));
    const z = 1 + (keys.length ? curveAt(keys, "zoom", F) : look.zoom) / 100;
    const dx = keys.length ? curveAt(placed, "dx", F) : (look.panX / 100) * (z - 1), dy = keys.length ? curveAt(placed, "dy", F) : (look.panY / 100) * (z - 1);
    gl.uniform3f(u("zoom"), (z - 1 - dx) / (2 * z), (z - 1 - dy) / (2 * z), 1 / z);
  };
  let mainLook: (() => void) | null = null;
  const pips = await preparePips(spec, where, held, blobOf, texture, gl, pipUrl);

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  // QP mode: mediabunny puts the quantizer on every frame (the demo key frame below keeps it).
  const picture = new VideoSampleSource({
    codec: "avc", quality: setting.quality, keyFrameInterval: 2, latencyMode: "quality",
    fullCodecString: setting.fullCodecString, hardwareAcceleration: setting.hardwareAcceleration,
  });
  const audio = new AudioBufferSource({ codec: "aac", bitrate: 160e3 });
  output.addVideoTrack(picture, { frameRate: fps });
  output.addAudioTrack(audio);
  held.output = output;
  await output.start();

  let n = 0;
  const finish = async () => {
    // Photos and videos on top first (under the texts), each in its box with its own crop and look.
    let drew = false;
    for (const p of pips) {
      if (n < p.frames.from || n >= p.frames.to) continue;
      const F = await p.frameAt(n);
      if (F === null) continue;
      if (!drew) { gl.enable(gl.BLEND); gl.uniform1i(u("mode"), 2); drew = true; }
      setLook(p.look, p.crop, p.rot);
      setZoom(p.look, F);
      gl.viewport(p.pip.x, H - p.pip.y - p.pip.h, p.pip.w, p.pip.h);
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (drew) { gl.disable(gl.BLEND); gl.viewport(0, 0, W, H); mainLook?.(); }
    // Texts on top, then one encoded frame.
    gl.uniform1i(u("mode"), 1);
    gl.enable(gl.BLEND);
    for (const o of overlays) {
      if (n < o.from || n > o.to) continue;
      gl.viewport(o.x, H - o.y - o.h, o.w, o.h);
      gl.bindTexture(gl.TEXTURE_2D, o.tex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, W, H);
    gl.uniform1i(u("mode"), 0);
    // A lost GPU context draws nothing: stop rather than encode black frames.
    if (gl.isContextLost()) throw new Error("webgl context lost");
    // Standard-range BT.709 bytes (makeYuv), encoded as they are.
    const frame = new VideoSample(yuv.read(prog), { format: "I420", codedWidth: W, codedHeight: H, timestamp: n / fps, duration: 1 / fps, colorSpace: BT709_LIMITED });
    try { await picture.add(frame, n === demoFrame ? { keyFrame: true } : undefined); } finally { frame.close(); }
    n++;
    onProgress(0.03 + (n / frameCount) * 0.92);
    signal?.throwIfAborted();
  };
  const black = async () => {
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    await finish();
  };

  const inputs = new Map<string, { track: InputVideoTrack; first: number; from: string }>();
  const trackOf = async (url: string, fallback?: string) => {
    const k = keyOf(url);
    let t = inputs.get(k);
    if (!t) {
      // A placed clip's original first; its light copy when this browser can't decode the original, or when the
      // original is HDR (the copy is tone-mapped, as the preview shows it).
      for (const from of [url, fallback]) {
        if (!from) continue;
        // An original that will not download: its light copy instead (Codex 2026-11-29).
        const blob = await blobOf(from).catch((error) => { if (from === url && fallback && !signal?.aborted) return null; throw error; });
        if (!blob) continue;
        const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
        held.inputs.push(input);
        const track = await input.getPrimaryVideoTrack().catch(() => null);
        if (!track || !(await track.canDecode().catch(() => false))) continue;
        if (from === url && fallback && (await track.hasHighDynamicRange().catch(() => false))) continue;
        // File time as ffmpeg counts it (render/frames.mjs mediaOrigin).
        t = { track, first: await mediaOrigin(input), from };
        break;
      }
      if (!t) throw new SourceError("decode");
      inputs.set(k, t);
    }
    return t;
  };

  for (const st of steps) {
    if (st.kind !== "piece") {
      for (let k = 0; k < st.frames; k++) await black();
      continue;
    }
    const seg = spec.segments[st.si!];
    const own = seg.pieces[st.pi ?? 0] as { look?: Look | null };
    const look = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, zoom: 0, panX: 0, panY: 0, flip: false, rotate: 0, keys: [] as NonNullable<Look["keys"]>, ...(own.look ?? seg.look ?? {}) };
    const keys = [...(look.keys ?? [])].sort((a, b) => a.t - b.t);
    const placed = keys.map((k) => ({ ...k, dx: (k.panX * k.zoom) / 1e4, dy: (k.panY * k.zoom) / 1e4 }));
    const { track, first, from: picked } = await trackOf(seg.url, (seg as { fallback?: string }).fallback);
    segUrl.set(st.si!, picked);
    // Turned (phone Edit, batch B): the file's own turn plus the clip's, clockwise; its sides swap at 90 / 270
    // (render.mjs turns first too, then crops).
    const turned = (((Math.round((Number(look.rotate) || 0) / 90) * 90) % 360) + 360) % 360;
    const dw = turned % 180 ? track.displayHeight : track.displayWidth, dh = turned % 180 ? track.displayWidth : track.displayHeight;
    const cw = Math.min(dw, (dh * W) / H), ch = Math.min(dh, (dw * H) / W);
    // Placed (src/lib/layers.ts placeClip): its kept part fills its box, black around it. Else it covers the frame.
    const boxed = (seg as { place?: { x: number; y: number; w: number; h: number; crop: [number, number, number, number] } }).place;
    const crop: [number, number, number, number] = boxed
      ? [boxed.crop[0], boxed.crop[1], 1 - boxed.crop[0] - boxed.crop[2], 1 - boxed.crop[1] - boxed.crop[3]]
      : [(dw - cw) / 2 / dw, (dh - ch) / 2 / dh, cw / dw, ch / dh];
    const rot = (((track.rotation + turned) % 360) + 360) % 360;
    // Kept, so a photo or video drawn on top (finish) can put this clip's look back for its next frame.
    mainLook = () => setLook(look, crop, rot);
    mainLook();

    // The very frames stepArgs' ffmpeg chain picks (render/frames.mjs, checked against ffmpeg).
    const pts = await frameTimes(new EncodedPacketSink(track), first, st.start!, st.end!);
    const schedule = frameSchedule(pts, { start: st.start!, end: st.end!, frames: st.frames }, seg.speed, fps);
    const sink = new VideoSampleSink(track);
    const times = schedule.source.map((i) => (i < 0 ? -1 : first + pts[i]));
    // Keyframe time of each output frame: its own place in the piece, so a zoom on a sped-up clip moves evenly.
    const files = schedule.time.map((x) => st.start! + x);
    let k = 0, last: VideoFrame | null = null;
    for await (const sample of sink.samplesAtTimestamps(times)) {
      if (sample && times[k] >= 0) {
        last?.close();
        last = sample.toVideoFrame();
        sample.close();
      }
      const F = files[k];
      const z = 1 + (keys.length ? curveAt(keys, "zoom", F) : look.zoom) / 100;
      // Like CapCut (adjust.ts motionAt, render.mjs): the place on screen, dx = pan/100 x (z - 1), blends with the zoom.
      const dx = keys.length ? curveAt(placed, "dx", F) : (look.panX / 100) * (z - 1), dy = keys.length ? curveAt(placed, "dy", F) : (look.panY / 100) * (z - 1);
      gl.uniform3f(u("zoom"), (z - 1 - dx) / (2 * z), (z - 1 - dy) / (2 * z), 1 / z);
      if (last) {
        gl.bindTexture(gl.TEXTURE_2D, video);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, last);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        if (boxed) {
          gl.clearColor(0, 0, 0, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.viewport(boxed.x, H - boxed.y - boxed.h, boxed.w, boxed.h);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (boxed) gl.viewport(0, 0, W, H);
        await finish();
      } else await black();
      k++;
    }
    last?.close();
  }
  // The server pads the video to its full length with the last frame.
  while (n < frameCount) await finish();
  await Promise.all(pips.map((p) => p.close()));
  picture.close();
  // The sound, once every file is in (the picture is already encoded).
  await mixSound();
  // The whole mix to the platforms' level (-14 LUFS), never clipping (render/loudness.mjs; founder 2026-11-11).
  levelMix(mix, RATE);
  signal?.throwIfAborted();
  const sound = new AudioBuffer({ length: Math.max(1, total), numberOfChannels: 2, sampleRate: RATE });
  sound.copyToChannel(mix[0], 0);
  sound.copyToChannel(mix[1], 1);
  await audio.add(sound);
  audio.close();
  await output.finalize();
  onProgress(1);
  const buffer = (output.target as BufferTarget).buffer;
  if (!buffer) throw new Error("empty");
  // Every encoder now gets standard-range BT.709 frames (makeYuv); the file's colour box says exactly that.
  const file = bt709(new Uint8Array(buffer));
  // The demo part: never a reason to fail the export.
  const demo = at === null ? null : await cutDemo(file, at, fps).catch(() => null);
  const mbps = (file.length * 8) / Math.max(0.1, spec.total) / 1e6;
  // Whole-file rate (picture, sound and container).
  const encoder = `${setting.label} ${mbps.toFixed(1)}mbps-file ${BUILD}`;
  return { video: new Blob([file], { type: "video/mp4" }), demo, encoder };
}

/** A photo or video on top, ready to draw: its frames, texture, crop and look; frameAt(n) puts output frame n's
 *  picture in its texture and returns the file time for its zoom keyframes (null: nothing to show yet). */
type ReadyPip = { pip: SpecPip; frames: { from: number; to: number }; tex: WebGLTexture; crop: [number, number, number, number]; rot: number; look: Required<Omit<Look, "keys">> & { keys?: Look["keys"] }; frameAt: (n: number) => Promise<number | null>; close: () => Promise<void> };

async function preparePips(spec: Spec, where: ReturnType<typeof layout>, held: Held, blobOf: (url: string) => Promise<Blob>, texture: () => WebGLTexture, gl: WebGL2RenderingContext, pipUrl: Map<number, string>): Promise<ReadyPip[]> {
  const out: ReadyPip[] = [];
  for (const [k, pip] of (spec.pips ?? []).entries()) {
    const frames = pipFrames(spec, where, pip);
    if (frames.to <= frames.from) continue;
    const look = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, zoom: 0, panX: 0, panY: 0, flip: false, rotate: 0, ...(pip.look ?? {}) };
    const [cl, ct, cr, cb] = pip.crop;
    const crop: [number, number, number, number] = [cl, ct, 1 - cl - cr, 1 - ct - cb];
    const tex = texture();
    if (pip.kind === "image") {
      const img = await createImageBitmap(await blobOf(pip.url), { premultiplyAlpha: "none" }).catch(() => { throw new SourceError("image"); });
      held.bitmaps.push(img);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      // Its zoom keyframes run on its own clock, as in the preview (Codex 2026-11-29: they were frozen at 0).
      out.push({ pip, frames, tex, crop, rot: 0, look, frameAt: async (n) => pipTime(spec, frames, pip, n), close: async () => undefined });
      continue;
    }
    // The original when this browser can decode it (sharpest), else its light copy (an iPhone HEVC file in Chrome).
    // An HDR original also uses the light copy when there is one: that copy is tone-mapped to standard range, as the
    // preview shows it; the original would come out washed out (Codex 2026-11-29).
    let track: InputVideoTrack | null = null;
    let first = 0;
    for (const url of [pip.url, pip.fallback]) {
      if (!url) continue;
      const input = new Input({ source: new BlobSource(await blobOf(url)), formats: ALL_FORMATS });
      held.inputs.push(input);
      const t = await input.getPrimaryVideoTrack().catch(() => null);
      if (!t || !(await t.canDecode().catch(() => false))) continue;
      if (url === pip.url && pip.fallback && (await t.hasHighDynamicRange().catch(() => false))) continue;
      track = t; first = await mediaOrigin(input); pipUrl.set(k, url); break;
    }
    if (!track) throw new SourceError("decode");
    const times = Array.from({ length: frames.to - frames.from }, (_, i) => first + Math.max(0, pipTime(spec, frames, pip, frames.from + i)));
    const samples = new VideoSampleSink(track).samplesAtTimestamps(times)[Symbol.asyncIterator]();
    let next = frames.from, shown = false;
    out.push({
      pip, frames, tex, crop, rot: ((track.rotation % 360) + 360) % 360, look,
      frameAt: async (n) => {
        // One sample per output frame, in order; a missing one keeps the last picture.
        while (next <= n) {
          const r = await samples.next();
          next++;
          if (r.done) break;
          const sample = r.value;
          if (!sample) continue;
          if (next - 1 === n) {
            const frame = sample.toVideoFrame();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            frame.close();
            shown = true;
          }
          sample.close();
        }
        return shown ? pipTime(spec, frames, pip, n) : null;
      },
      close: async () => { await samples.return?.(); },
    });
  }
  return out;
}

/** The demo part of the finished video (from its key frame at `at`), picture only, packets copied as they are. */
async function cutDemo(file: Uint8Array<ArrayBuffer>, at: number, fps: number): Promise<Blob | null> {
  const input = new Input({ source: new BufferSource(file.buffer), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const packets = new EncodedPacketSink(track);
    const key = await packets.getKeyPacket(at + 0.25 / fps);
    if (!key || Math.abs(key.timestamp - at) > 0.5 / fps) return null;
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const source = new EncodedVideoPacketSource("avc");
    output.addVideoTrack(source, { frameRate: fps });
    await output.start();
    const decoderConfig = (await track.getDecoderConfig()) ?? undefined;
    let first = true;
    for await (const p of packets.packets(key)) {
      await source.add(p.clone({ timestamp: p.timestamp - key.timestamp }), first && decoderConfig ? { decoderConfig } : undefined);
      first = false;
    }
    source.close();
    await output.finalize();
    const out = (output.target as BufferTarget).buffer;
    return out ? new Blob([bt709(new Uint8Array(out))], { type: "video/mp4" }) : null;
  } finally {
    input.dispose();
  }
}

/**
 * The file's colour box says what the frames are (makeYuv): BT.709 primaries, curve and matrix, standard range, like
 * CapCut's and the server's exports. Whatever the encoder or mediabunny wrote there is overwritten.
 */
export function bt709(file: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  // 'colr' + 'nclx', then primaries, transfer, matrix (16 bits each), then the full-range bit (top bit).
  for (let i = 0; i + 14 < file.length; i++) {
    if (file[i] === 0x63 && file[i + 1] === 0x6f && file[i + 2] === 0x6c && file[i + 3] === 0x72 && file[i + 4] === 0x6e && file[i + 5] === 0x63 && file[i + 6] === 0x6c && file[i + 7] === 0x78) {
      file.set([0, 1, 0, 1, 0, 1], i + 8);
      file[i + 14] &= 0x7f;
      break;
    }
  }
  return file;
}
