# Project memory

Exploration date: 2026-11-11. Findings concern local source. No financial records or secret values were inspected. Subsequent authorized remote privacy remediations are recorded in the relevant migration notes and roadmap.

## Product and owner intent

The owner accepted the roadmap and instructed development to begin. Priorities remain a compelling public homepage, distinctive useful/enjoyable experience, owner administration alongside personal use, and privacy. See [ROADMAP.md](ROADMAP.md), now Working v6. P0 deliverables are in review; scoped P1 fixes are locally verified. Historical remote privacy remediations and owner admin provisioning are recorded below and in implementation notes.

Control de Gastos Personales began as a replacement for a personal spreadsheet. The owner wants public-use readiness, a critical assessment, coherent identity, and durable development context. PlaENC is the selected working name and the coffee plant the approved logo mark (superseding Concept B on 2026-12-06); legal clearance, final identity, rollout, and business model remain open.

Owner preferences, explicitly requested on 2026-11-11: communicate in Spanglish; write code comments and documentation in English. Product UI remains Spanish unless separately changed.

Confirmed audience: individuals in Colombia, COP, America/Bogota. The owner chose recording/organizing movements as the primary benefit and progressive Gmail/OCR availability after reliability checks. New identity direction: create the product name and logo from scratch, then build a coherent identity around them; assess current colors/type as candidates only. Preferred positioning is “money in context,” with precise, calm, empathetic, nonjudgmental language. A read-only financial assistant is a discovery opportunity, not approved implementation. The owner also approved accounts in other currencies and reviewable cross-currency transfers. On 2026-12-03, the owner confirmed authenticated foreign-currency account creation works. Transaction-level dated COP reference rates and dashboard estimates are implemented and deployed at commit `bf4dacf`; additive schema migration `20261203120000_add_transaction_cop_reference_rates` is applied to the connected Supabase project. The authenticated transaction rate-entry flow has not yet been manually verified. These reference values are estimates and do not establish international accounting support. See [the P0 product brief](product/PRODUCT_BRIEF.md) for decisions D01-D21.

## Effective stack

A bounded hosted SQL probe (`scripts/verify-financial-persistence.sql`) passed sequential trigger, native-currency, duplicate-submission, rollover-assignment and scoped owner-isolation checks using only synthetic financial fixtures. Every write rolled back; follow-up counts found no retained probe accounts, pockets or categories. Auth users were not created or changed. This does not close concurrent-session, Auth/API, export/deletion or complete month-end verification; detailed evidence is in ROADMAP.md.

P2 verification resumed after the owner accepted the current design. `npm run test:unit` discovers all test files under `lib/` and `components/`. The 73-test suite includes actual monthly/category aggregation with synthetic query responses (pagination, review-state/date exclusion, separate USD/COP daily chart values, exclusion of transfers from spending, distinct USDC/COP transfer amounts, daily pocket yield, signed carry, foreign-category de-duplication and single category grouping across multiple locations). The dashboard displays selected-day spending and period budget/spend/available grouped by each original currency; it does not convert those amounts into a combined total. No hosted data or migrations changed. These checks do not establish real database isolation, trigger behavior, concurrency, persisted rollover correctness or authenticated UI behavior; see P2 evidence in ROADMAP.md.

