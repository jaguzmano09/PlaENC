# Dashboard surface brief

## Direction contract

**THESIS:** Show money together with the account or pocket that holds it and the category allocation that explains it. Lead with an integrated monthly reading, then make each relationship easy to trace.

**OWN-WORLD:** Keep the current PlaENC dashboard palette as the incumbent system: warm paper, deep pine, moss green, restrained harvest gold, serif display headings, and a clear sans-serif for data. Coffee-growing identity stays subtle. Use thin relationship lines as the single signature move; they connect destinations to their assigned categories without turning the page into a decorative map.

**STORY:** On arrival, the member understands the selected month, COP available across destinations, each foreign currency and its dated COP reference, category budget capacity, confirmed spending, and any category needing attention. The member can trace those values to visible accounts and pockets and move directly to a useful action.

**FIRST VIEWPORT:** Keep the authenticated shell, one clear heading, month selector and movement creation action. Show a compact COP summary, optional foreign-currency reference and concise alerts. Give expense charts prominence before the grouped accounts and category budgets. Both collections show meaningful month-specific figures in collapsed summaries, with detail available on demand.

**FORM:** The selected surface composition is “Dinero conectado,” assigned as candidate 4 in the ordered structural list. Seed reference: `seed:8a30204d62f988d4`. This is a code-led build. The approved first-viewport sketch is `.impeccable/mocks/decision/dashboard-money-context-map.html`.

FINISH: code-led surfaces end with a finish review and verdict; write DESIGN.md only when adopting a global design system, and give any committed raster asset clear provenance

## Boundaries and acceptance

- Preserve current server-side data access, confirmed-transaction filtering, account/pocket/category calculations, monthly period selection, multi-currency reference display, estimated-yield behavior, review counts, charts, account details, and existing routes/actions.
- Do not change formulas, records, schemas, RLS, or financial terminology semantics as part of this visual redesign. If current calculations disagree, surface the limitation and refer it to the financial-model work.
- Derive every displayed figure from current server data. The concept sketch's sample figures and exchange rate are illustrative and must not enter the application.
- Make available amounts, budget allocations, confirmed spending, rollover, estimated daily yield, and FX reference visibly distinguishable. Do not label calculated estimates as verified cash balances.
- Lead with visible movement/receipt actions and explain the COP available amount as budget minus spending plus net adjustments; keep monthly income separate. Combine category distribution and expense destinations in one budget/spending explorer, using location-assigned categories consistently with budget cards. Keep pie selection readable outside the plot and available from keyboard-operated category buttons; retain zero-spending budgets and unassigned spending.
- Render foreign-currency totals in their original currencies and show their COP reference separately, with the reference date/rate made clear where available. Never add unlike currencies without labeling the COP conversion.
- Include the assigned category names beside per-currency totals and on each foreign-currency account row, including an explicit unassigned state.
- Make the foreign-account collection read as a distinct dashboard subsection with an informative heading, account count, and responsive native disclosure; do not style it as a subtitle.
- Let the route illustration show through shared page-panel gradients more clearly while retaining readable contrast; keep inputs and key financial amounts on opaque or high-contrast grounds.
- In the selected category detail, provide a direct link to the matching category budget card for the current period and selected currency. Keep destination links aimed at the specific account or pocket in the dashboard ledger.
- Use task-shaped route loading skeletons throughout the app. Keep the route's coffee-growing scene visible as a restrained watermark, announce loading accessibly, show no fake financial values, and respect reduced-motion settings.
- Prioritize accounts with selected-month movement or a budget; group pockets under their account and place quiet accounts in a secondary disclosure. The compact account and category summaries expose relevant labels and amounts without requiring expansion. Keep all detail accessible through native disclosures.
- Use restrained coffee-region references: warm paper, pine, clay and contour/branch lines; reserve clear, untextured surfaces for figures and controls.
- Cover loading, query error, empty workspace, missing category/budget, no activity, pending review, overspent category, negative available, missing FX reference, and many-account states.
- Product copy remains Spanish, precise, calm, empathetic, and nonjudgmental. Do not present synthetic figures in production.
- Visually review the authenticated dashboard at desktop, tablet, mobile, 320px reflow, and 200% zoom. Verify keyboard focus and screen-reader names; avoid capturing real financial data in committed screenshots.
