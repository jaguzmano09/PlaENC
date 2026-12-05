# PlaENC - Phase 2 authenticated visual and UX audit

Date: 2026-12-05 (America/Bogota). Status: desktop audit and design proposals delivered; tablet/mobile live verification remains open. No production code or policies were changed. Proposals require owner approval before implementation.

## Executive assessment

The authenticated product already has a recognizable editorial foundation: restrained green, warm surfaces, serif headings, explicit financial qualifications and accessible textual chart alternatives. The immediate priority is completing the first-use path and accessible form naming. Another cosmetic pass alone will not resolve these barriers.

The account was already confirmed by the owner. Sign-in was completed in the cloud browser using the populated login form; the navigation displayed the agreed demo identity. No credentials were read, exported or written to the repository. No personal financial records were queried.

## Dataset and provenance

3 COP accounts and 4 pockets were created through the application UI. New users had no categories and no visible category-creation action in the budget screen. To unblock the synthetic audit, 6 categories and the financial fixture were inserted through Supabase in a transaction with SET LOCAL ROLE authenticated and the demo subject. Existing RLS and triggers remained enabled. This is fixture preparation, not successful completion of UI onboarding.

The requested 6 budgets were interpreted as 6 recurring budget categories, each represented in October, November and December 2026: 18 monthly category allocations and 18 location allocations. This is not six total database rows. All 90 transaction descriptions start with DEMO SINTÉTICO. There are 30 transactions per month: 6 confirmed incomes, 18 confirmed expenses and 6 pending expenses. All dates are within the first five days of each month, including December 1-5. This fixture supports sparse-chart and review states, not a representative daily spending pattern or transfer/yield testing. Income entries represent independent synthetic funding; they are not transfers counted as income.

| Month | Confirmed income COP | Confirmed expense COP | Pending expense COP | Rows |
|---|---:|---:|---:|---:|
| October | 3,200,000 | 2,176,000 | 256,000 | 30 |
| November | 3,350,000 | 2,206,600 | 266,200 | 30 |
| December | 3,500,000 | 2,237,200 | 276,400 | 30 |

December dashboard result was 1,262,800 COP, matching 3,500,000 minus 2,237,200 in the seeded scenario with zero rollover/yield. Pending amounts are excluded. Historical rollover records were not generated or simulated, so these totals do not certify rollover correctness. Category allocations were set to 60% of base funding; rendered category summaries instead showed location funding (3,500,000 in December). Clarify the intended relationship before calling this a calculation defect or renaming it.

## Verification and evidence boundaries

Live desktop viewport: 1363 x 936 CSS pixels. Dashboard document measured 3391 px high and 1363 px wide, with no document-wide horizontal overflow at this viewport. Eleven full-page JPEGs accompany this report. Observed screens: dashboard, accounts/pockets, category budgets, transaction list, pending filter, edit, new entry, review detail, email integration, shopping-list empty state, rules empty state, and OCR entry.

Tablet and mobile: no supported viewport/emulation control was exposed by this authenticated browser runtime. No alternate browser/session or production CSS changes were used. The 390, 834 and 1440 px design boards are proposals, not application screenshots. Live mobile/tablet audit, 320 px reflow, 200% zoom, physical touch, screen-reader behavior, keyboard traversal, complete contrast measurement, and failure/loading states remain unverified. Do not claim WCAG 2.2 AA conformance or full Phase 2 completion from this report.

## Prioritized findings

### P1 - A01: First-use category dead end (observed)

An empty demo showed zero categories, an income category selector with only the placeholder, and a budget page with counters but no create action. Expenses were correctly blocked pending category and funded destination. A legitimate new user cannot follow the visible path to a first movement. Add a guided category creation/selection step within onboarding or income setup while keeping the existing validation gates. Acceptance: a fresh account can create its first category, fund a destination and record an expense entirely through the UI. No backend preparation should be required.

### P1 - A02: Transaction controls lack accessible names (DOM verified)

