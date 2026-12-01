"use client";

import { useSyncExternalStore } from "react";

/** Phone-sized screen: below Tailwind's md (48rem), the same line the app's phone layout uses. */
export const PHONE_QUERY = "(max-width: 47.99rem)";

function subscribe(change: () => void) {
  const q = window.matchMedia(PHONE_QUERY);
  q.addEventListener("change", change);
  return () => q.removeEventListener("change", change);
}

/**
 * True on a phone-sized screen (founder 2026-12-01: phones make hooks; editing happens on a computer). False on the
 * server and in the first paint, so both agree; the device's answer follows at once.
 */
export function usePhoneWidth(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE_QUERY).matches, () => false);
}
