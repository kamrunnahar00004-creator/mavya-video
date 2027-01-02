# Desktop product plan: the phone flow on the computer (2027-01-02, rev 2 after Codex, APPROVED by founder 2027-01-02)

Founder brief (2027-01-02): "what was agreed and done for the phone, do the same for the laptop too ... the same
marketing brain, the same skills, even very close UI ... the phone is the standard now and much better ... research
the biggest desktop editor or the closest competitor and copy ... same stress test, speed test, bug test, make reels
test." And: "the idea is still the same simplicity and for non-editors really really simple, like how phone is now."

Nothing here is built until the founder says yes. Phone stays exactly as it is.

## 1. What the phone has now (the standard)

Source: `docs/plans/phone-product-2027-01.md`, memory `phone-editor-decisions`, log.md 2027-01-01..02.

- Home: big card for the latest reel (Save to phone) + list; tap any reel opens it.
- 4 steps, one job per screen, top bar with "N of 4": 1 Your app, 2 Pick a viral hook (chips, sort, full-screen
  preview, "Use your own"), 3 AI face (chips, pre-picked last face), 4 Make the hook (confirm, making, done).
- "What are you showing?" before shots when Mavya knows nothing about the product (Phone app / Website / Something
  else / Skip).
- Editor hub: player, play row with undo/redo, simple timeline (hook, shots as dashed slots, text row, sound row),
  tools that change with what is picked:
  - Clip: Replace, Edit (Brightness, Contrast, Color, Warmth, Zoom; Rotate, Fit, Flip), Split, Speed, Delete.
  - Hook: Replace (with "Make it again"), Edit, Speed.
  - Text: edit words, Look (6), Color (8), Font (5), Same look for all, Add text.
  - Sound: viral reel's sound, Upload, From My files, trending-sound tip.
  - Drag the ends to trim (clips and texts); hold and drag to move a clip.
- What to film page (shot cards, Like this, Film / From phone / From My files / Screenshots).
- Screenshots into shots: tap spot, Plain / Phone / Laptop look, no AI.
- Save: browser export with server fallback, Share / Save to phone.
- Copy: 12-year-old words, no dashes, "reel", never "publish-ready"; Auto edit / brain hidden.

## 2. What the computer has now

Screens checked 2027-01-02 at 1440x900 (`DESKTOP=1 bash scripts/browser/phone.sh`):

- Sidebar (Videos, My files, Content calendar, Settings) + video grid with "Next: Sound" badges.
- One reel page with 6 tabs (Your app, Hook, Character, Generate, Demo, Sound), a form on the left, a phone preview on
  the right, a small timeline under the form, "Edit video" opens a second, full editor (`editor-tools.tsx`, 4,300
  lines: layers, keyframes, crop, place presets, cut tool).
- So the computer has two editors and a 6-tab form; the phone has one hub. Different words, different order, more
  to learn. Tap targets under 32 px in the editor (Play 28x28, Cut 50x26, Sound 66x26).

## 3. Research: how the big ones do it on a computer

