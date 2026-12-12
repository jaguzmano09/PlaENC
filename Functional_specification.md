# Functional and Data Specification — Personal Finance PWA

> Living reference document for platform development. Applied migrations in
> `supabase/migrations/` are the definitive source for the database schema.
> This document describes the business rules and workflows that must be
> preserved when modifying the application.

---

## 1. Scope and stack

**Control de Gastos Personales** is a personal finance PWA. It currently serves
one user, but the entire model must preserve `user_id` isolation to support
multiple users in the future.

Current stack:

- Next.js 15 with App Router, React 18, and TypeScript.
- Tailwind CSS for the interface.
- Supabase PostgreSQL, Auth, and Row Level Security (RLS).
- Vercel for deployment and scheduled tasks.
- Gemini for assisted extraction and classification.
- Tesseract.js and optional PaddleOCR for OCR extraction.

Transaction input channels:

1. Manual entry.
2. OCR for receipts or invoices.
3. Gmail OAuth synchronization of bank notifications.
4. Historical migration from the original Google Sheet.

Automation must always be reviewable. No automated entry may affect financial
calculations before it has been confirmed.

---

## 2. Accounts and wallets

| Account | Initial wallets |
|---|---|
| Nequi | Market, Services, Other Expenses |
| Ualá | None |
| Bancolombia | None |
| DaviPlata | None |
| Cash | None |
| Dale | Defined by the active migrations |

- `accounts` contains one row per account and user.
- `wallets` are children of an account and also belong to a user.
- Every transaction requires `account_id`; `wallet_id` is optional.
- An account with wallets must not receive a direct yield configuration; yield
  must be configured per wallet.
- Ownership constraints must be validated in server actions as well as
  Supabase policies and triggers.

---

## 3. Categories

The current functional catalog contains:

`Market, Services, Subscriptions, Entertainment, Other, Stock Funds`

Each category belongs to a user. Historical categories `Dining Out`,
`Transportation`, and `Education` are remapped to `Other` during historical
migration.

Account and pocket category assignments are period-scoped. A category can be
assigned to multiple locations in one month. At the next month boundary, the
most recently assigned location for each category is the default; a member can
choose another assignment while recording income or a transfer. A location
cannot change categories for a month after it has confirmed movements in that
month. Transaction category snapshots and prior-period mappings remain intact.
Categories are not deleted when assignments change. Assignment recency is
ordered by a database sequence, so transactions with equal timestamps still
produce one deterministic next-month default.

Categorization combines:

1. Known rules from `categorization_rules`.
2. Gemini for descriptions without an applicable rule.
3. Human review before confirming an automated transaction.

Users may create or adjust rules. Rules must preserve usage information
(`times_used`, `last_used_at`) whenever those fields exist in the schema.

---

## 4. Transactions and lifecycle

### 4.1 Types and sources

Supported types:

`Income`, `Expense`, `Transfer`, `Savings`, `Investment`

Sources:

`manual`, `ocr`, `email_webhook`, `migration`

A `Savings` transaction must specify `savings_operation`:

- `ingreso`: money entering savings.
- `retiro`: money leaving or being withdrawn from savings.

For other types, `savings_operation` must be `null`.

### 4.2 Statuses

Functional statuses:

- `pendiente_revision`: automated entry that needs validation.
- `confirmada`: valid entry that may affect calculations.
- `duplicado`: possible duplicate awaiting a decision.
- `descartada`: entry the user chose to exclude.

| Channel | Initial status | Affects calculations? |
|---|---|---|
| Manual | `confirmada` | Yes |
| Historical migration | `confirmada` | Yes |
| OCR | `pendiente_revision` | No |
| Gmail | `pendiente_revision` | No |
| Gmail with repeated reference | `duplicado` | No |

Only `confirmada` transactions participate in dashboards, budgets, balances,
and summaries. A `descartada` or `duplicado` transaction must never be silently
included in those calculations.

### 4.3 Relevant fields

- `occurred_at`: date when the movement occurred; confirmation must validate it.
- `external_reference`: provider identifier used to detect duplicates.
- `submission_id`: idempotency identifier that prevents duplicate form
  submissions.
- `raw_data`: raw and structured extraction data. Receipt images are not stored
  as part of the transaction.
- `ai_confidence`: extraction/classification confidence when available; the
  queue may sort lower-confidence results first.
- `is_necessary`: optional indicator of whether the expense was necessary.

Mutations must go through `lib/actions/transactions.ts`,
`lib/actions/ocr.ts`, and `lib/actions/review.ts`, according to the workflow.

---

## 5. Receipt OCR

The OCR workflow is:

