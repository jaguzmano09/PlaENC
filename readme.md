# PlaENC — Plata en Contexto

<p align="center">
  <img src="docs/brand/plaenc/repository-banner.svg" alt="PlaENC — Your money, in context. Personal finance with Colombian roots." width="100%" />
</p>

PlaENC is a personal finance Progressive Web App designed for people in Colombia who want to record, organize and understand their money across accounts, pockets, categories and budgets.

The working brand draws on Colombian coffee-growing culture, with a focus on clarity, care and continuity. Assisted transaction classification and imports support the experience without replacing the user's review and control.

[Open PlaENC](https://plaenc.vercel.app/) · [Product direction](PRODUCT.md) · [Brand identity](docs/brand/plaenc/README.md)

**Repository navigation:** Start with [AGENTS.md](AGENTS.md) for contributor and agent invariants, then use the [documentation index](docs/README.md) to find current product decisions, implementation status, and historical evidence.

*Working brand identity; final visual system and name clearance remain under review.*

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js\&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react\&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript\&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss\&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase\&logoColor=white)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-black?logo=vercel\&logoColor=white)](https://vercel.com/)

**Live application:**
https://plaenc.vercel.app/

**Repository:**
https://github.com/jaguzmano09/PlaENC

---

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Project status and community

PlaENC is actively developed in public, with an initial focus on Colombian personal finance (COP, Spanish-language UI, America/Bogota). Its community goal is to make privacy-conscious financial workflows easier to understand, improve and eventually reuse. External adoption and downstream dependency have not yet been established. See the [open-source readiness plan](docs/OPEN_SOURCE_READINESS.md) for release gates and evidence requirements.

## 📌 Overview

**PlaENC** is a personal finance management application built as a Progressive Web App (PWA).

The project was created to replace a traditional spreadsheet-based expense tracking workflow with a centralized web application capable of handling:

* Income and expense tracking
* Multiple financial accounts
* Account-specific wallets
* Category-based budgets
* Wallet budgets and rollover
* Transaction review workflows
* Intelligent transaction categorization
* Duplicate transaction detection
* OCR receipt processing with review before confirmation
* Gmail OAuth synchronization for bank notifications
* Shopping lists with purchase and price-history tracking
* Recurring obligations with user-reviewed expense recording
* A private investment portfolio with a read-only Trii connection and manual entries across currencies
* Telegram expense capture is implemented behind independent, explicit linking and capture environment gates (disabled by default)
* Savings and wallet yield tracking
* Monthly budget rollover with an auditable review flow
* Secure user data isolation and future multi-user support

The application is designed around a simple principle:

> **Financial information should be easy to record, easy to understand, and reliable enough to support better financial decisions.**

---

## ✨ Features

### Public homepage

The public homepage introduces the personal-finance workflow and the member-owned investment portfolio. It explains that any member may connect their own Trii account with read-only authorization, add other positions manually, and view native-currency values alongside an estimated COP reference. The portfolio illustration uses fictional sample percentages and is labeled as illustrative; the page does not claim live quotes or automatic connections to other brokers.

### Search discovery

The public sitemap lists indexable informational pages; the private support page remains accessible but is marked noindex and excluded from the sitemap. The robots policy permits crawling Next.js static assets needed to render public pages while retaining the existing restrictions on private routes. These settings do not guarantee indexing or replace authentication.

### Dashboard expense charts

The dashboard shows daily confirmed income, expenses and transfers and compares category budgets with spending and availability. Amounts remain grouped by original currency. The charts provide additional text and details, and do not change financial calculations. Account and category availability can include transfers, carryovers and estimated yield.

### Guidance and first use

The dashboard offers a first-use checklist based on existing accounts and confirmed income and expenses, as well as a compact catalog of product areas. Optional guides explain tasks and point to controls. Guided account creation continues through the first pocket when needed and then to an income. Confirmed guided income and expense submissions return to the updated dashboard. Guide visibility, dismissal and progress are stored per account and available across devices. In the transaction form, a completed description advances the guide to the account step; other instructions remain available to advance manually. OCR extraction and broker synchronization remain subject to their documented reliability limits.

### Recurring payments

Track weekly, monthly, quarterly, annual, or custom day-interval obligations at `/pagos-recurrentes`. An expected amount can be fixed, estimated, or unknown. Registering a payment opens the standard expense form for review; a recurring payment is shown as paid only after the expense is confirmed. Pausing, editing, and archiving are supported. PlaENC does not debit accounts or send external reminders.

### Telegram expense capture (implemented; release checks pending)

Button taps receive an immediate processing acknowledgement. The following message shows the selected account or the final destination; a processing acknowledgement never means an expense has been saved. Live callback latency still needs verification.

The linked member can use `/mes` or `/hoy` and the inline buttons to see confirmed income, expenses and transfers grouped by original currency. The summary preserves an active expense draft and uses Bogotá dates. It does not yet include category budgets or available balances; production delivery and owner-isolation acceptance remain open.

Linked chats can register expenses and income and access day/month summaries, draft resumption and guidance. Starting another complete expense while one is pending asks whether to replace it; an income requires the existing draft to be completed or canceled first. Returning to the menu, help or a summary preserves the draft. Income requires a separate in-chat consent and explicit confirmation, assigns an eligible category to the account or pocket, and stores an appropriate COP reference for foreign currency. The income consent is included in exports and removed on unlink. Live Telegram acceptance is pending.

New Telegram drafts are encrypted at the application layer and bound to their owner; existing drafts remain readable until they expire or are updated. Confirmed movements are stored normally. Telegram bot conversations are not end-to-end encrypted, and real-client acceptance of the encrypted flow remains pending.

Linked bot responses include an inline «Menú principal» button. The menu lists the primary actions directly in the chat; the optional Telegram keyboard may remain available on devices where it was previously displayed. Webhook setup is performed during linking and via the authenticated setup route rather than on every cold start. Verify live menu delivery and latency in a Telegram client.

The deterministic Telegram flow is implemented for expenses. A message such as `Gasté 10000 en almuerzo` or a bare `10000 en almuerzo` first shows the amount and description for confirmation or correction, then lists every active account and pocket with inline buttons (explaining when a destination lacks an assigned category or monthly budget), and finally requires explicit confirmation. Foreign-currency accounts show their currency code; confirmed expenses store the daily or manually entered COP reference rate. `/start` and successful linking show a welcome message with usage instructions. Linking and expense capture use separate gates, enabled in Production for owner-authorized testing and off by default in new environments; the privacy page describes the data flow and retention. Synthetic database isolation/retry scenarios still need verification. WhatsApp was deferred; its application integration was removed while historical migrations remain.

### Investment portfolio

Manual funds can use statement units and a unit price in any supported currency. The optional [SFC lookup](https://www.datos.gov.co/d/qhpu-8ixx) sends only public business and participation codes. Members confirm the share class, date and currency because the source omits currency. The calculator copies a manual total. After saving, members can separately opt into scheduled SFC pricing with confirmed units, business code, participation type and a fingerprint of the fund, manager and compartment. The signed portfolio job checks up to ten least recently checked funds per invocation. On save, members can opt into SFC unit refresh or confirm a manual equity symbol for Colombia (COP) or the US (USD). With Trii market access, up to eight manual symbols per sync are queried independently of broker holdings. Responses require matching symbol and currency. Quote-only results never enter broker snapshots. Missing prices preserve the stored value. Reconfirm the source when editing. Migration `20261213220518_portfolio_linked_prices` is applied. Live scheduled refresh still needs observation.

If an owner expressly accepts rounded fund units or an unconfirmed class for SFC tracking, the position, allocation and total are marked approximate. Contributions or withdrawals require updated units; published SFC cuts may lag the broker. In the manual investment journal, members can optionally apply a same-day stock or ETF purchase or partial sale to an existing manual position. Purchases use average cost, sales use the recorded average cost, and linked records cannot be deleted separately. Funds, full sales and historical operations are not applied automatically.

Manual sales accept an optional total acquisition cost for the units sold. Gross realized results exclude sales without cost. Dividends and fees are separate entries. Currency summaries cover all manual entries regardless of the selected broker date. The journal lists 50 entries per page. Broker holdings, budgets and trades are independent.

The portfolio opens with separate actions for adding a holding, importing CSV and recording an operation. Switching actions keeps local drafts. The explorer prioritizes broker history and separates holdings, imported movements and the manual journal. Recording an operation does not update holdings. Trii has a separate connection panel. Current allocations show a selected percentage in the ring, possible manual/import overlaps remain counted with a warning, and the alert filter defaults to 3% on each visit. Broker history offers 7, 14 or 30 daily cuts and excludes current manual positions. Select a quoted stock or ETF to compare unit prices within one connection, provider asset ID and currency. Missing endpoint quotes suppress the percentage. This is price movement only, excluding trades, fees and distributions. A scheduled time is an estimate.

Trii quote support is implemented defensively and had its first live verification on 2026-12-13: a manual sync valued all five imported stocks and both funds, and the owner confirmed the chart. Its connection requests `market:read`; holdings are read before recognized read-only quote tools. Local and US tools only receive matching positions; analysis/research/news and instrument-search tools are excluded. A compatible fresh market quote now determines a stock/ETF market value (`unit price × quantity`); if no quote is available, the most recent broker-reported value remains as a labeled fallback. Trii does not return an observation timestamp, so PlaENC records its fetch time and never calls it real-time.

The default allocation lists instruments with their asset types and shares of known value. Filter by class or group by broker. Unpriced holdings are listed separately. The private operations journal is exported with account data and does not recalculate holdings.

Adding an investment starts with an optional name or ticker search. [OpenFIGI](https://www.openfigi.com/api/documentation) identifies securities. Choose a listing to preview a compatible read-only Trii quote, enter units and purchase cost yourself, then opt into tracking. Search Acciones y Valores for Colombian funds and confirm the SFC class, currency and units against your statement. Manual valuation remains available.

When a selected US/USD or Colombia/COP stock or ETF has no current Trii quote, members with market access can still opt into future quote attempts and enter a manual value. Unvalued positions are named in the allocation view and excluded from monetary totals until valued. A saved tracking request does not guarantee provider coverage.

For stock and ETF positions without a current quote, members can enter a manual price per unit and PlaENC calculates the total from their quantity. The value is user supplied and is not an automatic market feed. Independent automatic stock pricing remains unimplemented pending a provider with suitable coverage and display rights.

Trii-linked manual positions rotate through the scheduled quote queue even when a previous quote is unchanged, and retain the last value when a quote is unavailable.

Read-only production checks on December 18 observed repeated successful weekday scheduler runs and a recent successful Trii sync. This does not prove coverage of every instrument; VXUS had no saved price or linked source when checked. See the portfolio specification for remaining isolation and provider-validation work.

Trii stock quantities can arrive without a total value, with an explicit per-share price, or with neither. A fresh compatible stock quote supplies the current market value and per-unit price, even when the broker also reports an older total. If quote retrieval fails or returns an invalid/mismatched result, the broker-reported total or a valid holdings per-unit value remains the fallback. Historical charts use saved broker cuts by currency.

The CSV template previews up to 100 manual positions across brokers before a single insert. Use semicolons and decimal points. Open-position comparisons use known positive costs and known valuations per currency. They exclude dividends and closed positions.

Trii connection and import are separate steps. Any authenticated member can connect their own Trii account; OAuth binds the grant to that member, and owner-scoped RLS protects imported positions and movements. Production discovery confirmed read-only quote tools for the local and US markets; market-specific tools are only called for matching positions. A manual sync on 2026-12-13 stored seven positions (five stocks, two funds), and the owner confirmed the allocation chart and totals. Technical quote diagnostics are kept in server logs without financial amounts, position names, emails, or tokens and are not exposed in the member interface. PlaENC requests read scopes only, encrypts tokens server-side, never submits orders, and deletes local imported data on disconnect; provider-specific retention and applicable product terms remain documented diligence items rather than an account-role restriction.

The private `/inversiones` view stores manual positions and has a provider-neutral model for broker connections, snapshots, and imported movements. Its allocation chart groups known values by asset type, instrument, or broker, within an original currency or across currencies in estimated COP when every currency has a usable FX reference. Selecting a chart slice or legend row shows that asset's value and percentage of the current selection; the visual legend and tooltip also give an accessible text equivalent. The overview prioritizes allocation, accumulated values by currency, stock-price change notices, and positions; connection, history, and editing tools are secondary sections. Manual stock/ETF valuation changes compare per-unit price across edits, and broker-imported shares use source quote comparisons. A shared 3% threshold applies to stocks and ETFs from either source. Manually entered positions only update when their owner saves a new valuation; this is not an automatic quote feed or daily return. Migration `20261213203122_portfolio_manual_quote_change_tracking` is applied. Manual funds record contribution amount/date without inventing units or live returns; current value is optional and manually supplied. A database lease prevents concurrent syncs and limits repeat requests; transient MCP requests receive one bounded retry. Movement imports follow up to five cursor pages, deduplicate repeated broker movement IDs, and omit an incomplete page sequence. Supabase Cron has three weekday reads (09:30, 12:30, 15:30) and one weekend read (10:00), America/Bogota, signed with an HMAC secret kept in Supabase Vault. The schedule is configured, but no Cron execution has been recorded yet; automated operation still needs repeated production verification. A signed production sync completed once; Trii's optional cash response remains unrecognized and is skipped without blocking stocks and funds. The interface persists sync health and offers reauthorization when Trii expires its grant; the last successful cut remains visible during provider outages. PlaENC never collects broker passwords or sends/cancels orders; holdings never enter account balances or budgets. Any authenticated member can connect their own Trii account. Provider data retention/display terms still need written clarification before broad release. See the [portfolio implementation specification](docs/product/PORTFOLIO_IMPLEMENTATION_SPEC.md) for current behavior and the remaining release gates.

### 💳 Account & Wallet Management

Organize transactions across different financial sources and accounts.

The current data model supports accounts such as:

* Nequi
* Ualá
* Bancolombia
* DaviPlata
* Dale
* Cash

Accounts can optionally contain **wallets**, allowing more detailed organization of available funds.

For example:

```text
Nequi
├── Market
├── Services
└── Other Expenses
```

The database model is designed so that additional accounts can support wallets in the future without requiring structural changes.

New workspaces can create categories directly from the category-budget or
new-transaction journey. Existing accounts lead the accounts screen, while
account creation remains available as a clear secondary action.

---

### 🧾 Transaction Management

Transactions are designed around a structured lifecycle rather than being treated as simple records.

Supported transaction types include:

* Income
* Expense
* Transfer
* Savings
* Investment

Transactions can originate from different sources:

```text
Manual
OCR
Bank notification
Historical migration
```

Each transaction can also have a status:

```text
pending_review
confirmed
duplicate
discarded
```

Only **confirmed transactions** are included in financial calculations such as dashboards, budgets, and wallet balances.

This prevents automatically imported data from affecting financial summaries before it has been reviewed.

---

### 🤖 Intelligent Categorization

The project integrates **Gemini API** to support automatic transaction classification.

The system is designed to combine AI suggestions with learned categorization rules.

For example:

```text
"NETFLIX.COM"
      ↓
Known pattern?
      ↓
Yes → Subscriptions
      ↓
No → Gemini classification
```

When a user corrects an automatically suggested category, the application can store that decision as a reusable categorization rule.

This allows the system to gradually improve its suggestions based on the user's own financial behavior.

---

### 🧾 OCR Receipt Processing

Members can upload a receipt image from the dashboard. The browser reduces
oversized images, and PlaENC's application servers validate format, signature,
and a 20-megapixel ceiling before preprocessing. Tesseract.js is the default
server-side path. An external OCR/AI provider receives an image only when its
server-side gate is enabled and the member explicitly opts in for that upload;
OCR requests do not send the member's category names. A pending review draft is
created before processing so a function timeout leaves an editable manual item.
The existing per-member quota limits attempts to 10 per hour.

Uploads are limited to 4 MB after optional browser resizing, within Vercel's
4.5 MB function payload ceiling and Next.js Server Action body limit. OCR results
remain pending until the member reviews them. Receipt images, OCR text, and
provider diagnostics are not persisted; the transaction keeps only a bounded
confidence score and extraction-engine label in `raw_data`.

---

### 📧 Gmail Bank Notification Sync

The application supports connecting one Gmail account through OAuth and
associating monitored sender addresses with financial accounts. Gmail history
is synchronized incrementally, and imported transactions are placed in the
review queue. Repeated `external_reference` values are marked as `duplicate`
instead of being silently deleted.

The scheduled sync runs daily through Vercel at 06:00 UTC. OAuth refresh
tokens remain server-side.

---

### 🛒 Shopping Lists

The `/mercado` section supports stores, shopping lists, items, completion and
purchase registration. Purchase prices can be retained as history to make
future grocery planning easier. The collapsible price-memory section includes
a store selector that only lists stores with registered price history, so prior
prices can be reviewed per store when needed. Current shopping lists are also
contained in a collapsible section, and opening one list automatically closes
any other open list to keep the workspace focused.

---

### 📈 Savings and Yield Tracking

Accounts and wallets can record savings operations and configured yield rates.
Daily yield is calculated from the configured effective annual rate and is
included in the relevant dashboard and rollover calculations.

---

### 🔍 Duplicate Detection

Bank notifications and other automated sources may occasionally contain the same transaction more than once.

The system therefore uses an `external_reference` to identify potential duplicates.

Instead of silently deleting a suspected duplicate, the transaction can be marked as:

```text
duplicate
```

The user can then review the transaction and determine whether it should actually be considered a duplicate.

This approach preserves the original information while keeping the final financial record under user control.

---

### 📊 Category Budgets

Budgets can be defined per category and month.

For example:

```text
Market
Budget:       $500,000
Spent:        $325,000
Available:    $175,000
```

The amount spent is calculated from confirmed transactions instead of being stored as an independent static value.

Budget alert thresholds can also be configured to notify the user when spending reaches a specified percentage.

---

### 👛 Wallet Budgets & Rollover

Wallets can have their own monthly budgets.

The project distinguishes between:

```text
Assigned amount
+
Rollover amount
=
Available budget
```

This makes rollover transparent and auditable.

For example:

```text
Previous month remaining:   $120,000
New monthly allocation:     $300,000
-----------------------------------
Available this month:       $420,000
```

The rollover mechanism does not create artificial transactions in the ledger.

---

### 📩 Automated Bank Notifications

The architecture supports automated transaction ingestion from bank notifications.

The planned flow is:

```text
Bank notification
        ↓
Email / webhook ingestion
        ↓
Transaction extraction
        ↓
Duplicate detection
        ↓
Categorization
        ↓
Pending review
        ↓
User confirmation
        ↓
Financial calculations
```

This allows automation without sacrificing user control over financial records.

---

### 📧 Gmail Integration

The project architecture includes support for connecting a Gmail account through OAuth.

The purpose is to identify financial notification emails and associate them with the corresponding account.

For security, sensitive Gmail tokens are designed to remain server-side and are never exposed to the client.

---

### 📱 Progressive Web App

The application is designed as a **PWA**, allowing it to behave more like a native application while remaining web-based.

The PWA configuration includes:

* Web app manifest
* Standalone display mode
* Application theme colors
* Installable experience
* Responsive interface

The application can therefore be accessed from desktop and mobile environments using a single codebase.

---

## 🏗️ Architecture

The application follows a modern full-stack architecture:

```text
┌───────────────────────────────┐
│           Client              │
│       Next.js / React         │
│       Tailwind CSS            │
└───────────────┬───────────────┘
                │
                │ Authenticated requests
                ▼
┌───────────────────────────────┐
│        Next.js Server         │
│     App Router / Middleware   │
│       Server-side logic       │
└───────────────┬───────────────┘
                │
        ┌───────┴────────┐
        │                │
        ▼                ▼
┌───────────────┐  ┌───────────────┐
│   Supabase    │  │   Gemini API  │
│               │  │               │
│ PostgreSQL    │  │ AI processing │
│ Auth          │  │ Classification│
│ RLS           │  │ OCR workflows │
└───────────────┘  └───────────────┘
```

### Main components

| Layer          | Technology                  |
| -------------- | --------------------------- |
| Frontend       | React                       |
| Framework      | Next.js App Router          |
| Language       | TypeScript                  |
| Styling        | Tailwind CSS                |
| Authentication | Supabase Auth               |
| Database       | PostgreSQL                  |
| Data security  | Supabase Row Level Security |
| AI/OCR         | Gemini API, Tesseract.js and optional PaddleOCR |
| PWA            | Web App Manifest            |
| Hosting        | Vercel                      |

---

## 🗄️ Data Model

The application is designed around a user-owned financial data model.

Core entities include:

```text
users
 │
 ├── accounts
 │     └── wallets
 │
 ├── categories
 │
 ├── transactions
 │
 ├── category_budgets
 │
 ├── wallet_budgets
 │
 ├── categorization_rules
 │
 ├── duplicate_review_log
 │
 ├── email_sources
 │
 └── gmail_connections
```

Each user's financial information is isolated through PostgreSQL Row Level Security (RLS).

The intended security model is:

```text
User A
 ├── Accounts
 ├── Transactions
 ├── Categories
 └── Budgets

User B
 ├── Accounts
 ├── Transactions
 ├── Categories
 └── Budgets
```

User A must never be able to access User B's financial records.

---

## 🔐 Security

Security is a fundamental part of the application's architecture.

The project uses:

### Supabase Authentication

User authentication is handled through Supabase Auth.

### Row Level Security

Financial tables use PostgreSQL Row Level Security to enforce user-level data isolation.

### Server-side secrets

Sensitive credentials such as service-role keys and OAuth refresh tokens must remain on the server and must never be exposed through client-side code.

### Review before financial calculations

Automatically imported transactions remain outside financial calculations until they are confirmed.

This prevents unverified automated data from silently modifying balances or budgets.

---

## 🚀 Getting Started

### Prerequisites

Make sure you have installed:

* Node.js
* npm
* Git
* A Supabase project

You can verify your Node.js installation with:

```bash
node --version
npm --version
```

---

### 1. Clone the repository

```bash
git clone https://github.com/jaguzmano09/PlaENC.git

cd PlaENC
```

---

### 2. Install dependencies

```bash
npm ci
```

---

### 3. Configure environment variables

Create a local environment file:

```bash
.env.local
```

Add the required Supabase configuration:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_server_only_service_role_key
GEMINI_API_KEY=your_gemini_api_key
PADDLEOCR_URL=your_optional_paddleocr_url
GOOGLE_OAUTH_CLIENT_ID=your_google_client_id
GOOGLE_OAUTH_CLIENT_SECRET=your_google_client_secret
CRON_SECRET=your_cron_secret
```

`PADDLEOCR_URL` is optional when using the local Tesseract.js fallback. Gmail
OAuth variables are required for the email integration, and `CRON_SECRET` is
required by the scheduled endpoints.

Telegram expense capture is optional. Configure every variable below; while any
one is missing or invalid the feature stays off:

```env
TELEGRAM_BOT_TOKEN=your_bot_token_from_botfather
TELEGRAM_BOT_USERNAME=your_bot_username_without_at
TELEGRAM_WEBHOOK_SECRET=32_to_256_url_safe_characters
TELEGRAM_LINK_SECRET=32_or_more_characters
TELEGRAM_CHAT_HASH_SECRET=32_or_more_characters
TELEGRAM_LINKING_ENABLED=false
TELEGRAM_EXPENSE_CAPTURE_ENABLED=false
```

`TELEGRAM_LINKING_ENABLED` is the master switch. While it is not `true`, the
webhook acknowledges every update without processing it and the app hides the
linking form. `TELEGRAM_EXPENSE_CAPTURE_ENABLED` also requires linking to be
enabled and only turns on expense capture. `TELEGRAM_WEBHOOK_SECRET` may contain
only letters, digits, `-` and `_`, because Telegram validates that value as a
header.

Linking relies on Telegram-signed verification in two ways. The primary path is a
Mini App (`/telegram/connect`) opened from a one-time
`t.me/<bot>/connect?startapp=<token>` link: Telegram sends signed `initData`, and
the server validates its HMAC-SHA256 signature, token lifetime, and consent
window before linking. The alternative path uses the official Telegram Login
Widget, which redirects a signed payload to `/api/telegram/login` within the same
consent window. Configure the production domain with `@BotFather`:

* `/setdomain plaenc.vercel.app` for the Login Widget (or the alternative
  production domain `control-de-gastos-personales-nine.vercel.app`).
* `/newapp` with Web App URL `https://plaenc.vercel.app/telegram/connect` and
  short name `connect` (must match `TELEGRAM_MINI_APP_SHORT_NAME`) for the Mini
  App.

Once a chat is linked, the connection card in PlaENC opens the private bot chat
directly (`https://t.me/<bot>`), linking sends a welcome message with usage
instructions, and `/start` repeats the welcome instead of asking the member to
link again.

The app registers the webhook from itself and builds its URLs from
`NEXT_PUBLIC_SITE_URL`, so linking only works on those two hosts; local
development cannot complete a link. Migrations
`20261216000000_telegram_login_widget.sql`,
`20261216010000_telegram_webapp_link.sql`, and
`20261216020000_telegram_expense_foreign_currency.sql` add the consent, link,
Mini App token, and foreign-currency confirmation RPCs. Option buttons use
inline keyboards; the webhook re-registers `callback_query` delivery while
handling the first message after a deployment.

Register both production Gmail OAuth callback URLs in the Google OAuth client:
`https://plaenc.vercel.app/api/gmail/callback` and
`https://control-de-gastos-personales-nine.vercel.app/api/gmail/callback`.
The app uses the origin of the request that started the flow. Local development
uses `http://localhost:3000/api/gmail/callback` if that URI is registered.

> ⚠️ Never commit `.env.local` or any secret key to Git.

---

### 4. Configure Supabase

Create a Supabase project and configure:

* PostgreSQL database
* Supabase Authentication
* Database migrations
* Row Level Security policies

The repository includes database migrations under:

```text
supabase/migrations/
```

**Fresh-install blocker:** the historical migration chain lacks a complete reviewed baseline and includes personal repair migrations. Do not replay it wholesale, run `supabase db reset` against an existing environment, or connect to the hosted production database. A sanitized, reproducible baseline and isolated Auth/RLS verification are pending. See [foundation progress](docs/implementation/FOUNDATION_PROGRESS.md) and [open-source readiness](docs/OPEN_SOURCE_READINESS.md). Until then, a fully functional independent installation is not supported by these instructions.

---

### 5. Start the development server

```bash
npm run dev
```

The application will be available at:

```text
http://localhost:3000
```

---

## 🧪 Development Commands

The project provides the following npm scripts:

### Development

```bash
npm run dev
```

Starts the Next.js development server.

### Production build

```bash
npm run build
```

Creates an optimized production build.

### Production server

```bash
npm run start
```

Starts the application in production mode.

### Type checking

```bash
npm run typecheck
```

Runs the TypeScript compiler without generating output.

### Linting

```bash
npm run lint
```

Lint uses the checked-in Next.js/TypeScript ESLint configuration and runs without
interactive setup. Existing warnings are reported but do not fail the check.

### Unit tests and CI

```bash
npm run test:unit
```

The GitHub Actions workflow runs lint, typecheck, unit tests, the production build,
and foundation HTTP checks with placeholder public Supabase values. It does not
receive production credentials or execute authorized cron jobs.

### Foundation HTTP verification

After a successful production build, run:

```bash
npm run verify:foundation
```

The script starts and stops two local production servers on temporary ports. It
checks public PWA assets, protected routes, and rejected cron requests with missing
or invalid configuration. It never sends an authorized cron request and supplies
no service-role write key. Evidence is saved to
`docs/implementation/foundation-verification.json`.

Public installation assets remain available without a session. Gmail sync rejects
a missing `CRON_SECRET` before creating a privileged database client. Full offline
installation, authenticated flows, and production configuration need separate checks.

For product scope and current progress, see [the roadmap](docs/ROADMAP.md),
[the P0 product brief](docs/product/PRODUCT_BRIEF.md), and
[the first foundation delivery](docs/implementation/FOUNDATION_PROGRESS.md).

---

## ☁️ Deployment

The application is designed to be deployed using **Vercel**.

Typical deployment flow:

```text
GitHub repository
        ↓
      Vercel
        ↓
Environment variables
        ↓
    Next.js build
        ↓
   Production app
```

When deploying, configure the required environment variables in the Vercel project settings.

For the scheduled jobs, configure `CRON_SECRET` in Vercel (Production and
Preview if you test there). Vercel sends it as an `Authorization` header when
it invokes the protected endpoints. The configured jobs are:

* `/api/cron/rollover` — `0 5 1 * *`
* `/api/gmail/sync` — `0 6 * * *`

The rollover endpoint can be tested manually with:

```bash
curl -i -H "Authorization: Bearer $CRON_SECRET" \
  https://plaenc.vercel.app/api/cron/rollover
```

The endpoint processes the previous calendar month and writes only `rollover_amount`
for the current month. An existing `assigned_amount` and category `amount` are preserved.
The category rollover is stored separately, so running the endpoint twice does not
duplicate it. If the request
returns `500` with `CRON_SECRET no configurado`, add that environment variable and
redeploy before testing again.

The current production deployment is:

https://plaenc.vercel.app/

---

## 📂 Project Structure

```text
PlaENC/
│
├── app/                    # Next.js App Router
│
├── components/             # Reusable UI components
│
├── lib/                    # Shared utilities and integrations
│
├── public/                 # Static assets and PWA manifest
│
├── src/                    # Generated/shared TypeScript types
│
├── supabase/
│   └── migrations/         # Database migrations
│
├── .github/
│   └── copilot-instructions.md # Contexto compartido para agentes
│
├── Functional_specification.md # Functional and data specification
│
├── middleware.ts           # Authentication/session middleware
│
├── next.config.mjs         # Next.js configuration
├── tailwind.config.ts     # Tailwind configuration
├── tsconfig.json          # TypeScript configuration
├── vercel.json             # Vercel configuration
└── package.json            # Project dependencies and scripts
```

---

## 🔄 Transaction Lifecycle

One of the key design principles of the application is that automatically captured transactions should not immediately affect financial calculations.

```text
                 ┌─────────────┐
                 │   Manual    │
                 └──────┬──────┘
                        │
                        ▼
                  ┌───────────┐
                  │ Confirmed │
                  └─────┬─────┘
                        │
                        ▼
              ┌────────────────────┐
              │ Budgets / Dashboard│
              │ / Account balances │
              └────────────────────┘


OCR / Bank notification
          │
          ▼
   Pending review
          │
     ┌────┴────┐
     │         │
     ▼         ▼
 Confirmed   Duplicate
     │         │
     ▼         ▼
 Financial   Review
 calculations
```

This workflow provides a balance between automation and human verification.

---

## 🧠 AI-Assisted Workflow

The categorization system is designed to combine deterministic rules with AI.

```text
Transaction
     │
     ▼
Known categorization rule?
     │
   ┌─┴─┐
  Yes  No
   │    │
   ▼    ▼
Category  Gemini
            │
            ▼
       Suggested category
            │
            ▼
       User review
            │
       ┌────┴────┐
       │         │
    Corrected  Accepted
       │         │
       └────┬────┘
            ▼
   Improve categorization
```

This hybrid approach reduces unnecessary AI calls while allowing the system to learn from user corrections.

---

## 🛣️ Roadmap

The project is actively evolving. Planned and ongoing improvements include:

### Core Finance

* [x] Account management
* [x] Category-based organization
* [x] Transaction lifecycle and review queue
* [x] Financial dashboard with account/category highlights
* [x] Budget analytics and alert thresholds
* [ ] Monthly financial summaries

### Automation

* [x] Gmail OAuth integration
* [x] Automated bank notification ingestion
* [x] OCR-based invoice processing
* [x] Automated transaction categorization
* [x] Duplicate detection and review
* [ ] Continuous categorization learning

### Additional features

* [x] Shopping lists and purchase price history
* [x] Savings operations and yield configuration
* [x] Monthly wallet/category rollover with review
* [ ] Advanced yield and financial reports

### PWA

* [x] Web manifest
* [ ] Install experience improvements
* [x] Offline fallback shell
* [ ] Push notifications

### Security

* [x] Supabase Authentication
* [x] Row Level Security architecture
* [ ] Comprehensive cross-user security testing
* [ ] Expanded API authorization testing
* [ ] Security hardening and dependency updates

### Developer Experience

* [x] Unit test coverage for yield calculations
* [ ] Broader automated tests
* [ ] End-to-end testing
* [ ] CI/CD checks
* [ ] Improved error monitoring
* [ ] Technical documentation

---

## 📈 Design Principles

The project follows several principles:

### 1. User control

Automation should assist the user, not silently modify financial records.

### 2. Data integrity

Financial calculations should be derived from confirmed transactions whenever possible.

### 3. Privacy by design

Financial information belongs to the user and must remain isolated from other users.

### 4. Explainable automation

AI-generated classifications should be reviewable and correctable.

### 5. Incremental learning

User corrections should improve future automated suggestions.

### 6. Maintainable architecture

The application should remain modular enough to evolve from a personal tool into a multi-user platform.

---

## 🤝 Contributing

Start with the [contribution guide](docs/CONTRIBUTING.md), [public roadmap](docs/ROADMAP.md), and [security threat model](docs/SECURITY_THREAT_MODEL.md). Use synthetic data only. Report non-sensitive bugs through [GitHub Issues](https://github.com/jaguzmano09/PlaENC/issues); follow the [security reporting policy](SECURITY.md) for vulnerabilities. Original PlaENC software is MIT-licensed; third-party materials retain their own terms.

This project is currently developed primarily as a personal finance application.

If you would like to contribute:

1. Fork the repository.
2. Create a feature branch.

```bash
git checkout -b feature/your-feature
```

3. Make your changes.
4. Run the available checks:

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run build
```

5. Commit your changes.

```bash
git commit -m "feat: add your feature"
```

6. Push the branch.

```bash
git push origin feature/your-feature
```

7. Open a Pull Request.

For significant architectural or database changes, please document the reasoning behind the change.

---

## ⚠️ Important Security Notice

This application handles potentially sensitive financial information.

Before deploying your own instance:

* Never commit API keys or credentials.
* Keep Supabase service-role credentials server-side.
* Configure Row Level Security correctly.
* Verify that API routes enforce authentication.
* Do not expose OAuth refresh tokens to the client.
* Test that one authenticated user cannot access another user's data.
* Use separate development and production credentials.

> **Do not use real financial credentials, API secrets, or private tokens in source code.**

---

## 📄 License

Original PlaENC software and associated documentation are licensed under the [MIT License](LICENSE). Third-party dependencies, imported skills, fonts, brand assets and media are not relicensed; see [scope and third-party notices](THIRD_PARTY_NOTICES.md). Redistribution clearance for unverified materials remains pending.

---

## 👨‍💻 Author

**Javier Guzmán**

Electrical & Electronics Engineering student / Electronics Engineer.

This project is part of an ongoing effort to build practical software solutions while exploring full-stack development, cloud databases, authentication, AI-assisted automation, and Progressive Web Applications.

---

## ⭐ Project

If you find the project interesting, consider giving it a ⭐ on GitHub.

**Repository:**
https://github.com/jaguzmano09/PlaENC

**Live application:**
https://plaenc.vercel.app/
