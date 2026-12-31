// The card screen's fan: 4 viral library reels behind theirs (founder 2026-12-31: "same viral format", seen before it is
// read). Always the same 4; the right two are women closer to the audience (founder pick). If they picked one of the 4,
// a spare takes its slot, so their reel never shows twice. Missing ids (removed from the library) are skipped.
import type { StartHook } from "@/lib/library-hooks";

/** Left back, left front, right front, right back. */
export const FAN = ["03c20db2-83dd-48ae-a95e-5e52ecc0147a", "e8c0c1f1-ea6b-46d9-8d74-b3191bfddcea", "2654d32e-375f-47bf-84f6-343099767dc9", "d091f188-4133-4442-8519-fb11c00d8d4a"] as const;
export const FAN_SPARES = ["10d1f848-b1e5-4857-a363-2771a6010405", "8a6c55bd-6cfe-47b7-8e73-69a616176e0b"] as const;

/** Up to 4 reels in fan order, never the picked one, never one twice. */
export function fanReels(all: readonly StartHook[], picked: string): StartHook[] {
  const byId = new Map(all.map((h) => [h.id, h]));
  const spares: string[] = FAN_SPARES.filter((id) => id !== picked && byId.has(id));
  const out: StartHook[] = [];
  for (const id of FAN) {
    const use = id === picked || !byId.has(id) ? spares.shift() : id;
    const h = use ? byId.get(use) : undefined;
    if (h) out.push(h);
  }
  return out;
}
