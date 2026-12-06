# Phase 2 remediation progress

Date: 2026-12-05

Status: scoped source remediation applied; live authenticated browser and accessibility
verification remain open.

This record applies the implementation-ready findings from
`PlaENC_Phase2_Audit.md`. It does not rewrite the dated audit or certify
financial correctness, security, responsive behavior, or WCAG 2.2 AA.

## Applied changes

| Finding | Remediation | Evidence / limitation |
|---|---|---|
| A01 | Added category creation for empty workspaces and an always-available “create another” action on category budgets; names are user-owned and limited to 80 characters. Category lookup/insert errors and success are announced, and return paths are restricted to the supported local route. | Repeated, empty, and fresh-user browser flows still require live verification. |
| A02 | Associated labels with date, type, account, wallet, category, destination, description, amount, exchange amount and necessary-state controls in new, edit and review forms. Account, pocket, budget-threshold and yield controls have labels. | The dedicated browser/screen-reader keyboard pass remains open. |
| A03 | Transaction status is reloaded for the month of the selected date; expenses remain blocked until matching-period status data is loaded. Entry and confirmation explicitly identify the selected financial period. | Live historical-entry verification remains open. |
| A04 | Replaced the dashboard shortcut that merged review counts with Gmail by a source-neutral `Revisión` shortcut. | The global review count still includes all pending sources by design; email-specific counts require a separate source query. |
| A05 | Clarified that the dashboard pocket count is limited to pockets with budget or movement in the selected period. | Live period-count verification remains open. |
| A06 | Moved account creation behind a clear add-account disclosure after existing account summaries. Empty workspaces open the creator automatically. | Live account-management verification remains open. |
| A07 | Added persistent desktop navigation with active-page semantics while retaining the mobile drawer. The drawer has dialog semantics, Escape-to-close, focus containment and focus restoration. | Keyboard behavior has not been exercised in a browser; responsive presentation remains for the planned visual audit. |
| A08 | Clarified in UI copy that category available values aggregate their assigned account/pocket locations and do not create a second pool of money. No financial formula or persisted record was changed. | The existing P2 contract and live transfer/rollover scenarios must close this separately. |
| A09 | Added explicit accessible month names and visible Spanish period context. | Native month-picker text remains browser-locale-dependent; tablet/mobile density has not been captured locally. |
| A10 | Preserved skip navigation, semantic headings, chart alternatives and disclosure controls while changing the tested surfaces. | Full contrast, target-size, keyboard and screen-reader validation remains open. |

## Validation

- `npm.cmd run typecheck`: passed.
- `npm.cmd run lint`: passed.
- `npm.cmd run test:unit`: 52 tests passed.
- `npm.cmd run build`: passed.

The local Playwright Python package is not installed and the Docker daemon is
unavailable. The local Supabase migration history is not a safe clean-install
baseline, so it was not started or replayed. No authenticated live browser flow
or two-user isolation test was run.

## Open Phase 2 gates

- Reproduce A01-A10 in real authenticated 390x844, 834x1112 and 1440x900
  viewports; add 320px reflow and 200% zoom.
- Exercise keyboard focus, drawer close/Escape/focus restoration and screen-reader
  names/errors/status announcements.
- Complete two-real-session synthetic isolation for reads, writes, RPCs,
  exports and storage.
- Validate transfer, investment, overspend, negative/zero rollover,
  multi-currency and large-number scenarios.
- Complete actual contrast and target-size checks before claiming WCAG 2.2 AA.

## Current-main reconciliation — initiated 2026-12-05

The audit report remains a historical snapshot of source commit
`7d939b9b3da5c47eeb1624755eded0033094c945`. The repository was at
`4cbc0b6c0c49c4c7120bf464fe8e2814c1b721ca` when this follow-up began. Because
dashboard, account, transaction, authentication, and financial-model files
changed after the audit snapshot, A01-A10 must be mapped to the current source
and reproduced where the original finding still applies. Do not carry a finding
forward as an active defect solely because it appears in the historical report.

This reconciliation has not yet been completed. No authenticated live-browser,
responsive, accessibility, two-real-session, or expanded financial scenario
verification is claimed by this entry. The owner's direction for a complete
dashboard redesign is tracked in P5.1 of `docs/ROADMAP.md`; the redesign must
preserve current calculations until financial semantics are separately
resolved and verified.

No production data, credentials, service-role configuration or privacy policy
was changed during this remediation.

## Dashboard implementation — 2026-12-06

The owner approved a revised dashboard composition after the historical audit.
The selected month and movement action lead; compact financial context and alerts
follow. Daily spending and a category amount ranking precede the account and
budget collections. The account collection groups pockets beneath their parent,
orders selected-month activity and budgets before quiet accounts, and keeps
details in native disclosures. Category budgets expose consumption, remaining
amount and threshold state in each collapsed summary; expanding shows funding,
rollover, transfer, estimated yield and assigned destinations.

The design introduces restrained coffee-region cues through warm paper, pine,
clay, serif headings and small contour/branch strokes. Decorations stay away
from figures. The monthly calculations, query scope, authentication, RLS,
currency references and existing routes were not changed. Grouped account
figures sum only the funded child destinations and disclose partial funding;
they are presentation summaries, not verified bank balances or new funds.

Validation on source commit `7c3a49b62f64ed43a5aa7d4b6ddde4407956e2ce`:
`npm run typecheck`, `npm run lint`, `npm run build` and 56 unit tests passed, including
three account-grouping cases for month priority, cross-account isolation,
negative available values and missing versus zero budgets. The live
responsive/keyboard review must be recorded separately once completed.
This implementation does not certify WCAG 2.2 AA or the broader
two-user data-isolation audit.

The deployed production revision `66ef5c298f732762ea5c39e73d039217895b511a`
reached Vercel READY and was reviewed in the authenticated dedicated demo
account on desktop (1363 px browser viewport). The month heading, chart-first
order, three account summaries, six category summaries, native account/pocket
and budget disclosures, period-specific links and absence of horizontal
overflow were observed. The screenshot
`evidence/dashboard-redesign-desktop.jpg` contains only synthetic demo data.
Mobile/tablet viewport, keyboard and assistive-technology testing remain open;
this desktop observation does not establish those results.
