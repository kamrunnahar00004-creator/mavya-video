/**
 * Screenshots into demo shots (founder 2027-01-02, batch E: "how the biggest apps do that step, copy it exactly").
 * The way Arcade / Supademo (one tap spot per screenshot), Control / StoreCut (a ready look) and Screen Studio
 * (slow zoom toward the tap, a tap circle) do it, in code, no AI.
 *
 * Each screenshot becomes a short 1080x1920 mp4 in the browser. After that it is a normal clip: trim, speed, texts,
 * every export path and My files work as for a filmed clip. Motion measured on the top library demos
 * (2027-01-02): zoom 1.0 to about 1.12 toward the action, the last shot pushes in to about 1.6, a small handheld
 * drift, the action near the middle.
 *
 * The math here is pure (tested in node); bakeScreenshot draws it on a canvas and encodes it (browser only).
 */

export const W = 1080;
export const H = 1920;
export const FPS = 30;

/** Plain: the screen itself fills the video. Device: the screen inside a laptop (wide) or phone (tall). */
export type ShotLook = "plain" | "device";

export type ShotSpec = {
  /** Picture size in pixels. */
  iw: number;
  ih: number;
  /** Where the seller taps, 0..1 of the picture (default the middle). */
  tap: { x: number; y: number };
  look: ShotLook;
  /** Seconds. */
  len: number;
  /** The last shot: pushes in further (the payoff). */
  payoff: boolean;
  /** Seed for the handheld drift, so shots don't all move the same. */
  seed: number;
};

export type Rect = { x: number; y: number; w: number; h: number };

export const ZOOM_END = 1.12;
export const PAYOFF_ZOOM = 1.6;
/** The tap circle lands this far into the shot. */
export const TAP_AT = 0.4;
const RING_LEN = 0.55;

export const wide = (iw: number, ih: number) => iw > ih * 1.05;

/** Seconds for a shot from the slot it fills (2 to 3.5 s, as the top demos; default 2.5). */
export function shotLen(target: number | undefined, payoff: boolean): number {
  const base = Number.isFinite(target) && (target as number) > 0 ? (target as number) : 2.5;
  const len = Math.min(3.5, Math.max(2, base));
  return Math.round((payoff ? Math.max(len, 3) : len) * 10) / 10;
}

