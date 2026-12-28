# Mavya: rules for every agent (Claude Code builds, Codex reviews)

mavya.app turns an app link into a short promo reel: pick a viral hook, an AI person remakes it (Kling via fal),
Mavya writes the demo, the user edits and exports. Live product with paying users. The app must keep working.

## Stack and commands
- Next.js 16 (App Router, see the block at the end), Supabase (auth + Postgres, `supabase/migrations`), Stripe
  (subscriptions, 3-day trial), Vercel (auto-deploys on push to main; crons in `vercel.json`), Render export worker
  in `render/` (does NOT auto-deploy: trigger it through the Render API after changes there).
- `npm test`: every `scripts/*-checks.*` file except the stale ones listed in `scripts/repo-setup-checks.cjs`
  (being repaired, see `docs/reviews/2026-12-24-codex-audit.md`). Must pass before any push. A new check file must
  be added to `npm test` (repo-setup-checks fails otherwise).
- `npm run lint`, `npx tsc --noEmit`: clean before any push.
- `npm run test:browser`: browser checks (`scripts/browser/`).
- Editor or export changes: `bash scripts/browser/speed-ab.sh <commit before>` must say no slowdown.
- `npm run funnel`: read-only signups to paid by source / campaign / ad.
- Secrets live in `.env.local` (never committed). Scripts read it with `node --env-file=.env.local`.

## Hard rules
These override every skill in `.claude/skills/`. Skills may name paid tools (Veo, HeyGen, Runway, Higgsfield, ...):
that is reference only, never permission to call them.

1. **No paid call without the founder's yes, each time**: fal / Kling / Gemini / any model API, Stripe writes,
   emails to users, Meta changes, Supabase add-ons. Read-only Stripe, Supabase, R2 and Clarity are fine.
   Only the founder runs SQL against production.
2. **Never print, log or commit secrets** (Supabase service key, Stripe keys, fal, Gemini, Resend, Meta, R2, Render).
   Mask user and founder emails (`ste***`).
3. **Every bug fix or change gets a test** in `scripts/*-checks.*`, wired into `npm test`. It must fail without the fix.
4. **Never slower**: no change may add time to hook generation, page load, editor or export.
5. **Codex verifies before push** (see Partner protocol). Real issues get fixed or answered, never ignored.
6. **Copy rules** (all UI and marketing text): plain words a 12-year-old gets; no em or en dashes; never
   "publish-ready"; no hook counts; never claim a hook exists before it is made; ad-safe (no "steal", no promised results).
   New user-facing copy is discussed with the founder before it ships.
7. **Marketing follows `docs/marketing-brain/playbook.md`** (hard rule): read `start-here.md` first; every belief is a
   hypothesis logged in `log.md` before the test; save what worked and what failed.
   **Every major change is logged permanently in `docs/marketing-brain/log.md`** (founder 2026-12-28) and pushed:
   anything that changes what a visitor, user or buyer sees or receives (landing, /start, card screen, checkout,
   emails, prices, ads, budget). One line: date, commit, what changed, why, and how it will be judged.
8. Don't commit local demo pages (`src/app/design-demo`, `public/design-demo`, `public/phone-demo`) or `founder/`.
9. Hooks stay on Kling via fal. Never Higgsfield, never another video model without the founder's yes.
11. Never save or print raw browser console output, logs or page dumps without masking emails and tokens.
10. Ask before building anything the founder phrased as a question. Small, reversible fixes: just do them.

## Partner protocol (Claude + Codex)
- Claude Code writes the change and its test.
- Codex reviews read-only before push: `bash scripts/codex-review.sh "<what changed and what to check>"`.
  Codex reads this file too: review for real bugs, security, broken rules above. No style nits.
- Claude fixes what Codex finds, or answers why it is not a bug, then pushes.
- Big audits: Codex read-only, report saved under `docs/reviews/` with the date.

## Where things are
- `src/app`: routes (`(app)` = signed-in app, `api/` = server routes, `api/internal/` = cron jobs).
- `src/lib`: shared logic (`src/lib/server` = server only). Plans and limits live in code; never retype them.
- `src/lib/script-rules.ts`: script-writing rules, added only with the founder's yes.
- `docs/marketing-brain/`: marketing source of truth. `docs/reviews/`: dated audits.
- `.claude/skills/`: agent skills (marketing, copy, design, React, Supabase, testing, security).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
