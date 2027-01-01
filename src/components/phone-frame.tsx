import { BatteryFull, Signal, Wifi } from "lucide-react";

/** A realistic phone: metal frame, side buttons, Dynamic Island, status bar, home bar, glass glare. Every part is
    sized in container width units (cqw), so it keeps the same iPhone proportions at any size, phone or laptop.
    The screen is 9:19.5, so a 9:16 reel shows whole between the status bar and the home bar.
    Same as start-flow.tsx's own copy (/start is frozen while its data holds; join them when it opens again). */
export function Phone({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`shrink-0 [container-type:inline-size] ${className}`}>
      <div className="keep-round relative aspect-[9/19.5] w-full rounded-[17.5cqw] bg-[linear-gradient(145deg,#4a4f57,#1b1e23_45%,#2e3239)] p-[3.5cqw] shadow-[0_40px_80px_-30px_rgba(15,23,42,0.55),inset_0_0_0_1.5px_rgba(255,255,255,0.14)]">
        <span className="keep-round absolute top-[22%] -left-[1cqw] h-[7%] w-[1cqw] rounded-l bg-[#2b2f35]" />
        <span className="keep-round absolute top-[31%] -left-[1cqw] h-[7%] w-[1cqw] rounded-l bg-[#2b2f35]" />
        <span className="keep-round absolute top-[27%] -right-[1cqw] h-[11%] w-[1cqw] rounded-r bg-[#2b2f35]" />
        <div className="keep-round relative flex h-full flex-col overflow-hidden rounded-[14.2cqw] bg-black">
          <div className="flex h-[14.8cqw] shrink-0 items-end justify-between px-[9cqw] pb-[0.6cqw] text-[4.2cqw] font-semibold text-white">
            <span>9:41</span>
            <span className="flex items-center gap-[1.2cqw]"><Signal className="h-[4.4cqw] w-[4.4cqw]" /><Wifi className="h-[4.4cqw] w-[4.4cqw]" /><BatteryFull className="h-[5.2cqw] w-[5.2cqw]" /></span>
          </div>
          <span className="keep-round absolute top-[3.2cqw] left-1/2 h-[8.4cqw] w-[31%] -translate-x-1/2 rounded-full bg-black ring-1 ring-white/5" />
          <div className="flex flex-1 items-center">{children}</div>
          <span className="keep-round absolute bottom-[2.6cqw] left-1/2 h-[1.3cqw] w-[36%] -translate-x-1/2 rounded-full bg-white/80" />
          <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.10),transparent_35%)]" />
        </div>
      </div>
    </div>
  );
}
