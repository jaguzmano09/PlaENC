# First foundation delivery

Status: Local implementation verified; not deployed by this document.
Business date: 2026-11-11 (America/Bogota).
Scope: P1.7 missing-secret guard and P1.8 public asset routing, advanced while P0 decisions are documented.

## Changes

- lib/supabase/middleware.ts now bypasses session/database work only for the exact public paths /manifest.webmanifest, /sw.js, and /offline.html.
- Existing cookie refresh, public information pages, private routes, and document acceptance behavior are preserved outside that exact allowlist.
- app/api/gmail/sync/route.ts rejects missing CRON_SECRET before authorization comparison or privileged client creation, matching rollover behavior.
- A missing secret returns 500; invalid/missing authorization with a configured secret returns 401.
- scripts/verify-foundation.cjs verifies the production build through actual HTTP responses with synthetic cron configuration and no service-role write key.
- No successful authorized cron request is sent. No remote data/schema/role change is part of verification.

## Evidence

| Check | Result |
|---|---|
| TypeScript | Passed |
| Production build | Passed, Next.js 15.5.28 |
| Existing yield tests | 6/6 passed |
| Foundation HTTP scenarios | 19/19 passed; foundation-verification.json |
| Lint | Incomplete: existing interactive ESLint setup prompt; P1.6 remains open |
| Owned server cleanup | Both verification servers exited |

HTTP checks cover GET and HEAD response status/type and GET contents for each public asset; unauthorized private/admin and asset-prefix paths; missing-secret rejection for both crons; invalid authorization with a synthetic configured secret.

The script uses temporary local ports, a readiness check, bounded request timeouts, and finally-block server cleanup.

## Roadmap and finding status

- P1.8: verified for its scoped asset-access/routing criteria.
- P1.7: missing-secret behavior implemented and verified; broader privileged-error review remains open.
- F06: local missing-secret issue corrected; production configuration and deployed behavior are not independently verified.
- F13: local unauthenticated asset redirect corrected; complete installation/update/offline/sign-out lifecycle remains P7.7.
- P1 as a whole remains in progress; baseline, isolation, CI, role provisioning, and privacy threat-model gates are not complete.

Historical assessment files remain unchanged so the original findings stay traceable. This document records remediation status instead of rewriting past evidence.

## Documentation and sources

The functional specification and README describe the new behavior and reproducible checks. Next.js documents middleware early continuation in its [version 15 reference](https://nextjs.org/docs/15/app/api-reference/file-conventions/middleware). Scheduled endpoint authentication is described in [Vercel's cron management documentation](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

No financial calculation semantics, visual identity, or administrative privileges changed in this delivery.

## Local zero-cost isolation probe — 2026-12-05

Docker Desktop was started and a separate local Supabase/Postgres project was initialized outside the repository's migration directory. Only its local Postgres container was left running; production credentials, hosted data, and repository migrations were not used. A transaction-scoped probe used two synthetic UUID principals with the local `auth.uid()` function and an owner-only RLS policy.

- User A and User B each observed only their own row.
- User A could not insert a row owned by User B or reassign A's row to B.
- The probe transaction rolled back; a follow-up catalog query confirmed its temporary table no longer exists.

This proves that the local database engine is usable without cloud spend and that the test pattern exercises RLS. It does not test PlaENC's deployed policies, application Auth flow, grants, service-role behavior, foreign-key ownership, RPCs, or transaction/transfer behavior. No app migration history or financial data was loaded. P1.3/P1.4 remain open until the reviewed schema baseline is available locally and synthetic Auth-level isolation cases cover the actual application.

## Local stack capacity follow-up — 2026-12-05

The isolated project's `supabase start` was retried with CLI versions 3.1.0 and 3.5.0. Both returned only `DB_URL`; Docker retained only the healthy local Postgres container and stopped the other services. Docker reports 3.99 GB of available memory. Supabase's current CLI reference recommends at least 7 GB to start the full stack ([CLI `start` reference](https://supabase.com/docs/reference/cli/supabase-start)). Insufficient memory is a plausible explanation, but the CLI emitted no explicit OOM error and Docker did not mark Postgres as OOM-killed, so the cause is not confirmed.

Auth/API-level isolation cannot proceed in this environment as configured. Do not treat the generic Postgres probe above as P1.3/P1.4 completion. The temporary local Postgres container was stopped after diagnosis; it contains no application schema or retained probe rows. No hosted project, production data, repository migration history, or paid resource was used.

## Follow-up privacy gate — 2026-11-13

Source review found Gemini calls could send receipt images, extracted text, and allowlisted email bodies to Google, while an optional configured PaddleOCR endpoint could receive receipt images. Production provider configuration and approval were not verified. The owner has not approved external processing of personal financial data, and the project is constrained to free resources.

- Added a default-off server-side approval gate before Gemini requests. Gmail connect and cron sync are unavailable while the gate is off; the Gmail page explains the paused state.
- Configured PaddleOCR now requires a separate default-off approval flag as well as its endpoint URL.
- No environment variables, Supabase data, or provider configuration were changed. No outbound provider request was made.
- Do not enable Gemini Free for personal financial data; see [FINANCIAL_ASSISTANT_PROPOSAL.md](../product/FINANCIAL_ASSISTANT_PROPOSAL.md) and [PRIVACY_DATA_MAP.md](../product/PRIVACY_DATA_MAP.md).
- Validation limitation: `npm.cmd run typecheck` is currently blocked by stale generated `.next/types/app/api/visual-auth-status/route.ts` references to a missing `app/api/visual-auth-status/route.js`. It did not report an error in the edited application source. No tests or build were run.

This follow-up is a local source change only. It does not establish production flag state, provider approval, or deployment. Provider disclosure, retention, deletion, and release decisions remain open under P0.8/P6.