- Next.js App Router: package.json declares ^15.5.21; the installed build identifies 15.5.28. Older documents still say 14.
- React 18.3, strict TypeScript, Tailwind 3.4.
- Supabase Auth/Postgres/RLS with JS and SSR SDKs. Browser, session server, and service-role clients use generated `Database` types. `@supabase/ssr` is pinned to 0.12.7 after 0.5.2 caused `never`-typed query results against the current SDK. Middleware remains untyped because it uses Auth and consent queries only; type inference through this middleware adapter produced query-builder errors with the generated database definition.
- Supabase Auth Site URL is `https://plaenc.vercel.app`, with canonical and legacy login URLs allowlisted. Signup/resend and magic-link sign-in return to canonical `/login`; password recovery returns to `/actualizar-contrasena`. The login screen handles expired links, offers Turnstile-protected resend, password sign-in, passwordless email sign-in, and password recovery. Recovery requires a valid recovery session before password updates. Branded confirmation, magic-link, and recovery email templates are stored in `supabase/templates/` and applied through Supabase CLI. Brevo SMTP delivery and confirmation of the demo alias were verified on 2026-12-05. SMTP credentials are not stored in the repository. Templates use Supabase's `{{ .ConfirmationURL }}` one-click links, so scanners may consume links. New magic-link and recovery flows still require deployed end-to-end verification. Older localhost links cannot be repaired retroactively.
- The latest GitHub Actions run passed all CI checks, including the foundation HTTP scenarios. Scoped npm overrides now address the reviewed development-tool advisories; `npm audit` reports zero vulnerabilities. `next lint` still warns that the command is deprecated and needs migration before Next.js 16.
- Both privileged cron routes fail closed if `CRON_SECRET` is missing and compare bearer credentials with a timing-safe helper. Their error responses no longer return database details; rollover responses expose aggregate counts rather than private account IDs or financial amounts. Gmail OAuth logs contain no raw provider or database errors.
- Admin role enforcement is server-side in `/admin` and `admin_product_event_metrics`; profile RLS permits users to read their own role, with no client role update path. The sole verified Auth user has been promoted through the privileged database process; the account UUID is not stored here. Non-production admin-isolation checks remain pending.
- `docs/SECURITY_THREAT_MODEL.md` records the reviewed boundaries, current controls, and launch blockers. OCR raw text/provider diagnostics are no longer written to new `raw_data`; five historical OCR rows were scrubbed while preserving transaction columns. Backup expiry and migration-ledger reconciliation remain open.
- Self-service account deletion now requires the member's password, Turnstile, and explicit confirmation; server-side logic revokes Gmail OAuth, purges owned financial/support/event data in dependency order, and closes the Auth identity. A pending state restricts routes and supports retry if Auth closure fails. Hosted migrations `20261120060845`, `20261120062012`, and `20261120062146` record the flow and serialize Gmail callbacks. No production account was deleted during implementation. Synthetic-user isolation and provider backup expiry remain unverified.
- `docs/implementation/MIGRATION_RECONCILIATION.md` records the hosted migration ledger, incomplete fresh-install history, and safe P1.2 sequence. The owner requires a zero-cost environment; no paid project or cost quote is authorized. Isolated migration verification must use a demonstrably free/local path or remain deferred.
- A zero-cost local Docker/Postgres probe was performed on 2026-12-05 with synthetic UUID principals; it verified basic RLS read isolation, blocked forged writes, and rolled back all fixture DDL/data. The full local Supabase stack did not start with the available 3.99 GB Docker memory; this is below Supabase's 7 GB recommendation, though the CLI did not confirm an OOM cause. This is not the PlaENC schema or Auth/service-role isolation suite; see `docs/implementation/FOUNDATION_PROGRESS.md`. Keep the local test project isolated from the linked production migrations.
- 2026-12-05 hosted catalog review found 26 public tables with RLS enabled and verified current grants, policies, functions, triggers, object owners, defaults, and migration ledger without querying personal financial rows. Migration `20261205194646_tighten_public_schema_default_privileges` removes unnecessary anonymous and schema-level client privileges and revokes broad defaults for new public tables, sequences, and functions. Future migrations must explicitly grant only required access. Supabase's security advisor still reports leaked-password protection disabled; provider and deployment configuration remain only partially verified. Details and limitations are in `docs/implementation/MIGRATION_RECONCILIATION.md`.
- Vercel: rollover cron on day 1 at 05:00 UTC; Gmail daily at 06:00 UTC.
- The Vercel project is named `plaenc`; both `plaenc.vercel.app` and `control-de-gastos-personales-nine.vercel.app` are verified project aliases. Browser page requests to the old alias redirect to the canonical PlaENC alias, where the existing PlaENC session applies. API paths and public PWA assets remain available on the old alias. Gmail OAuth uses the initiating trusted origin for callback/token exchange; both callback URLs still require registration in Google. Supabase Auth redirect allowlisting remains unverified. On 2026-12-05, the Supabase service-role key, Google OAuth client secret, and Gemini API key were restricted to Vercel Production; `CRON_SECRET` was already Production-only. A Vercel project-level response transform removes `Access-Control-Allow-Origin` from responses; production checks confirmed the header is absent on both aliases for public pages, a static asset, and unauthenticated API responses. Two inspected READY preview deployments predate the secret-scope change and may retain their earlier environment snapshot; Vercel SSO protection is enabled for non-custom deployment domains. See `docs/SECURITY_THREAT_MODEL.md`.
- Gemini extraction through REST; Tesseract.js shared worker/queue; Sharp preprocessing; optional PaddleOCR service.
- Source-level default-off gates now prevent Gemini private-data calls and disable Gmail connect/sync unless `GEMINI_PRIVATE_DATA_PROCESSING_APPROVED=true`; optional PaddleOCR also requires `PADDLEOCR_PRIVATE_DATA_PROCESSING_APPROVED=true`. Production environment values/provider settings were not inspected. Never enable Gemini Free for private financial data; see the privacy map and assistant proposal.
- PWA manifest, icons, service worker, and offline page. This does not provide offline financial editing: the worker only implements a navigation fallback.
- Original verification found public PWA assets redirecting to login (F13). The first P1 delivery corrected exact-path access before session/database work; GET/HEAD and private-path boundaries pass locally. Full installation/offline lifecycle remains unverified.

