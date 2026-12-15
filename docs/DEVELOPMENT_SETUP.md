# Independent development setup

Status: partial, 2026-12-06. This guide mirrors the checked-in CI workflow; it is not evidence of a successful clean local installation.

## Source-only development

Install Git and Node.js 24 with its bundled npm (the same Node major version as CI). Confirm `node --version` reports `v24.x` and `npm --version` succeeds. Clone your fork, or clone the upstream repository for read-only exploration. Use `npm ci` to install from the committed lockfile.

```sh
git clone https://github.com/jaguzmano09/PlaENC.git
cd PlaENC
npm ci
npm run lint
npm run typecheck
npm run test:unit
```

Run these commands from the repository root. They do not require a database, Supabase CLI, Docker, or production credentials.

For local build and foundation verification, create an ignored `.env.local` in the repository root containing only the synthetic placeholders from CI:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=ci-placeholder-anon-key
CRON_SECRET=ci-placeholder-secret
SUPABASE_SERVICE_ROLE_KEY=
```

Use a clean local checkout. Unset any inherited values for these four variables first so your shell cannot override the placeholders in `.env.local`. Leave `SUPABASE_SERVICE_ROLE_KEY` empty. Never use these values for a hosted deployment. Run:

```sh
npm run build
npm run verify:foundation
```

The foundation script starts and stops local loopback servers and checks public assets and rejected requests. It does not run authorized background jobs, write financial data, or verify signed-in financial flows. It writes a timestamped local result to `docs/implementation/foundation-verification.json`; do not include that generated file in an unrelated PR. Do not run development and production builds concurrently against the same checkout. Never commit `.env.local`.

### Windows PowerShell

Use the same Git commands and create `.env.local` with the same values above. If PowerShell blocks `npm.ps1`, call the Windows launcher directly; there is no need to change the execution policy:

```powershell
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test:unit
npm.cmd run build
npm.cmd run verify:foundation
```

Run the commands in order and stop if a command fails. In your PR, report the OS and versions, checks you ran, and recurring warnings or skipped checks. The checked-in CI job runs on Ubuntu, not Windows.

## Full isolated installation — blocked

The historical migration chain lacks a reviewed initial baseline and contains personal repair migrations, including the DALE split/reset. Never replay it wholesale or run a database reset against a linked or hosted project.

Required deliverables:

1. Review schema-only definitions, functions, grants, triggers, storage policies and Auth dependencies; exclude all personal data, credentials and environment-specific identifiers.
2. Create a separate, reviewed bootstrap path outside the historical migration chain. Document which historical migrations are superseded; do not alter the deployed migration ledger.
3. Initialize a disposable local Supabase stack with sufficient resources, apply the baseline and seed fictional accounts and transactions for two test users.
4. Verify Auth, RLS, cross-user foreign keys and RPCs, confirmed-only calculations, transfer/rollover and shopping concurrency, and deletion behavior. Keep external providers and scheduled writes disabled.
5. Repeat from a clean clone and publish sanitized commands and results before marking independent installation supported.

See [foundation progress](implementation/FOUNDATION_PROGRESS.md), [security threat model](SECURITY_THREAT_MODEL.md) and [open-source readiness](OPEN_SOURCE_READINESS.md). The earlier local full-stack attempt was blocked; do not infer app isolation from the generic Postgres probe.
