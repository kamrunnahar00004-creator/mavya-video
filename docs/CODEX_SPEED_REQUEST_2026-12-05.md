# Codex speed check request, 2026-12-05

Founder: "did the app get slower inside the app (not the landing page)? feels slower."

## Evidence so far (Claude)

1. `bash scripts/browser/speed-ab.sh 51da36d` (Nov 29 commit vs current tree), credential-free prod builds:
   - loadMs 726 -> 758, jsKB 340 -> 373, editorMs 380 -> 387, longMs 0 -> 0, exportMs 9035 -> 8273. Script verdict: no slowdown.
2. Live mavya.app, signed in as founder, headless Chrome desktop, Meta/Clarity blocked, 3 visits per page (visit 1 cold cache).
   Raw JSON: /tmp/claude-1000/s/116296375860/scratchpad/live/live-results.json
   - Document TTFB 21-80 ms everywhere. Warm LCP 0.1-0.9 s except /files (1.4-1.7 s).
   - /api/profile and /api/usage take 300-850 ms on every visit, warm.
   - Cold: /api/runs 2657 ms on /studio; /api/references 3.5 s (requested twice) on /studio/[id]; /files 30 thumbs via /api/media/:id/thumb finishing at up to 3.2 s.
   - /studio/[id] calls /api/runs/:id/export twice and /api/references twice per visit.
   - /studio/[id]/edit lands on /studio/[id].

## Ask
Read-only. Do not edit files.
1. Review `git diff 51da36d..HEAD -- src` (app code, ignore landing/hero-tabs/library-strip) for anything that adds client work, extra requests, or server latency in the signed-in app.
2. Say whether the duplicate references/export requests are new since 51da36d or older.
3. Say whether /files (new page since Dec 1) loads thumbs in a way that is slow, and the cheapest fix.
4. Verdict: did the in-app experience get slower since Nov 29? List any real regression with file:line and a fix.
