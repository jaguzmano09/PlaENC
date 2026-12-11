# Public-readiness roadmap

Status: Working v11 — P0 decisions remain partially recorded; P1 privacy/schema isolation gates and P2 financial correctness remain open. P2 application-aggregation verification is in progress. New owner-approved discovery scope: first-use UX, flexible recurring-payment tracking, and an incrementally integrated read-only investment portfolio. Provider/MCP selection, cost, coverage, and personal-data approval remain open.
Prepared from the 2026-11-11 repository assessment.
Execution began after the owner's instruction to start development. This document records scope and evidence; it does not by itself authorize deployments, destructive migration execution, or changes to real financial data.

## Purpose and source documents

Turn the critical review into an actionable sequence for updating, repairing, redesigning, and operating the platform as a public product.

This document is the execution-planning reference. PROJECT_CONTEXT.md records the current implementation; PLATFORM_REVIEW_2026-11-11.md contains evidence and findings F01–F13; PUBLIC_RELEASE_PLAN.md explains the proposed product direction. Update these together when decisions or verified behavior change.

Governing principle: **every figure explainable, every automation reviewable, and every screen clear about the next decision**.

The target is a coherent, trustworthy first public version. Completion means meeting explicit release gates, not promising a permanently perfect product.

## Owner-confirmed requirements

The owner accepted the overall roadmap direction and added these requirements:

1. The public homepage must attract prospective customers immediately, explain what the platform does, and provide a compelling route into the product.
2. Identity must be distinctive and deeply connected to an experience that works well and is enjoyable to use. Naming and decoration alone do not meet this requirement.
3. The owner's account must retain all ordinary personal-account capabilities and also have an administrative area for product and operational metrics.
4. Privacy is a first-class priority because the platform handles personal financial information. Apply it throughout discovery, architecture, design, analytics, support, and release.

These are accepted planning requirements, not evidence of implemented features. The owner account has now been provisioned as admin through the trusted process in [ADMIN_ACCESS.md](ADMIN_ACCESS.md). Public positioning, final identity, and metric definitions still need specification.

The administrative boundary is deliberate: an elevated product role does not grant routine access to another person's transactions, balances, receipts, email contents, or integration credentials. The owner's personal financial workspace remains isolated under the same ownership rules as any ordinary account.

## How to read and track the roadmap

- Checkboxes record completion only after acceptance evidence is attached. Current task status and implementation scope are recorded below; no overall phase is complete merely because some tasks are checked.
- Dependencies govern implementation order. Discovery, documentation, and design exploration can overlap with technical work.
- An existing implementation is not automatically a completed roadmap task: verification is part of the work.
- Record owner decisions separately from implementation recommendations.
- Keep unresolved owner decisions in the register below. Do not treat a recommendation as approval; when the owner answers, update the decision log and perform the dependent roadmap work.
- Do not schedule dates until scope, available capacity, and unknowns are resolved. No duration or budget commitment is implied.
- Use task IDs when giving feedback, for example: P4.2 or P6.3.
- Each implementation task should eventually link its issue/PR, evidence, and any remaining limitation. Do not fabricate those links now.

| Phase | Main outcome | Depends on | Initial status |
|---|---|---|---|
| P0. Product definition | Agreed audience, core job, scope, and financial vocabulary | Remaining detailed owner decisions | In review |
| P1. Technical and privacy foundation | Reproducible setup, verifiable isolation, dependable checks | P0 scope; inspection can start independently | In progress: scoped initial fixes verified |
| P2. Financial correctness | One consistent model for balances, budgets, transfers, and closing | P1 test environment; P0 financial decisions | In progress: synthetic application aggregation checks |
| P3. Access and first use | A new user completes the core journey unaided | P1, P2 core rules | Draft |
| P4. Brand and design system | Distinctive identity, public-homepage concept, information architecture, and reusable patterns | P0; informed by P2/P3 | Owner accepted current design; legal and release checks remain |
| P5. Core experience redesign | Compelling public homepage and complete, accessible desktop/mobile financial workflows | P2, P3, P4 | Draft |
| P6. Reliable optional features | Safe, measured Gmail/OCR and coherent shopping/yield workflows | P1, P2; P4/P5 patterns | Draft |
| P7. Public operations | Private product administration, aggregate metrics, user controls, support, recovery, and PWA verification | P1 and implemented release scope | Draft |
| P8. Controlled public release and expansion | Evidence-based decision to open and expand access | Release gate below | Draft |

P6 may run as separate feature work. Gmail/OCR can remain unavailable in a public release until their gates are met, with their status clearly explained. Existing personal-use data and workflows require an explicit compatibility plan.

Privacy is a gate in every phase, not work postponed until P7. Homepage and brand discovery can begin alongside P1/P2; final public claims and implementation must match verified product capabilities.

## P0. Define the product and agree on scope

Objective: decide who this is for and what success looks like before fixing the final brand or expanding features.

### Tasks

- [x] P0.1 — Owner confirmed personal finances in Colombia, COP, and America/Bogota. Evidence: PRODUCT_BRIEF.md decision D01.
- [x] P0.2 — Owner selected recording and organizing movements as the primary benefit. Evidence: PRODUCT_BRIEF.md decision D02.
- [ ] P0.3 — Define public-release scope and readiness. Progress: owner says the product is beyond beta terminology and considers its existing features part of the product, subject to improvement; Gmail/OCR remain progressively available. Readiness gates still need verification.
- [ ] P0.4 — Agree on financial definitions: opening balance, budget allocation, available budget, transfer, estimated yield, and paid interest. Progress: owner confirmed transfers, savings as purpose-named pockets (no savings transaction type), and that category budget is funded by income assigned to a category at a specific account/pocket (D13–D16). Accounts without pockets have one category; accounts with pockets have no account category and each pocket has its own. Categories can only be assigned through transactions. Income assigns a missing category, transfers inherit or assign endpoint categories, and expenses inherit the location category and require a funded monthly location budget. Opening-balance/history cutoff, provider-specific yield terms, rounding, and next-month overspend handling remain open. Concrete current mismatches are recorded in [FINANCIAL_MODEL_PROPOSAL.md](product/FINANCIAL_MODEL_PROPOSAL.md).
- [ ] P0.5 — Decide what to preserve from the current identity and workflow. Progress: owner selected PlaENC and the coffee-plant mark, superseding Concept B. The owner accepted the current identity and design for continued roadmap work. Tone should be financially precise, calm, and empathetic. Legal clearance and public rollout remain for review. See [BRAND_DISCOVERY.md](product/BRAND_DISCOVERY.md).
- [ ] P0.6 — Identify operating constraints: maintenance capacity, support ownership, provider costs, and public access. Progress: this is a solo personal project; the owner confirmed a zero-cost constraint for now, so use free plans/resources only and do not create billable services. Support ownership and public access model remain open.
- [x] P0.7 — Define three connected journeys: a visitor discovering the public homepage, a member managing personal finances, and the owner inspecting product metrics. Owner accepted the proposed journeys and next actions in [PRODUCT_BRIEF.md](product/PRODUCT_BRIEF.md); visual flows and implementation remain in later phases.
- [ ] P0.8 — Record privacy commitments and an initial data inventory: collection purpose, minimum necessary fields, provider access, retention, deletion, and permitted administrative visibility. Source contains Gemini and optional PaddleOCR outbound integrations; neither is approved/configuration-verified for personal financial processing. Source-level default-off gates are in place. Provider policy, deployed configuration, retention, and deletion remain unverified.

### Deliverables and exit criteria

An owner-reviewed product brief, financial glossary, scope matrix, and decision log. The first successful user journey is explicit. Record unresolved decisions rather than silently choosing them.

Primary inputs: F03, F08, F09 and the experience/identity assessment.

Prepared deliverables: [product brief and decision log](product/PRODUCT_BRIEF.md), [financial glossary/model proposal](product/FINANCIAL_MODEL_PROPOSAL.md), and [privacy data inventory](product/PRIVACY_DATA_MAP.md). D03 confirms progressive Gmail/OCR availability; remaining scope classifications, financial semantics, final brand system, and operating limits remain in review.

### Pending owner decisions to resume later

This register preserves the questions that need the owner's judgment. Continue independent implementation and research while these remain open; before dependent product decisions or external-cost actions, return to the relevant item and record the answer in the product brief.

