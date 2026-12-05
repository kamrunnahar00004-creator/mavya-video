# Codex review request, 2026-12-05 speed fixes

Read-only. Review the uncommitted diff (`git diff`) for bugs and regressions. Context: docs/CODEX_SPEED_REQUEST_2026-12-05.md.

1. `src/components/meta-pixel.tsx`: visitors from a Meta ad (fbclid in the URL, remembered in sessionStorage for the tab) load Meta's script 1 s after page load instead of 5 s, so quick bounces count as landing page views. Signup/purchase still load at once.
2. `src/components/thumb-img.tsx`: non-eager list pictures render a placeholder span and only render the <img> once an IntersectionObserver (rootMargin 200px) sees the tile. Goal: My files stopped requesting ~30 thumbs on open.
   Check: tiles inside a scrolling panel (history-panel) still load while scrolling; placeholder keeps layout; retry logic intact; no hook-order bugs.
3. `src/components/phone-next.tsx`: the Save to phone prefetch (`prepare`) waits 3 s or the first touch, so the hook's playback goes first. Check iPhone share sheet still works when the user taps Save within 3 s (first touch starts prepare; save falls back to download if not ready).

Verdict: safe to push? List problems with file:line and a fix.
