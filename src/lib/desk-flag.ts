"use client";
import { useSyncExternalStore } from "react";

/**
 * The new computer flow (desktop plan 2027-01-02) stays behind this switch until D6 passes every test: live computer
 * users keep the old screens meanwhile. Turned on for one browser with ?newdesk=1 (off with ?newdesk=0); remembered in
 * this browser only. Phones never look at it.
 */
const KEY = "mavya-new-desktop";

export function readNewDesktop(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get("newdesk");
    if (q === "1" || q === "0") localStorage.setItem(KEY, q);
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

const noop = () => () => {};

export function useNewDesktop(): boolean {
  return useSyncExternalStore(noop, readNewDesktop, () => false);
}
