import { WELCOME_COPY } from "@/lib/welcome";

/**
 * "You're in!" (founder 2026-12-21), once, on the first hook straight after a fresh trial checkout (src/lib/welcome.ts).
 * Phones: white words on the dark "Making your hook" screen. Computers: a green card above the step tabs.
 */
export function WelcomeNote({ phone }: { phone?: boolean }) {
  if (phone) {
    return (
      <div role="status">
        <h2 className="text-[30px] font-black leading-none tracking-[-0.03em]" style={{ color: "#fff" }}>{WELCOME_COPY.title}</h2>
        <p className="mt-2 text-[15px] font-semibold leading-snug text-white/90">{WELCOME_COPY.line}</p>
        <p className="mt-1 text-[14px] leading-snug text-white/70">{WELCOME_COPY.next}</p>
      </div>
    );
  }
  return (
    <div role="status" className="mt-5 border border-[#9fd8c6] bg-soundtrack-tint px-5 py-4">
      <h2 className="text-[30px] font-black leading-none tracking-[-0.03em]">{WELCOME_COPY.title}</h2>
      <p className="mt-2 text-[15px] font-semibold leading-snug">{WELCOME_COPY.line}</p>
      <p className="mt-1 text-[14px] leading-snug text-muted">{WELCOME_COPY.next}</p>
    </div>
  );
}
