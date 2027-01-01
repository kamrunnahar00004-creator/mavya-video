# Phone product rebuild plan (2027-01-01)

Founder brief: build every phone screen exactly as the approved local mockups, one screen at a time, brutal bug
hunt, "super super super fast", layout correct on every phone. Out of scope until the founder sets up the API key:
Auto edit and every Claude / Gemini brain part (clip matching, script writing, chat answers). Their UI stays hidden.

Approved mockups (local only, never commit): `src/app/design-demo/{home,app-step,hook-step,face-step,generate-step,editor-step}`.
Decisions: `~/.claude/.../memory/phone-editor-decisions.md` and the 2027-01-01 chat.

## Ground rules (every phase)

- Phones only: `usePhoneWidth()` true. Desktop stays exactly as it is (checked by the existing desktop tests and
  `scripts/browser/editor-browser-checks.mjs`).
- One data model: the phone reads and writes the same `Run` as desktop (hook, demo.clips, texts, sound pieces), only
  through the existing rules in `src/lib/edit.ts`, `src/lib/adjust.ts` and the save path in `run-view.tsx`. No phone
  only fields unless the desktop can ignore them safely.
- No new paid call. No Gemini / fal / Claude call from any test. The existing "Get viral script" and hook generation
  calls stay as they are today (same trigger rules); tests stub them.
- Every phase: repo tests (`scripts/*-checks.cjs`, added to `npm test`), real-phone-size screenshots, Codex review
  (`bash scripts/codex-review.sh ... < /dev/null`), then a local commit. No push until the founder says.
  Each visitor-visible phase gets a log.md entry (hash filled at push).
- Copy: no dashes, 12-year-old words, "reel" in new copy, never "publish-ready".

## Speed budget ("100x fast")

Measured on the local production build (`next build && next start`), Chrome with 4x CPU slowdown + Fast 4G, iPhone 13
size. Baseline first (Phase 0), then every phase must stay within budget; `speed-ab.sh` before/after for editor and
export changes.

| What | Budget |
|---|---|
| Phone screen JS for a step (after the shell) | no growth over baseline; editor code lazy-loaded only when the editor opens |
| Tap to next step visible | < 100 ms (no network wait: optimistic screen, save in background) |
| Editor open (video already made) to first frame playing | < 1.0 s warm, < 2.5 s cold |
| Timeline drag / trim frame time | < 16 ms per frame, zero long tasks > 50 ms while dragging |
| Save (unchanged reel) | instant: the file made in the background is reused |
| Save (after a change) | background render starts 1.5 s after the last edit; 20 s reel ready in < 10 s on a mid phone |
| Video elements on screen | at most 2 playing `<video>`; filmstrips and thumbnails are images (frames grabbed once, cached) |

Known speed levers: filmstrip frames from one decoder pass into `ImageBitmap`/JPEG object URLs (cached per media id),
`preload="none"` on off-screen tiles, IntersectionObserver play/pause for grids, `content-visibility:auto` on long
lists, code split per step (`next/dynamic`), no layout shift (fixed sizes from the start).

## Phone matrix ("all types of phone")

Playwright in real Chrome via `scripts/browser/phone.sh` style seeded copy. Every screen of every phase is shot and
checked at:

| Device | CSS size | Why |
|---|---|---|
| iPhone SE (2nd/3rd) | 375 x 667 | small, no notch, short |
| iPhone 13 / 14 | 390 x 844 | most common |
| iPhone 15 Pro Max | 430 x 932 | big |
| Galaxy S8 / small Android | 360 x 740 | narrow Android |
| Galaxy Fold cover / tiny | 320 x 658 | narrowest we support |
| Pixel 7 | 412 x 915 | Android Chrome |
| Landscape iPhone 13 | 844 x 390 | must not break (shows a "turn your phone" note in the editor only) |

Automatic checks per shot: no horizontal overflow (`scrollWidth <= clientWidth`), every button fully inside the
viewport and >= 44 px tall, primary button visible without scrolling, no text clipped mid-word in buttons, safe areas
respected (`env(safe-area-inset-*)`, `100dvh`), keyboard open does not hide the input (visualViewport), images have
sizes before load (CLS = 0). Plus iOS Safari user agent and touch emulation.

