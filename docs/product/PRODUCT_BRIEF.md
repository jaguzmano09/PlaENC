# Product brief — P0

Status: In review. Owner-confirmed decisions and proposed details are separated below.
Source: owner feedback, roadmap v2, and repository assessment. This brief does not describe every capability as already implemented.

## Confirmed decisions

| ID | Decision | Evidence |
|---|---|---|
| D01 | Initial audience: individuals in Colombia managing personal finances; COP; America/Bogota | Owner explicitly confirmed the proposed audience/currency/timezone in the P0 questions |
| D02 | Primary benefit: record and organize personal financial movements | Owner selected recording/organization over planning or reconciliation |
| D03 | Gmail and OCR are enabled progressively after individual reliability checks | Owner explicitly selected progressive availability |
| D04 | Public homepage must attract attention and explain the product immediately | Owner roadmap feedback |
| D05 | Distinctive identity must support a functional, enjoyable experience | Owner roadmap feedback |
| D06 | Owner retains ordinary account capabilities plus protected product administration | Owner roadmap feedback |
| D07 | Privacy is a cross-phase priority | Owner roadmap feedback |
| D08 | Documentation/comments and Git commit messages in English; owner communication in Spanglish | Owner communication and Git feedback |
| D09 | Do not describe the current product as a beta; its existing capabilities are considered part of the product and remain subject to continuous improvement | Owner feedback on P0.3 |
| D10 | The homepage, member, and admin journeys are accepted as proposed in this brief | Owner feedback on P0.7 |
| D11 | No external provider is approved for processing personal financial data yet. Source contains Gemini and optional configurable PaddleOCR outbound paths; production configuration and provider approval are unverified. These paths must remain fail-closed until reviewed. | Owner feedback on P0.8, source review, and default-off processing gates |
| D12 | Operate with free resources only for now; no paid provider or infrastructure is authorized | Owner feedback |
| D13 | Transfers move money between tracked accounts/pockets. There is no separate savings movement type; a purpose-named pocket is a piggy bank funded/emptied by transfers, which do not create income or spending | Owner's COP 20,000/COP 15,000 transfer example and clarification to remove the savings transaction type |
| D14 | Account/pocket balance tracks money currently held; income, expenses, and transfers update it. Category budget is a separate monthly allocation funded by categorized income and adjusted by the signed prior-month available balance. A carried deficit reduces the next month's available allocation. EA yield uses the pocket's current balance, not a budget cap. | Owner's definitions of pocket balance, budget, yield, and rollover |
| D15 | Show the exact negative available amount when expenses exceed assigned funds and make it reviewable instead of clamping to zero; do not hide or reject a real expense | Owner accepted displaying the negative and reviewing alternatives |
| D16 | An account without pockets has one account category. An account with pockets has no account category; each pocket has its own independent category. Categories are assigned only through transactions: confirmed income assigns a missing category to its selected account or pocket, and transfers can assign a missing endpoint category inline. Expenses inherit the location's assigned category and are blocked unless both that category and a monthly location budget exist. Account and pocket settings display category and budget as read-only context. Transfers debit the source category/location allocation and credit the destination category/location allocation alongside balances. They do not create income or spending, and consolidated totals remain unchanged. | Owner feedback on category assignment, expense validation, and account/pocket context |
| D17 | Available is calculated at the account or pocket level from that location's monthly budget, spending, net transfers, and its own estimated yield. The effective annual yield rate is configured and applied per pocket (or per standalone account when it has no pockets); categories never share or override a destination's rate. The category view and dashboard aggregate those same location values by each location's assigned category; a category with multiple locations displays their sum. They must not use an independent category total that disagrees with its underlying locations. | Owner feedback that category, pocket/account, and dashboard available amounts must remain coherent, including each destination's own EA rate |

