# Independent development setup

Status: partial, 2026-12-06. This guide mirrors the checked-in CI workflow; it is not evidence of a successful clean local installation.

## Source-only development

Use Git, Node.js 24 (matching CI), and npm. Clone your fork, or clone the upstream repository for read-only exploration.

```sh
git clone https://github.com/jaguzmano09/PlaENC.git
cd PlaENC
npm ci
npm run lint
npm run typecheck
npm run test:unit
```

For build-only verification, create a local ignored .env.local containing only synthetic placeholders:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=ci-placeholder-anon-key
CRON_SECRET=ci-placeholder-secret
SUPABASE_SERVICE_ROLE_KEY=
```

Do not reuse this configuration for a hosted deployment. It cannot authenticate real users. Run:

```sh
npm run build
npm run verify:foundation
```

The foundation script checks public assets and rejected unauthorized requests; it does not verify authenticated financial flows. On Windows use npm.cmd if PowerShell blocks npm.ps1. Do not run dev and build simultaneously. Never commit .env.local.

## Full isolated installation — blocked

The historical migration chain lacks a reviewed initial baseline and contains personal repair migrations, including the DALE split/reset. Never replay it wholesale or run a database reset against a linked or hosted project.

Required deliverables:

1. Review schema-only definitions, functions, grants, triggers, storage policies and Auth dependencies; exclude all personal data, credentials and environment-specific identifiers.
2. Create a separate, reviewed bootstrap path outside the historical migration chain. Document which historical migrations are superseded; do not alter the deployed migration ledger.
3. Initialize a disposable local Supabase stack with sufficient resources, apply the baseline and seed fictional accounts and transactions for two test users.
4. Verify Auth, RLS, cross-user foreign keys and RPCs, confirmed-only calculations, transfer/rollover and shopping concurrency, and deletion behavior. Keep external providers and scheduled writes disabled.
5. Repeat from a clean clone and publish sanitized commands and results before marking independent installation supported.

See [foundation progress](implementation/FOUNDATION_PROGRESS.md), [security threat model](SECURITY_THREAT_MODEL.md) and [open-source readiness](OPEN_SOURCE_READINESS.md). The earlier local full-stack attempt was blocked; do not infer app isolation from the generic Postgres probe.