```text
Image
  ↓
Session, image signature and decoded resolution validation (maximum 4 MB, 20 megapixels)
  ↓
Preprocessing
  ↓
Configured PaddleOCR or Tesseract.js
  ↓
Text parsing and/or Gemini Vision
  ↓
Structured classification and extraction
  ↓
Transaction pending review
```

The browser reduces oversized images before upload. The Server Action body limit
is 4.5 MB and the OCR page function is capped at 60 seconds to match the hosting
limits. A pending transaction draft is created before image processing and uses
the existing `(user_id, submission_id)` unique index for retry idempotency. If
processing times out, the draft remains available for manual review.

Images are processed by PlaENC's application servers. An external provider may
receive the image only when that provider is approved by a server-side gate and
the member explicitly opts in for that upload. OCR does not send user-defined
category names to external providers. Results stay pending until the member
reviews and confirms them; only the extraction engine and bounded confidence
value are persisted in `raw_data`, never the image, OCR text, or provider logs.
Colombian day/month/year dates and ISO dates are validated against the calendar.

The image must not be persisted as an unnecessary secret or financial record.
The resulting transaction must always be editable before confirmation.

---

## 6. Gmail and bank notifications

### 6.1 Monitored addresses

`email_sources` maps senders to accounts:

- `user_id`
- `account_id`
- `email_address`
- `is_active`
- `created_at`, `updated_at`

An account may have several addresses. Logical uniqueness is
`(user_id, email_address)`.

### 6.2 OAuth connection

`gmail_connections` represents one Gmail connection per user and includes
synchronization state such as `gmail_history_id`, tokens, and expiration dates.

- The `refresh_token` and OAuth credentials are server-only.
- Tokens are never exposed to the client.
- Incremental synchronization uses Gmail history when available.
- The email Message-ID may be used as `external_reference`.

The synchronization workflow is:

```text
Gmail OAuth
  ↓
New history/messages
  ↓
Filter by active senders
  ↓
Transaction extraction
  ↓
Duplicate detection
  ↓
pendiente_revision or duplicado
```

The scheduled `/api/gmail/sync` task runs daily through Vercel.

Both scheduled endpoints must reject missing `CRON_SECRET` configuration before
creating a privileged database client or executing work. Missing configuration
returns 500; a missing or incorrect authorization header with configured secret
returns 401. Rejection-path verification never sends an authorized job request.

---

## 7. Budgets and rollover

### 7.1 Category budget

`category_budgets` defines an amount per category and month. Spending and
available balance are calculated from `confirmada` transactions; they must not
be treated as independent manually stored balances.

Relevant fields:

- `amount`
- `rollover_amount`
- `alert_threshold_percent`
- `period_month`

### 7.2 Wallet budget

`wallet_budgets` separates:

- `assigned_amount`: manual allocation for the month.
- `rollover_amount`: amount carried over from the previous month.
- `total_budget`: calculated available amount.
- `alert_threshold_percent`.

Spending is calculated from `confirmada` `Gasto` transactions associated with
the wallet.

### 7.3 Rollover process

The `/api/cron/rollover` job runs on the first day of each month. It calculates
the previous period's leftover, including movements and yield when applicable,
and writes it to the current period.

- It does not create artificial transactions.
- It keeps assigned and carried-over amounts separate.
- It is idempotent: running it twice must not duplicate leftover amounts.
- Reviews are created only for amounts greater than zero; zero leftovers do not
  appear in the review queue.
- Every budgeted destination is processed, including accounts without wallets
  such as Cash or Dale and every active wallet.
- Confirmed savings movements are included: savings income increases the
  leftover and savings withdrawals reduce it.
- Each category's leftover is calculated from its budget and confirmed
  movements from the previous month, including savings movements; it does not
  depend on a single expense being associated with the account.
- Category and wallet rollovers are recorded in
  `budget_rollover_reviews`.
- The category is identified from confirmed movements for the destination; the
  leftover still belongs to the account or wallet and is assigned from that
  review.
- The review queue allows pending rollovers to be assigned and existing
  rollovers to be reviewed.

---

## 8. Account and wallet yield

The `yield_configs` and `yield_rates` tables configure yield for an account
without wallets or for a specific wallet.

Rules:

- A configuration points to an account or a wallet, never both.
- An account with wallets must configure yield on its wallets.
- `start_date` defines when the configuration becomes effective.
- `ea_percent` is an effective annual rate between 0 and 100.
- Rates are versioned by `valid_from`.
- The active rate is used to calculate daily yield.

Shared calculation logic lives in `lib/yield-calculation.ts`. Yield is included
in the dashboard and rollover calculation, but must not be converted into a
fictional ledger transaction.

