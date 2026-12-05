# Dashboard surface brief

## Direction contract

**THESIS:** Show money together with the account or pocket that holds it and the category allocation that explains it. Lead with an integrated monthly reading, then make each relationship easy to trace.

**OWN-WORLD:** Keep the current PlaENC dashboard palette as the incumbent system: warm paper, deep pine, moss green, restrained harvest gold, serif display headings, and a clear sans-serif for data. Coffee-growing identity stays subtle. Use thin relationship lines as the single signature move; they connect destinations to their assigned categories without turning the page into a decorative map.

**STORY:** On arrival, the member understands the selected month, COP available across destinations, each foreign currency and its dated COP reference, category budget capacity, confirmed spending, and any category needing attention. The member can trace those values to visible accounts and pockets and move directly to a useful action.

**FIRST VIEWPORT:** Keep the established authenticated shell and familiar navigation. Use one clear page heading and period selector; an integrated summary row for COP available, foreign-currency totals, assigned budget, confirmed spending, and priority alert; then a visible account/pocket-to-category relationship list. Keep movement creation prominent. Charts and deeper account detail follow below the fold without hiding the first useful account summaries.

**FORM:** The selected surface composition is “Dinero conectado,” assigned as candidate 4 in the ordered structural list. Seed reference: `seed:8a30204d62f988d4`. This is a code-led build. The approved first-viewport sketch is `.impeccable/mocks/decision/dashboard-money-context-map.html`.

FINISH: code-led surfaces end with a finish review and verdict; write DESIGN.md only when adopting a global design system, and give any committed raster asset clear provenance

## Boundaries and acceptance

- Preserve current server-side data access, confirmed-transaction filtering, account/pocket/category calculations, monthly period selection, multi-currency reference display, estimated-yield behavior, review counts, charts, account details, and existing routes/actions.
- Do not change formulas, records, schemas, RLS, or financial terminology semantics as part of this visual redesign. If current calculations disagree, surface the limitation and refer it to the financial-model work.
- Derive every displayed figure from current server data. The concept sketch's sample figures and exchange rate are illustrative and must not enter the application.
- Make available amounts, budget allocations, confirmed spending, rollover, estimated daily yield, and FX reference visibly distinguishable. Do not label calculated estimates as verified cash balances.
- Render foreign-currency totals in their original currencies and show their COP reference separately, with the reference date/rate made clear where available. Never add unlike currencies without labeling the COP conversion.
- Keep at least the available accounts/pockets and category relationships visible without requiring a disclosure. Handle large counts through clear grouping and a deliberate “view all” path.
- Cover loading, query error, empty workspace, missing category/budget, no activity, pending review, overspent category, negative available, missing FX reference, and many-account states.
- Product copy remains Spanish, precise, calm, empathetic, and nonjudgmental. Do not present synthetic figures in production.
- Visually review the authenticated dashboard at desktop, tablet, mobile, 320px reflow, and 200% zoom. Verify keyboard focus and screen-reader names; avoid capturing real financial data in committed screenshots.
