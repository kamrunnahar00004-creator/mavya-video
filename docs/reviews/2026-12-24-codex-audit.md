<!-- Codex gpt-6.3-astra read-only audit, 2026-12-24. Findings marked unverified were not checked. -->
# Mavya — engineering audit

**Verdict:** The biggest risk is shipping changes without proving that the business-critical paths still work. Fix that before restructuring the application.

Read-only inspection of the current working tree, including uncommitted changes. No files changed. Test execution, deployed configuration, production data and infrastructure settings **unverified**.

## 1. Security — ranked by impact

| Priority | Finding |
|---|---|
| P1 | **Storage abuse.** `src/app/api/uploads/route.ts:21–24`, `src/lib/server/uploads.ts:7–12` enforce individual file limits but no aggregate account quota or reservation rate limit. A paying account can repeatedly reserve 300 MB uploads. |
| P1 | **Upload validation trusts metadata.** `src/lib/server/uploads.ts:18–20` checks declared MIME and size, not actual file contents. Validate container signatures and decode limits before publishing media. |
| P1 | **Worker SSRF exposure.** `render/server.mjs:81–83`, `render/limits.mjs:13–16` accept arbitrary HTTPS hosts and follow redirects. Restrict input/output origins to configured storage hosts. Worker authentication exists at `render/server.mjs:33–36`. Direct public exploitability **unverified**. |
| P2 | **Authorization depends heavily on application code.** `src/lib/supabase/server.ts:48–52`, `src/lib/supabase/session.ts:48–55` use privileged credentials and centralized plan gates. Require cross-account integration tests for every privileged operation. Deployed RLS **unverified**. |
| P2 | **Public catalog has no application rate limit.** `src/app/api/start/hooks/route.ts:13–32` queries and signs the catalog on cache misses. Preserve anonymous access and add edge abuse protection. Existing edge limits **unverified**. |
| P2 | **Secret hygiene.** `.gitignore:33–35` excludes environment files, but `.env.local.bak-20261115` exists locally. Remove redundant plaintext backups after confirming secure recovery. Git history and deployed secrets **unverified**. |

- Stripe signature verification exists at `src/app/api/stripe/webhook/route.ts:18–25`, using the raw body. No missing verification found.
- No confirmed unauthenticated privileged route found in the inspected paths. Full route-by-route authorization coverage **unverified**.

## 2. Correctness — five highest-risk production failures

1. **Paid customer gets no hook.** `src/lib/server/onboarding.ts:175–190` can return without reserving generation, while `src/app/api/stripe/webhook/route.ts:103–107` acknowledges delivery. Persist repairable onboarding state and alert on missing reservations.
2. **Transient storage failure destroys an export.** `src/lib/server/export-jobs.ts:30–34` converts a failed header read into invalid media and deletes staging. Separate retryable network errors from definitive rejection.
3. **Queued previews outlive signed URLs.** `src/lib/server/previews.ts:131–133` signs for roughly one hour, while `render/server.mjs:259–267,300` permits six-hour retention and 200 queued previews. Refresh credentials or reject work that cannot start in time.
4. **Editor changes overwritten during asynchronous updates.** `src/components/run-view.tsx:264–299,362–397` coordinates timers, pending saves and incoming state. Actual data loss **unverified**. Test delayed responses, conflicting tabs and navigation.
5. **Export recovery crosses multiple execution environments.** `src/lib/server/export-jobs.ts:123–159`, `render/server.mjs:29–31` coordinate browser, Vercel and volatile Render state. Test worker restarts, duplicate dispatch and late completion.

## 3. Code health

