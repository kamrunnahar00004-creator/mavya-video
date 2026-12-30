import type { Metadata } from "next";
import { Landing } from "@/components/landing";
import { OG_IMAGE, SITE_URL } from "@/lib/og";

const TITLE = "Mavya: your app demo gets no views";
const DESCRIPTION = "Start from a hook that already went viral. An AI face says it about your app, then your demo plays.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // The shared-link card (src/lib/og.ts): set here in full, a page's openGraph replaces the layout's.
  openGraph: { type: "website", siteName: "Mavya", url: SITE_URL, title: TITLE, description: DESCRIPTION, images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [OG_IMAGE.url] },
};

export default function Home() {
  return <Landing />;
}
