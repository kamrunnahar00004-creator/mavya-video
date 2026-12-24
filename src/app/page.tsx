import type { Metadata } from "next";
import { Landing } from "@/components/landing";

export const metadata: Metadata = {
  title: "Mavya: your app demo gets no views",
  description: "Start from a hook that already went viral. An AI face says it about your app, then your demo plays.",
};

export default function Home() {
  return <Landing />;
}