| Roadmap item | Owner decision still needed | Follow-up action after the decision |
|---|---|---|
| P0.3 | Agree which existing capabilities are ready for public access and what improvements are release gates; no beta framing or feature removal is implied. Gmail/OCR remain progressive. | Keep all existing features in scope while verifying their individual readiness; communicate availability accurately. |
| P0.4 | Category+location budget and transfer reallocation are confirmed in D16. Accounts without pockets own one category; every pocket in a pocketed account has its own category. Transfers inherit the assigned endpoint categories and allow inline assignment only when an endpoint has none. Define opening-balance/history cutoff, provider-specific yield posting/day-count, rounding, and whether overspend affects the following month's allocation. | Finalize remaining details in the financial glossary, then reconcile calculations across views and preserve compatibility with existing records. |
| P0.5 | PlaENC and the coffee-plant mark are approved; the current visual implementation is owner-accepted. Legal clearance, public claims and rollout remain open. | Refine and validate the selected identity; map metadata/assets migration only after final approval. |
| P0.6 | Zero-cost/free-tier-only operation is confirmed for now. Support/maintenance ownership and public access remain undecided. | Design around free resources; identify any limits before depending on a provider. Decide support and public access before opening registration. |
| P0.8 | Gemini and configurable PaddleOCR exist in source but are not approved/configuration-verified providers. Default-off source gates are implemented; production flags are unknown. Google Gemini Free must not process personal financial data under its current data-use terms. Define data, purpose, retention/deletion, region/access, user disclosure/consent, backup expiry, export/deletion, and minimum metric cohort policies. | Keep gates off until provider review; document truthful processing and user controls; define retention, deletion, and metric thresholds. See PRIVACY_DATA_MAP.md and SECURITY_THREAT_MODEL.md. |
| P1.3 | The owner requires free-tier-only work. Do not seek cost quotes or create paid resources. | Continue looking for an isolated local/free test path. If none meets the isolation criteria, defer P1.3/P1.4 and record which checks remain unverified. |

The owner is currently an individual project owner and has confirmed free-tier-only operation for now. Do not seek a paid quote or create a billable resource. Investigate a local/free isolated test path first; if the path cannot meet isolation requirements at zero cost, record the limitation and defer those environment-dependent checks until the owner changes this constraint.

## P1. Make the foundation reproducible and private

Objective: establish a safe environment in which fixes can be implemented and demonstrated.

### Tasks

- [ ] P1.1 — Inventory the actual schema, RLS policies, grants, functions, triggers, and deployment configuration through authorized inspection. Progress: the 2026-12-05 catalog audit verified the hosted public tables/RLS, policies, grants, functions, triggers, owners, defaults, and migration ledger without querying personal financial rows. Migration `20261205194646_tighten_public_schema_default_privileges` closes excess API grants/defaults and was verified remotely. Vercel now targets the Supabase service-role key, Google OAuth client secret, and Gemini API key to Production only; two previously deployed READY previews remain to be removed or redeployed. The connected Vercel MCP has no deployment-removal action, and the local CLI is not linked to this project. The Auth advisor still reports leaked-password protection disabled; actual Auth rate-limit values are also unverified because the connected Supabase MCP does not expose the Auth Management API configuration. Evidence: [migration reconciliation inventory](implementation/MIGRATION_RECONCILIATION.md) and [security threat model](SECURITY_THREAT_MODEL.md).
- [ ] P1.2 — Produce a schema-only installation baseline and a safe upgrade path. Progress: [migration reconciliation inventory](implementation/MIGRATION_RECONCILIATION.md) records two finance migrations applied to the previously empty hosted ledger, incomplete local bootstrap history, older direct privacy changes, and data-specific migrations that must not be replayed. Baseline generation/adoption stays blocked on a clean comparison project; do not repair historical production ledger entries by replaying old SQL.
- [ ] P1.3 — Create an isolated test environment with synthetic users A/B and nonfinancial production-independent data. The owner requires a zero-cost path; no paid project or cost quote is authorized. Progress: a transaction-scoped synthetic RLS probe confirmed the database-engine policy pattern, but it is not a PlaENC isolation test. Local Supabase CLI 3.1.0 and 3.5.0 both left only Postgres running; Docker exposes 3.99 GB memory, below Supabase's current 7 GB recommendation for the full stack. The CLI gave no explicit OOM error, so resource shortage is suspected but unconfirmed. Auth/API, service-role, and full multi-user acceptance remain unverified. Evidence and local limits: [foundation progress](implementation/FOUNDATION_PROGRESS.md).
- [ ] P1.4 — Verify ownership across reads, writes, foreign references, RPCs, normal/admin/anonymous actors, and service-role operations.
- [x] P1.5 — Align the cookie-backed session client with generated `Database` types and retain the intentional compatibility reexport. Pin `@supabase/ssr` 0.12.7: the previous 0.5.2 wrapper failed to infer the current generated schema and produced `never` query results. Strict typing exposed and resolved stale form/query/RPC assumptions; the middleware keeps an untyped client because its auth and consent queries fail type inference through the middleware adapter. Verification: `npm run typecheck` and production build pass.
- [x] P1.6 — Configure noninteractive lint and CI for typecheck, appropriate tests, and production build. Review dependency/security configuration without automatic unscoped upgrades. GitHub Actions runs 5, 6, 8, 9, and 11 passed lint, typecheck, unit tests, production build, and foundation scenarios. A scoped override fixes the affected `minimatch` and `postcss-selector-parser` branches; `npm audit` now reports zero vulnerabilities. `next lint` still emits its Next.js 16 deprecation warning and should be migrated before upgrading Next.js.
- [x] P1.7 — Make cron authentication fail closed when configuration is absent and review privileged-route errors. Both cron endpoints reject missing configuration with 503 and invalid credentials with 401; bearer comparison uses a shared timing-safe helper. Rollover and Gmail sync return generic server errors, and rollover success returns aggregate counts without account IDs or amounts. Gmail OAuth callback logs only a fixed message; OCR provider failures remain generic. Verification: typecheck, lint, production build, 19 foundation HTTP scenarios, and GitHub Actions runs 8, 9, and 11 pass.
- [x] P1.8 — Correct public routing for manifest, service-worker script, and offline document. GET/HEAD access, content types, and protection of private/asset-prefix routes verified against the local production build. Evidence: FOUNDATION_PROGRESS.md and 19 HTTP scenarios.
- [ ] P1.9 — Specify and verify server-managed administrative permissions and a trusted provisioning/revocation process. The owner account was verified as the sole Auth user and promoted through the privileged database process. Hosted metadata confirms the admin RPC is `SECURITY DEFINER` with an empty `search_path`, callable by authenticated users only, and profile RLS is enabled. `docs/ADMIN_ACCESS.md` defines provisioning and revocation. Non-production cross-role checks remain pending under P1.3/P1.4.
- [ ] P1.10 — Threat-model the personal workspace, admin area, telemetry, logs, caches, exports, and provider connections. The initial review is recorded in [SECURITY_THREAT_MODEL.md](SECURITY_THREAT_MODEL.md); five historical OCR payloads were scrubbed without changing transaction columns, new OCR rows retain only the engine, Gemini keys no longer appear in URLs, and privileged cron output is minimized. Gmail now fetches bodies only after exact sender allowlisting, although its OAuth scope remains broad. Migration `20261120034701_harden_public_function_search_paths` fixed twelve mutable function paths and was verified in the live catalog. Production HTTP checks confirm unauthenticated private-page redirects and API errors use `private, no-store`; a Vercel project-level response transform removes `Access-Control-Allow-Origin`, verified on both production aliases for pages, a static asset, and APIs. Vercel production secrets were removed from future Preview deployments; two existing protected previews still require redeployment or retirement to remove their prior snapshots. Minimum cohort suppression requires a reviewed database-function change and remains deferred with migrations. Other blockers include backup expiry, provider privacy/retention review, and non-production isolation. Supabase leaked-password protection is unavailable on the current free plan; Auth rate-limit values remain unverified. Administrative access to financial records is not present in the reviewed page or aggregate RPC.

### Deliverables and exit criteria

A clean isolated installation and safe upgrade rehearsal; negative A/B ownership tests including admin-to-user financial access; documented service-role boundaries; verified role grant/revocation and self-promotion rejection; passing noninteractive checks; missing-secret rejection; public PWA asset requests no longer redirect to login.

Primary findings: F01, F06, F07, F13. Supporting work: F10, F12.

## P2. Establish financial correctness

Objective: make every displayed amount follow the same agreed rules.

### Tasks