/** Where the screenshot sits in the 1080x1920 frame before the camera moves. */
export function screenRect(look: ShotLook, iw: number, ih: number): Rect {
  const a = iw / ih;
  if (!wide(iw, ih)) {
    // Tall (a phone screenshot). Plain fills the frame (covered); Device sits it in a phone, 80% of the height.
    if (look === "plain") {
      const s = Math.max(W / iw, H / ih);
      return { x: (W - iw * s) / 2, y: (H - ih * s) / 2, w: iw * s, h: ih * s };
    }
    const h = H * 0.8;
    const w = h * a;
    return { x: (W - w) / 2, y: (H - h) / 2 - 10, w, h };
  }
  // Wide (a website). A close-up like filming the laptop, as the top demos (screen about 70% of the frame): plain 68%
  // of the height (wider than the frame, the camera pans toward the tap); device 52%, the laptop edges past the frame.
  // Smaller, the words can't be read on a phone (live reels 2027-01-02).
  const h = H * (look === "plain" ? 0.68 : 0.52);
  const w = h * a;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export type Camera = {
  /** Zoom. */
  z: number;
  /** The frame point the camera looks at (world pixels). */
  fx: number;
  fy: number;
  /** Handheld drift: degrees and pixels. */
  rot: number;
  dx: number;
  dy: number;
  /** The tap circle (world pixels), when it shows. */
  ring: { x: number; y: number; r: number; a: number; press: number } | null;
};

/** The camera at time t (seconds) of a shot. */
export function cameraAt(t: number, s: ShotSpec): Camera {
  const r = screenRect(s.look, s.iw, s.ih);
  const p = ease(clamp01(t / s.len));
  const zEnd = s.payoff ? PAYOFF_ZOOM : ZOOM_END;
  const z = 1 + (zEnd - 1) * p;
  const tx = r.x + clamp01(s.tap.x) * r.w;
  const ty = r.y + clamp01(s.tap.y) * r.h;
  // Start on the middle of the screen (wide plain: already turned toward the tap, so the tap is on screen), end on
  // the tap. The camera never shows past the screen edge on a plain wide shot.
  const sx = wide(s.iw, s.ih) && s.look === "plain" ? clampFocus(tx, r, 1) : r.x + r.w / 2;
  const sy = r.y + r.h / 2;
  let fx = sx + (tx - sx) * p * 0.85;
  let fy = sy + (ty - sy) * p * 0.85;
  // The tap spot is always in view (an edge tap on a covered or device shot could sit off screen; Codex).
  const mx = W / 2 / z - 90, my = H / 2 / z - 160;
  fx = Math.min(tx + mx, Math.max(tx - mx, fx));
  fy = Math.min(ty + my, Math.max(ty - my, fy));
  // A plain screen bigger than the frame: the view never shows past its edge.
  if (s.look === "plain" && wide(s.iw, s.ih)) fx = clampFocus(fx, r, z);
  if (s.look === "plain" && !wide(s.iw, s.ih)) { fx = clampAxis(fx, r.x, r.w, W / 2 / z); fy = clampAxis(fy, r.y, r.h, H / 2 / z); }
  const k = s.seed * 1.7;
  const rot = 0.35 * Math.sin(t * 1.3 + k) + 0.2 * Math.sin(t * 2.9 + k * 2);
  const dx = 5 * Math.sin(t * 1.1 + k * 3);
  const dy = 4 * Math.sin(t * 1.7 + k);
  const since = t - s.len * TAP_AT;
  const ring = since >= -0.12 && since <= RING_LEN
    ? { x: tx, y: ty, r: 44 + 70 * clamp01(since / RING_LEN), a: 0.9 * (1 - clamp01(since / RING_LEN)), press: since < 0 ? 1 - 0.15 * clamp01((since + 0.12) / 0.12) : 0.85 + 0.15 * clamp01(since / 0.2) }
    : null;
  return { z, fx, fy, rot, dx, dy, ring };
}

const clampAxis = (f: number, start: number, size: number, half: number) => (size <= 2 * half ? start + size / 2 : Math.min(start + size - half, Math.max(start + half, f)));

/** A wide plain screen is wider than the frame: keep the view inside it. */
function clampFocus(fx: number, r: Rect, z: number): number {
  const half = W / 2 / z;
  return Math.min(r.x + r.w - half, Math.max(r.x + half, fx));
}

/** Frame count of a shot. */
export const frames = (len: number) => Math.max(1, Math.round(len * FPS));

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function rounded(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Draws one frame. The background is the picture itself, big and dark (no canvas blur: Safari lacks it). */
export function drawFrame(c: Ctx, img: CanvasImageSource, t: number, s: ShotSpec) {
  const cam = cameraAt(t, s);
  const r = screenRect(s.look, s.iw, s.ih);
  const tall = !wide(s.iw, s.ih);
  c.save();
  c.fillStyle = "#0b0d12";
  c.fillRect(0, 0, W, H);
  if (!(tall && s.look === "plain")) {
    const bs = Math.max(W / s.iw, H / s.ih) * 1.25;
    // Faint: stronger, it read as a ghost copy of the screen (live reels 2027-01-02).
    c.globalAlpha = 0.1;
    c.drawImage(img, (W - s.iw * bs) / 2, (H - s.ih * bs) / 2, s.iw * bs, s.ih * bs);
    c.globalAlpha = 1;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(11,13,18,0.75)");
    g.addColorStop(0.5, "rgba(11,13,18,0.5)");
    g.addColorStop(1, "rgba(11,13,18,0.8)");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  // Camera: look at (fx, fy), zoomed, with the handheld drift.
  c.translate(W / 2 + cam.dx, H / 2 + cam.dy);
  c.rotate((cam.rot * Math.PI) / 180);
  c.scale(cam.z, cam.z);
  c.translate(-cam.fx, -cam.fy);
  if (s.look === "device") drawDevice(c, r, tall);
  c.save();
  const corner = s.look === "device" ? (tall ? 44 : 10) : tall ? 0 : 28;
  if (corner) { rounded(c, r.x, r.y, r.w, r.h, corner); c.clip(); }
  c.drawImage(img, r.x, r.y, r.w, r.h);
  c.restore();
  if (cam.ring) {
    const { x, y, r: rr, a, press } = cam.ring;
    c.beginPath();
    c.arc(x, y, 34 * press, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,255,255,0.55)";
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = "rgba(0,0,0,0.25)";
    c.stroke();
    c.beginPath();
    c.arc(x, y, rr, 0, Math.PI * 2);
    c.lineWidth = 6;
    c.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    c.stroke();
  }
  c.restore();
}

/** A laptop (wide) or phone (tall) drawn around the screen. */
function drawDevice(c: Ctx, r: Rect, tall: boolean) {
  c.save();
  c.shadowColor = "rgba(0,0,0,0.55)";
  c.shadowBlur = 60;
  c.shadowOffsetY = 24;
  c.fillStyle = "#15171c";
  if (tall) {
    const b = 22;
    rounded(c, r.x - b, r.y - b, r.w + 2 * b, r.h + 2 * b, 66);
    c.fill();
    c.shadowColor = "transparent";
    c.lineWidth = 4;
    c.strokeStyle = "#3a3e47";
    c.stroke();
  } else {
    const b = 26;
    rounded(c, r.x - b, r.y - b, r.w + 2 * b, r.h + b + 34, 30);
    c.fill();
    c.shadowColor = "transparent";
    // The base.
    const by = r.y + r.h + 34;
    const g = c.createLinearGradient(0, by, 0, by + 46);
    g.addColorStop(0, "#c8ccd3");
    g.addColorStop(1, "#7d828b");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(r.x - b - 60, by);
    c.lineTo(r.x + r.w + b + 60, by);
    c.lineTo(r.x + r.w + b + 30, by + 46);
    c.lineTo(r.x - b - 30, by + 46);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** True when this browser can make the clips (WebCodecs H.264 at 1080x1920). */
export async function canBake(): Promise<boolean> {
  if (typeof window === "undefined" || typeof VideoEncoder === "undefined") return false;
  try {
    const { canEncodeVideo } = await import("mediabunny");
    return await canEncodeVideo("avc", { width: W, height: H });
  } catch {
    return false;
  }
}

/** One screenshot into a silent 1080x1920 30 fps H.264 mp4 (browser only). */
export async function bakeScreenshot(file: Blob, opt: { tap: { x: number; y: number }; look: ShotLook; len: number; payoff: boolean; seed: number; name?: string }): Promise<File> {
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, QUALITY_HIGH } = await import("mediabunny");
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  let output: InstanceType<typeof Output> | null = null;
  try {
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext("2d");
    if (!c) throw new Error("no canvas");
    const spec: ShotSpec = { iw: img.width, ih: img.height, tap: opt.tap, look: opt.look, len: opt.len, payoff: opt.payoff, seed: opt.seed };
    output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const src = new CanvasSource(canvas, { codec: "avc", bitrate: QUALITY_HIGH, keyFrameInterval: 1 });
    output.addVideoTrack(src, { frameRate: FPS });
    await output.start();
    const n = frames(opt.len);
    for (let i = 0; i < n; i++) {
      drawFrame(c, img, i / FPS, spec);
      await src.add(i / FPS, 1 / FPS);
    }
    await output.finalize();
    const buf = (output.target as InstanceType<typeof BufferTarget>).buffer;
    if (!buf) throw new Error("no video");
    const base = (opt.name ?? "screenshot").replace(/\.[^.]+$/, "").slice(0, 60) || "screenshot";
    return new File([buf], `${base}.mp4`, { type: "video/mp4" });
  } catch (e) {
    // A failed clip lets go of its encoder.
    if (output && output.state !== "finalized" && output.state !== "canceled") await output.cancel().catch(() => {});
    throw e;
  } finally {
    // Memory back before the next picture (phones hold few full-size canvases; Codex).
    img.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