## Current visual treatment (2026-12-06)

- Shared workspace panels use an asymmetric opacity gradient so each route's coffee-growing watermark is visible through the page surface. Financial inputs remain opaque; important figures retain a readable canvas ground. The visibility was increased after owner feedback that the earlier fade was too subtle.
- The dashboard's foreign-currency accounts appear in a dedicated nested disclosure with a descriptive heading and account count. Assigned categories are shown in both the per-currency overview and each individual account. Each account keeps the period result in its original currency visually primary and presents its COP conversion separately as a dated daily reference estimate. These are presentation changes; financial calculations and stored data are unchanged. See [DESIGN.md](../DESIGN.md).
- The authenticated mobile navigation is `components/SidebarMenu.tsx`; the unused legacy `MobileNav` implementation was removed. The drawer uses the shared navigation list, dynamic viewport sizing, safe-area padding, background scroll lock, focus trapping, Escape/backdrop close, and focus return.
- The drawer overlay is portaled into `document.body` to escape the workspace header's stacking context. The shared shell explicitly preserves sticky-header positioning and elevation. Local Chromium checks at 390×844 and 320×568 used the real React drawer with synthetic workspace content: hit testing confirmed panel/backdrop coverage over elevated content; Escape, backdrop dismissal, focus return, scroll lock/restoration and short-viewport internal scrolling passed. This was not an authenticated production or real-device check.

The dashboard now combines location-category spending distribution and destination detail in `components/dashboard/budget-spending-chart.tsx`, using the existing category-location budget and destination summaries. It compares period budget against confirmed spending, retains zero-spending budgets and unassigned spending, and makes pie selection persistent and keyboard-accessible through category buttons. This grouping uses the category currently assigned to the money's location, rather than historical transaction category labels. Daily expense charts remain transaction-based. No financial formulas or database records were changed. The initial COP summary exposes budget minus spending plus net adjustments separately from monthly income. Primary actions precede the summary; the shared header links to the summary from other routes. Mobile sign-out appears only inside the drawer; desktop sign-out remains in the header, with pending feedback. Local synthetic browser checks and their limits are recorded in [DESIGN.md](../DESIGN.md).