- CapCut desktop (biggest): 4 fixed zones: media library top left, player center, Inspector top right (shows the
  picked clip's controls), multi-track timeline bottom. Panels stay open at once instead of hiding. Shortcuts:
  Ctrl+B split, Delete, Space play. [capcut.com desktop tutorial]
- Instagram Edits for Mac (Nov 2026, the app our phone copies): same editor idea as the phone app, multi-track
  timeline, direct post to Instagram, 4K export. Mac only, no web. [TechCrunch 2026-11-05]
- Captions web: one editor, "Chat to Edit", phrase-level caption edits; the old separate desktop app was retired
  and everyone moved to one web editor. [captions.ai help]
- Arcads (closest AI-UGC competitor): web only, "New project" > pick actor > script > generate; editing is minimal
  and most teams finish in CapCut. Yorby (closest competitor for app brands): viral library + remix, no real editor
  found. Our edge stays: the demo editing inside the same place.
- Canva: easier for design people, weaker for fast vertical reels.
- OpusClip: video with its words beside it, one timeline, layouts (fit, split, fill) per scene, chat for intent and
  timeline for precision. Simple by design. [opus.pro editor]

Takeaway: the pattern non-editors know on a computer is CapCut's: player in the middle, timeline along the bottom,
the picked thing's controls on the right. That is the phone editor turned sideways: the phone's bottom tool bar
becomes the right panel. Nobody successful keeps two editors (Captions retired theirs).

## 4. The plan in one line

Same flow, same words, same tools as the phone, laid out wide like CapCut's zones: one editor, not two.

## 5. Design (desktop, at least 1024 px wide)

- Home: the phone home widened: big card for the latest reel on the left (play, Save, Share), the list as a grid on
  the right. "New video" stays top right. Same summary fields as phone home.
- Steps 1-4: the phone step screens, centered, max width about 960 px, same top bar ("N of 4", back). Grids get more
  columns (hook grid 4-6 across, face grid 6 across). Full-screen reel preview becomes a centered modal with the
  details beside the video (not a half sheet). The 6-tab bar goes away; Demo and Sound live in the editor like the
  phone.
- Editor (one screen, no "Edit video" second editor):
  - Top bar: back, reel name, undo/redo, Save (same Save screen as phone, as a modal).
  - Center: the player at phone shape, as big as fits, play row under it.
  - Right panel (fixed, about 340 px): what the phone shows in its bottom bar and sheets: nothing picked = Text,
    Sound, What to film, Add clip; a clip = Replace, Edit, Split, Speed, Delete with the Edit sliders shown right
    there (no sheet); hook, text, sound the same as phone. "What are you showing?" and What to film open here too.
  - Bottom: the same timeline as phone (same tiles, dashed empty shots, text row, sound row), full width, bigger.
    Drag ends to trim. Move a clip by mouse drag after a small move threshold (a click still picks; scrubbing and
    trim win near edges; release outside the timeline cancels); touch laptops keep hold.
  - Keyboard: Space play/pause, S or Ctrl+B split, Delete/Backspace delete, Ctrl+Z / Ctrl+Shift+Z (Cmd on Mac),
    arrows step 0.1 s, Alt+arrows move a clip (already built). Shown as hover tips in plain words. Never while typing
    in a text box or on a slider; one action per key press; nothing fires behind an open modal.
  - Drop files anywhere on the editor to fill the next empty shots: LATER, only after drag, trim and move pass
    their tests (Codex).
- My files, Content calendar, Settings: unchanged.
- The old full editor (`editor-tools.tsx`): FOUNDER DECISION (section 8).

### Design principle (founder 2027-01-02)

"Apply the same simple design principle, look at OpusClip or a bigger simpler editor for desktop, brutally test with
impeccable, and it should look like the same app for both mobile and desktop."

- Same app on both: the same colors, font, icons, button shapes, words and order. A person who used the phone knows
  the computer screen at first sight. The phone's dark editor look carries over (today the computer editor is a
  light form: that goes).
- Simple like OpusClip: video in the middle, one timeline, a short list of tools beside it, chat later for the rest
  ("chat is for intent, the timeline is for precision"). No media bin, no track headers, no menus of menus. Extra
  desktop options sit behind one "More" per tool, never on the first screen.
- One job per screen in the steps; in the editor, only what the picked thing can do is shown.
- Words a 12-year-old knows; hover tips in plain words; no dashes.
- Impeccable, every batch: run the impeccable skill (critique + audit, Operate mode) on each new desktop screen at
  1440x900 and 1280x720, side by side with the matching phone screen; fix every finding that breaks "same app" or
  "simple" before the batch is done. D7 runs a full impeccable polish pass on both phone and desktop together.

## 6. Build approach (engineering)