Real-device passes the founder can do at the end: iPhone Safari, Android Chrome, Instagram in-app browser.

## Phases

### Phase 0: baseline and harness (no UI change)

1. `scripts/browser/phone-matrix.mjs` + `phone-matrix.sh`: seeded local copy (reuse `phone.sh` seeding), visits a
   list of screens at every device size, runs the automatic layout checks, writes shots to `%TEMP%\mavya-phone-matrix`.
2. `scripts/browser/phone-speed.mjs`: timings from the table above on the seeded copy (throttled), JSON out.
3. Record baseline numbers in `docs/plans/phone-speed-baseline.md`.

### Phase 1: phone home (built, uncommitted)

Already done: `src/components/phone-home.tsx`, `src/lib/phone-home.ts`, `scripts/phone-home-checks.cjs`, list-pages
summary fields. Big card keeps Save to phone. Run matrix + speed, Codex, commit. "Tap any reel opens the editor"
waits for 7a (the wizard still picks its screen from run state, phone-wizard 86-88); until then taps keep today's
routing.

### Phase 2: top bar for all step screens

Logo, thin progress bar, "N of 4" (mockups). Replaces the phone StepBar. Back = previous step (hardware back too,
via history state). Step 1 back and the logo go to /studio. Test: every step reachable back and forth, done ticks
not lost, no step skips data. Old asserts in `phone-version-checks.cjs` (step bar, "no step-back arrow", Ready
StepBar) are replaced, not deleted: each gets a TopBar check.

### Phase 3: step 1, your app (app-step mockup)

- Returning, one app: "Is this reel for X?" card, Yes / No.
- Returning, 2+ apps: "Which app is this reel for?" rows + "A new app".
- New: one field "Paste your website or type its name", site icon from ICON_PATHS when typed, "No website? Describe
  your app" box, "Use a website instead". Screenshot upload moves out (demo step).
- Rules in a pure module (`src/lib/phone-app-step.ts`): apps list from past runs. `lastProduct()` returns one app,
  so add a distinct-apps query. Switching apps clears the old app's notes. URL vs name detection. Tests: URL/name edge cases (spaces, no scheme, emoji, 200 chars), 0/1/2+ apps.

### Phase 4: step 2, pick a viral hook (hook-step mockup)

- Chips: All, AI video, App builders, Marketing, Money, Photo, Food, Other; "Like <app>" first when the app type is
  known. Category = free keyword rules on each reel's summary (`src/lib/hook-category.ts`), no paid backfill.
- Sort sheet (Most views, Fewest views, Newest, Oldest). No count line ("274 reels" is fine, hook counts are not).
- Fix tap targets: "All" chip is 16x32 today (baseline), min 44 tall.
- First tile "Use your own" -> sheet (Upload a video / Describe your idea).
- Tiles autoplay only while visible (IntersectionObserver, max 2 playing), poster first.
- Tap -> full-screen preview (X, sound, views/likes/comments, "Sold <app>", More about this reel, Use this hook);
  details half sheet keeps the video playing.
- Tests: category rules on all 274 summaries (snapshot counts), sort stability, empty category, load more.

### Phase 5: step 3, AI face (face-step mockup)

Chips All / Women / Men (tag list in code), "Use your own" first tile -> sheet (photo / describe), picked = border +
square tick, returning user's last face first and pre-picked, button "Use <name>". Tests: pre-pick, change, upload
still uploading blocks Use (existing rule), describe pending.

### Phase 6: step 4, make the hook (generate-step mockup)