---

## 9. Shopping lists and price history

The `/mercado` module includes:

- `stores`: user-owned stores.
- `shopping_lists`: active or completed lists.
- `shopping_list_items`: products, quantities, units, estimated prices, and
  actual prices.
- `price_history`: observed price history by product, unit, and store.

Completing or reopening a list does not create or remove price observations.
Price history is recorded atomically when a shopping purchase is confirmed as a
financial transaction. Each purchased line stores its actual unit price, store,
unit, and transaction date. Reopening a list therefore cannot erase a confirmed
purchase observation. Existing confirmed purchases with intact matching item
snapshots were backfilled when this behavior was introduced. Completed lists and their items remain read-only until
an owner reopens the list; the database enforces this boundary as well as the
interface.

Operations must use `lib/actions/shopping-lists.ts` and respect ownership
validation for the list, item, and store. Suggestions use only the latest own
observed actual price for the exact normalized product, unit, and store; they
remain editable and never use external price APIs. Real checked totals are the
primary summary and estimates are secondary.

While shopping, the open active list shows a live cart subtotal from checked
items. An actual price takes precedence; an estimated price is used only when
the actual price is absent. The remaining estimate covers unchecked items and
explicitly counts items without an estimate. Edits to quantity or price update
the on-screen preview immediately, but must be saved on the item to persist.
This preview does not create a transaction or change price history. Price
memory can be searched and filtered by store; the latest observed price can be
added to an active list as an editable estimate, never as an actual price.

Lists support name/status/store search and date semantics: active lists use
`created_at`, completed lists use `completed_at`. Frequent-product suggestions
come only from completed-list items. Price memory displays product/store/unit
trends against the previous observation. Observations are grouped by normalized
product, unit, and store and are ordered by their observed date.

A purchase handoff creates durable `shopping_purchase_drafts` and line records
from checked items that have actual prices, including items from multiple lists.
The owner-scoped handoff operation creates the draft and immutable line snapshot
atomically, and repeated requests for the same current selection reuse its open
draft. An item already used by a confirmed purchase cannot be used to create or
confirm another purchase. The atomic confirmation function rechecks the snapshot
against the owned source items, validates the selected COP account/pocket and
budget through the transaction safeguards, and writes one confirmed expense.
Unsaved item edits must be saved before completing a list or handing it off.
Handoff never completes a list automatically; estimates and unpriced lines are
excluded from financial amounts.

---

## 10. Multi-user support and security

Financial entities and auxiliary modules must be linked to `user_id` and
protected with RLS. A user must never be able to read or modify another user's
data.

Mandatory rules:

- Validate authentication in every route handler and server action.
- Use the server client for protected operations.
- Use `SUPABASE_SERVICE_ROLE_KEY` only on the backend, never in client
  components.
- Never expose `refresh_token`, OAuth keys, `GEMINI_API_KEY`, or cron secrets.
- Add migrations for schema changes; do not edit production data from a page.
- Verify RLS policies and cross-ownership checks when relating accounts,
  wallets, lists, budgets, and transactions.

The public static assets `/manifest.webmanifest`, `/sw.js`, and `/offline.html`
must be available without a session and without querying authentication or document
acceptance. This exact allowlist does not make other paths public, including
paths beneath an asset-like prefix. Financial routes retain session protection.

The P0 product brief and financial glossary under `docs/product/` distinguish
owner-confirmed scope from proposed future financial semantics. Those proposals
do not supersede implemented business rules until their compatibility and
validation work is explicitly completed.

### 10.1 Public beta, consent, and administration

The public-beta foundation uses versioned `document_versions` and
`user_document_acceptances` records. A new account must accept the active Terms
and Privacy versions before it is created; a relevant document update requires a
renewed acceptance before enabling affected functionality. Acceptance metadata is
not a substitute for the durable, RLS-protected acceptance record.

`user_profiles` stores an application role (`user` or `admin`). An administrator
remains an ordinary financial user in their own space; the role must never bypass
RLS for other users' financial records. Its purpose is limited to product-health
and adoption metrics.

`product_events` must contain only allowlisted, non-financial product events
(e.g., onboarding completion or OCR/Gmail outcomes). Do not write transaction
amounts, descriptions, receipt content, tokens, or bank data to telemetry.
Administrative metrics must be exposed solely through a server-side,
role-checked aggregate query.

### 10.2 Recurring obligations

`recurring_obligations` belongs to one authenticated user and describes a
schedule, not a payment instruction. Supported schedules are weekly, monthly,
quarterly, annual, or every N days (1–365). Monthly and calendar schedules use
the start date as their anchor; a day beyond a month's length is clamped to that
month's final day. End dates are inclusive. Schedule dates are calendar dates in
the member's America/Bogota context.

