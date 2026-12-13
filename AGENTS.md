# Agent entry point

Start here, then open only the documents relevant to the task.

## Current project map

- `docs/README.md`: documentation index and status conventions.
- `docs/PROJECT_CONTEXT.md`: architecture, owner decisions, invariants, current verified state, and known evidence limits.
- `Functional_specification.md`: intended financial behavior. Reconcile it with implementation and schema before changing calculations.
- `docs/ROADMAP.md`: release phases, task dependencies, owner decisions, and remaining gates. A task is not complete merely because it is listed.
- `docs/product/PRODUCT_BRIEF.md`: confirmed product decisions and proposals.
- `docs/product/FINANCIAL_MODEL_PROPOSAL.md`: proposed balance and budget semantics.
- `docs/product/PRIVACY_DATA_MAP.md` and `docs/SECURITY_THREAT_MODEL.md`: privacy boundaries and security risks.
- `docs/product/PORTFOLIO_IMPLEMENTATION_SPEC.md`: portfolio implementation, evidence, and release limitations.
- `docs/implementation/`: migration, privacy, and validation records. These are historical evidence, not general setup instructions.

## Working agreements

- Communicate with the owner in Spanglish. Write code comments and repository documentation in English. Keep product UI in Spanish.
- Make scoped changes, preserve unrelated work, stage explicit paths, and use English Conventional Commit subjects. Push completed commits when appropriate. Never rewrite shared history or expose secrets or personal financial data.
- Every new or substantially changed feature needs clear, accessible Spanish guidance, empty/error states, and desktop/mobile consideration. Update the README and the existing relevant documentation without creating duplicate status files.
- Treat privacy and owner isolation as release requirements. RLS is required even where UI filters exist. Administrative analytics must not expose individual financial records.

## Invariants

- Only confirmed transactions affect financial calculations. OCR and imported entries require review; duplicates and discarded entries stay excluded.
- Reuse `lib/supabase/client.ts` and `lib/supabase/server.ts`; the latter reexports `src/lib/supabase/server.ts`.
- Canonical database types are in `src/types/database.types.ts`; the `lib/types` copy is a compatibility reexport.
- Never copy environment secrets into code, docs, logs, or test output.
- Do not replay the historical migrations wholesale against a fresh/public database. The baseline is incomplete and some personal repair migrations are destructive. Reconcile schema and prepare a safe baseline first.
- Keep balances, budget allocations, and estimated yield distinct.

## Validation

Use Windows PowerShell `npm.cmd` if script execution blocks `npm`.

```text
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run build
```

Run only checks relevant to the change, and report what actually ran. Avoid running build and dev simultaneously against the same `.next` directory. Financial changes need meaningful transfer, rollover, concurrency, and owner-isolation coverage. See `docs/README.md` for setup and evidence references.