Category creation in budgets and empty transaction onboarding uses `components/categories/CategoryCreator.tsx`: editable examples explain intended use, while custom categories require a name and purpose. `categories.description` is nullable for historical data and constrained to nonblank text of at most 300 characters when present. New form submissions require it; existing categories can add or edit it without changing assignments or money. Migration `20261207002904_add_category_descriptions.sql` was applied to Supabase. Existing owner RLS remains enabled; a rolled-back verification checked owner round-trip, limits and cross-owner isolation (see `scripts/verify-category-descriptions.sql`). Privacy export already selects all category columns, so it includes the purpose. No historical descriptions were fabricated.

## Route map


| Area | Routes | Responsibility |
|---|---|---|
| Public homepage | /inicio | Acquisition page with an illustrative account/pocket/category example |
| Access | /login | Client-side sign-in/sign-up; public supporting content |
| Public information | /terminos, /privacidad, /seguridad, /soporte | Information and support channel |
| Overview | / | Period, metrics, shortcuts, budgets, balances |
| Transactions | /transacciones, /transacciones/nueva, /transacciones/[id] | List, create, edit, delete |
| Capture | /transacciones/ocr | Photo/file extraction producing pending entries |
| Review | /revision | Pending entries, possible duplicates, rollover assignment |
| Planning | /presupuestos/categorias, /presupuestos/bolsillos | Budget views and alert thresholds; no allocation amount editor found |
| Organization | /cuentas, /reglas, /correo | Accounts, wallets, yield, categorization, Gmail, senders |
| Shopping | /mercado | Stores, lists, items, price memory, purchase drafts |
| Account | /configuracion, /consentimiento | Settings placeholder and document renewal |
| Administration | /admin | Roles and aggregate metrics, without intended access to others' finances |
| Private support | /soporte, /admin | Authenticated members submit support/privacy/security requests; own history stays private, while an admin-only inbox exposes only submitted messages |
| Data export | /configuracion, /api/privacy/export | Authenticated JSON export scopes reads to the current member, uses owner-checked RPCs for telemetry/support, excludes Gmail tokens, and returns private no-store headers |

## Data flow and trust boundaries

Interface → session server actions → Supabase/RLS.
Photo/file → preprocessing and extraction → pending transaction → human review → confirmed transaction → financial calculations.
Gmail OAuth/sync → pending transaction → human review.
Service-role cron → global database operations with explicit user filters.

Middleware refreshes sessions and redirects to /login or /consentimiento; APIs are excluded from redirects and must authenticate individually. Protected navigation queries active document versions and acceptances. This file already contained owner changes before the review.

Service role bypasses RLS: check explicit ownership constraints in callbacks and global jobs. A user_id in generated types does not prove deployed policies. Initial account/transaction schema and policies are absent from repository migrations.

## Data model

Generated types now describe 25 public tables and include the support/export RPCs. They represent the expected contract; verify the hosted schema and grants before assuming equivalence.

| Family | Tables | Relationships/use |
|---|---|---|
| Organization | accounts, wallets, categories | Wallets belong to accounts; user ownership |
| Transaction records | transactions, duplicate_review_log | Type, source, status, date, amount, account, wallet, category, review |
| Planning | category_budgets, wallet_budgets, budget_rollover_reviews | Month, allocation, rollover, assignment review |
| Automation | categorization_rules, email_sources, gmail_connections | Rules, monitored senders, server-side OAuth credentials |
| Yield | yield_configs, yield_rates | Account XOR wallet target, activation, E.A. rate history |
| Shopping | stores, shopping_lists, shopping_list_items, price_history, shopping_purchase_drafts, shopping_purchase_draft_lines | Estimates, actual prices, history, consolidation |
| Public foundations and support | user_profiles, document_versions, user_document_acceptances, product_events, support_requests | Role, versioned acceptance, aggregate telemetry, authenticated private support requests |

RPCs include accept_current_documents, admin_product_event_metrics, record_product_event, complete_shopping_list, reopen_shopping_list, create_shopping_purchase_draft, confirm_shopping_purchase, four support functions (submit_support_request, list_my_support_requests, admin_support_requests, admin_reply_support_request), and export_my_product_events.

