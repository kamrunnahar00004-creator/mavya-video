import Link from "@/components/pending-link";
import { ArrowRight } from "lucide-react";
import { MarketingFooter, MarketingHeader } from "@/components/marketing-chrome";
import { HeroTabs } from "@/components/hero-tabs";
import { HookDemoExplainer } from "@/components/hook-demo-explainer";
import { HowItWorks } from "@/components/how-it-works";
import { LibraryStrip } from "@/components/library-strip";


/*
 * Videos: the most-viewed hook + demo videos in the hook library (other creators'), as light silent loops in
 * public/landing/lib-<code>.mp4 (made by a local script). LOCALHOST ONLY: replace them, or get the creators'
 * permission, before this page is public.
 */

/** The three hero phones play these whole. */
/** Hero before/after: viral library hooks and the founder's posted Mavya hooks (Kling 4.0) cut to the same length, so each pair plays in sync. */
// Sources (founder-picked, 2026-11-24). Before: library reel. After: founder's posted IG reel, hook only.
// 1: Dd--YQOqo16 (@creativeinezz) from 2.13 s / IG 17958187635319647 "my app finally got 100 visitors", 3.17 s (founder trimmed the hook start)
// 2: DaFCnEnNxTM (@blair.buildsthingss) / IG 17895093048620048 "Insta + App = 🤯", 2.6 s (not the POV reel: that one drifted to the original's face)
// 3: DaBzNCqtACr (@blair.buildsthingss) / IG 18486222580115318 "Insta + App = 🤑", 3.17 s
const MAVYA = "Made with Mavya";
// The girl in the black hoodie first: she is the face from the Meta ad, so ad visitors see her again (founder 2026-12-14).
// Her label carries the 20.2K views shown on the Result tab (founder 2026-12-14, same claim as there).
const PAIRS = [
  { before: { src: "/landing/pair3-before.mp4", poster: "/landing/pair3-before.webp", label: "Viral hook, 443K views" }, after: { src: "/landing/pair3-after.mp4", poster: "/landing/pair3-after.webp", label: `${MAVYA}, 20.2K views` } },
  { before: { src: "/landing/pair1-before.mp4", poster: "/landing/pair1-before.webp", label: "Viral hook, 5M views" }, after: { src: "/landing/pair1-after.mp4", poster: "/landing/pair1-after.webp", label: MAVYA } },
  { before: { src: "/landing/pair2-before.mp4", poster: "/landing/pair2-before.webp", label: "Viral hook, 1.6M views" }, after: { src: "/landing/pair2-after.mp4", poster: "/landing/pair2-after.webp", label: MAVYA } },
];

/** The explainer plays this one whole; its hook ends at the first cut. */
const EXPLAIN = { code: "Dd--YQOqo16", hookEnd: 5.93, length: 20 };
// Every answer opens on a yes (founder 2026-12-14: the old ones read a little negative).
const FAQ = [
  { q: "Do I need to be on camera?", a: "Never. Pick from 70 AI characters, or use your own photo." },
  { q: "Where do the hooks come from?", a: "Reels that already went viral. Pick one, and Mavya makes it about your app." },
  { q: "Can I use the songs?", a: "Yes. You get a 30 second preview of the song, enough for most reels. Want the full track? Add it in Instagram or TikTok when you post, or upload your own." },
  { q: "Which platforms?", a: "All the big ones: Instagram Reels, TikTok and YouTube Shorts." },
  { q: "Who owns the videos?", a: "You do, 100%. Download them and post them anywhere." },
  { q: "Can I cancel anytime?", a: "Yes, anytime from Billing. Cancel during your 3 free days and you pay $0. After that, your plan runs to the end of the month you paid for." },
];