All seven nonhidden inputs/selects in the new-transaction form had no associated label, aria-label or aria-labelledby. Visible nearby text does not establish a programmatic name. The AX tree likewise exposed anonymous date/select/description/amount controls. Account month selection and create-pocket inputs also lacked associated labels; pocket inputs rely on placeholders. Repair label associations and descriptions. Relevant WCAG 2.2 AA criteria: 1.3.1 and 4.1.2; verify 3.3.2 after implementation. Acceptance: each control exposes a unique meaningful name, instructions and errors are associated, and screen-reader/keyboard testing passes. Existing properly named account name/currency fields are useful precedents.

### P1 - A03: Historical entry uses current-period context (observed UX risk)

Changing a new expense date to October 3 retained December budget information. The interface explicitly states that the summary is current and the selected date only identifies the movement, so this is not evidence of an incorrect stored transaction. It still invites mistaken decisions while entering historical expenses. Show context for the selected month or place a prominent explicit period mismatch next to the amount and confirmation summary. Preserve the meaning of current versus historical budget facts. Acceptance: changing month makes the displayed financial scope unmistakable before confirmation.

### P2 - A04: Email shortcut misattributes all pending items (observed)

The dashboard showed Correo · 18 por revisar although every pending fixture transaction had source manual. The general review link correctly showed 18, but the email page only offered a disabled Gmail connection and sender configuration. Use a general Revisión shortcut, or filter an email-specific badge by source. Acceptance: manual pending items do not inflate a Correo badge; global counts say they span all months.

### P2 - A05: Pocket count hides unfunded existing pockets (observed)

After creation, accounts showed four pockets but the dashboard said 0 bolsillos. The dashboard count changed to four after monthly funding was prepared. This may be a deliberate period scope, but the label does not disclose it. Count active pockets or label the count as pockets with allocation/activity in the selected period. Acceptance: an unfunded pocket is either visible or its exclusion is explicit.

### P2 - A06: Account creation dominates account management (visual judgment)

The expanded creation panel precedes every existing account and pushes working balances down. Six destinations repeat budget, expense, savings, transfers, estimated yield and availability, creating a long page. Lead with account summaries, move creation behind a clear add-account action and disclose advanced facts on demand. Preserve every existing capability and the distinction between accounts and pockets. Acceptance: the first viewport of a populated account screen exposes existing accounts and a clear creation action.

### P2 - A07: Persistent orientation and naming (visual judgment)

Desktop navigation is hidden behind a hamburger; the same top-level banner and Resumen link recur on every screen. Movimientos and Transacciones refer to the same core task; Registrar factura and Registrar por foto also differ. Propose persistent desktop navigation, concise mobile destinations and consistent action names. Do not remove secondary modules. Validate mobile navigation with actual viewports before approval.

### P2 - A08: Budget semantics need a single explanation (observed discrepancy, diagnosis open)

Six monthly category allocations totaled 1,920,000 COP while the rendered December budget summary showed 3,500,000 COP, equal to location assignments. The supplied fixture intentionally makes these different. Establish whether category budgets are an independent target or a projection of account/pocket funding. Until resolved, do not silently alter calculations or add a second headline number. Acceptance: a reviewer can trace Presupuesto to its authoritative source without conflating financial balance, allocation and estimated yield.

### P3 - A09: Locale and information density (observed / judgment)

The native month control displayed December 2026 while surrounding copy displayed Diciembre de 2026; this is partly browser-locale dependent. Prefer a localized, keyboard-operable month selection without losing native semantics. Long account/pocket options concatenate category, budget and available values; move supplemental context below a concise selector. The 30-row desktop table is useful for scanning but its narrow-screen reflow remains untested.

### P3 - A10: Preserve the good accessibility foundations

Keep the skip link, semantic headings, named disclosure controls, labeled account setup, text-based sparse-day chart, category list, and explicit chart-data control. Several inline links measured 17-20 px high, but WCAG 2.5.8 spacing/inline exceptions must be evaluated before marking them as failures. The current evidence does not establish a target-size failure.

## Privacy and isolation results

