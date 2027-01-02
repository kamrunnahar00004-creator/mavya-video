"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Plus, Sparkles } from "lucide-react";
import { CHARACTERS, characterById } from "@/lib/characters";
import type { Face } from "@/lib/types";
import { OwnRow, Sheet } from "@/components/phone-hook-step";
import { ThumbImg } from "@/components/thumb-img";
import { useWide } from "@/components/wide-context";

/**
 * Phone step 3 "Pick your AI face" (phone plan 2027-01-01, founder-approved face-step mockup). One chip row (All, Women,
 * Men), "Use your own" as the first tile (a photo of you, or describe a person), a tap picks a face. The faces from the
 * seller's past videos come first, and the newest one is already picked, so a returning seller taps once.
 */
export type { Face };
export type RecentFace = { face: Face; still: string | null };
export type FaceChip = "All" | "Women" | "Men";
export const FACE_CHIPS: FaceChip[] = ["All", "Women", "Men"];

export const faceKey = (f: Face) => (f.kind === "photo" ? `photo:${f.mediaId}` : f.kind === "ai" ? `ai:${f.index}` : f.kind === "character" ? `character:${f.id}` : `described:${f.text}`);

type Character = (typeof CHARACTERS)[number];
export type FaceTile = { key: string; face: Face; name: string; img: string | null; still: string | null };

/**
 * The tiles after "Use your own": the seller's own faces (photos and described people, All only) and the cast, the
 * ones used before first (newest first), then the rest in cast order. The face picked now is always in the list.
 */
export function faceTiles(chip: FaceChip, recent: RecentFace[], current: Face | null, cast: Character[] = CHARACTERS): FaceTile[] {
  const used = current && current.kind !== "ai" && !recent.some((r) => faceKey(r.face) === faceKey(current))
    ? [{ face: current, still: null }, ...recent]
    : recent;
  const fits = (c: Character) => chip === "All" || (chip === "Men" ? c.man : !c.man);
  const out: FaceTile[] = [];
  const seen = new Set<string>();
  for (const { face, still } of used) {
    if (face.kind === "ai") continue;
    if (face.kind === "character") {
      const c = cast.find((x) => x.id === face.id);
      if (!c || !fits(c)) continue;
      out.push({ key: faceKey(face), face, name: c.name, img: c.thumb, still: null });
    } else if (chip === "All") {
      out.push({ key: faceKey(face), face, name: face.kind === "photo" ? "Your photo" : face.text, img: face.kind === "photo" ? `/api/media/${face.mediaId}` : null, still });
    } else continue;
    seen.add(faceKey(face));
  }
  for (const c of cast) {
    const face: Face = { kind: "character", id: c.id };
    if (fits(c) && !seen.has(faceKey(face))) out.push({ key: faceKey(face), face, name: c.name, img: c.thumb, still: null });
  }
  return out;
}

/** The face to pick for the seller on opening: none picked yet, and they used one before (the newest). */
export function autoFace(current: Face | null, recent: RecentFace[]): Face | null {
  if (current) return null;
  const f = recent.find((r) => r.face.kind !== "ai" && (r.face.kind !== "character" || characterById(r.face.id)));
  return f ? f.face : null;
}

export function PhoneFaceStep({ current, initial, loadRecent, onPick, onOwn }: {
  current: Face | null;
  /** Faces already in memory (shown at once), then loadRecent refreshes them. */
  initial: RecentFace[];
  loadRecent: () => Promise<RecentFace[]>;
  onPick: (f: Face) => void;
  onOwn: (kind: "upload" | "describe") => void;
}) {
  const wide = useWide();
  const [recent, setRecent] = useState<RecentFace[]>(initial);
  const [chip, setChip] = useState<FaceChip>("All");
  const [sheet, setSheet] = useState(false);
  // The last face is picked for the seller once, only if nothing is picked by then (never over a tap).
  const auto = useRef(false);
  const live = useRef({ current, onPick });
  useEffect(() => { live.current = { current, onPick }; });
  useEffect(() => {
    let alive = true;
    // Only the fresh list picks (the one in memory can be old: another video may have used a newer face; Codex).
    const take = (list: RecentFace[], fresh: boolean) => {
      if (!alive) return;
      setRecent(list);
      if (!fresh || auto.current) return;
      auto.current = true;
      const f = autoFace(live.current.current, list);
      if (f) live.current.onPick(f);
    };
    void loadRecent().then((list) => take(list, true), () => take(initial, false));
    return () => { alive = false; };
    // Once per opening: initial and loadRecent are only read at the start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tiles = faceTiles(chip, recent, current);
  const on = current ? faceKey(current) : null;

  return (
    <div>
      <div role="group" aria-label="Who is in the video" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {FACE_CHIPS.map((c) => (
          <button key={c} type="button" aria-pressed={c === chip} onClick={() => setChip(c)}
            className={`min-h-11 shrink-0 whitespace-nowrap border-2 px-4 text-[15px] font-bold ${c === chip ? "border-ink bg-ink text-white" : "border-line-strong bg-panel text-text"}`}>
            {c}
          </button>
        ))}
      </div>
      <div className={`mt-3 grid gap-2 ${wide ? "grid-cols-6" : "grid-cols-3"}`}>
        <button type="button" onClick={() => setSheet(true)} className="flex aspect-[3/4] flex-col items-center justify-center gap-2 border-2 border-dashed border-line-strong bg-raised/60 text-center">
          <span className="keep-round flex h-10 w-10 items-center justify-center rounded-full bg-panel text-accent"><Plus className="h-5 w-5" strokeWidth={2.6} /></span>
          <span className="px-1 text-[13.5px] font-bold leading-tight">Use your own</span>
        </button>
        {tiles.map((t) => {
          const picked = t.key === on;
          return (
            <button key={t.key} type="button" aria-pressed={picked} aria-label={t.face.kind === "described" ? `Described person: ${t.name}` : t.name} onClick={() => onPick(t.face)}
              className="relative aspect-[3/4] overflow-hidden bg-[#243142]">
              {t.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.img} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-top" />
              ) : t.still ? (
                // A described person has no photo: a still of the hook made with them (a video, so never an <img>; Codex).
                <ThumbImg src={t.still} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center bg-accent-tint text-[28px] font-black text-accent">&ldquo;</span>
              )}
              <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/70 to-transparent px-2 pb-1.5 pt-6 text-left text-[13px] font-semibold leading-tight text-white">{t.name}</span>
              {picked && <span aria-hidden className="pointer-events-none absolute inset-0 border-4 border-accent" />}
              {picked && <span aria-hidden className="absolute right-0 top-0 flex h-[30px] w-[30px] items-center justify-center bg-accent text-white"><Check className="h-[18px] w-[18px]" strokeWidth={3} /></span>}
            </button>
          );
        })}
      </div>
      {sheet && (
        <Sheet title="Use your own face" onClose={() => setSheet(false)}>
          <div className="space-y-2.5">
            <OwnRow icon={<Camera className="h-5 w-5 shrink-0 text-accent" />} title="A photo of you" sub="One clear photo of your face" onClick={() => { setSheet(false); onOwn("upload"); }} />
            <OwnRow icon={<Sparkles className="h-5 w-5 shrink-0 text-accent" />} title="Describe a person" sub="We'll make a new face from your words" onClick={() => { setSheet(false); onOwn("describe"); }} />
          </div>
        </Sheet>
      )}
    </div>
  );
}
