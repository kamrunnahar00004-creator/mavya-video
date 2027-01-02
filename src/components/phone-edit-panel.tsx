"use client";
/**
 * The phone editor's Edit panel (batch B), its own chunk: loaded the first time Edit opens, so the editor itself (and
 * the chunks it shares with the computer editor) stay as small as before.
 */
import { useRef, useState } from "react";
import { Check, Contrast, Droplet, FlipHorizontal2, RotateCw, Shrink, Sun, Thermometer, Volume2, VolumeX, ZoomIn } from "lucide-react";
import { useSheetHistory } from "@/components/phone-hook-step";
import { type Adjust, fullAdjust } from "@/lib/adjust";

const LINK = "#8cc2ea";

type EditKey = "brightness" | "contrast" | "saturation" | "warmth" | "zoom";
const EDIT_ROWS: { key: EditKey; label: string; icon: React.ComponentType<{ className?: string }>; min: number; max: number }[] = [
  { key: "brightness", label: "Brightness", icon: Sun, min: -50, max: 50 },
  { key: "contrast", label: "Contrast", icon: Contrast, min: -50, max: 50 },
  { key: "saturation", label: "Color", icon: Droplet, min: -50, max: 50 },
  { key: "warmth", label: "Warmth", icon: Thermometer, min: -50, max: 50 },
  { key: "zoom", label: "Zoom", icon: ZoomIn, min: 0, max: 100 },
];

/**
 * Edit (batch B, like CapCut's Adjust): in place of the tools, so the video stays in sight. A slider for the picked
 * row; Rotate, Fit and Flip are one tap. Back (or Done) closes it.
 * Volume (founder 2027-01-02: "where is the sound option?"): its own row, always in sight, for a shot (the hook is
 * silent by design, so it has none). 0 to 100%, like the computer editor and both exports; Mute is one tap and Unmute
 * puts back the level it had. A 7th tool button did not fit a 320 px phone (43 px each, "Replace" needs 46 px).
 * Pieces cut on the computer with different levels show "Mixed"; a change on the phone sets them all (Codex).
 */
export function EditPanel({ name, adjust, fit, moving: anyMoving, changed, sound = null, onChange, onRotate, onFit, onFlip, onReset, onDone }: { name: string; adjust?: Partial<Adjust>; fit: boolean; moving: boolean; changed: boolean; /** The Volume row (shots, not the silent hook): the level heard, or the loudest piece's when pieces differ. */ sound?: { id: string; v: number; mixed: boolean } | null; onChange: (p: Partial<Adjust>) => void; onRotate: () => void; onFit: () => void; onFlip: () => void; onReset: () => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useSheetHistory(onDone, box);
  const [key, setKey] = useState<EditKey>("brightness");
  const a = fullAdjust(adjust);
  const vol = sound?.v ?? 100;
  // The level Unmute goes back to: this shot's level when Mute was tapped or the slider last stood above 0. Undo and
  // Redo never change it (Codex: 40%, Mute, Undo, Redo, Unmute gave 100%); another shot, or a shot muted before Edit
  // opened, gets 100. One per clip, by its id (its name moves on a reorder), so a change on Shot 2 keeps Shot 1's
  // (Codex passes 3 and 4).
  const [loud, setLoud] = useState<Record<string, number>>({});
  const setVolume = (v: number, keep = v) => { if (keep > 0) setLoud((m) => ({ ...m, [sound?.id ?? ""]: keep })); onChange({ volume: v }); };
  const unmuteTo = loud[sound?.id ?? ""] ?? 100;
  const row = EDIT_ROWS.find((r) => r.key === key)!;
  const v = a[row.key];
  // A zoom that moves over time (made on a computer) is changed there (Codex: the slider did nothing on it).
  const moving = row.key === "zoom" && anyMoving;
  const chip = (on: boolean) => `flex min-h-[56px] flex-col items-center justify-center gap-1 text-[12px] font-bold ${on ? "text-[#8cc2ea]" : ""}`;
  return (
    <div ref={box} role="group" aria-label={`Edit ${name}`}>
      <div className="flex h-9 items-center justify-between px-2">
        <p className="text-[12.5px] font-bold text-white/55">Edit {name}</p>
        <span className="flex">
          <button type="button" onClick={onReset} disabled={!changed} className="flex h-9 items-center px-3 text-[13.5px] font-bold text-white/75 disabled:opacity-30">Reset</button>
          <button type="button" onClick={close} className="flex h-9 items-center gap-1 px-3 text-[14px] font-bold" style={{ color: LINK }}><Check className="h-4 w-4" />Done</button>
        </span>
      </div>
      <div className="flex h-11 items-center gap-3 px-3">
        <span className="w-[84px] shrink-0 text-[13.5px] font-bold">{row.label}</span>
        {moving ? <span className="min-w-0 flex-1 text-[13.5px] text-white/65">This zoom moves. Change it on a computer.</span> : <input type="range" min={row.min} max={row.max} step={1} value={v} aria-label={row.label} aria-valuetext={`${v > 0 && row.min < 0 ? "+" : ""}${v}`}
          onChange={(e) => onChange({ [row.key]: Number(e.target.value) })} className="h-11 min-w-0 flex-1 accent-white" />}
        {!moving && <span className="w-9 shrink-0 text-right text-[13.5px] font-bold tabular-nums">{v > 0 && row.min < 0 ? "+" : ""}{v}</span>}
      </div>
      {sound && (
        <div className="flex h-11 items-center gap-3 px-3">
          <span className="w-[84px] shrink-0 text-[13.5px] font-bold">Volume</span>
          {/* Step 1, as on the computer (a 5% step moved a level like 37% set there; Codex). */}
          <input type="range" min={0} max={100} step={1} value={vol} aria-label="Volume" aria-valuetext={sound?.mixed ? "Mixed" : `${vol}%`}
            onChange={(e) => setVolume(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-white" />
          <span className="w-11 shrink-0 text-right text-[13.5px] font-bold tabular-nums">{sound?.mixed ? "Mixed" : `${vol}%`}</span>
          <button type="button" aria-pressed={vol === 0} onClick={() => (vol === 0 ? setVolume(unmuteTo) : setVolume(0, vol))}
            aria-label={vol === 0 ? "Unmute" : "Mute"} className={`flex h-11 w-11 shrink-0 items-center justify-center ${vol === 0 ? "text-[#8cc2ea]" : ""}`}>
            {vol === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        </div>
      )}
      <div className="grid grid-cols-4">
        {EDIT_ROWS.map(({ key: k, label, icon: Icon }) => (
          <button key={k} type="button" aria-pressed={key === k} onClick={() => setKey(k)} className={chip(key === k)}><Icon className="h-5 w-5" />{label}</button>
        ))}
        <button type="button" onClick={onRotate} className={chip(false)}><RotateCw className="h-5 w-5" />Rotate</button>
        <button type="button" aria-pressed={fit} onClick={onFit} className={chip(fit)}><Shrink className="h-5 w-5" />Fit</button>
        <button type="button" aria-pressed={a.flip} onClick={onFlip} className={chip(a.flip)}><FlipHorizontal2 className="h-5 w-5" />Flip</button>
      </div>
    </div>
  );
}