## Invariants and workflows

- Actual types: Ingreso, Gasto, Transferencia, Ahorro, Inversion. English labels in older documentation are descriptions, not enum values.
- Actual statuses: pendiente_revision, confirmada, duplicado, descartada.
- Sources: manual, ocr, email_webhook, migration.
- Manual entries are confirmed; a submission UUID and unique per-user index reduce duplicate submissions. This is not universal import idempotency.
- Savings uses savings_operation ingreso/retiro only for Ahorro; a versioned constraint enforces this.
- OCR: `lib/actions/ocr.ts` validates the authenticated member's account/pocket, image signature, 4 MB upload size, and 20 MP decoded pixel limit. The browser can resize oversized images. A pending transaction is created before processing and keyed by the existing submission UUID; timeouts therefore leave an editable manual-review item. Server processing is capped at 55 seconds within the route's 60-second Vercel duration. External providers require both a server gate and explicit per-upload consent; personal category names are not sent for OCR. Only the engine and bounded extraction confidence are stored. `/api/ocr` is a legacy response-only path and requires the same explicit consent and Gemini gate.
- Categorization: lib/categorization/match.ts matches rules; review learns from corrected categories. lib/gemini/classify.ts is a stub, but the working adapter is lib/gemini/client.ts. Do not infer that the whole integration is unimplemented from the stub.
- Gmail: OAuth random state/httpOnly cookie and timing-safe comparison; callback uses service role and stores the current cursor. Daily sync field-masks history to message IDs, fetches the `From` header first, and downloads message bodies only for exact normalized allowlisted senders. Pagination, expired-cursor recovery, in-app revocation/disconnection, and rule application during sync were not found.
- Shopping: estimates never become expenses; checked items with actual prices form a draft. The owner-scoped handoff RPC creates the draft and line snapshot atomically, reuses an unchanged open draft, and rejects items already consumed by a confirmed purchase. Confirmation locks the draft and source items, revalidates snapshot and ownership, then relies on the transaction budget/location guards before creating one confirmed COP expense. In the same database transaction, confirmation records each line's actual unit price in price history; list completion/reopening no longer controls that history. Migration `20261205211750_shopping_purchase_integrity` and `20261206124159_shopping_price_memory_on_purchase` are applied to the hosted project. The latter backfilled eligible confirmed purchases and removed lifecycle-based history deletion. Catalog verification confirmed the three RPCs remain `SECURITY DEFINER` with an empty search path and execute access is limited to authenticated plus database service roles. RLS remains enabled, direct authenticated draft writes/list status updates are revoked, and anon cannot execute these RPCs. Synthetic fail-closed ownership checks passed without reading or changing personal rows; full positive-flow/concurrency verification remains open.
- Yield: calculateDailyYield uses opening balance, dated movements, effective annual rates, activation, and rate validity. Distinguish estimates from paid interest.
- Rollover: the cron paginates confirmed movements, includes net savings/transfers and the same estimated-yield calculation used by the dashboard, then commits period budgets, reviews, and category mirrors through one service-role-only transaction. Location categories come from the account/pocket assignment; manual category assignment recalculates the total from assigned reviews atomically. Zero/changed carryovers clear stale reviews and category mirrors. Negative rollover remains disallowed by the schema.
- Consent: login hardcodes document versions; DB owns active versions, a trigger creates profiles/registration acceptances, and an RPC renews acceptance. UI consent routing alone does not enforce acceptance at every API/database mutation.
- Events: migration/RPC/admin view exist; no product-flow instrumentation calls were found.
- Owner administration is an accepted requirement. The sole verified Auth user has been promoted to admin; preserve the full personal workspace and restrict the server-authorized metrics area to approved aggregates. Cross-role isolation and small-cohort safeguards still need verification; admin status does not authorize routine access to others' private financial data.
- Support channel (2026-11-20): `/soporte` requires sign-in to submit and view requests; login safely returns users to the requested local path. The database binds submissions to `auth.uid()`, limits each account to five submissions per 24 hours, and offers owner-only history plus role-checked admin inbox/replies. Direct table privileges are revoked and RLS is enabled without policies; all four `SECURITY DEFINER` RPCs have an empty search path and reject anonymous execution. Privacy text/version is updated. Catalog privileges were checked remotely; synthetic multi-user UI isolation is still unverified.
- Personal export (2026-11-20): `/api/privacy/export` uses the cookie-authenticated Supabase client, explicit owner filters, row pagination, and no-store download headers. Support and product events are read through `auth.uid()` RPCs; shopping purchase lines are filtered by the member's owned draft/list/item IDs. Gmail export includes only the `is_active` flag; OAuth tokens and abuse counters are excluded. The output is not one atomic database snapshot and contains no provider mailbox contents. Self-service account deletion is implemented with ordered data cleanup, Google grant revocation, and retryable Auth closure; synthetic multi-user verification and provider-backup expiry remain open.