RLS enabled on accounts, wallets, categories, category_budgets, wallet_budgets and transactions. Reviewed owner policies on five core tables use auth.uid() = user_id for reads and checks. Under authenticated role with a different, deliberately nonexistent subject, queries restricted to the known demo owner returned zero rows for accounts, pockets, categories, transactions and category budgets. A nonowner update of the known demo account affected zero rows. An insert claiming the demo owner under that nonowner subject was rejected with SQLSTATE 42501 (RLS). Probe transactions rolled back; no probe record was persisted.

Limits: this is database role/claim simulation, not a second real authenticated browser session, not JWT verification testing and not a full security audit. Storage, exports, RPCs, mixed-owner relationships and all write policies were not exhaustively exercised. No other user's financial data was selected. No authentication, RLS, grants or privacy policies were changed. Keep a two-real-demo-session regression test as an open gate.

## Proposed visual system and interaction changes

Direction: contemporary Colombian coffee-growing territory expressed through care, paper, foliage and restrained clay details. Preserve PlaENC and the connected-allocations concept; the hand-drawn mark in the boards is illustrative and must be replaced by the exact approved vector during implementation. No scenery or textures behind financial values, no coffee-bean decoration, no regional stereotypes, no invented harvest names for literal financial concepts.

Proposed tokens: Paper #F6F2E9, Ink #182B23, Pine #214C39, Muted #536157, Clay #A65738, Surface #FFFEF9, Rule #D9D7CB. Use clay as a restrained editorial accent, with separate semantic error/warning tokens. The boards embed DejaVu Sans and DejaVu Serif for reproducibility; these are proposal typefaces, not a final web-font choice. Validate served fonts, license packaging, numeral alignment and performance before rollout.

Board 1: 390 px mobile dashboard; qualified result, clear all-period review queue, one recording action, short spending reading and destination summaries. Board 2: 834 px tablet with contextual review column. Board 3: 1440 px desktop with persistent navigation and an editorial horizontal rhythm. Board 4: 390 px historical recording form with the selected month next to financial context. Board 4 is a proposed change in context behavior, not an implementation or an approved change to financial semantics. Confirmation, errors, loading and offline states need further design.

Keep all financial features: account/pocket currencies, category assignment, income/expense/transfer/investment flows, review, OCR, Gmail availability gates, shopping lists, rules, estimates and rollovers. The boards are focused screen proposals and do not replace the complete feature map. Avoid suggesting all amounts are live bank balances.

## Required next validation

1. Obtain supported authenticated viewport controls and capture the real application at 390 x 844, 834 x 1112 and 1440 x 900; add 320 px reflow and 200% zoom.
2. Exercise keyboard focus order, drawer open/close/Escape, focus restoration, errors, status announcements and screen-reader form naming.
3. Measure actual text/UI contrast and focus visibility; check WCAG 1.4.3, 1.4.10, 1.4.11, 2.4.7, 2.4.11 and 2.5.8 with exceptions considered.
4. Use two real synthetic demo sessions for isolation, then verify relationships/RPC/storage/export boundaries without querying personal records.
5. Validate transfer, investment, overspend, zero/negative rollover, multi-currency and long-name/large-number scenarios. Current fixture has no transfers or yield and is not a financial regression suite.
6. Owner reviews the proposed hierarchy, cultural fit and financial terminology. Only after approval should implementation begin, in scoped changes with repository-required checks.

## Evidence index

01 budgets; 02 dashboard; 03 transactions; 04 edit; 05 expanded review; 06 email; 07 shopping empty state; 08 rules; 09 OCR; 10 accounts; 11 historical-date entry. All are desktop full-page captures from the synthetic account. No empty-onboarding screenshot was saved before fixture creation; the dead-end finding is backed by observed AX/UI state, not an attached before screenshot.

Repository inspected read-only at tree SHA 7d939b9b3da5c47eeb1624755eded0033094c945. References: AGENTS.md; docs/brand/plaenc/README.md; supabase/migrations/20261112042500_inherit_categories_from_income_and_transfer.sql; supabase/migrations/20261112051536_expense_location_budget_gate.sql. Repository main may differ from the deployed source; no deployment-source identity claim is made.
