"use client";

import Link from "@/components/pending-link";
import { usePathname } from "next/navigation";
import { CalendarDays, Clapperboard, FolderOpen } from "lucide-react";

/**
 * Phones only: the three things Mavya does on a phone, at the bottom where the thumb is (founder 2026-12-01): make a
 * hook (Videos), My files, Content calendar. Settings stays in the top bar's menu.
 */
const TABS = [
  { href: "/studio", label: "Videos", icon: Clapperboard },
  { href: "/files", label: "My files", icon: FolderOpen },
  { href: "/posts", label: "Calendar", icon: CalendarDays },
];

export function MobileTabs() {
  const pathname = usePathname();
  // Inside a video: the phone's steps take the whole screen, with their own Back (founder 2026-12-01).
  if (/^\/studio\/[^/]+/.test(pathname ?? "")) return null;
  return (
    <nav aria-label="Main" className="card grid shrink-0 grid-cols-3 pb-[env(safe-area-inset-bottom)] md:hidden">
      {TABS.map(({ href, label, icon: Icon }) => {
        const on = pathname?.startsWith(href) ?? false;
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`relative flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11.5px] font-bold ${on ? "text-text" : "text-soft"}`}
          >
            {on && <span aria-hidden className="absolute inset-x-[28%] -top-px h-[3px] bg-accent" />}
            <Icon className={`h-[22px] w-[22px] ${on ? "text-accent" : ""}`} strokeWidth={on ? 2.3 : 2} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
