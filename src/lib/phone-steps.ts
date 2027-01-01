/**
 * Phone step history (phone plan 2027-01-01). Each phone screen gets one browser history entry, so the phone's own back
 * (Android button, iPhone swipe) walks the same screens as the back arrow. Screens: 1 app, 2 hook, 3 face, 4 making,
 * 5 ready, 6 computer, 7 confirm ("Ready to make your hook", shown as step 4 of 4, between the face and making),
 * 8 the editor (after Ready: "Add your app demo").
 * Making never gets an entry (it always shows while a hook is being made).
 */

/** The Confirm screen's number (after 6 so older entries keep their numbers). */
export const CONFIRM = 7;
/** The phone editor's screen number. */
export const EDIT = 8;

/** The entries to add when the wizard shows `screen` and the current history entry is step `at`. */
export function stepEntries(at: number, screen: number): number[] {
  if (screen === 4) return [];
  const out: number[] = [];
  // Steps 2 and 3 always get their own entry, so a video opened at step 3 still goes back to step 2 first.
  for (let n = at + 1; n <= screen; n++) if (n <= 3 || n === screen) if (n !== 4) out.push(n);
  return out;
}

/** The screen a popped history entry opens. While a hook is being made, nothing moves: it lands on Ready. */
export function screenForPop(step: number | undefined, busy: boolean): number | null {
  if (busy) return null;
  return typeof step === "number" && step >= 1 && step <= EDIT ? step : 1;
}

/** A history entry ahead of the screen shown (a reload on the computer screen opens Ready): the entry to fix it to. */
export function stepFix(at: number | undefined, screen: number): number | null {
  return screen !== 4 && typeof at === "number" && at > screen ? screen : null;
}