- [ ] P2.1 — Translate the P0 glossary into a table of effects for each transaction type, status, source/destination, category/location budget, yield, and rollover. Progress: owner-confirmed transfer behavior, including required source/destination categories and allocation movement, and source-review gaps are recorded in [FINANCIAL_MODEL_PROPOSAL.md](product/FINANCIAL_MODEL_PROPOSAL.md); opening-balance/history cutoff, product-specific yield details, rounding, and overspend recovery remain to define.
- [ ] P2.2 — Implement source/destination transfers between owned accounts/pockets; both actual balances and the selected source/destination category allocations update as one internal movement, with atomic persistence and retry safety. Consolidated balances and total allocation remain unchanged.
- [ ] P2.3 — Remove the savings transaction type from new-entry flows; use purpose-named pockets and internal transfers. Reconcile legacy savings rows without treating them as new income/spending.
- [ ] P2.4 — Calculate configured EA yield from the pocket's total funded available balance across categories, with daily compounding and product-specific terms; keep estimates distinct from posted interest. Correct principal and account/pocket query scoping.
- [ ] P2.5 — Make positive budget rollover an assignment of prior unspent category/location allocation, not a second pool of cash; make assignment transactional/retry-safe and show exact overspend rather than clamping to zero.
- [ ] P2.6 — Consolidate shared financial rules across overview, budgets, yield, and month closing. Dashboard period defaults, summary cutoff, and OCR fallback now use the shared Bogota date; boundary tests cover UTC/local month and year differences. Label selected-period net separately from cumulative/current balances.
- [ ] P2.7 — Guarantee complete aggregation at supported volumes; avoid silently calculating from capped result sets.
- [ ] P2.8 — Prepare a compatibility/reconciliation plan for existing personal records before changing accounting semantics.
- [ ] P2.9 — Support account currencies and cross-currency transfers using the actual debit and credit, with a reviewable effective exchange rate. Keep balances, category/location allocations, yield, rollover, exports, and all summaries currency-aware; do not add unlike currencies. Account creation in a foreign currency was authenticated and owner-verified on 2026-12-03. The additive account/conversion migration and earlier rolled-back synthetic database scenario covered USD/COP allocations and conversion balances. Migration `20261203120000_add_transaction_cop_reference_rates` adds per-endpoint COP reference values, source and date, and a database guard for newly confirmed foreign-currency transactions; it is applied to the connected Supabase project without backfilling historic personal records. Remote metadata confirms all six columns, the enabled trigger, and transaction RLS remains enabled. Transaction forms fetch a daily reference quote and allow a manual/P2P override for any supported foreign currency, while preserving the actual cross-currency debit/credit rate. Pending entries receive a dated reference when confirmed. The overview moves multi-currency account cards into “Estado de cuentas” and shows original balance plus a dated estimated COP equivalent; estimates are excluded from COP financial totals. Typecheck and production build passed; lint passed with two existing warnings. Vercel production is `READY` at commit `bf4dacf` on both configured domains. The authenticated transaction-entry UX still needs owner verification before this task can close.

P2.9 display update — 2026-12-05: the dashboard now also groups active foreign-currency accounts into per-currency calculated totals and a separate COP reference equivalent. Missing rates are counted and excluded explicitly; foreign values remain outside the primary COP result. Account and pocket details use distinct surfaces. This does not change transaction conversion or the underlying ledger, and authenticated visual/financial review remains open.

P2.9 dashboard chart update — 2026-12-08: daily confirmed spending is now grouped by account currency in a shared date chart, with a separate scale and original-currency values per series. The interface states that bar heights are only comparable within one currency, exposes per-currency totals and daily averages, and retains exact values in the data disclosure. The budget/spending explorer preserves its COP comparison and adds separate original-currency summaries per account or pocket: budget, confirmed spend, and available. Monthly wallet-budget reads are paginated in stable 500-row pages so those summaries do not silently stop at the first result cap. No FX conversion or ledger semantics are changed. Typecheck, lint, 68 unit tests and a production build passed. P2.9 remains open pending owner review of authenticated dashboard data and the transaction-rate entry flow. Tests used only synthetic financial fixtures; no personal records were inspected. Authenticated visual review remains open.

P2.9 daily-movement follow-up — 2026-12-09: the daily chart now separates confirmed expenses, income, outgoing transfers, and incoming transfers for each selected currency. Outgoing transfers are visible as account outflows but remain excluded from consolidated spending. Cross-currency transfer endpoints retain their own debit/received amounts. The budget/spending chart shows funds available before spending (including transfers and other adjustments) alongside the original assigned budget; utilization alerts use the effective funds denominator. A single spent category uses a progress comparison instead of a 100% pie. Budget alerts and the pending-review queue now have distinct links. Synthetic transfer and currency tests passed; authenticated visual review remains open.

P2.9 dashboard and category display follow-up — 2026-12-08: the daily chart now replaces its redundant period COP total with a selected-day readout across original currencies; the day is keyboard-selectable and can also be selected from the plot. Empty days explain that no confirmed spending occurred and offer a next action. Category budget cards no longer add an empty COP placeholder when an active category is allocated only in a foreign currency; allocations remain separately visible where the category is assigned in multiple currencies. The dashboard foreign-currency subsection groups totals once per category and exposes account/pocket amounts under progressive detail. A synthetic 390px browser preview covered the daily zero-spend message, currency card and grouping. The foreign account native amount now remains together with its currency code on narrow screens. Typecheck, lint, 73 unit tests and the production build passed. No migrations or hosted personal records changed.

P2.9 layout correction — 2026-12-08: the foreign account result and COP estimate are arranged on separate rows at all widths; foreign-currency budgets appear under dashboard category budgets. Commit `09cc624` is on `main`; typecheck passed.

P2.10 monthly category assignment — 2026-12-08: owner decision: a category may group multiple account/pocket locations in one month. When a new month has no explicit reassignment, only the latest location assigned to that category is inherited by default; the member can select a different location assignment from income or transfer entry. A location with confirmed movements in that month cannot be reassigned, and transaction category snapshots/prior mappings remain unchanged. Source migration `20261208182937_monthly_location_category_assignments` (hosted version `20261208184558`) adds the owner-RLS mapping table and monthly resolver; source migration `20261208184646_grant_monthly_category_lookup_to_service_role` (hosted version `20261208184655`) grants the rollover service only the read needed for the owner-scoped aggregation; source migration `20261208185234_deterministic_monthly_category_order` (hosted version `20261208185626`) adds deterministic sequence ordering. All are applied to the connected project. The migration did not backfill mappings or inspect personal transaction rows. The transaction status RPC, expense/transfer guards, category budget aggregation, review flow and rollover cron now use the effective category for the selected month. The hosted synthetic SQL persistence probe passed for multiple locations sharing a category in one month, deterministic next-month inheritance despite equal transaction timestamps, blocking reassignment after confirmed movement, pocket isolation, direct-write denial, duplicate submission, rollover assignment, and owner-scoped access; all fixtures rolled back. Catalog checks confirmed RLS, enabled triggers, the sequence-backed resolver, and zero retained mapping rows. Typecheck passed. Concurrent reassignment, complete authenticated UI, and historical period rendering remain open before P2.10 closes.

Execution record: P2.2 is In progress. Accounts without pockets own one category; each pocket in a pocketed account owns an independent category. Categories are read-only in account settings and can only be assigned through income or transfer transactions. Expenses inherit the selected location category and cannot be recorded unless that category and a monthly location budget are present. Account/pocket selectors show category, budget, and available amount so users can catch a wrong location before confirming. The expense trigger repeats these checks in the database. The November backfill used only locations with one distinct confirmed income category; both Dale pockets retain their established categories. Ambiguous locations remain unassigned. Five finance migrations are recorded in Supabase, with `20261112051536_expense_location_budget_gate` enforcing the expense gate and exposing owner-scoped location budget status. The live transaction table has a unique `(user_id, submission_id)` index, and transfer rows store both endpoints atomically. New/edit forms now reject identical or incomplete pocket endpoints before submission; the server also rejects identical endpoints. Shared transfer math tests cover conserved balances and category allocations. Monthly category allocations include archived locations with historical funds, while owner RLS remains in force. P2.3 remains in progress: new manual entries no longer offer the Ahorro type, while legacy rows remain editable as historical records. Remaining evidence: verify balances and allocations across all views with authenticated database scenarios, and reconcile legacy transfer/savings records before release.

Regression follow-up: the transactions list pins each embedded account, wallet, and category relation to its source foreign key so transfer-destination foreign keys cannot make PostgREST joins ambiguous. Query failures and genuinely empty filter results have distinct UI states. Account and pocket monthly status has a compact, responsive summary with clear readiness states.

Legacy transfer audit (2026-11-19): a read-only aggregate query on the connected production project found 18 transfer rows, including 17 confirmed rows missing at least one destination account, source category, or destination category. Reconcile these records without inferring missing endpoints. The local Docker daemon was unavailable, so isolated authenticated database tests remain outstanding.

### Application-aggregation evidence — 2026-12-06

The unit command now discovers all test files under lib/ and components/; previously it omitted dashboard-account, rollover and dashboard-chart tests. The expanded suite passes 73 tests. New tests invoke the actual monthly and category aggregation functions with synthetic query responses: 501 confirmed expenses across pages, excluded review states and adjacent-month records, separate USD/COP daily-spend series with transfer exclusion, actual USDC/COP transfer amounts with separate currency ledgers, pocket-specific daily compound yield, negative carry, category de-duplication across currencies, and one category aggregate for several account/pocket locations. No hosted personal records or migrations changed. These are application regression checks, not proof of database RLS, trigger synchronization, concurrent submissions, persisted month closing or authenticated UI behavior. P2.2/P2.4/P2.5/P2.6/P2.7/P2.9 remain open for that evidence.

### Hosted persistence evidence — 2026-12-06

Executed scripts/verify-financial-persistence.sql against the deployed schema with generated fixture IDs, one existing Auth principal selected internally, an unrelated synthetic JWT subject, and SET LOCAL ROLE authenticated. All writes and trigger effects were enclosed in a bounded transaction ending in ROLLBACK; follow-up aggregate checks found zero remaining probe accounts, pockets or categories. No existing financial rows, Auth users, schema, migrations or provider configuration were changed.

