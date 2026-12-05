# PlaENC identity

Status: PlaENC and the selected logo direction are implemented in the application shell, public pages, metadata, and PWA assets. Legal clearance, user recognition, and the full visual system remain open before public launch.

## Name

The owner selected **PlaENC**, expanded as **Plata en Contexto**. Keep this casing in the current draft. Pronunciation and unaided recall still need validation. The phrase is a descriptor, not a tested tagline.

A preliminary public search found exact-name construction businesses in South Korea and Brazil. It did not establish availability or a direct financial-product conflict. The official SIC/SIPI query was not completed. See the evidence and sources in [brand discovery](../../product/BRAND_DISCOVERY.md).

## Selected logo direction

The owner selected **connected allocations**: three paths converging on a shared point. The mark geometry now makes all three paths meet at the terminal point, including the in-app SVG and generated favicon/PWA assets. It should suggest that financial details can be understood together; it must not imply automatic bank connections or a money transfer feature.

![PlaENC lockup draft: connected allocations](./concept-b-allocation.svg)

The [identity preview](./identity-preview.html) shows the lockup, icon scale, provisional colors, and product voice in one place. The icon also has [one-color](./mark-b-monochrome.svg) and [reverse](./mark-b-reverse.svg) drafts.

## Coffee-growing identity direction — 2026-12-04

Status: Cultural direction confirmed by the owner; visual execution is proposed, not implemented or validated by this update.

The owner selected a Colombian coffee-growing origin and territory direction: expressive on the public homepage, subtle and functional in the dashboard. The owner clarified that the identity should be representative rather than primarily personal. Family origins motivated the exploration, but the product must not become a family biography or assume permission to publish personal stories.

Preserve PlaENC and the connected-allocations mark as the current starting point. This direction does not approve a replacement logo, a final palette, a specific regional identity, or public brand clearance. The audience remains people organizing personal finances, not exclusively coffee growers or coffee businesses.

### Proposed creative translation

- Express cultivation, care, continuity, and territory through composition and restrained details, without suggesting investment growth or guaranteed financial results.
- Explore paper-toned surfaces, deep foliage greens, and limited earth accents. Keep status colors semantically distinct; do not use decorative clay tones for warnings by default.
- Use characterful headings selectively and highly legible UI text with tabular monetary figures. Validate fonts before selecting them; use free resources only.
- Explore contour or connected-path motifs on public surfaces as a bridge to the existing mark. Do not place textures, scenery, or illustrations behind financial data.
- Avoid ubiquitous cups, beans, sacks, regional caricatures, or borrowed certification marks. Do not imply that one unconfirmed region represents all Colombian coffee culture.
- Keep financial labels literal: cuentas, bolsillos, ingresos, gastos, transferencias, and presupuesto. Do not rename balances as harvests or savings as seeds.

### Surface rules

- Public homepage: allow stronger visual storytelling, original or properly licensed imagery, and a clear product demonstration using synthetic data. Finance remains the immediate proposition, not coffee sales.
- Dashboard: prioritize period, the primary recording action, well-defined financial figures, and items needing attention. Cultural expression belongs in subtle typography, color, and details, not extra decorative panels.
- Recording and review: minimize distraction, preserve validation and financial terminology, and make the effect of confirmation clear.
- Empty, loading, and error states: distinguish each state. Never substitute zero for failed financial data or imply successful recording before confirmation.

### Execution sequence and acceptance gates

This local design sequence refines P4/P5; it does not replace the wider roadmap or waive P2/privacy release gates.

