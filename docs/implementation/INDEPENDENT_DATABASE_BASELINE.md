# Independent database baseline

Status: inventory completed; baseline generation and execution pending (2026-12-06). Issue #5.

## Read-only structural inventory

Catalog-only queries against the existing PlaENC project returned 26 public tables, all with RLS enabled (none forced), 23 policies, 42 routines, 35 non-internal triggers and 59 foreign keys. No application rows or credentials were queried. Counts are a point-in-time comparison target, not proof of security.

Public tables: account_deletion_jobs, accounts, budget_rollover_reviews, categories, categorization_rules, category_budgets, document_versions, duplicate_review_log, email_sources, gmail_connections, ocr_rate_limits, price_history, product_events, shopping_list_items, shopping_lists, shopping_purchase_draft_lines, shopping_purchase_drafts, stores, support_requests, transactions, user_document_acceptances, user_profiles, wallet_budgets, wallets, yield_configs, yield_rates.

## Baseline extraction

Use a schema-only dump into a private scratch directory, not a data dump. Consult https://supabase.com/docs/guides/local-development/cli-workflows and inspect the installed CLI help for db dump and explicit target flags. Do not use db pull against production because it can update remote migration history. Do not publish the raw dump. Review defaults, routine bodies, comments, grants, extensions, triggers, auth/storage customizations and environment-specific literals for secrets, identifiers and personal information. Reconcile the result with canonical database types and application queries. Preserve historical migrations without replaying them.

Use a separate local workspace with its own Supabase config and migration directory. Generate the baseline migration with the CLI, populate it only with reviewed schema definitions, and hand-author synthetic seed data and required public reference documents. No external providers, cron writes or production keys. Do not link the disposable workspace to a hosted project.

## Acceptance gates

- Clean local start and reset in an unlinked disposable workspace; repeat from scratch.
- Compare schema, constraints, grants, policies, triggers and routines with reviewed inventory; explain intentional differences.
- Create two fictional users via local Auth; test read/write/update/delete isolation and cross-owner foreign-key and RPC rejection.
- Test anonymous access, privileged functions, token isolation and account deletion.
- Test confirmed-only balances, transfer atomicity, rollover, shopping idempotency and concurrent purchase attempts.
- Run unit tests, lint, typecheck, build and foundation HTTP checks; record sanitized evidence.
- Review third-party notices and public artifacts before release.

## Blockers

No complete schema-only dump has been obtained or reviewed in this session. No local stack is available through the repository connector. Earlier full-stack startup was blocked on the owner's environment; see FOUNDATION_PROGRESS.md. Do not mark issue #5 complete or publish a release based on this inventory. No remote schema, migration ledger or application data was changed.
