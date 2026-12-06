# PlaENC interface design

Status: owner-approved colored-pencil coffee illustrations integrated on 2026-12-06. The dashboard keeps its finance-specific composition; this document records shared interface rules, not a final brand or launch approval.

## Identity

- Keep the product recognizable as personal-finance software. Use literal financial terms and keep Spanish product copy.
- Use the owner-approved coffee-growing direction as visual language: cultivated slopes, connected paths, crop contours, and drying-rack geometry. Do not turn the owner's private origin story into public product copy.
- Place the cultivated-slope scene in the first viewport of the public homepage and access page. The scene combines paths, crop contours, shade trees, and drying-rack geometry. Inside the workspace, use the finca as a low-opacity watermark within shared page headings and the same finca as a larger watermark within the dashboard masthead. The owner approved all three compositions, refined with visible directional colored-pencil strokes and varied pressure. Keep numerical content and form fields on opaque surfaces; heading text may sit above a faded watermark with sufficient contrast.
- On narrow access screens, show the compact scene and login form before the longer product explanation so access stays immediately available.
- Use the owner-approved coffee-plant PlaENC mark with cherries distributed across three branch nodes; `public/brand/plaenc-mark.svg` is canonical. Artwork uses multiply blending, low opacity, and a directional edge fade as part of the paper surface. Public entry and login use page-level watermarks; login fields stay on an opaque canvas. Shared headers and the dashboard masthead use decorative watermark layers with no pointer events or layout space. A second, route-specific scene sits on the page canvas at low opacity: harvest on the dashboard, packing on accounts, drying on category budgets, and distinct scenes for recording, history, shopping, OCR, review, rules, mail, settings, administration and account deletion. The shared header remains consistent. Keep financial content below on clear canvas. These decorative motifs do not imply bank connections, transfers, investment returns, or financial guarantees.

## Shared interface

- Newsreader is the editorial heading face; self-hosted Manrope is the interface face. Both are loaded locally through `next/font/local`.
- CSS variables in `app/globals.css` define paper, warm canvas, ink, moss, pine, roast, harvest, line, and muted roles. Prefer these semantic tokens over local hex colors.
- Use `WorkspacePageHeader` for workspace page titles, descriptions, controls, and optional context. Keep the dashboard's financial masthead specialized. Consent and irreversible-action screens may keep their distinct structure while using the same type and surface tokens.
- Public entry pages lead with a direct product promise and primary action, without a decorative eyebrow or false status indicator. Mark illustrative financial content clearly and use one deliberate elevation layer around its example.
- Keep static information panels visually still; reserve hover changes for actual controls. Primary actions use a clear solid fill without decorative elevation.
- Do not use status dots or badges unless the interface has a real, current status to report.
- Use warm ivory panels with a gentle opacity fade at the outer edge and a single warm-gray border and a 16px radius for shared workspace surfaces. Use muted paper only for secondary grouping, and reserve tinted surfaces for meaningful states.
- Use named fieldsets to divide longer financial forms into task steps. Keep the fieldset itself visually light so location-state summaries remain the only contextual panel inside an account/category group.
- Keep figures and forms on plain, high-contrast surfaces. Roast/harvest accents are decorative; status colors retain their existing meaning.
- Make user-triggered motion explain a state change: reflect reversible checklist changes immediately, announce calculated totals, expose pending state for server actions, and show recovery text when a save fails. Keep transitions brief and respect reduced-motion preferences.
- In review queues, show the original transaction amount and account currency before expansion; group location selection before its dependent category control, and translate internal source codes into user-facing Spanish.
- In transaction history, associate every filter label with its control, retain filters while paging, and show the exact visible range and result count. Keep a single recovery-oriented empty state.
- In category budgets, lead with the category's available amount and its assigned, rollover, and confirmed-spending context. Keep savings, net transfers, and estimated yield available in a clearly named progressive disclosure so category totals remain traceable to their account or pocket sources.
- Dashboard charts, accounts and category-budget sections use native disclosures, initially open, with visible summary controls and keyboard focus. Foreign accounts lead with the original currency amount, followed by a clearly separated COP estimate, rate and reference date. Category expenses use a donut chart with a complete amount/percentage legend and an accessible data disclosure. In the dashboard, prioritize accounts and pockets with activity or budgets in the selected period; within that set, put active destinations with period activity first. Keep account → pocket → category relationships legible in the expense views, and never count both a parent account and its pockets as separate money.
- Surface up to three active account or pocket destinations near the monthly summary, using their existing calculated available amount, category, and period status. Link to the full grouped ledger for the remaining destinations.
- In account management, order active accounts with selected-period activity or a budget first, and apply the same rule to pockets within each account. Keep inactive and quiet destinations available after them.
- In shopping lists, expose each list's live cart total and marked-item count before expansion; keep the detailed total available while shopping, and express supporting price breakdowns as a single ledger row rather than nested metric cards.
- Legal and privacy documents use the document title as their first heading, a readable version/date line where present, and light separators between sections. Keep legal language and version metadata intact during visual refinements.
- At narrow widths, stack actions and context, preserve readable long amounts/names, and avoid horizontal overflow. Keep financial formulas, labels, routes, and actions unchanged during visual work unless separately approved.

## Verification boundary

Public entry was inspected locally at desktop width and 390px mobile width, including the mobile login form. Shared workspace headers and daily/ranking charts were additionally inspected in a temporary development-only composition with synthetic data at desktop and 390px widths. The temporary composition was removed. Authenticated dashboard data and complete internal flows still require browser review, including keyboard focus and text overflow. It does not certify accessibility, user recognition, or release readiness; the coffee-plant logo is owner-approved.