export function Landing() {
  return (
    <div className="landing-theme min-h-full bg-bg">
      <link rel="preload" as="image" href="/landing/pair3-before.webp" fetchPriority="high" />
      <link rel="preload" as="image" href="/landing/pair3-after.webp" fetchPriority="high" />
      <MarketingHeader />

      {/* Hero: text left, a before/after right (a viral reel and the same hook made in Mavya), both in the first screen */}
      <section className="relative overflow-hidden">
        {/* blue glow behind the phones, a little stronger, so the dark card below feels like a continuation */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[600px] bg-[radial-gradient(46%_58%_at_72%_32%,rgba(74,168,224,0.2)_0%,transparent_100%)] [mask-image:linear-gradient(to_bottom,transparent,black_180px)]" />
        {/* Top-aligned: the tabs change the right side's height, and the headline must not move when they do (founder 2026-12-02). */}
        <div className="relative mx-auto grid max-w-[1160px] items-start gap-12 px-5 pb-24 pt-16 lg:grid-cols-[1fr_1fr] lg:pt-24">
          <div className="lg:pt-[96px]">
            {/* Founder 2026-12-29 (H-hero, docs/marketing-brain/log.md): the pain line stays small, so the page still matches
                the "no views" ad, and the big line says what they get again ("Remake any viral reel for your app", the hero
                before 2026-12-24, when 79% of signups opened the Stripe page vs 44% after). Message match: ad (pain), hero
                (pain, then product), card screen (product, price). Layout unchanged (founder pick "B", impeccable): one
                heading, the pain its quiet first line, only "viral reel" in blue. Size back to the pre 12-24 hero (38px phone,
                52px desktop): 64px was set for the shorter "Start with a viral hook." (founder 2026-12-29: "too big"). */}
            <h1 className="text-[clamp(30px,8.6vw,38px)] font-semibold leading-[1.06] tracking-[-0.02em] sm:text-[52px]">
              <span className="mb-4 block text-[19px] font-semibold leading-snug tracking-[-0.01em] text-muted sm:text-[21px]">Your app demo gets no views?</span>
              <span className="block text-balance">Remake any <span className="text-accent">viral reel</span> for your app.</span>
            </h1>
            <p className="mt-6 max-w-[410px] text-balance text-[18px] leading-[1.6] text-muted">
              An AI face (or yours) says a viral hook. Mavya writes your demo and shows you how to film it. You never go on camera.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/start" className="btn-primary h-[52px] px-5 text-[16px] sm:px-7">
                Make my hook
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            {/* Founder 2026-12-03 (Hormozi): name the result on the button, the risk under it. "$0 today" signals the card.
                Founder 2026-12-16: "Make my hook" (the next page picks a hook; top converters name the outcome, not the trial). */}
            <p className="mt-4 text-[13.5px] font-semibold text-soft">$0 today. 3 days free. Cancel anytime.</p>
          </div>
          <div className="flex justify-center py-4">
            <HeroTabs pairs={PAIRS} />
          </div>
        </div>
      </section>

      <LibraryStrip />

      {/* What a hook + demo video is, shown with a real one */}
      <section className="mx-auto max-w-[1160px] px-5 py-20">
        <HookDemoExplainer src={`/landing/lib-${EXPLAIN.code}-full.mp4`} poster={`/landing/lib-${EXPLAIN.code}.webp`} strip="/landing/explain-strip.webp" hookEnd={EXPLAIN.hookEnd} length={EXPLAIN.length} />
      </section>

      <HowItWorks />

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-[820px] scroll-mt-20 px-5 py-20">
        <h2 className="text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[44px]">Questions</h2>
        <div className="mt-8 divide-y divide-line rounded-2xl border border-line bg-panel">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-bold">
                {f.q}
                <span className="text-[20px] font-medium text-soft transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Last call */}
      <section className="px-5 pb-20">
        <div className="relative mx-auto flex max-w-[1120px] flex-col items-center overflow-hidden rounded-[28px] bg-[#1c2633] px-6 py-20 text-center">
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-[460px] w-[760px] -translate-x-1/2 -translate-y-1/3 rounded-full bg-[radial-gradient(closest-side,rgba(74,168,224,0.38),transparent)]" />
          <h2 className="relative max-w-[640px] text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[44px] text-white!">Start with a hook that already went viral.</h2>
          <Link href="/start" className="btn-primary relative mt-8 h-12 px-7 text-[16px]">
            Make my hook
            <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="relative mt-4 text-balance text-[13.5px] font-semibold text-white/70">$0 today. 3 days free. Cancel anytime.</p>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