1. **Direction (current):** record the approved cultural scope, proposed visual translation, and remaining decisions in existing documents.
2. **Financial clarity:** trace the dashboard's period result, balances, budget availability, estimates, and currency scopes before changing labels. Preserve confirmed-only calculations and existing records.
3. **Information structure:** specify one primary recording action, contextual review/alerts, useful budget/account summaries, and charts that adapt to sparse data. Preserve existing capabilities.
4. **Reference validation:** review a dashboard and recording-form concept at mobile and desktop sizes with synthetic data. Confirm cultural fit, scanability, readable monetary figures, and an unmistakably financial purpose before broad visual rollout.
5. **System and implementation:** consolidate tokens, typography, spacing, disclosure indicators, and state patterns; implement in scoped increments and update the corresponding documentation.
6. **Verification:** check keyboard operation, contrast, 200% zoom, narrow screens, long names/amounts, empty/error states, and representative financial scenarios. Run the project's required code validation when source changes occur.

Direction approval is not approval of every visual proposal. Remaining decisions: exact palette, served fonts, motif treatment, image rights/provenance if imagery is used, and reference-screen review. No public promises or user-research results are established here.

### Shared interface audit — 2026-12-04

Source-level observations from the shared stylesheet and reusable dashboard components; this is not a rendered review of the dashboard page.

- `app/globals.css` defines the general ledger palette as CSS variables, while the `.origin-dashboard` rules introduce a second coffee-inspired palette with separate hard-coded colors and shadows. `tailwind.config.ts` exposes only the ledger variables as semantic colors. Before extending the dashboard styling, consolidate these into documented semantic roles without changing the existing visual direction by assumption.
- `ChartCard` keeps chart values available as text, provides an explicit empty state, and uses a compact day-and-amount list when only one to three days have confirmed expenses. Its category palette and several chart colors are hard-coded locally, so later token consolidation should include chart series and maintain distinguishable categories.
- The global reduced-motion rule reduces all transitions and animations to `0.01ms`. Review it against actual interaction feedback so reduced motion removes nonessential movement without making state changes unclear.
- The configured body stack starts with Inter, but the root layout does not load a font asset. Verify the served font and the `font-serif` fallback in the rendered experience before treating typography as settled.

The dashboard page hierarchy, responsive rendering, contrast, keyboard flow, and empty/error states still require a page-level review at desktop and mobile sizes before implementation decisions are finalized.

### Dashboard composition update — 2026-12-05

The dashboard now leads with the selected period, a direct movement-recording action, a clearly qualified calculated result, and a short reading of the largest confirmed COP expense category. Daily and category charts follow that reading; account and pocket details are disclosed on demand. The coffee-growing direction appears through paper-toned surfaces, pine green, and restrained roast accents. The old decorative dashboard seal was removed because it repeated the product name without explaining the finances.

This is an implemented hierarchy and styling change, not validation of the underlying ledger semantics. The result still includes prior rollover and estimated yield, so it is explicitly labeled as calculated and not a bank balance. Authenticated desktop/mobile visual review, contrast, keyboard behavior, and long-name/large-number checks remain required before approving the dashboard as final.

## Working system

| Role | Draft color | Use |
|---|---|---|
| Pine | `#1D5138` | Main mark and primary actions |
| Ink | `#14251D` | Wordmark and readable copy |
| Moss | `#2F6F4E` | Supporting green |
| Paper | `#F4F7F3` | Light surface |
| Muted | `#4D6054` | Secondary copy on light surfaces |
| Clay | `#B96D4B` | Non-text accent at the convergence point; avoid for small text |

These values reuse the current interface as a starting point; they are not an approved palette. Keep Inter as the current UI candidate while checking the actual served font. Final wordmark lettering must not depend on an unspecified browser fallback.

Voice: clear, calm, exact, and nonjudgmental. A working homepage line is “Registra tus movimientos. Entiende tu plata en contexto.” Do not make privacy or financial outcome promises until the relevant behavior is verified.

## Before product rollout

1. Complete SIC/SIPI, domain, app-store, and social-handle clearance for relevant markets and classes.
2. Validate pronunciation and recall with people in the intended audience.
3. Refine the 16 px icon variant and check contrast, monochrome use, and final wordmark outlines.
4. Review the implemented mark and name across the interface, metadata, favicon/PWA assets, and public copy. Finalize the palette and type system before public launch.