| D18 | Replace the current product name and logo from scratch. Build the wider identity around the selected name/logo, while critically assessing which existing visual assets merit adaptation rather than preserving or discarding them by default. | Owner feedback on identity direction |
| D19 | Product language should be financially precise while remaining calm, empathetic, and nonjudgmental. | Owner feedback on tone |
| D20 | Explore a read-only conversational financial assistant as a product opportunity. It is not approved for implementation or external-model processing; privacy, evidence, and free-resource constraints apply. | Owner proposal and current free-only/privacy requirements |
| D21 | Allow personal accounts in currencies other than COP, independent of provider. A cross-currency transfer must show the relationship between the debited and received amounts so a P2P exchange can be checked. | Owner's Airtm example and explicit clarification that the feature must support any account in another currency |
| D22 | Improve first-use usability so a new member can understand and complete core tasks without relying on prior knowledge of PlaENC. Sequence: UX foundations first, then recurring payments, then the investment portfolio; each new feature must include its own user-experience work. | Owner's roadmap feedback on new-user usability and confirmed sequence |
| D23 | Recurring-payment tracking should support any kind of recurring obligation and scale across recurrence schedules. Each occurrence may have any actual amount; a suggested/fixed amount is optional. Marking an occurrence paid opens a prefilled expense transaction for user review and confirmation; it must not silently create a confirmed movement. The dashboard should show whether the obligation was paid in the current period. | Owner confirmed broad recurring-payment scope, flexible amounts, and the proposed transaction-based payment flow |
| D24 | The investment portfolio should aim to cover available asset classes and multiple brokers, adding broker integrations incrementally. Trii is the first requested connector, with read-only OAuth and no trade scopes. Unsupported assets/brokers must be clearly identified rather than blocking supported portfolio data. | Owner confirmed broad asset/broker scope and requested Trii integration; actual consent, exact provider payload/coverage, terms, and end-to-end validation remain open |
| D25 | New and expanded features must be adapted to the agreed user-experience direction, with clarity and usability treated as delivery criteria rather than follow-up polish. | Owner's explicit sequencing and UX feedback |
| D26 | Original channel proposal: a concise WhatsApp expense-capture flow that extracts amount and description first, asks for an account/pocket, inherits its category, validates its budget, and writes only after explicit confirmation. The proposed 950-message cap and Meta no-fee conditions applied to WhatsApp only. This channel choice was deferred on 2026-12-14. | Owner's original WhatsApp flow and free-use constraints; superseded as the active channel |
| D27 | Defer WhatsApp and plan Telegram as the first messaging expense-capture pilot. Preserve amount/description-first parsing, explicit account/pocket selection, inherited category and budget checks, review before confirmation, owner isolation, idempotency, short-lived drafts, and abuse controls. Do not accept real messages until privacy, provider configuration, database migration, and synthetic security/reliability checks are complete. Telegram's lack of per-message fees does not guarantee zero hosting or database cost. | Owner chose to postpone WhatsApp and proceed with Telegram |

### Identity direction update — 2026-12-04

