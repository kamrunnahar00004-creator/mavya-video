import Link from "@/components/pending-link"; // the top bar shows at once on tap, even if /start is slow
import { ArrowRight } from "lucide-react";
import { MavyaMark } from "@/components/marketing-chrome";

/* Founder 12-29: replaces the "what a hook + demo is" explainer.
   Pattern: Tagshop's "Tagshop AI vs Traditional UGC Creation" (the only AI UGC homepage with a comparison; Arcads,
   Creatify, MakeUGC have none, checked 12-29) as two joined columns, the Mavya side raised like a "popular" price card.
   Sources: creator prices from founder research quotes (docs/marketing-brain/customers.md: "$60-120 per video",
   "quoted $500+ per video", "ghosted me"); "63¢ per video" = the hero note's figure (founder 12-29: per video, in
   cents, since one hook can go with many demos; Starter is $29 for 20 hooks, src/lib/plans.ts); "Minutes" = founder
   script line, not timed; "$200 average" = Influee median $175, Fueler US avg $212, Collabstr $197 (vendor blogs, 12-29); "1 to 2 weeks" and "3 to 5 more days" per round = vendor turnaround figures; "$0.63 or less" per video = founder 12-29: Starter $1.45 a hook ($29 / 20), one hook goes with many demos (3 demos = 48¢, 10 = 15¢); also the hero note figure; unlimited edits/exports per src/lib/plans.ts; "3 hours" = founder 12-29; 155M+ views = library, Supabase 2026-12-29. */
const ROWS = [
  { label: "Cost", diy: ["$0", "plus hours of your time"], creator: ["$200", "average, per video"], mavya: ["$0.63 or less", "per video: 10 hooks x 10 app demos = 100 unique videos"],
    phone: ["$0 + your hours", "$200 a video", "$0.63 or less"] },
  { label: "Ready in", diy: ["3 hours", "of editing, every video"], creator: ["1 to 2 weeks", "if they reply at all"], mavya: ["4 minutes", "no back and forth"],
    phone: ["3 hours editing", "Weeks, if they reply", "4 minutes"] },
  { label: "Hook", diy: ["Your guess", "you film every take"], creator: ["Their guess", "no results guaranteed"], mavya: ["Already viral", "picked from 155M+ views"],
    phone: ["Your guess", "Their guess", "Already viral"] },
  { label: "Face", diy: ["On camera", "every video, even if you hate it"], creator: ["Theirs", "until they ghost you"], mavya: ["AI face or yours", "pick once, same face every hook"],
    phone: ["Yours, on camera", "Theirs, until they ghost you", "AI face or yours"] },
  { label: "Demo", diy: ["Guesswork", "unless you're a marketer, it rarely lands"], creator: ["They film your app", "but can't sell what they don't know"], mavya: ["Viral script", "every shot, caption and sound from a reel that already went viral"],
    phone: ["Guesswork", "They don't know your app", "Viral script"] },
] as const;

function Plain({ title, pick, edge }: { title: string; pick: "diy" | "creator"; edge: string }) {
  return (
    <div className={`border border-line bg-panel px-4 py-6 sm:px-7 sm:py-7 ${edge}`}>
      <p className="text-[14px] font-semibold text-muted sm:text-[16px]">{title}</p>
      <dl className="mt-5">
        {ROWS.map((r) => (
          <div key={r.label} className="border-t border-line py-4">
            <dt className="text-[12.5px] font-semibold text-soft">{r.label}</dt>
            <dd className="mt-1">
              <span className="block text-[17px] font-semibold leading-tight tracking-[-0.02em] text-muted sm:text-[22px]">{r[pick][0]}</span>
              <span className="mt-0.5 block text-[12.5px] leading-[18px] text-soft sm:text-[14px] md:min-h-[42px] md:leading-[21px]">{r[pick][1]}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function CompareSection() {
  return (
    <section id="compare" className="mx-auto max-w-[1160px] scroll-mt-20 px-5 py-20 sm:py-24">
      <h2 className="mx-auto max-w-[760px] text-balance text-center text-[34px] font-semibold leading-[1.06] tracking-[-0.03em] sm:text-[48px]">
        Why pay $200 for a <span className="text-accent">guess?</span>
      </h2>

      {/* Phone: one compact table so every row shows all three side by side (founder 12-29: the stacked cards hid the $200 next to Mavya). */}
      <div className="mt-10 md:hidden">
        <div className="grid grid-cols-[64px_1fr_1fr_1fr] text-[12px] leading-snug">
          <div />
          <div className="px-2 pb-3 pt-4 font-semibold text-muted">Yourself</div>
          <div className="px-2 pb-3 pt-4 font-semibold text-muted">UGC creator</div>
          <div className="flex items-center gap-1.5 bg-ink px-2 pb-3 pt-4 font-bold text-white"><MavyaMark className="h-4 w-4" />Mavya</div>
          {ROWS.map((r) => (
            <div key={r.label} className="contents">
              <div className="border-t border-line py-3 pr-1 text-[11.5px] font-semibold text-soft">{r.label}</div>
              <div className="border-t border-line px-2 py-3 text-[13px] font-semibold text-muted">{r.phone[0]}</div>
              <div className="border-t border-line px-2 py-3 text-[13px] font-semibold text-muted">{r.phone[1]}</div>
              <div className="border-t border-white/10 bg-ink px-2 py-3 text-[13px] font-bold text-[#8fd0f5]">{r.phone[2]}</div>
            </div>
          ))}
          <div className="col-span-3" />
          <div className="bg-ink pb-1" />
        </div>
        <Link href="/start" className="btn-primary mt-6 h-[52px] w-full text-[16px]">Make my viral reel<ArrowRight className="h-4 w-4" /></Link>
        <p className="mt-3 text-center text-[13.5px] font-semibold text-soft">$0 today. 3 days free. Cancel anytime.</p>
      </div>

      <div className="mt-14 hidden md:grid md:grid-cols-3 md:items-start">
        <Plain title="Doing it yourself" pick="diy" edge="border-r-0" />
        <Plain title="Hiring a UGC creator" pick="creator" edge="md:border-r-0" />

        {/* Mavya: raised, dark, the numbers in light blue */}
        <div className="relative order-first col-span-2 bg-ink md:col-span-1 px-6 md:order-none py-9 text-white shadow-[0_36px_70px_-34px_rgba(15,23,42,0.7)] sm:px-7 md:-mt-6 md:pb-8 md:pt-[52px]">
          <p className="flex items-center gap-2 text-[16px] font-bold"><MavyaMark className="h-6 w-6" />Mavya</p>
          <dl className="mt-5">
            {ROWS.map((r) => (
              <div key={r.label} className="border-t border-white/10 py-4">
                <dt className="text-[12.5px] font-semibold text-white/55">{r.label}</dt>
                <dd className="mt-1">
                  <span className="block text-[21px] font-bold leading-tight tracking-[-0.02em] text-[#8fd0f5] sm:text-[22px]">{r.mavya[0]}</span>
                  <span className="mt-0.5 block text-[14px] leading-[21px] text-white/65 md:min-h-[42px]">{r.mavya[1]}</span>
                </dd>
              </div>
            ))}
          </dl>
          <Link href="/start" className="btn-primary mt-6 h-[52px] w-full text-[16px]">Make my viral reel<ArrowRight className="h-4 w-4" /></Link>
          <p className="mt-3 text-center text-[13.5px] font-semibold text-white/70">$0 today. 3 days free. Cancel anytime.</p>
        </div>
      </div>
    </section>
  );
}
