import { TopProgress } from "@/components/top-progress";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import localFont from "next/font/local";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { MetaPixel } from "@/components/meta-pixel";
import { HoverTips } from "@/components/hover-tips";
import { FirstTouch } from "@/components/first-touch";
import { pixelId } from "@/lib/meta-pixel";
import { OG_IMAGE, SITE_URL } from "@/lib/og";

// UI type: Satoshi (Fontshare, free for commercial use), self-hosted.
// No preload (2026-12-22): only the signed-in app uses it (the landing, /start, pricing and the sign-in popup use Geist),
// yet every page downloaded all 4 weights, and home twice (its /start prefetch). The app's CSS still asks for it at once.
const satoshi = localFont({
  variable: "--font-satoshi",
  display: "swap",
  preload: false,
  src: [
    { path: "../fonts/Satoshi-400.woff2", weight: "400" },
    { path: "../fonts/Satoshi-500.woff2", weight: "500" },
    { path: "../fonts/Satoshi-700.woff2", weight: "700" },
    { path: "../fonts/Satoshi-900.woff2", weight: "900" },
  ],
});
// Microsoft Clarity session recordings and heatmaps: shows where visitors stop, not just how many came (the same
// project the earlier mavya.app used). The id is public, it ships in the page anyway. Recordings include what people
// type in the app, to see and fix their problems; the sign-in and password forms are masked (data-clarity-mask).
// Meta Pixel (src/lib/meta-pixel.ts): off until NEXT_PUBLIC_META_PIXEL_ID is set.
const META_PIXEL_ID = pixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID);
const CLARITY_PROJECT_ID = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID ?? "x97det48lq";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
// Mono only shows hook timestamps on the reference page: loaded when used, not preloaded on every page (Codex 2026-11-06).
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Mavya: viral hook + demo videos",
  // Ad-safe wording only (marketing brain offers.md).
  description: "Start from a hook that already went viral. An AI face says it about your app, then your demo plays.",
  openGraph: { type: "website", siteName: "Mavya", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const fonts = [satoshi, geistSans, geistMono].map((f) => f.variable).join(" ");
  return (
    <html lang="en" className={`${fonts} h-full antialiased`} suppressHydrationWarning>
      <body className="h-full">
        {children}
        {/* The thin loading bar on every move between pages (founder 2026-12-07). Its own Suspense: it reads the URL. */}
        <Suspense fallback={null}><TopProgress /></Suspense>
        {/* Inside Instagram / Facebook / TikTok: asks to open Mavya in the real browser (src/lib/in-app-browser.ts). */}
        <HoverTips />
        <Suspense fallback={null}><FirstTouch /></Suspense>
        {/* Vercel Speed Insights (real-user page speed, Vercel Pro). */}
        <SpeedInsights />
        {/* Vercel Web Analytics (visitors and page views, no cookies). */}
        <Analytics />
        {/* In its own Suspense: it reads the URL (usePathname), which would otherwise stop pages prerendering (the
            build failed the first time the Pixel id was set, 2026-11-26). */}
        {META_PIXEL_ID && <Suspense fallback={null}><MetaPixel id={META_PIXEL_ID} /></Suspense>}
        {CLARITY_PROJECT_ID && (
          <Script id="clarity-init" strategy="lazyOnload">
            {/* Live site only: localhost test runs and preview links filled Clarity with fake visits (12-21). */}
            {`if(/^(www\\.)?mavya\\.app$/.test(location.hostname))(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${CLARITY_PROJECT_ID}");`}
          </Script>
        )}
      </body>
    </html>
  );
}