Owner-confirmed: integrate a representative Colombian coffee-growing cultural identity rather than a primarily personal/family story, with stronger expression on the public homepage and subtle, functional expression in the dashboard. The personal-finance audience and core recording task remain unchanged. PlaENC and connected allocations remain the current starting point; final visual choices and public clearance are not approved by this decision. See the [identity execution direction](../brand/plaenc/README.md#coffee-growing-identity-direction--2026-12-04).

This update supplements the historical P0 identity entries below; it does not mark P0 or P4 complete.

## Product definition

For people in Colombia whose movements are scattered across accounts, wallets, cash, and manual records, the platform provides one private place to record, organize, find, and correct their personal movements.

The initial job is: after money moves, record it with little effort and later understand what happened, where, and when. Budget planning and spending capacity build on trustworthy records; neither is a prerequisite for making the first useful entry.

Proposed core outcome: a new member can create a financial account, record an expense, find it in history, and correct it without database setup or creator instructions.

A public promise can describe that outcome only once the journey is implemented and verified.

## Three journeys

| Surface | Person and need | Next meaningful action | Success evidence |
|---|---|---|---|
| Public homepage | Visitor asks what it does, who it is for, and whether to trust it | Understand a synthetic example, then create an account or sign in | First-impression explanation and a working entry path |
| Personal workspace | Member wants to record and retrieve movements | Add a movement, inspect its account/date/status, then find or edit it | Successful task from empty setup; accurate history and financial effects |
| Owner administration | Owner wants to understand adoption and reliability | Review aggregate usage/outcome metrics and investigate operational failures through sanitized evidence | Defined, current metrics without exposing another member's finances |

Returning members should reach sign-in and recording quickly. Public acquisition content should not obstruct their routine work. The homepage concept and route layout will be designed in P4/P5, not silently changed here.

## Current product scope and public-readiness proposal

The owner does not consider the current product a beta and considers its existing capabilities part of the product, subject to improvement. This does not waive quality, security, privacy, or correctness gates for public access. Gmail and OCR availability remains progressive, as confirmed in D03. The table below is an implementation/readiness inventory, not a proposal to remove or silently defer existing features.

| Capability | Proposed classification | Delivery gate |
|---|---|---|
| Public homepage and clear access | Essential | Truthful positioning, synthetic preview, accessible desktop/mobile journey |
| Registration, confirmation, recovery, settings | Essential | End-to-end access and recovery without creator help |
| Account setup and optional wallets | Essential | Ownership, sensible first setup, no mandatory bank connection |
| Manual income/expense recording | Essential | Complete validation, clear result, correction path, no duplicate submissions |
| History, filtering, editing | Essential | Records remain discoverable beyond the current 300-row cap |
| Accurate balances and state explanations | Essential | P2 agreement across views; estimates distinguished from recorded money |
| Budget assignment | Existing core capability | A usable amount editor and precise budget terminology; never required before first recording |
| Review queue and categorization | Required when assisted capture is enabled | Unconfirmed imports do not affect calculations; corrections are recoverable |
| Transfers, savings, investments | Existing capabilities; semantics under financial-model review | P2 correctness and compatibility before changing calculations |
| Gmail/OCR | Progressive, owner-confirmed | Feature-specific correctness, privacy, recovery, and resource gates |
| Shopping and price memory | Existing capability subject to improvement | Existing personal records preserved; purchase handoff remains correct |
| Yield estimation | Existing capability subject to improvement | Assumptions/limits explicit; separate estimates from recorded cash if that rule is approved |
| Owner metrics area | Essential administration | Trusted role provisioning and aggregate visibility; never a financial-data browser |
| Billing, shared households, teams, multiple currencies | Deferred pending a product decision | No implementation implied by this brief |

This is a release-readiness inventory, not permission to delete features or data from the current personal workspace.

## Experience and identity requirements

The functional character should be precise, approachable, respectful, and easy to return to. The brand should be recognizable in task behavior as well as appearance.

Preserve as product principles: human control over automated capture, Spanish interface, user-owned organization, and clear transaction states. Replace the current name and logo; treat existing colors and typography only as candidates for adaptation into the new coherent identity.

Evaluate creative directions against audience relevance, recognition, comprehension, emotional appeal, task success, and consistency between the homepage promise and actual use. P4 owns naming, visual selection, and the design system.

Avoid moral judgment about spending, fabricated social proof, unsupported bank synchronization claims, and claims of full anonymity or guaranteed financial outcomes.

## Operating assumptions and open decisions

Proposed working approach: controlled public access, existing infrastructure, optional providers gated independently, and no payment integration in the first implementation block.

Still open: public access policy, support capacity/contact, exact retention schedules, final brand constraints, and financial-model choices identified in FINANCIAL_MODEL_PROPOSAL.md. The owner confirmed free-resource-only operation for now. Do not substitute arbitrary dates, budgets, or commercial targets for these decisions.

## P0 task evidence

| Task | Status | Artifact/evidence |
|---|---|---|
| P0.1 | Confirmed | D01 |
| P0.2 | Confirmed | D02 |
| P0.3 | Partially confirmed | D03, D09, and current scope table; feature-specific public-readiness gates remain |
| P0.4 | Partially confirmed | D13–D15 establish transfer, savings, yield, rollover, and overspend semantics; opening balance/history cutoff, savings-goal representation, product-specific yield terms, and rounding remain to specify. See FINANCIAL_MODEL_PROPOSAL.md. |
| P0.5 | In review | Identity requirements above; see later roadmap/design evidence |
| P0.6 | In review | Operating assumptions above; budget/capacity not invented |
| P0.7 | Confirmed | D10 and three journey definitions above |
| P0.8 | Principle confirmed; policy pending | D07, D11 and PRIVACY_DATA_MAP.md; Gemini/PaddleOCR are source-level outbound paths but no provider is approved/configuration-verified for personal data; default-off gates were added |

P0 is in review, not complete. D01–D08 do not approve all proposals by association.
