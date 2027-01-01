/**
 * Built-in characters: synthetic people we generated (scripts/characters.py, scripts/cast_more.py; prompts in
 * docs/CHARACTER_PROMPTS.md). Images live in public/characters/<id>.jpg (+ thumbs/). Only first names are shown to users.
 * The .jpg originals go to generation; the UI shows view/<id>.webp (same picture, ~70 KB instead of ~780 KB).
 * Order mixes looks and backgrounds so the grid never opens with one type.
 */
/**
 * When a character's photo was last replaced (founder 2026-11-08: Summer redone from a text description, without a
 * reference photo, so hooks stop looking AI-made). Hooks made before it show the old face, so the hook cache
 * (generation-jobs reuseHook) never serves them for this character.
 */
export const PHOTO_SINCE: Record<string, string> = { summer: "2026-11-08T06:40:00Z", wren: "2026-12-21T23:20:00Z" };

// A replaced photo keeps its file name, and /characters files are cached a day: the replaced time goes in the
// picture links so browsers fetch the new one at once (Wren, 2026-12-22).
const ver = (id: string) => (PHOTO_SINCE[id] ? `?v=${Date.parse(PHOTO_SINCE[id]) / 1000}` : "");

/** Men in the cast (tagged by looking at every picture, 2027-01-01). Everyone else is a woman. Phone face chips use it. */
export const MEN = new Set(["jake", "liam", "marcus", "minho", "noah", "kenji", "andre", "owen", "arjun", "malik", "ethan", "jun", "max", "ryan"]);

export const CHARACTERS = [
  "olivia", "zuri", "mei", "jake", "summer", "ella", "diya", "sienna", "simone", "yuna", "liam",
  "ava", "amara", "isla", "hana", "marcus", "mia", "riya", "jada", "freya", "minho",
  "ruby", "priya", "sora", "nora", "imani", "noah", "harper", "tiana", "mina", "emma",
  "kenji", "bella", "nala", "isha", "maddie", "aiko", "andre", "eva", "jordan", "clara",
  "tala", "chloe", "owen", "quinn", "nia", "leah", "jiwoo", "arjun", "sophie", "ananya",
  "grace", "lily", "malik", "hannah", "linh", "zoe", "ethan", "kate", "kayla", "jun",
  "josie", "xiao", "tess", "ayo", "max", "molly", "meera", "kim", "ryan", "piper", "wren",
].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1), man: MEN.has(id), src: `/characters/${id}.jpg`, view: `/characters/view/${id}.webp${ver(id)}`, thumb: `/characters/thumbs/${id}.jpg${ver(id)}` }));

export const characterById = (id: string | undefined) => CHARACTERS.find((c) => c.id === id) ?? null;
