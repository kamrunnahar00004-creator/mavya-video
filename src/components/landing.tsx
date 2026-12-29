import Link from "@/components/pending-link";
import { ArrowRight } from "lucide-react";
import { MarketingFooter, MarketingHeader } from "@/components/marketing-chrome";
import { HeroTabs } from "@/components/hero-tabs";
import { LibraryStrip } from "@/components/library-strip";
import { LazyScriptSection } from "@/components/script-section-lazy";
import { CompareSection } from "@/components/compare-section";
import { ProofRow } from "@/components/proof-row";
import { StickyCta } from "@/components/sticky-cta";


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

// Every answer opens on a yes (founder 2026-12-14: the old ones read a little negative).
// Founder 12-29: objection questions first (AI look, card, demo, fit); the rest kept as they were.
const FAQ = [
  { q: "Will people see it's AI?", a: "Mavya uses one of the most realistic face swaps out there, on a hook real people already watched millions of times. You watch it before you post. Not happy? Pick another face or use your own photo." },
  { q: "Do I have to show my face?", a: "No. Pick an AI face, and every hook uses that same face, so your page feels like one person. Want it to be you? Upload one photo." },
  { q: "Why do you need my card if it's free?", a: "Every hook costs us real money to make, so the card stops people from making fake accounts for free hooks. You pay $0 today, and we email you the day before the first charge. Cancel before then and you pay nothing." },
  { q: "I'm not a marketer. Will I know what to film?", a: "Yes. The viral script lists every shot: what to show on screen, the caption and the sound. You just record your app on your phone or laptop." },
  { q: "Will this work for my app?", a: "If you can record your app on a screen, yes. These hooks went viral for apps like Replit, OpenArt and Figma, and Mavya rewrites the script around what your app does." },
  { q: "How much does one video cost?", a: "$29 a month gets you 20 hooks. One hook works with every demo you film, so a video can cost less than $0.63. A UGC creator charges about $200." },
  { q: "Where do the hooks come from?", a: "Reels that already went viral, with 155M+ views between them. Pick one, and Mavya makes it about your app." },
  { q: "Can I cancel anytime?", a: "Yes, any time from Billing. Cancel during your 3 free days and you pay $0. After that, your plan runs to the end of the month you paid for." },
  { q: "Can I use the songs?", a: "Yes. The viral sound comes with your hook as a 30 second preview, enough for most reels. Want the full track? Add it in Instagram or TikTok when you post, or upload your own." },
  { q: "Who owns the videos?", a: "You do, 100%. Post them on Instagram, TikTok and YouTube, or run them as ads." },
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
        <div className="relative mx-auto grid max-w-[1160px] items-start gap-12 px-5 pb-24 pt-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-10 lg:pt-24">
          {/* Founder 2026-12-29: the text starts level with the hero card (was 96px lower); the left column is a bit wider and
              the headline size scales from 1024px so "go viral on Instagram." stays one line on desktop; 46px max (founder 2026-12-29: 52px ran almost into the card). */}
          <div className="lg:pt-4">
            {/* Founder 2026-12-29 (H-hero, docs/marketing-brain/log.md): the pain line stays small, so the page still matches
                the "no views" ad, and the big line says what they get again ("Remake any viral reel for your app", the hero
                before 2026-12-24, when 79% of signups opened the Stripe page vs 44% after). Message match: ad (pain), hero
                (pain, then product), card screen (product, price). Layout unchanged (founder pick "B", impeccable): one
                heading, the pain its quiet first line, only "viral reel" in blue. Size back to the pre 12-24 hero (38px phone,
                52px desktop): 64px was set for the shorter "Start with a viral hook." (founder 2026-12-29: "too big"). */}
            {/* Founder 2026-12-29: the subhead is exactly as wide as the headline (w-fit box sized by the h1; the p takes that width, w-0 min-w-full). */}
            <div className="w-fit max-w-full">
            <h1 className="text-[clamp(24px,calc(9vw-4px),38px)] font-semibold leading-[1.06] tracking-[-0.02em] sm:text-[52px] lg:text-[clamp(40px,3.9vw,46px)]">
              {/* Founder 2026-12-29 (impeccable bolder): the pain line as a reel caption (white on ink, slightly turned), like the first
                  frame of a viral hook; the headline under it is the answer. */}
              <span className="mb-5 ml-[3px] block w-fit origin-left -rotate-2 bg-ink px-3.5 pb-[9px] pt-2 text-[19px] font-bold leading-none tracking-[-0.02em] text-white shadow-[0_10px_20px_-10px_rgba(28,38,51,0.6)] sm:px-4 sm:pb-[10px] sm:pt-[9px] sm:text-[25px]">No users?</span>
              {/* Founder 2026-12-29: always "Make your app" on line 1 and "go viral on Instagram." on line 2, on every screen. Phones: the size follows the
                  screen width (line 2 is 10.8x the font size and the text is 100vw - 40px wide), so line 2 fits from 311px up. */}
              <span className="block"><span className="whitespace-nowrap">Make your app</span><br /><span className="whitespace-nowrap text-accent">go viral</span>{" "}
                <span className="whitespace-nowrap">on{" "}
                  {/* Instagram's glyph in its own gradient (an icon, so the word stays ink) */}
                  <svg viewBox="0 0 24 24" aria-hidden className="mr-[0.14em] inline-block h-[0.8em] w-[0.8em] align-[-0.07em]">
                    <defs><linearGradient id="ig-h1" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#feda75" /><stop offset=".35" stopColor="#fa7e1e" /><stop offset=".6" stopColor="#d62976" /><stop offset="1" stopColor="#4f5bd5" /></linearGradient></defs>
                    <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.8" fill="none" stroke="url(#ig-h1)" strokeWidth="2.6" />
                    <circle cx="12" cy="12" r="4.4" fill="none" stroke="url(#ig-h1)" strokeWidth="2.6" />
                    <circle cx="17.5" cy="6.5" r="1.45" fill="url(#ig-h1)" />
                  </svg>Instagram.
                </span>
              </span>
            </h1>
            <p className="mt-6 w-0 min-w-full text-balance text-[18px] leading-[1.6] text-muted">
              An AI face (or yours) says the viral hook. Mavya rewrites the script and shows you what to film.
            </p>
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/start" className="btn-primary h-[52px] px-5 text-[16px] sm:px-7">
                Make my viral reel
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            {/* Founder 2026-12-03 (Hormozi): name the result on the button, the risk under it. "$0 today" signals the card.
                Founder 2026-12-16: "Make my hook" (the next page picks a hook; top converters name the outcome, not the trial). */}
            <p className="mt-4 text-[13.5px] font-semibold text-soft">$0 today. 3 days free. Cancel anytime.</p>
            {/* proof row */}
            <ProofRow />
          </div>
          <div className="flex justify-center pb-4 pt-14 lg:py-4">
            <HeroTabs pairs={PAIRS} />
          </div>
        </div>
      </section>

      <LazyScriptSection />

      <LibraryStrip />

      {/* What a hook + demo video is, shown with a real one */}
{/* the hook + demo explainer replaced by a comparison (founder 12-29: "cheap screen and not needed") */}
      <CompareSection />

      {/* How it works replaced by ScriptSection */}

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-[820px] scroll-mt-20 px-5 py-20">
        <h2 className="text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[44px]">Questions</h2>
        <div className="mt-8 divide-y divide-line rounded-2xl border border-line bg-panel">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-5">
              <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 py-4 text-[16px] font-bold">
                {f.q}
                <span className="text-[20px] font-medium text-soft transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="-mt-2 pb-4 text-[15px] leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Last call */}
      <section className="px-5 pb-20">
        <div className="relative mx-auto flex max-w-[1120px] flex-col items-center overflow-hidden rounded-[28px] bg-[#1c2633] px-6 py-20 text-center">
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-[460px] w-[760px] -translate-x-1/2 -translate-y-1/3 rounded-full bg-[radial-gradient(closest-side,rgba(74,168,224,0.38),transparent)]" />
          <h2 className="relative max-w-[640px] text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[44px] text-white!">Start with a hook that already went viral.</h2>
          <Link href="/start" className="btn-primary relative mt-8 h-[52px] px-5 text-[16px] sm:px-7">
            Make my viral reel
            <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="relative mt-4 text-balance text-[13.5px] font-semibold text-white/70">$0 today. 3 days free. Cancel anytime.</p>
        </div>
      </section>

      {/* phone sticky button */}
      <StickyCta />
      <MarketingFooter />
    </div>
  );
}
