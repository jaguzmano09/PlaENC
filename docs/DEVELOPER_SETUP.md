# Developer setup and safe onboarding

Status: partial setup only. A clean, independent database installation is not yet verified.

## Start with source and checks

Clone the repository, use a Node.js version supporting experimental TypeScript stripping (Node 22.18+ is a suggested starting point), and run:

```sh
npm ci
npm run typecheck
npm run lint
npm run test:unit
```

See the CI workflow for its actual runtime and build configuration. Do not use production credentials. Some checks may require additional synthetic configuration; report failures rather than treating them as passes.

## Database blocker

The historical migration chain is incomplete as a fresh-install baseline and includes personal DALE repair migrations. Never replay it wholesale or reset a hosted project. Do not copy production rows, credentials or OAuth tokens.

## Baseline acceptance criteria

1. Inventory schema, constraints, grants, functions, triggers and RLS from authorized schema-only sources.
2. Build a reviewed clean baseline in a separate local workspace; exclude personal repairs and data.
3. Create synthetic users and fixtures, then verify isolation, cross-user references, RPC permissions, transfers, budgets, shopping and concurrency.
4. Rehearse clean installation twice and record exact versions, commands and outcomes.
5. Publish safe environment-variable examples and setup instructions only after verification.

See [foundation progress](implementation/FOUNDATION_PROGRESS.md), [threat model](SECURITY_THREAT_MODEL.md) and [readiness plan](OPEN_SOURCE_READINESS.md).

## First contribution candidates

- Add pure unit tests for date and financial formatting edge cases.
- Review English documentation for stale instructions and broken relative links.
- Audit keyboard navigation and accessible names using synthetic data.

These are proposed starter tasks, not completed issues. Avoid changes to financial semantics or production infrastructure without maintainer review.
