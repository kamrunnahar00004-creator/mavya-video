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

/**
 * A phone, held either way (live test 2027-01-02: turning a phone sideways made it 844 px wide, the studio switched to
 * the computer flow and, turned back, dropped the seller out of the editor onto "Your hook is ready"). Phone-sized, or
 * a touch screen whose device screen (fixed, whatever the window or the turn) is phone-sized: a tablet or a touch
 * laptop never counts, however short its window (Codex). Only the studio uses it; /start keeps usePhoneWidth.
 */
export const isPhoneDevice = () =>
  window.matchMedia(PHONE_QUERY).matches || (window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 768);

// A small tablet (short side under 768) counts as a phone held either way on purpose: it already gets the phone flow
// upright, so turning it never switches flows mid-edit (Codex pass 2, accepted). A foldable can change its screen with
// no media query firing, so a resize reads it again too (the snapshot is a plain boolean: no extra renders).
function subscribeDevice(change: () => void) {
  const qs = [PHONE_QUERY, "(pointer: coarse)", "(orientation: landscape)"].map((m) => window.matchMedia(m));
  qs.forEach((q) => q.addEventListener("change", change));
  window.addEventListener("resize", change);
  return () => { qs.forEach((q) => q.removeEventListener("change", change)); window.removeEventListener("resize", change); };
}

export function usePhoneDevice(): boolean {
  return useSyncExternalStore(subscribeDevice, isPhoneDevice, () => false);
}