Passed: pending income does not fund or assign a category; confirmation inherits the category and funds the location; income edits/discard synchronize funding; duplicate submission receives a unique violation without duplicate funding; unfunded expenses and direct category assignment are rejected; pocket category remains separate from its parent and mismatched/missing pockets are rejected; USDC funding stays in native units and conversion requires/persists the actual destination amount; repeated rollover-category assignment does not duplicate carry and reassignment clears the old category; unrelated SQL identity cannot read the tested fixtures, update their transaction or invoke their rollover assignment; forged category ownership is rejected by RLS.

Limits: this is sequential SQL verification with temporary writes on the hosted schema, not a separate environment or two signed-in users. It does not test concurrent sessions, Auth/JWT verification, API handling of duplicate errors, computed month-end generation, all foreign-key relationships, export/deletion or browser rendering. P1/P2 gates remain open. The script is an explicit administrator-run probe, not an automatic CI job.

### Deliverables and exit criteria

A business test matrix with exact expected amounts covering transfers, savings, multiple accounts, pending/duplicate/discarded exclusion, overspending, month boundaries, rate changes, repeated closing, failed writes, and concurrent assignment. The same scenario produces matching figures across all relevant views. Existing records have a reviewed migration or compatibility strategy.

Primary findings: F02, F03, F04. Supporting work: F08, F10, F12.

## P3. Complete account access and the first-use journey

Objective: remove dependence on creator knowledge or direct database edits.

### Tasks

- [ ] P3.1 — Complete and verify registration, confirmation, login, logout, forgotten-password recovery, and expired/error states.

Email confirmation and branded Auth templates — 2026-12-05: Supabase Auth Site URL is `https://plaenc.vercel.app`, with both production login URLs allowlisted. Signup/resend return to canonical login; the login handles expiry and CAPTCHA-protected resend. Brevo SMTP delivery and confirmation of the demo alias were verified. Branded confirmation, magic-link, and recovery templates were applied and source is in `supabase/templates/`. Passwordless sign-in and password recovery interfaces/actions are implemented locally; the recovery route accepts password updates only from a recovery session. Add the canonical `/actualizar-contrasena` redirect to Supabase Auth and verify deployed magic-link sign-in and recovery end to end before marking P3.1 complete. Templates use `{{ .ConfirmationURL }}`, so scanners may consume one-time links. The old localhost link cannot be repaired retroactively.
- [ ] P3.2 — Keep active document versions and acceptance flows consistent; define which operations require current acceptance and enforce it at the appropriate boundary.
- [ ] P3.3 — Guide the creation of a first account and categories from an empty workspace, using defaults only where approved.
- [ ] P3.4 — Implement monthly budget amount creation/editing, including clear distinction between allocation and alert thresholds.
- [ ] P3.5 — Complete the journey from first account through income/opening balance, expense, budget, and explained available amount.
- [ ] P3.6 — Replace the settings placeholder with the account controls approved for the initial scope.
- [ ] P3.7 — Preserve progress where appropriate and provide actionable recovery when initial setup fails.
- [ ] P3.8 — Make the first-use journey self-explanatory for a person unfamiliar with PlaENC. Audit the empty workspace through the first useful confirmed movement; add progressive guidance, clear empty/error states, contextual explanations for account/pocket/category/budget/available, and a recoverable checklist that can be dismissed or revisited. Do not force bank connections or block experienced returning members. Owner-approved priority: first UX, then recurring payments, then portfolio; see D22/D25 in [PRODUCT_BRIEF.md](product/PRODUCT_BRIEF.md). Define and validate against first-time-user task completion before broad rollout. Progress 2026-12-08: a first-use dashboard guide now explains account → categorized income/budget → expense; it derives completion from the member's confirmed transaction history, offers income/expense-prefilled links, is dismissible via a versioned browser preference, and does not emit product events. Authenticated visual review and a new-user task walkthrough are still required; this is not acceptance evidence for completing P3.8.

First-use follow-up: the guide can be reopened after dismissal or completion, and its browser preference is scoped per signed-in user. Transaction entry now explains missing fields and links to account or pocket setup. Dashboard, accounts, category budgets, shopping, review, and transaction entry fail visibly when their directly queried data cannot be loaded; the workspace error screen offers a retry without exposing database errors. Shopping item toggles use a larger touch target. These changes do not establish end-to-end completion: an authenticated synthetic walkthrough, error injection, and desktop/mobile accessibility review remain outstanding.

Further error-state review: transaction history filters and editing, rules, email settings and account-deletion status now surface failed queries instead of showing misleading missing data. Transaction entry reports a failed period-budget lookup and offers retry rather than displaying an indefinite loading state. Authenticated walkthrough and injected-failure verification remain open.

Shopping checkout now previews unsaved quantity and price edits in the consolidated total and item breakdown, while continuing to require the edits to be saved before preparing the purchase. The authenticated checkout scenario below used saved prices; the unsaved preview still needs browser verification.

Authenticated demo walkthrough: an owner-authorized demo account was accessed using an administrator-generated one-time link, without changing its password. A synthetic account, category, income and expense were created, and the expense inherited the destination category. Two priced shopping items were consolidated into one confirmed expense with the expected total; both prices appeared in price memory. At a 390px viewport, the dashboard and eight workspace routes had no document-level horizontal overflow; the mobile menu opened and Escape closed it. This is a limited scenario, not an accessibility audit, error-injection test, multi-account isolation test, or verification of the ordinary CAPTCHA login path. Synthetic records remain in the demo account. The first account-creation confirmation was slow despite the account being saved; the cause remains unverified.

### Deliverables and exit criteria

A new synthetic user completes the agreed first journey without SQL, hidden setup, or instructions from the creator. Recovery works end to end, and empty states distinguish no data from loading/error conditions.

Primary findings: F08, F09, F10. Supporting work: F07.

## P4. Define identity and the design system