- One editor, one mounted tree, responsive layout (Codex rev 2: two separate shell trees would reset playback,
  undo history and pending edits when the window is resized across the line). `phone-editor.tsx` already holds the
  logic (picks, undo, trim, move, edit, sound, text, screenshots); it gets a wide layout where the same player,
  timeline and tool pieces are placed in CapCut's zones by CSS, not remounted. Same Run model, same run-view
  handlers, same export. Every phone fix works on the computer for free and the reverse.
- Step progression is pulled out of width checks first (Codex: `run-view.tsx` 104, 868-876, 1812, 2020 use width to
  pick the workflow, not just the layout; removing the tabs without that leaves desktop pinned to old steps 5/6).
- Rollout flag: the new desktop flow is behind a flag until D6 passes; the old flow stays live for desktop users
  until then (Codex: D2 would otherwise remove Demo and Sound before D4/D5 replace them).
- Steps and home: same approach, the phone components get a `wide` layout prop or a desktop shell around the same
  pieces; no copy-paste of logic.
- Routing: `usePhoneWidth()` today picks phone vs desktop. New rule: the new flow for everyone; layout by width
  (phone shell under 768 px or coarse pointer short side, desktop shell above). Never switch shells mid-upload
  (existing rule).
- Old data: every existing reel opens in the new editor (same Run). Fields only the old editor can make (layers,
  keyframes, crop boxes, place presets, cut pieces with own looks) keep playing and exporting exactly as now; the new
  editor shows them and never drops them (round-trip test).
- Speed: the old editor pieces (`ClipEditor`, `DemoStep`, `SoundStep`, `VideoEditor`, all from `editor-tools.tsx`,
  imported at `run-view.tsx` 58-63) move off the normal route; check the real downloaded chunks at both widths.
  speed-ab gets an explicit 411 KB ceiling (today it allows before x 1.15 + 40, about 510 KB) and measures the new
  editor's ready time (it clicks "Edit video" today, which goes away).

### Convergence rule (founder 2027-01-02)

"At a later stage the mobile and desktop version should converge. Mostly they need to have the same logic ... the
desktop editor might be more detailed and have much more options but fundamentally they remain same. Fixing one
should fix all." So:

- One logic layer for both: every rule (trim, move, split, speed, edit looks, rotate/fit, text, sound, undo, save,
  export) lives once, in pure modules (`src/lib/edit.ts`, `src/lib/phone-editor.ts` renamed to a shared editor
  module, `src/lib/adjust.ts`, `src/lib/layers.ts`) and one editor component tree. Layout is the only thing that
  differs by width.
- Desktop may add extra options (more detail, keyboard, bigger panels), but only as extra controls on top of the
  same logic, never a second copy of a rule.
- Every bug fix lands in the shared layer and gets one test that runs for both layouts (phone matrix + desktop
  matrix).
- A repo check fails if a rule is duplicated in a layout file (e.g. trim/move math outside the shared modules).

## 7. Batches (same process as phone A-F)

Each batch: repo checks in `npm test`, desktop matrix screenshots, Codex review per commit, log.md entry, speed-ab
for editor/export batches. Commit per batch, push when the batch passes.

