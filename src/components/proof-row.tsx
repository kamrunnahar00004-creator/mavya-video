import { Eye } from "lucide-react";

/*
 * Founder 2026-12-29: proof line under the hero button, in the same slot as hooked.so's
 * "27,000+ users" row, but every part true: the cards are the top hooks from the library with their real views, and
 * the number is the library's measured total (358 reels, 155,139,294 views, read from Supabase 2026-12-29). No stars:
 * stars say "users rated this", and there are no ratings yet. App names are text only (no logos: no partnership).
 * Founder pick: the fanned rounded cards (front one bigger, white edge), the eye icon, "155M+" in the accent.
 */

// The 5.6M hook in front with its views, the others fanned behind it.
const TOP = [["DdCqlaoP67w", "4.8M"], ["DcOiTp0xxTK", "5.6M"], ["DdLjyNctVi9", "3.6M"]] as const;
// Same fan as turning each card 11deg around a point 260% below its top, written as a move plus a turn around its own
// centre: the far-away turning point made the first paint ~0.6 s slower (Lighthouse, production build, 12-29).
const FAN = ["translate(-26.4px, 2.6px) rotate(-11deg)", "none", "translate(26.4px, 2.6px) rotate(11deg)"];

export function ProofRow() {
  return (
    <div className="mt-8 flex items-center gap-3 sm:gap-5">
      {/* A real hand of cards: same size, each turned around one point below the hand, so the tops follow an arc. */}
      <div className="relative h-[80px] w-[102px] shrink-0 -translate-y-1 sm:w-[112px]" aria-hidden>
        <div className="absolute inset-0 origin-left scale-[0.9] sm:scale-100">
        {TOP.map(([id, views], i) => {
          const front = i === 1;
          return (
            <span
              key={id}
              className="absolute bottom-0 left-1/2 block h-[66px] w-[38px] overflow-hidden border-2 border-ink bg-raised shadow-[0_3px_8px_rgba(15,23,42,0.2)]"
              style={{ marginLeft: -19, transform: FAN[i], zIndex: i === 1 ? 3 : 1 }}
            >
              <img src={`/landing/hooks-sm/${id}.webp`} alt="" width={38} height={66} decoding="async" className="h-full w-full object-cover" />
              {front && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent pb-[3px] pt-3 text-center text-[10.5px] font-extrabold tabular-nums leading-none text-white">{views}</span>}
            </span>
          );
        })}
        </div>
      </div>
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[22px] font-bold leading-none tracking-[-0.02em] text-ink">
          <Eye className="h-5 w-5 shrink-0 text-accent" strokeWidth={2.25} aria-hidden />
          <span className="whitespace-nowrap"><span className="text-accent">155M+</span> views</span>
        </p>
        <p className="mt-1.5 text-balance text-[14.5px] sm:text-wrap leading-[1.4] text-muted">
          on hooks that went viral for <span className="font-semibold text-ink">Replit</span>, <span className="font-semibold text-ink">OpenArt</span>, <span className="whitespace-nowrap"><span className="font-semibold text-ink">Figma</span> and more</span>
        </p>
      </div>
    </div>
  );
}
