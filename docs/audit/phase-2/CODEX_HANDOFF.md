# Codex handoff - Review and remediate Phase 2 findings

## Goal and scope

Review the authenticated audit, reproduce the findings against current main, and prepare scoped fixes in the owner's next authorized implementation session. The present commit only imports documentation and evidence. It does not implement or approve the proposed visual redesign, change financial semantics, or close Phase 2.

Read root `AGENTS.md` and its required project references first. Read this directory's `README.md`, the Markdown report, the existing financial model proposal, privacy data map and current brand documentation. Reconcile dated claims with current code and hosted metadata. An audit observation is evidence for investigation, not automatic authority to rewrite formulas or records.

## Triage order

| Priority | Finding | First investigation | Completion evidence |
|---|---|---|---|
| P1 | A01 - Empty-user category dead end | Category lifecycle, first-income form and fresh-user initialization | A synthetic new user creates a category, funds a destination and records an expense through supported UI only |
| P1 | A02 - Unnamed transaction controls | New/edit forms, month inputs, pocket creation and review controls | Associated labels/descriptions and keyboard/screen-reader verification; preserve existing field behavior |
| P1 | A03 - Historical-date context | Date-dependent location status and final review summary | Selected and displayed financial periods are explicit; historical entry does not imply current data belongs to that month |
| P2 | A04 - Correo badge includes manual items | Dashboard pending count and destination route | General review count is source-neutral or email count filters email sources; all-period scope is explicit |
| P2 | A05 - Existing unfunded pockets counted as zero | Dashboard count scope versus account management | Count and label consistently explain whether pockets are active, funded or period-active |
| P2 | A08 - Budget source ambiguity | Authoritative location assignments versus category mirrors and intended rules | Traceable explanation and synthetic regression cases; no financial formula change without an agreed contract |
| P2/P3 | A06/A07/A09 - Hierarchy, navigation and locale | Existing account management, menu, naming and native date controls | Approved design direction, preserved feature map, actual responsive evidence |
| Preserve | A10 - Existing accessibility foundations | Skip link, chart data, sparse-day alternative and disclosure controls | No regression while fixing the above |

## Implementation boundaries

- Use synthetic accounts and synthetic data exclusively. An admin role does not authorize browsing personal financial records.
- Never put demo credentials, its email address, session state, service-role keys, `.env` values, receipt contents or bank emails into commits, screenshots or logs.
- Keep authentication, confirmation, RLS, grants, ownership validation and provider privacy gates intact. Do not bypass these to make a test pass.
- Do not rerun historical migrations or run the original fixture again. The demo already has 90 records. This upload deliberately includes no seed executable, production mutations or cleanup script.
- Do not change, confirm, discard or delete existing demo records simply to obtain cleaner screenshots. Preserve the reviewed fixture unless a later task explicitly authorizes a controlled change and records it.
- Do not interpret fixture-only zero rollover/yield as correct historical accounting. Pending, duplicate and discarded records must remain excluded from confirmed calculations.
- Preserve currencies, transfers, investment tracking, legacy savings compatibility, review, account/pocket organization, rollovers, yield estimates, rules, shopping and optional integration gates. Focused proposal screens are not a complete feature specification.
- Keep the product UI in Spanish for Colombia, technical files in English, and owner communication in Spanglish.
- Distinguish reproducible defects from visual judgments. Request approval for a concrete reviewed redesign or financial-semantics change before implementing it. Do not ask again for routine work already authorized in the implementation session.

## Verification gates

1. Establish actual authenticated viewports at 390 x 844, 834 x 1112 and 1440 x 900. Add 320 px reflow and 200% zoom. The supplied proposal artboards do not count as application tests.
2. Exercise keyboard navigation, drawer Escape/close/focus restoration, form instructions/errors, focus visibility and screen-reader names. Measure actual contrast and target spacing; apply WCAG exceptions rather than assuming every short inline link fails.
3. Complete isolation with two real synthetic authenticated sessions plus anonymous access. Test reads, writes and referenced ownership without fetching other users' personal records. Extend coverage to RPCs, exports and storage as authorized.
4. For financial changes, use meaningful transfer, rollover, concurrency, currency and confirmed-status scenarios. Establish agreed semantics before implementation.
5. Run the root repository's required checks for application changes: typecheck, yield tests, lint and production build. Do not run build and dev concurrently against `.next`. Documentation-only imports do not establish these checks passed.
6. Add `REMEDIATION_PROGRESS.md` with finding ID, reproduction, final change, validation evidence, relevant commit and remaining limitations. Keep this original report as a dated snapshot. Never mark Phase 2 complete until the remaining live checks are actually done.

## Suggested next task prompt

> Read AGENTS.md and docs/audit/phase-2/README.md, CODEX_HANDOFF.md and PlaENC_Phase2_Audit.md. Review current main and reproduce A01-A05 with synthetic accounts only. Present the diagnosis and any design or financial decisions that require approval. When implementation is authorized, fix confirmed defects in scoped commits, preserve functionality/authentication/RLS/privacy and document meaningful validation in REMEDIATION_PROGRESS.md. Treat the high-fidelity boards as proposals, not an approved redesign. Keep tablet/mobile live testing, two-session isolation and full accessibility validation explicitly open until verified. Communicate in Spanglish, document in English and retain Spanish Colombian UI copy.