- `src/components/editor-tools.tsx` **4,295 lines**, `src/components/run-view.tsx` **3,205 lines**. These are the highest-risk files for two agents making overlapping changes. Extract one behavior per PR after characterization tests.
- `src/lib/browser-export.ts`, `render/render.mjs`, `src/lib/server/fast-export.ts` implement overlapping rendering behavior. Establish shared fixtures and output tolerances before consolidating anything.
- `src/lib/server/store.ts` mixes persistence concerns. Separate local/cloud adapters behind existing interfaces incrementally.
- `render/server.mjs:274` hardcodes output dimensions. Derive them from `render/constraints.json`. Remove contradictory protocol commentary in `src/lib/server/export-jobs.ts:148–149`.
- Dead production code **unverified**. Run Knip with explicit Next.js, worker and script entry points before deleting candidates.

## 4. Tests — the most important finding

- `package.json:15` chains **80 commands**, but **17 of 91 root `.cjs` check scripts are absent from that command list**, including `billing-sql-checks.cjs`, `generation-sql-checks.cjs`, `deletion-checks.cjs`, `network-checks.cjs` and `render-admission-checks.cjs`. Investigate and restore coverage deliberately.
- `scripts/start-flow-checks.cjs:267–312` asserts source formatting and implementation details with regex. These checks can pass while the user journey fails.
- Adopt **node:test** incrementally for backend contracts and **Playwright** for browser behavior. Keep existing checks during migration. Skip Vitest unless component testing warrants it.
- `scripts/browser/run.sh:1–22` requires WSL/Windows Chrome and disables accounts. Add portable Linux CI with isolated Supabase, Stripe test mode, deterministic AI fixtures and a disposable worker.
- Required journey — signup → `/start` → checkout → signed webhook → exactly one hook → editor save/reload → export → decode MP4 and verify duration, dimensions and audio.
- Repeat with duplicate/out-of-order webhooks, closed checkout tab, expired sessions, cross-account access, failed uploads and worker termination.

## 5. Repository hygiene

- **No `.github/workflows/` present.** Add Node 22 CI running clean installs, `tsc --noEmit`, ESLint, checks, production build, SQL integration and browser smoke tests. Install worker dependencies separately.
- Replace boilerplate `README.md` with setup, environment matrix, architecture, development fixtures, deployment order, rollback and incident procedures.
- Extend `AGENTS.md` with ownership boundaries, payment/export invariants, migration rules, required evidence and the Claude-builds/Codex-reviews workflow. Preserve the Next.js instructions.
- `docs/` already has 68 staged deletions across the repository. Review those separately. Archive historical screenshots, dated reports and `docs/onboarding-phone-final-2026-12-12*`.
- Move untracked `founder/` to private business storage. Remove untracked `public/design-demo/` and `src/app/design-demo/` from the deployable tree after checking dependencies.
- Archive `scripts/runway-*`, `scripts/fal-*`, dated audit instrumentation and superseded `measure-*`/`verify-*` experiments after confirming usage. Keep operational utilities documented.
- Add lightweight pre-push typechecking and fast tests, secret scanning, dependency updates and alerting for failed billing, generation and export recovery.

## 6. Two-week plan — strict priority order

| # | Day | Change |
|---|---|---|
| 1 | 1 | Establish CI and record the existing failure baseline. |
| 2 | 2 | Inventory every check, restore omitted critical suites and introduce `node:test`. |
| 3 | 3 | Run migrations against disposable PostgreSQL and test tenant isolation. |
| 4 | 4 | Add Stripe replay, checkout recovery and exactly-once onboarding tests. |
| 5 | 5 | Add portable Playwright coverage for the complete customer journey. |
| 6 | 6 | Fix transient export rejection and test worker restart recovery. |
| 7 | 7 | Add upload quotas, content validation and worker origin restrictions. |
| 8 | 8 | Add structured failure alerts, job-age monitoring and recovery runbooks. |
| 9 | 9 | Clean repository boundaries, README, AGENTS and pre-push tooling. |
| 10 | 10 | Extract one tested editor responsibility and verify identical behavior. |

**Operating rule:** Claude implements small, independently reversible changes. Codex reviews the diff, failure paths and test evidence independently. CI gates every merge. Defer architectural rewrites until the entire paid customer journey is reproducible automatically.