- D0 Harness and safety net (before any UI change):
  - `DESKTOP=1` matrix at 1024x768, 1280x720, 1366x768, 1440x900, 1536x864, 1920x1080, 2560x1440, plus the 767/768
    and 1023/1024 edges and browser zoom 125%; the harness checks the real viewport size (it forces 1440x900 today);
    layout checks (no sideways scroll, nothing past edges, no cut words, tap targets >= 32 px); resize during upload,
    during a Fit, during playback and with unsaved edits.
  - Old-reel round-trip fixtures: hook and demo layers, hidden trimmed layers, overlapping video overlays, crop,
    place, rotate, keyframes, piece ids, gaps, speed, volume, sound timing; each through open, an unrelated edit,
    save, reload, Undo/Redo and both export paths, compared by frames.
  - Fix first (bugs Codex found that already touch phone reels made on a computer): Split drops a piece's own look
    and keyframes and splits fitted layers instead of stored ones (`edit.ts` 461-469); Edit writes one value over
    every separately styled piece (`phone-editor.tsx` 447-459); Rotate / Fit / Reset on a custom place or crop
    replace it: make that an explicit, tested rule with Undo and reload.
  - speed-ab: new editor readiness measure, 411 KB ceiling. Baseline numbers.
  - **D0 DONE 2027-01-02** (c2af9a8 fixes, 5f4a5c7 live messy-test fixes, this harness commit). Baseline: computer
    matrix 12 sizes x 7 pages = 0 problems (real size/zoom checked; 78 small-button and 22 cut-word notes, all in the
    old computer screens D2/D4 replace); speed-ab jsKB 410 / ceiling 411, phone editor ready ~360 ms, phone JS 411 KB,
    old full editor ~360 ms; old-reel round trip 8 checks (save check, reload, undo, unrelated phone edits, export
    spec shared by both paths). Deferred on purpose: resize during upload and playback (D4, with desktop drop/upload).
- D1 Home (wide phone home).
- D2 Steps 1-4 wide (replaces the 6 tabs); "What are you showing?".
- D3 Editor made responsive in one tree; step progression pulled out of width checks (no visible change on phone:
  all phone pages must stay 0 problems on 6 sizes).
- D4 Desktop editor shell: player, timeline, right panel, Save modal; every phone tool (A-F) working with mouse and
  keyboard; drop files to fill shots.
- D5 What to film, Screenshots into shots, Sound, Text looks in the right panel.
- D6 Old editor decision applied; old reels round trip; export both paths.
- D7 Final pass: full desktop matrix (every button, 7 sizes + edges), phone matrix again (must still be 0), memory
  (long edit session), speed-ab, 10+ live exports on mavya.app verified by frames (no new paid generation: reuse the
  QA reels; any paid call asks the founder first), keyboard and mouse tests, lint + TypeScript gates, subagent
  review, Codex full review, then flag on for everyone and one report.

## 8. Founder decisions (answered 2027-01-02)

1. Old full editor: (a) remove it once the new one passes D6, the new editor is the only one (simplest, like
   Captions; old reels still open and export the same); (b) keep it behind a small "More tools" link; (c) keep as is.
   Recommend (a) (Codex: two editors means two undo histories and two owners of saving; the rollout flag already
   keeps the old flow safe until the new one is proven).
2. Landing and /start stay frozen (funnel hold): this plan touches only screens after sign-up and card. Confirm.
3. Order: phone stays first; if a phone bug comes in during this work it jumps the queue. Confirm.

Answers (founder 2027-01-02): 1 = (a) yes, remove the old editor once the new one passes every test: "almost make
everything new". 2 = yes, landing and /start stay untouched: "this is all after trial. don't touch that step".
3 = yes, phone bugs first. Also: the timeline line must go anywhere, back and forth (tap the ruler to jump, drag
the line, swipe the clips), on the phone now and on the desktop editor.

## 9. Risks

- `run-view.tsx` (3,400 lines) and `editor-tools.tsx` (4,300) are big: new code goes into new files; run-view only
  passes props.
- Desktop users mid-reel today (both trial users made hooks on 12-31): their reels must open and export the same.
- Old-editor-only features (layers, keyframes, crop) must never be silently lost.
- Speed budget is nearly full (409/411 KB).
- Mouse drag vs hold: the move gesture must not fire on a simple click (pick).

## 10. Codex review (rev 2, 2027-01-02)

Codex agreed with one shared editor and the CapCut-zone layout. Changes taken from its review: one mounted tree
instead of two shells; step progression out of width checks first; rollout flag; old-reel round-trip fixtures and
3 existing bugs fixed in D0; old editor code off the route; speed-ab ceiling and new readiness measure; mouse-move
threshold; keyboard rules; drop-anywhere later; viewport edges and resize tests; recommend removing the old editor
after D6 instead of a 2-week switcher.