Progress update — 2026-12-04: the owner confirmed representative Colombian coffee-growing identity, expressive on the homepage and subtle/functional in the dashboard, rather than a primarily personal narrative. The [identity document](brand/plaenc/README.md#coffee-growing-identity-direction--2026-12-04) records the direction, proposed translation, and local sequence: direction → financial clarity → information structure → reference validation → system/implementation → verification. This advances direction documentation for P4.1/P4.3/P4.7/P4.8 without completing those tasks. No new UI, financial behavior, or accessibility verification is claimed by this update.

Objective: establish a recognizable, consistent product whose promises match implemented behavior.

### Tasks

- [ ] P4.1 — Agree on positioning, personality, product promise, and evidence supporting each public claim. The initial market scan and owner-selected working name/direction are documented in [BRAND_DISCOVERY.md](product/BRAND_DISCOVERY.md). “Money in context” remains a working recommendation; verify account/pocket/category calculations under P2 and get owner review before public claims.
- [ ] P4.2 — PlaENC is used in the app shell, public pages, metadata, PWA assets, and the verified `plaenc.vercel.app` alias. Old-domain page links redirect to the canonical alias so one browser session applies; old-domain API callbacks remain available. Gmail OAuth derives its callback from the initiating trusted domain. Register both callback URLs in Google and verify Supabase Auth redirects before public launch. Validate pronunciation and legal/domain/app-store availability.
- [ ] P4.3 — The owner-approved coffee-plant mark supersedes Concept B and is used across the interface and generated app icons. Shared palette, typography, surfaces and colored-pencil coffee scenes are implemented; the owner accepted the current design before resuming P2. Remaining release validation must not be confused with a request for another redesign. See DESIGN.md.
- [ ] P4.4 — Shared color roles resolve through CSS tokens in Tailwind. Core account, transaction, budget, rule, mail, OCR, and review forms use the shared input style; buttons, cards, labels, tables, empty states, and metric text also use the common roles. Login, account, and transaction feedback now use shared error, warning, and success styles. Continue with remaining review states and confirmation patterns before marking the system complete.
- [ ] P4.5 — Redesign information architecture around frequent tasks; group advanced settings/integrations and reconcile duplicated navigation catalogs.
- [ ] P4.6 — Define voice and terminology for product UI, transactional messages, public pages, support, and financial explanations. Product copy remains Spanish; working documentation/comments remain English.
- [ ] P4.7 — Produce reference designs for the overview, manual entry, budget, review, and first use at desktop/mobile sizes.
- [ ] P4.8 — Explore and compare distinct brand directions grounded in the agreed audience and product behavior. Explain why the selected direction belongs to this platform, and validate recognition, clarity, emotional fit, and enjoyment with intended users. Avoid choosing solely from visual novelty.
- [ ] P4.9 — A dedicated `/inicio` page now introduces PlaENC with a synthetic account/pocket/category example, three-step explanation, privacy link, and access CTA. Anonymous visits to `/` reach this page; the signed-in overview remains at `/`. Review the rendered mobile/desktop experience with the owner and intended visitors before marking this task complete.
- [ ] P4.10 — Design the owner's administrative view and entry point alongside the ordinary personal workspace. Establish visual context, aggregate metric hierarchy, date/cohort filters, empty states, and restricted-access behavior without adding financial-data browsing.

### Deliverables and exit criteria

An owner-reviewed brand brief and design system, documented product context, proposed tokens/components, navigation map, and representative public, personal, and administrative screens with synthetic content and error/empty states. Compare proposed brand directions against explicit reasons for distinctiveness and usefulness. In a brief first-impression check, intended visitors can explain the product's purpose, relevant benefit, and next action. Direction is approved before broad visual implementation. Typography/contrast are assessed on rendered output, not detector preference alone.

Primary input: experience/identity assessment. Supporting findings: F08, F09, F10.

## P5. Redesign and harden the core experience

Dashboard clarity checkpoint — 2026-12-04: [static semantic inspection](product/FINANCIAL_MODEL_PROPOSAL.md#dashboard-semantic-inspection--2026-12-04) traced the current headline, account, category, review, and currency figures. The headline and account amounts include estimated yield and budget rollover; they are not verified cumulative cash balances. The inspection also identifies legacy savings, investment/category differences, active-account scope differences, all-period review counts, and zero-base account alerts. Next: implement scoped, truthful explanations and hierarchy, with synthetic tests for changed behavior, before reference-screen validation. No formulas, records, UI, or P2 completion status changed in this documentation checkpoint.

Dashboard implementation checkpoint — 2026-12-05: the first hierarchy pass separates budget availability from the selected-period result, makes movement creation the primary action, and keeps charts scoped to confirmed COP expenses. Its account/pocket disclosure was superseded by the complete redesign below. Financial formulas and records were not changed.

Dashboard redesign direction — 2026-12-05: the owner requested a complete dashboard redesign, not a visual polish pass. Treat the existing dashboard as evidence and an anti-reference for composition while preserving product functions, confirmed brand commitments, Spanish financial language, and current financial formulas. The redesign must make available money, its account/pocket location, category allocation, period, daily yield, and multi-currency values understandable without implying that estimates are verified cash balances. Present a reviewable visual proposal before implementation; do not settle unresolved financial semantics through layout or copy.

Dashboard redesign implementation — 2026-12-05: implemented the owner-selected “Dinero conectado” composition in the dashboard. The opening view now combines period context, budget availability, confirmed movement signals, and currency reference totals; account and pocket locations remain visible with their category, allocation, available amount, daily-yield estimate, and inactive/unbudgeted status. Category budgets and charts follow below, with calculation scope explained in a disclosure. Existing financial formulas and records remain unchanged. Typecheck, lint, and production build pass; Impeccable detection reports only the existing Inter font warning. Authenticated visual review across desktop/mobile and assistive technology is still required, so P5.1 remains in progress.

Dashboard chart consolidation — 2026-12-08: the owner chose to remove the duplicate category-budget section from the dashboard and place its information inside the existing budget/spending chart. The chart now presents a currency selector with each native-unit budget and expense total; the selected currency controls the bar, donut, category detail, account/pocket sources, and data disclosure. Category detail retains assigned amount, signed previous carry, confirmed spending, savings adjustments, net transfers, and estimated yield in each currency. Alerts use the calculated available amount and configured COP category threshold. The independent category-budget page and its management flow remain. No financial formula, database row, or schema changed. A temporary synthetic preview of the actual component was inspected at 1280, 390 and 320 px; COP and USDC selection updated the charts and detail, and 320 px had no horizontal overflow. The preview was removed. Typecheck, lint, unit suite (73/73), production build, and Impeccable detector passed. Authenticated dashboard rendering and real-device behavior remain open under P5.1.

Workspace visual-system checkpoint — 2026-12-06: a route inventory found the shared page heading in most workspace pages, while the dashboard and consent gate intentionally use specialized compositions. Several route bodies still use locally styled panels and section layouts; the workspace-wide redesign is not complete. The first cross-route pass removes elevation from primary buttons and static `surface-card` panels, reduces the decorative heading mark, and places the category-budget heading before its creation form. No calculations, data, permissions, or transaction behavior changed. Rendered authenticated review and route-by-route consistency work remain open under P5.1/P5.7.

Workspace surface pass — 2026-12-06: standardized the shared `panel` treatment with the flat `surface-card` foundation and removed decorative hover elevation from the unused stat-card component. Account, category-budget, transaction, review, OCR, email, rules, admin, and consent surfaces now reuse the shared panel vocabulary in the touched areas. The authorized-email form stacks on narrow screens and its labels now identify their controls. The public access page was rendered at desktop and 390×844 without visible clipping; authenticated-route review remains pending, and no financial data was loaded for this visual check. No financial logic or stored data changed.

Manual transaction form hierarchy — 2026-12-06: grouped type/date, source/category, transfer destination, and amount/details with semantic fieldsets and shared section styling. Type is now the first decision; account/pocket and assigned category remain next, with destination fields shown only for transfers. No validation, calculations, transaction fields, or server actions changed. P5.2 remains open pending authenticated end-to-end visual review.

Workspace navigation visual pass — 2026-12-06: removed decorative blur, shadow, and a green dot that could imply live connection status from the persistent header. Preserved the responsive menu, active-route state, keyboard dismissal, focus trap, focus restoration, and sign-out flow. The mobile drawer retains elevation because it overlays page content. Authenticated visual review is pending.

Account-creation discoverability — 2026-12-06: added a primary action to the shared account-page heading that opens the existing account form and preserves the selected month. This reduces the need to discover a collapsed form at the bottom of the account list. Account creation fields and server behavior remain unchanged.

Category-budget reading pass — 2026-12-06: category usage text now reports the actual percentage even when above 100%; only the visual progress fill is capped, and it exposes a progressbar role/name/value. Replaced nested metric tiles with a compact breakdown, renamed the headline result to the owner's chosen “disponible” term, clarified the adjustment total, and changed the neutral category-creation area from warning amber to the shared surface. Financial totals and formulas remain unchanged. P5.3 remains open for authenticated rendering and broader user review.

Transaction editing hierarchy — 2026-12-06: aligned editing with the manual-entry sections for movement, source/category, conditional transfer destination, and amount/details. Reworked the account/pocket budget summary onto the shared surface and gave deletion a separated irreversible-action heading. Form fields, hidden values, confirmation prompt, validations, and server actions are unchanged. P5.2 remains open pending authenticated route review.

Review queue hierarchy — 2026-12-06: pending movement summaries now show the original amount in the source account currency, translate internal source codes into Spanish, and order account/pocket selection before the dependent category control. Financial review rules and server actions are unchanged. Authenticated visual review remains pending; P5.4 stays open for duplicate-decision impact and end-to-end review.

Shopping-list hierarchy — 2026-12-06: list rows now expose the live cart total and marked-item progress before expansion, while the detailed total remains visible during shopping. Replaced nested metric tiles with a flat price breakdown and removed decorative elevation from the sticky total. Price memory, purchase drafts, completion rules, and calculations remain unchanged. P5.7 remains open pending authenticated responsive review.

Public homepage first-impression pass — 2026-12-06: removed a redundant eyebrow and a decorative green dot that could be read as a real status. Simplified the illustrative account/pocket/category example to one deliberate elevated surface. Product copy, synthetic values, and navigation are unchanged. P5.8 remains open for public mobile, accessibility, and full first-use review.

Authentication and public-shell pass — 2026-12-06: aligned the access form with the homepage's single-elevation surface; removed redundant section eyebrows; replaced repeated trust cards with a compact, accessible statement list; and made the shared public header opaque. Auth modes, copy claims, CAPTCHA, callback destinations, and submission behavior are unchanged. P5.8 remains open pending browser review of each auth state and viewport.

Privacy and legal reading pass — 2026-12-06: aligned configuration, consent, privacy, security, terms, password recovery, and account-closure pages to direct headings and consistent document sections. External consent links use explicit safe new-tab relations and drawn icons. Legal content, document versions, acceptance behavior, export, and deletion flows are unchanged. P5.7 remains open pending review of authenticated and mobile states.

Operations surfaces pass — 2026-12-06: Gmail connection, authorized senders, categorization rules, and aggregate admin metrics now expose their status or matching semantics more clearly, handle narrow layouts, and use associated form labels. Admin section hierarchy no longer repeats eyebrow text; aggregated analytics and voluntary support access boundaries remain unchanged. P5.7 remains open pending authenticated visual review.

Transaction history scope — 2026-12-06: replaced the silent 300-row cap with 50-row server pagination, stable ordering, exact filtered count/range, preserved filters, and out-of-range page recovery. Removed the duplicate empty-state row and associated each filter label with its control. The owner-scoped query and financial values remain unchanged. P5.5 remains open for authenticated route and long-history verification.

Category budget hierarchy — 2026-12-06: aligned each category's first read around the available amount, monthly assignment, rollover, and confirmed spending. Savings, net transfers, and estimated yield remain accessible under a labeled disclosure with explanatory context. No calculation or data access changed. P5.5 remains open for authenticated responsive review.

Dashboard destination hierarchy — 2026-12-06: added confirmed expense ranking by account or pocket with its assigned category, using PlaENC pine/roast chart accents and responsive full-width placement. Active destinations with selected-period activity rank first; inactive historical destinations remain identified and available. Pocket status now also respects the parent account's active state. No amounts are added twice; the existing grouped ledger remains the source for available totals. P5.5 remains open for authenticated visual review.

Account management period priority — 2026-12-06: accounts and pockets with current status plus selected-period activity or budget now appear first; active but quiet destinations follow, and inactive history remains visible afterward. The month-specific context states the ordering rule. Financial values, controls, and account visibility are unchanged. P5.5 remains open for authenticated responsive review.

Objective: apply the approved system to complete financial tasks efficiently and accessibly.

### Tasks

- [ ] P5.1 — Fully redesign the dashboard information architecture and visual composition around available money in its account/pocket context, category budget capacity, and required attention. Preserve existing capabilities and calculations unless a separately approved P2 change is required. Make every headline figure and currency conversion explainable; organize charts around decisions; specify empty, loading, error, pending-review, and no-budget states. Present a visual proposal for owner review before implementation, then verify desktop, tablet, mobile, narrow reflow, zoom, keyboard access, and screen-reader labels.
- [ ] P5.2 — Refine transaction creation/editing with associated labels, complete step/server validation, field-level errors, appropriate defaults, and recoverable drafts.
- [ ] P5.3 — Redesign budgets to show allocation, spent, remaining, carryover, and exact overspending. Show allocated budgets even before activity.
- [ ] P5.4 — Improve review and duplicate decisions with source context, correction controls, confirmation impact, and consistent state transitions.
- [ ] P5.5 — Provide searchable/filterable transaction history with pagination and clear scope; evaluate batch operations only if supported by the primary job.
- [ ] P5.6 — Implement accessible navigation: keyboard operation, Escape behavior, focus management, visible focus, and appropriate overlay semantics.
- [ ] P5.7 — Apply responsive behavior and consistent loading, empty, success, error, long-content, and interruption states across core routes.
- [ ] P5.8 — Build and verify the approved public homepage and its transition into registration/first use. Demonstrate the actual product with synthetic examples, preserve fast sign-in access, and keep claims aligned with released functionality. Verify mobile first impressions, accessibility, loading behavior, and understandable calls to action; avoid invented testimonials, usage counts, or unsupported promises.
- [ ] P5.9 — Validate that the identity works through real tasks: consistent tone, responsive feedback, readable financial hierarchy, comfortable interactions, and useful completion states. Assess both task success and perceived appeal; visual polish cannot compensate for incomplete workflows.
- [ ] P5.10 — Add recurring-obligation tracking for any payment type and user-defined recurrence schedule (for example weekly, monthly, annual, or a custom interval). Each occurrence must support a fixed, estimated, or unknown expected amount and accept the actual amount when paid. Show due/paid/overdue status in the dashboard for the selected period. Payment must require an explicit user action to link an existing confirmed expense or open a prefilled expense for review and confirmation; never auto-confirm or duplicate a movement. Revalidate the current category, account/pocket, budget, and period rules when the expense is created. Include pause/resume, edit, archive, missed-period, month-end, timezone, retry/idempotency, and notification-preference behavior in the design. Validate that a first-time user understands how a reminder differs from a recorded expense.

### Deliverables and exit criteria

Verified desktop/mobile journeys, keyboard and screen-reader checks, zoom/contrast checks, synthetic empty/error/high-volume cases, and task-based feedback from intended users. Public-homepage comprehension and the transition to first use are evaluated separately from returning-member efficiency. No known misleading balance labels or blocked core task remains. Capture before/after evidence against the same scenarios and record both usability and perceived-appeal feedback.

Primary findings: F08, F10, F12 and the experience assessment. Depends on P2 truth and P4 patterns.

## P6. Make optional features reliable and economically bounded

New feature sequence — 2026-12-08: the owner confirmed that PlaENC should become easier for first-time users before adding recurring payments, followed by investment-portfolio work. Recurring obligations must cover any payment type and support flexible recurrence schedules and any actual amount. A paid occurrence opens a prefilled expense for user review/confirmation and is reflected on the dashboard; it must not silently create a confirmed transaction. The portfolio should expand across asset classes and brokers incrementally, with UX included in each feature. MCP research identifies useful but distinct roles: SnapTrade offers a read-only portfolio MCP for personal AI assistants and a separate partner REST API for product integrations; CoinGecko's MCP provides crypto market data rather than brokerage holdings; Plaid's documented investment institution coverage is US/Canada. No provider, data-sharing path, cost, or external processing is approved. See D22–D25 and P3.8/P5.8/P6.10.

Objective: release automation and advanced features only with observable, recoverable behavior.

### Tasks

- [ ] P6.1 — Repair Gmail persistence/cursor ordering, provider-message idempotency, pagination, expired-history recovery, and per-message retry handling.
- [ ] P6.2 — Parse exact sender addresses, handle supported movement types, define import windows, and reconcile categorization-rule behavior.
- [ ] P6.3 — Provide real Gmail disconnection/revocation, intelligible connection health, and applicable Google verification readiness.
- [ ] P6.4 — Measure OCR accuracy, correction frequency, latency, memory, and cost. The 4 MB/20 MP upload limits and 60-second function cap are documented. Eighteen synthetic text cases and ten generated Colombian-style receipt images pass exact amount/date checks, including dense layouts, low light, blur, small text, and a transfer voucher. A fixed 30-image sample from the public CORD test split (Indonesian receipts, CC BY 4.0, revision `51b7e932f2a07a883d77487b34aa5a33f76fa713`) now yields 12 exact totals and 13 missing totals after correcting spaced-subtotal and spaced-thousands parsing; the prior run yielded 10 exact totals. The 10-second total local-recognition limit remains; warm local p95 was 6.3 seconds in this run, subject to machine variability. The reproducible benchmark reads images from a temporary folder and commits no dataset files. OCR confirmation now stores boolean amount/date correction signals on the member's private transaction without retaining raw text or metric amounts; aggregate correction rates remain unmeasured. These out-of-domain results are not Colombian accuracy or production latency evidence. Next: measure diverse consented Colombian receipts, user corrections, and Vercel cold/warm latency, then compare targeted parser, crop, and optional provider changes. Evaluate YOLO/Roboflow only against measured crop and OCR gains and a licensing review.

OCR capture interface — 2026-12-06: the image step now presents a drop target and distinct camera/file actions, keeps the selected-image preview, and announces local optimization and processing status. Dropped files populate the same existing upload input used by submission. The 4 MB, format, account/pocket, consent, server-action, and draft-review rules are unchanged. The authenticated OCR route still needs a synthetic visual walkthrough at mobile and desktop widths.

OCR review and model assessment — 2026-12-11: review forms now use one column on narrow screens without two-column spans that created overflow. A user can explicitly route an OCR voucher to the transfer form; the pending OCR expense draft is marked discarded first, while date, amount, description, source account, and pocket are carried forward for review. Transfer classification accepts additional explicit receipt labels and OCR parses common sent/transferred-value labels for prefill; uncertain values remain editable. A no-result local OCR attempt now has a direct explanation in the review screen. Current inspection confirms the optional provider path requires explicit member consent and approved server configuration, so failed local reads may legitimately end in manual review; no provider integration or privacy approval changed.

Open-model review — 2026-12-11: test PaddleOCR-VL first on the existing receipt sample before deployment. Its official project describes a 0.9B document parser with 109 languages and Apache-2.0 licensing, which is a better resource fit than starting with a general VLM. Qwen3-VL exposes 2B/4B general vision models and a documented OCR/key-information workflow; DeepSeek-OCR-2 is a 3B model whose model card describes CUDA/GPU inference. Model and code availability do not provide free hosted inference. Compare exact totals, dates, transfer classification, Colombian receipt domain, latency, peak memory, and operational cost; retain human review on disagreement. Sources: [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [Qwen3-VL](https://github.com/QwenLM/Qwen3-VL), [DeepSeek-OCR-2 model card](https://huggingface.co/deepseek-ai/DeepSeek-OCR-2).
- [ ] P6.5 — Add per-user quotas/resource limits, bounded retries, provider-failure handling, and recoverable processing states. Progress: the shared 10/hour quota remains; Gemini retries/timeouts are bounded, Tesseract cancellation resets the worker, upload submissions are idempotent, and a pending manual-review row is written before OCR. Tesseract now runs before optional external providers; a conservatively identified transfer voucher cannot be confirmed as an expense in the UI or server action. External processing still requires per-upload consent and an approved server gate, and OCR does not transmit member-defined category names. Expand document classification on real consented examples; still test concurrency, failure recovery, and isolation with synthetic accounts. Provider-wide budgets and IP controls remain open.
- [ ] P6.6 — Review shopping draft/line atomicity, actual-price confirmation, duplicate purchase prevention, and usable price-history scope.

P6.6 shopping interaction update — 2026-12-05: an active list opens on entry and shows a sticky live cart subtotal, remaining estimated cost, and counts of unpriced items. Checked status and draft price/quantity changes update the preview immediately; item edits still require Save to persist. Mobile shopping walkthrough and transaction handoff verification remain open.

P6.6 integrity work — 2026-12-06: draft creation now uses an owner-scoped atomic RPC, reuses a still-current draft, rejects confirmed-item reuse, revalidates the line snapshot at confirmation, and freezes completed lists/items at the database boundary. The UI is read-only for completed lists and blocks completion/handoff while selected item edits are unsaved; editing the free-text group now enables Save. Migration `20261205211750_shopping_purchase_integrity` is applied to the hosted project. Catalog checks confirm RLS, closed function search paths, intended RPC grants, revoked direct draft writes, and no direct status/completion updates. Synthetic fail-closed ownership checks passed without reading or changing personal rows. Keep P6.6 in progress until positive-flow, repeated-submission/concurrency, and completed-list runtime scenarios are verified; mobile redesign remains deferred.

P6.6 price memory and hierarchy update — 2026-12-06: confirmed shopping purchases now persist actual per-unit prices atomically with the expense; completing or reopening a list no longer creates or deletes price observations. Eligible confirmed purchases were backfilled. The price-memory section can search/filter products, compare recent store-specific observations, and add the latest price to an active list as an editable estimate. The `/mercado` page now follows the shared Transactions hierarchy: section hero and primary action, labeled list creation, status tabs and filters, active-list cards, price memory, and secondary store settings. Migration `20261206124159_shopping_price_memory_on_purchase` is applied; function security settings and execute grants were rechecked. Keep P6.6 open until positive-flow and repeated-submission/concurrency scenarios, authenticated visual review, and mobile walkthrough are verified.

P6.6 consolidated checkout revision — 2026-12-09: migration `20261210005021_consolidate_all_checked_market_items` supersedes the earlier skip-purchased behavior. Every checked item on selected active lists enters the reviewed draft, including items bought on a prior occasion; missing actual prices block the whole handoff instead of silently omitting lines. A confirmed purchase records a separate per-item price observation, unchecks its items for reuse, and remains idempotent by draft. The UI shows the included count, exact total, missing-price warning, and line review; actual prices are editable beside each item. The hosted migration, price-history owner FK/index/RLS, and a rolled-back draft inclusion probe were checked. Authenticated end-to-end confirmation, repeated-purchase, concurrent edits, and mobile walkthrough remain open; P6.6 is not complete. Interaction references: [AnyList getting started](https://help.anylist.com/articles/getting-started/) and [Shop List Tally](https://paran.app/shop-list-tally/) informed the visible checked-item running total and explicit checkout review.
- [ ] P6.7 — Present yield assumptions and estimates honestly; validate advanced account/wallet configuration and its effect on closing.
- [ ] P6.8 — Decide independently whether each optional feature is ready, remains restricted, or is deferred.
- [ ] P6.9 — Explore a privacy-first, read-only conversational finance assistant. Start with deterministic intents and authenticated, allowlisted aggregate queries; use only confirmed transactions and show period/filter/source provenance. Do not expose arbitrary SQL or mutation tools, or send personal financial data to Gemini Free. Validate against ordinary filters with synthetic data before owner approval of implementation/provider scope. Proposal: [FINANCIAL_ASSISTANT_PROPOSAL.md](product/FINANCIAL_ASSISTANT_PROPOSAL.md).
- [ ] P6.10 — Discover and build an incrementally expandable read-only investment portfolio across supported asset classes and brokers. First define the asset/position/valuation model, currency and quote freshness, manual/CSV fallback, and safe source adapters; never make an unsupported broker or asset block supported holdings. Add one broker/source at a time after verifying Colombian-user availability, broker coverage, free-tier feasibility, terms, privacy, refresh behavior, duplicate handling, and user-controlled disconnection/export/deletion. No trading, transfers, broker-password collection, or external personal-data processing is included. Provide clear source and as-of time, stale/unavailable states, and data-quality limits.

MCP/provider discovery — 2026-12-08: MCP is a candidate interface, not proof that an integration is suitable for PlaENC. SnapTrade's official hosted portfolio MCP is read-only and intended for a person's AI assistant; its own documentation says the MCP adapts its partner REST API, which is the relevant product-integration route to assess separately. Its broker-access list is broad but varies by broker, access level, and production approval. CoinGecko's MCP supplies crypto market data, not broker holdings; its shared MCP is intended for development/testing/light usage, with a Pro service recommended for higher-volume production. Twelve Data publishes an official MCP for market quotes/series; this is a potential valuation-data source, not a broker-position connector, and current plan/display/storage terms need review. Plaid documents investment-institution coverage in the US and Canada, so it is not sufficient as the sole path for the Colombia-first product. Check current coverage, cost, terms, and zero-cost eligibility again before provider selection. Sources: [SnapTrade MCP](https://docs.snaptrade.com/docs/mcp-server), [SnapTrade broker access](https://docs.snaptrade.com/docs/broker-access-guide), [CoinGecko MCP](https://mcp.api.coingecko.com/), [Twelve Data's official MCP](https://github.com/twelvedata/mcp), [Plaid investment coverage](https://plaid.com/docs/investments/).

### Deliverables and exit criteria

Synthetic provider-failure, expired-cursor, repeated-message, partial-write, repeated-purchase, and volume scenarios pass. Cost/resource measurements exist. Users can recover or disconnect. Verification/provider requirements are resolved for the released scope. Each feature has an explicit availability decision.

Primary findings: F05, F11. Supporting work: F03, F06, F09, F10, F12.

## P7. Prepare public operations and user control

Objective: support real users and recover from failures without relying on ad hoc access to their finances.

### Tasks

- [ ] P7.1 — Establish a private support and security-reporting channel; separate personal-data requests from public GitHub issues. Progress: authenticated in-product submissions, owner-only request history, admin-only inbox/replies, server-side validation, rate limiting, and a versioned privacy notice are implemented. Supabase verifies RLS is enabled, direct table privileges are revoked, and anonymous RPC execution is denied. Still verify signed-in submission/reply and cross-account isolation with synthetic accounts before marking complete.
- [ ] P7.2 — Implement and verify personal-data export and account deletion, including provider revocation, retained data, and operational responsibilities. Progress: authenticated JSON export is owner-scoped and paginated; the self-service deletion flow requires the member's current password, Turnstile, and explicit `ELIMINAR` confirmation. The service revokes the stored Google OAuth credential, executes an ordered owner-scoped database purge, removes product events, deprivileges the profile, and deletes the Auth identity. A pending-deletion gate blocks normal routes and safely retries Auth closure; OAuth/database triggers serialize Gmail reconnects with deletion. No account was deleted during implementation. Still verify export completeness and A/B isolation with synthetic accounts, and verify provider backup expiry/restore before calling deletion complete. Backups remain a separate, unverified retention cycle.
- [ ] P7.3 — Align privacy/terms/security content with actual providers, data flows, retention, user controls, and released functionality; obtain applicable qualified review.
- [ ] P7.4 — Instrument real activation and feature events without financial amounts, descriptions, email content, receipts, or secrets.
- [ ] P7.5 — Add actionable error/latency/job monitoring, cost visibility, and an operational response procedure.
- [ ] P7.6 — Document and rehearse backups, restoration, safe deployment, rollback, and incident recovery.
- [ ] P7.7 — Verify PWA installation, first visit, sign-in/out, update lifecycle, offline fallback, and private-response caching behavior.
- [ ] P7.8 — Document release configuration, required checks, known limitations, and ownership for support/operations.
- [ ] P7.9 — Specify and implement an administrative metric dictionary: registrations, activation, active-user windows, retention cohorts, feature adoption, automation outcomes, reliability, and operating cost where measurable. Define event sources, timezone, denominators, deduplication, freshness, and unavailable metrics. Do not present uninstrumented values as zero or assume commercial revenue metrics before monetization exists.
- [ ] P7.10 — Provide the owner an administrative area through the same identity while retaining the complete ordinary-account experience and personal data. Authorize every admin read on the server, verify role revocation, and test that ordinary users cannot reach protected data by direct request.
- [ ] P7.11 — Keep administration privacy-preserving: aggregate product metrics by default, minimize identifiers, avoid granular filters that reveal individual activity in small cohorts, and define minimum reporting groups before enabling segmentation. Audit privileged access without logging financial payloads or secrets. No routine user impersonation or private financial browsing is included.
- [ ] P7.12 — Complete a privacy review across homepage previews, tracking, admin responses, logs, providers, backups, retention, exports, and deletion. Document what the owner can see and what remains private, and verify those boundaries with synthetic accounts.

### Deliverables and exit criteria

A working private contact route, verified data-control procedures, a successful restore rehearsal, useful monitoring, sanitized telemetry, documented rollback, and PWA behavior matching claims. The owner's ordinary workspace and role-protected admin area both work; metric definitions and source instrumentation are verified, private financial records remain inaccessible through admin analytics, and reporting granularity meets the agreed privacy rules. Legal/provider obligations are resolved for the actual launch scope rather than assumed satisfied.

Primary findings: F09, F12, F13. Supporting work: F01, F07, F11.

## P8. Run a controlled public release, then decide on expansion

Objective: replace assumptions about usefulness and reliability with observed evidence.

### Tasks

- [ ] P8.1 — Assemble the release evidence and review every required gate.
- [ ] P8.2 — Invite a small agreed cohort with explicit feature scope and a private feedback channel.
- [ ] P8.3 — Observe first-use completion and whether people can explain their available amount and pending/confirmed distinction.
- [ ] P8.4 — Track repeat use, correction needs, support causes, integration failures, and operating cost.
- [ ] P8.5 — Fix discovered blockers and repeat only the affected checks plus required regression checks.
- [ ] P8.6 — Review the evidence with the owner and record a decision: expand access, continue controlled access, narrow scope, or defer release.
- [ ] P8.7 — Evaluate homepage comprehension, brand recognition/appeal, onboarding conversion, and return use as separate questions. Inspect the owner's aggregate dashboard for usefulness and privacy before expanding access; distinguish measured results from qualitative feedback.

### Deliverables and exit criteria

A controlled-release report with real findings, unresolved risks, core-task outcomes, cohort definitions, and agreed next targets. Expansion is an explicit owner decision based on evidence; neither a passing build nor visual approval alone authorizes it.

## Release gate

A controlled initial public release requires:

- P0 scope and financial definitions agreed.
- P1 foundation and isolation evidence complete.
- P2 financial correctness demonstrated for the release scope.
- P3 first-use and recovery journey complete.
- P4 identity direction reviewed and P5 core experience verified.
- Public homepage demonstrates the product's value with verified claims and synthetic previews; the approved identity is consistent across discovery, personal use, and administration.
- P7 support, privacy controls, recovery, and operations ready.
- The owner's normal-account capabilities are preserved, administrative access is server-authorized, and analytics expose only the agreed privacy-preserving metrics.
- Privacy boundaries are verified across all released surfaces, providers, telemetry, support, and data lifecycle; they are not waived by visual approval or the administrator role.
- Every included P6 feature individually passes its gate; excluded features cannot appear available.
- No unresolved known integrity, privacy, or task-blocking issue in the released scope.
- Existing personal data compatibility reviewed.
- Evidence and known limitations recorded, followed by explicit release authorization.

## Finding-to-phase traceability

| Finding | Primary phase | Supporting phases |
|---|---|---|
| F01 — Missing baseline/personal repair migrations | P1 | P2, P7 |
| F02 — Cross-account yield filter | P2 | P1 |
| F03 — Transfer/savings semantics | P2 | P0, P5, P6 |
| F04 — Rollover overwrites/concurrency | P2 | P5 |
| F05 — Gmail reliability | P6 | P1, P7 |
| F06 — Missing cron secret handling | P1 | P6 |
| F07 — Unproven multiuser isolation | P1 | P3, P7 |
| F08 — Incomplete budget workflow | P3 | P2, P5 |
| F09 — Access/settings/support gaps | P3 | P0, P6, P7 |
| F10 — Validation and recovery | P5 | P1, P3, P6 |
| F11 — Automation resource/cost controls | P6 | P0, P7 |
| F12 — Data scaling/observability | P7 | P1, P2, P5 |
| F13 — PWA asset redirects | P1 | P7 |

## Owner feedback worksheet

Use this section or reference task IDs in conversation. Confirmed requirements are recorded alongside decisions that remain open. The current decision log is in product/PRODUCT_BRIEF.md.

| Decision | Current proposal | Owner feedback/status |
|---|---|---|
| Initial audience | Personal finances in Colombia, COP, America/Bogota | Confirmed by owner: D01 |
| Leading job | Record and organize personal movements | Confirmed by owner: D02 |
| Initial feature scope | Recording first; Gmail/OCR progressively enabled after their checks | Progressive availability confirmed: D03; full scope table in review |
| Existing identity | PlaENC working name; approved coffee-plant mark; “money in context” positioning direction | Current name, mark and visual implementation accepted by owner; legal clearance and public claims still need review |
| Public homepage | Dedicated acquisition experience explaining value immediately and leading into first use | Required by owner; audience, content, concept, and routing details open |
| Identity quality | Distinctive identity expressed in useful, enjoyable product behavior as well as visuals | Current coffee-growing visual implementation accepted by owner; usability and release verification continue |
| First-use experience and sequence | Make the existing product understandable to newcomers, then recurring payments, then portfolio; include UX in each feature | Confirmed by owner: D22/D25 |
| Recurring payments | Any payment type/schedule; flexible or unknown expected amount; dashboard period status; user-reviewed expense recording | Scope and no-auto-confirm behavior confirmed: D23; detailed occurrence, reminder and recovery behavior is a design gate |
| Investment portfolio | All supported asset classes and multiple brokers, added incrementally; prefer low-friction imports/connections | Scope confirmed: D24; MCP/provider, coverage in Colombia, free-tier feasibility, privacy terms, and data model remain open |
| Owner administration | Same identity retains full personal use plus a protected product-metrics area | Required by owner; metric scope and trusted provisioning details open |
| Privacy | First-class cross-phase requirement; aggregate administration without routine access to others' finances | Required by owner; detailed retention/reporting rules to specify |
| Financial semantics | D17 confirms destination-level available as the single source for category and dashboard aggregation; signed month-end available now carries into the next month, including a deficit. Opening-balance and yield posting/rounding decisions remain open. | Partially confirmed |
| Phase order | Keep integrity/privacy gates before external access; allow discovery/design overlap | Open |
| Commercial scope | Do not assume billing, subscriptions, teams, or internationalization | Open |
| Capacity and dates | Estimate after scope/dependencies are agreed | Open |

## Execution record

P0 started on the owner's development instruction. Product brief, proposed financial glossary, privacy inventory, three journeys, and a decision log are prepared. P0.1/P0.2 are confirmed; the overall phase remains in review.

The owner selected the pocket-budget definition of `Disponible` and clarified that the account/pocket, category, dashboard, and transaction status views must show the same underlying value, including the EA rate configured for each destination. Category totals sum destination-level values and do not share yield rates. The Cuentas y bolsillos screen now owns monthly destination budgets and management; the former pocket-budget URL redirects while preserving its month filter. Category and dashboard summaries derive their displayed available amounts from the assigned account/pocket locations (and sum locations sharing a category). Transaction forms show the selected location's estimated yield and available amount. No migration or personal-record rewrite is required for this presentation change. Remaining P0.4 accounting decisions and yield-principal accuracy remain open; see D17 and FINANCIAL_MODEL_PROPOSAL.md.

P1 has bounded routing/cron fixes, reproducible CI, and scoped live Supabase privacy remediation. The 2026-12-05 catalog audit confirmed 26 public tables with RLS and reviewed current policies, grants, functions, triggers, defaults, and migration history without reading personal financial rows. Migration `20261205194646_tighten_public_schema_default_privileges` removes excess table privileges and makes future public objects opt-in by default. Admin and owner RPCs retain explicit server-side checks; the advisor still flags their `SECURITY DEFINER` pattern for review. Auth leaked-password protection remains disabled. OCR input bounds and Gmail sender filtering are implemented. See [foundation delivery](implementation/FOUNDATION_PROGRESS.md), [grant remediation](implementation/PRIVACY_GRANT_REMEDIATION.md), [migration reconciliation](implementation/MIGRATION_RECONCILIATION.md), and [security review](SECURITY_THREAT_MODEL.md). P1.1 remains in progress because deployment/Auth configuration is incomplete; P1.2 remains gated on a zero-cost baseline comparison, and synthetic ownership isolation plus end-to-end OAuth permission tests remain open.

For each task when execution begins, record: status, responsible person, linked change, acceptance evidence, unresolved limitations, and the next dependency. Suggested statuses: Draft, Ready, In progress, In review, Verified, Deferred. A task becomes Verified only when its acceptance evidence exists.

Revision history: v1 established tasks; v2 incorporated homepage, identity, owner administration, and privacy feedback; v3 records confirmed Colombia/recording/progressive-integration decisions and the first scoped implementation evidence; v4 adds initial positioning research; v5 records the from-scratch name/logo direction and provider gates; v6 records PlaENC and connected allocations (Concept B) as selected directions and removes the superseded cost-quote request; v7 records the owner's choice of a private, sign-in-required in-product support channel and its implementation evidence; v8 records authenticated personal data export; v9 records the self-service deletion flow and remaining verification gates; v11 adds first-use UX, recurring-obligation, and portfolio discovery scope, preserving provider/privacy/free-tier decisions as open gates.