The expected amount can be fixed, estimated/variable, or unknown. It is a hint
for the form, never proof that a payment occurred. A member chooses **Register
payment** to open the normal expense workflow; account, pocket, category,
currency, budget, amount, and date must be reviewed and pass the existing
transaction rules. Only a confirmed expense linked to the scheduled occurrence
marks it paid. No recurring job charges money or creates an expense. A database
unique index prevents duplicate confirmed expense links for one obligation and
due date; a trigger validates ownership, schedule, bounds, and confirmed-expense
type for direct API writes. Deleting the linked expense removes its paid state.
Obligations can be edited, paused/resumed, or archived. There are no external
notifications in this release. Tables are owner-RLS protected, are included in
the member's personal-data export, and cascade with Auth account deletion.

### 10.3 Investment portfolio

`portfolio_positions` stores member-entered read-only position snapshots across
stocks, ETFs, crypto, fixed income, real estate, cash, and other assets. A
position includes broker/custodian label, quantity, per-unit cost basis,
currency, and optional **total position market value**. Portfolio totals,
including gains/losses, are grouped by original currency and never enter
account balances, budgets, or transaction calculations. A variation is shown
only for positions with a current value. Manually entered valuation values
older than 30 days are visibly flagged.

Trii is the first broker connector. Members initiate OAuth at Trii and grant only
read scopes for balances, portfolio, and movements. PlaENC stores the
OAuth payload encrypted with a dedicated AES-256-GCM key in a server-only vault;
the Data API grants no `anon` or `authenticated` access to that vault. The
connector filters MCP tools to read operations and never requests order
creation/cancellation scopes. It imports positions and available buy/sell
activity as informational portfolio data; imported activity does not create
PlaENC transactions or affect budgets. Daily snapshots run at 08:00
America/Bogota. History starts at the first successful snapshot; missing earlier
dates are not estimated. Manual entries and Trii imports are grouped by original
currency and are not converted into or added to account balances or budgets.

The shared `portfolio_provider_connections`, `portfolio_snapshots`, and
`portfolio_provider_movements` model is provider-neutral. Each imported record
belongs to an explicit connection and retains its broker label, allowing later
connectors to use the same aggregation and historical-date views. Trii is the
only live adapter in this implementation; other providers are manual until a
separate read-only connector passes its own availability, privacy, and accuracy
checks. When a provider is temporarily unavailable, the latest successful
snapshot remains visible with its capture date.

Members can disconnect Trii, which deletes the local token and imported Trii
snapshots/movements and attempts provider revocation. Manual positions remain
owner-controlled. Other brokers remain manual until each connector is separately
assessed. The broker's permissions, available tools, returned data, and provider
terms require authenticated end-to-end validation before this feature is
considered launch-ready. Positions and imported movements are included in
personal-data export and removed with Auth account deletion.

---

## 11. Environment variables

Variables used by the application:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
GEMINI_API_KEY
PADDLEOCR_URL
GOOGLE_OAUTH_CLIENT_ID
GOOGLE_OAUTH_CLIENT_SECRET
CRON_SECRET
TRII_TOKEN_ENCRYPTION_KEY
```

`PADDLEOCR_URL` is optional when Tesseract.js is used as the fallback.
`.env.local` must not be committed or copied into shared documentation or
snapshots.

`TRII_TOKEN_ENCRYPTION_KEY` is a dedicated server-side AES-256 key and must be
configured as a Vercel sensitive secret. It must be independent of Supabase
service-role credentials and must never use the `NEXT_PUBLIC_` prefix.

---

## 12. Development conventions

- Protected pages: `app/(dashboard)/`.
- Reusable components: `components/`.
- Server actions and integrations: `lib/`.
- Migrations: `supabase/migrations/`.
- Generated Supabase types: `src/types/database.types.ts`.
- Browser Supabase client: `lib/supabase/client.ts`.
- Server Supabase client: `lib/supabase/server.ts`.
- Session middleware: `middleware.ts` and `lib/supabase/middleware.ts`.

Keep interface text in Spanish, reuse existing Tailwind patterns, and avoid
duplicating domain logic in pages.

---

## 13. Validation before integrating changes

Run at minimum:

```bash
npm run typecheck
npm run lint
npm run build
```

For calculation changes, also run existing tests, including
`lib/yield-calculation.test.ts`.

Every user-visible change must be reflected in [`readme.md`](./readme.md).
Every schema or business-rule change must update this specification and add the
corresponding migration.
