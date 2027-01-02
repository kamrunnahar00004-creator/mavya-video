// Types for the render plan the Next app also runs (src/lib/server/fast-export.ts). render.mjs is the source.
export type Step = { kind: "gap" | "piece"; si?: number; pi?: number; start?: number; end?: number; frames: number; len: number };
export type Probe = { file: string; hasAudio: boolean; duration: number | null; hdr?: boolean };
/** A photo or video on top of one clip (src/lib/layers.ts): times are the clip's own, the box in output pixels. */
export type SpecPip = { seg: number; kind: "video" | "image"; url: string; fallback?: string; at: number; end: number; from: number; x: number; y: number; w: number; h: number; crop: [number, number, number, number]; volume: number; speed?: number; look: Look | null };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Spec = { width: number; height: number; fps: number; total: number; segments: any[]; sounds: any[]; overlays: any[]; pips?: SpecPip[]; /** No hook in the video: no demo part to cut (demoAt). */ noHook?: boolean };
export function plan(spec: Spec): Step[];
export function planLength(spec: Pick<Spec, "fps" | "segments">): number;
export type FrameRange = { from: number; to: number; start: number; end: number };
export function layout(spec: Spec): { steps: Step[]; segs: { gap: FrameRange; clip: FrameRange }[] };
export function pipFrames(spec: Spec, layoutOrNull: ReturnType<typeof layout> | null, pip: Pick<SpecPip, "seg" | "at" | "end">): { from: number; to: number };
export function pipTime(spec: Spec, frames: { from: number }, pip: Pick<SpecPip, "from" | "speed">, n: number): number;
export function textFrames(spec: Spec, layoutOrNull: ReturnType<typeof layout> | null, text: { start: number; end: number; owner?: { seg: number; gap: boolean } | null }): { from: number; to: number };
export function stepArgs(spec: Spec, step: Step, src: Probe | null, out: string, slots?: number, sound?: string): string[];
export function countArgs(spec: Spec, step: Step, src: Probe, out: string): string[];
export function countFrames(text: string): number;
export function pieceHasSound(spec: Spec, step: Step, src: Probe | null): boolean;
export function pieceSoundArgs(step: Step, src: Probe, out: string): string[];
export function finalArgs(spec: Spec, list: string, local: { sounds: Probe[]; overlays: string[] }, out: string): string[];
export function previewArgs(input: string, out: string, master?: string, hdr?: boolean): string[];
export const TONEMAP: string;
export function previewRuns(input: string, out: string, master?: string, hdr?: boolean): string[][];
export function isHdr(probeText: string): boolean;
export type Look = { brightness?: number; contrast?: number; saturation?: number; warmth?: number; zoom?: number; panX?: number; panY?: number; flip?: boolean; rotate?: number; keys?: { t: number; zoom: number; panX: number; panY: number }[] };
export function turn(rot: unknown): string[];
export function exposurePower(v: number): number;
export function contrastGamma(c: number): number;
export function demoAt(spec: Spec): number | null;
export function demoArgs(input: string, out: string, at: number): string[];