## Entry points by change

| Change | Read first |
|---|---|
| Financial balances | lib/data/dashboard.ts, lib/yield-calculation.ts, rollover cron, both budget views |
| Transactions | lib/actions/transactions.ts, review.ts, create/edit forms, ReviewCard |
| Automation | lib/actions/ocr.ts, lib/ocr/*, lib/gemini/client.ts, app/api/gmail/*, lib/gmail/client.ts |
| Shopping | lib/actions/shopping-lists.ts, app/(dashboard)/mercado/*, purchase handoff migration |
| Security | Middleware, Supabase clients, policies/RPCs; verify deployed schema before asserting isolation |
| Design | app/globals.css, tailwind.config.ts, components/ui, SidebarMenu, public/login views |

Compatibility exports are intentional: lib/types/database.types.ts reexports src/types/database.types.ts; lib/supabase/server.ts reexports src/lib/supabase/server.ts. The extra src directory does not itself mean there are two independent implementations.

## Existing design

The application shell, public pages, metadata, favicon, and PWA assets use PlaENC and the owner-approved coffee-plant mark. The interface uses a working pine/moss/paper palette, serif headings, and a self-hosted Manrope body stack. Shared Tailwind colors resolve through CSS tokens, and core financial forms use the common input style. Alerts, review states, errors, and confirmations still need consolidation. See [the current brand draft](brand/plaenc/README.md).

## Verification and unresolved areas

Current delivery: [FOUNDATION_PROGRESS.md](implementation/FOUNDATION_PROGRESS.md) records reproducible local P1 checks and provider privacy gates. Production response checks on 2026-12-05 confirmed no `Access-Control-Allow-Origin` header on public pages, a static asset, and unauthenticated API responses through both aliases; private-page redirects and API errors use `private, no-store`. Authenticated CDN/cache behavior and authenticated export remain unverified. The latest main commit and deployment state are intentionally tracked in GitHub/Vercel rather than hard-coded here. See the roadmap and security threat model for remaining release gates. Original assessment results below remain historical context.

The owner requests scoped Git commits/pushes when appropriate, with English Conventional Commit messages and documented validation. Preserve unrelated changes and shared history.

The initial 2026-11-11 typecheck, yield tests, and production build passed; lint setup was incomplete at that time. CI and later UI review supersede parts of this snapshot. See the implementation records and the dated visual review for current evidence.

The coordinating agent inspected login screenshots at desktop/mobile sizes: no horizontal overflow or captured page errors in those two cases. Public information routes responded successfully. Assessment B found one typography warning; it is not an accessibility verdict. Authenticated flows remain unverified.

Unverified: empty-user setup with accounts/categories, password recovery, two-user isolation, backup restore, actual OAuth/Gemini/Paddle operation, and load capacity. The checked-in CI workflow has passed remotely; passing CI does not establish these end-to-end properties or the absence of external deployment controls.

Keep this document current as evidence changes. Do not include personal account values, tokens, or email contents.