Confirm (realistic phone from /start, exported `Phone`), ticks, "Make my hook" (no hook count line: AGENTS.md rule 6);
Making (staged steps, "Add your app demo" during the wait, close note); Done (full screen, Redo + sound, "Add your app
demo", "Save just the hook to phone"). Redo opens the square sheet with reasons. The note goes through
`startGenerate(note)` with the removed-hook guard kept (today phone `onRedo` drops the note, run-view 1450-1454).
"Uses 1 hook. 16 left" in the mockup breaks the no-hook-counts rule: ship "Uses your plan" style words, no numbers.
Adding a demo during generation: `gen.busy` forces Making today, so the wizard needs a "go to editor while making"
path. Fix tap targets: "Copy link", "Make another hook", "Email me the link" are ~21px tall (baseline).
Tests: Redo never starts without confirm, note passed, guard kept, double-tap safe, no digits next to "hook".

### Phase 7: the phone editor (editor-step mockup)

Lazy-loaded chunk. Sub-steps, each its own commit:

- 7a Shell: top bar (back, Edit myself only for now, Save), player from `timeline()` + texts (reuse the desktop
  preview engine), play row (time, play, undo/redo), tools bar. Opens from home for any reel (Phase 1 tap rule
  switches here). Saved clips load with `demoClips(run)` before `shotList()`, or saved clip IDs are lost.
  Landscape: 844px wide fails the 47.99rem query and mounts desktop mid-upload; phone choice must use the short
  side (or pointer: coarse) and never unmount during an upload.
- 7b Timeline: ruler, fixed centre play line, filmstrips (cached frame images), text row, sound row, pinch zoom,
  drag to scrub. Dashed slots for shots from `shotList()`.
- 7c Filling shots: empty slot sheet (Like this, Film it = `<input capture>`, From your phone, From My files via
  `onFilesFor`; today the phone library hides uploads and demos, run-view 1696/1780, history-panel 95, fix that).
  Best 2 seconds: `analyzeVideo` has no such pick and does ~300 seeks, so add a bounded picker (max ~20 seeks,
  time cap). "or add clips you have" -> multi pick -> Check your shots (rows, Change, Add). Multi upload keeps PICK
  order on phones (today sorts by file name).
- 7d Clip tools: Replace, Trim (handles, non-destructive start/end, can lengthen back, respects `parts`, remaps
  texts and layers), Split, Speed, Delete, all via `edit.ts`. Hook tools: Replace, Redo, Trim, Text.
- 7e Change the hook panel: My files (free), Upload (free), another viral hook (keeps shots), change face, describe,
  redo; paid ones labelled without numbers (hook-count rule); confirm before any paid action.
- 7f Text panel, Sound panel (reuse `useSounds`; it has its own undo stack, so join it to the editor undo).
- 7g What to film page: dark shot cards from the saved shot list; Like this clips; Film / From phone / From My
  files per shot. "Ask how to film it" box hidden until the brain phase.
- 7h Save (own phase, biggest risk): browser export on phones (turn on iOS Safari after a real encode test passes in
  `browserExportSupported`), background render after edits, wake lock, resumable chunks, share sheet (Post on
  Instagram, Save to phone), server export last resort (it rejects overlays today, export/route.ts:161, fix or
  block). Background render: snapshot id, cancel on edit, drop stale results (export route 74-83). 9a/9b screens.
  Memory: stream output, close frames early.
- Editor tests: every tool through `edit.ts` rules (already covered) plus phone glue tests; undo/redo across tools;
  a 60-clip stress run; trim lengthen back; split then delete; replace keeps text timing; save reuse when unchanged;
  export on/off fallback order; saved run round trip desktop -> phone -> desktop keeps every field.

### Phase 8: brutal final pass

Full matrix on every screen, speed table vs baseline (production build, not next dev), Codex full review of the
branch. Harness seeds demo, sound and export fixtures. Chrome with a Safari user agent cannot prove Safari: a real
iPhone + Android pass by the founder is the release gate before push.

## Risks

- `run-view.tsx` is 3,200 lines: phone code goes in new files (`src/components/phone-*.tsx`), run-view only passes
  props. Keeps desktop safe.
- iOS Safari WebCodecs gaps: feature-test, fall back in this order: in-browser (WebCodecs) -> server export.
- Many `<video>` elements crash phones: images for strips, max 2 videos playing.
- Autoplay with sound is blocked on iPhone: sound only starts inside a tap (existing rule).
- Phase 3 known gap (Codex): the website read started by /start at trial start is invisible to the phone step 1 (no
  client job). Only reachable by going back to step 1 while the first hook is making and the read is still running
  (~30 s window); a description typed then could be overwritten when the read lands. Fix if it shows up: a server
  "reading" mark on the run from continueOnboarding.
