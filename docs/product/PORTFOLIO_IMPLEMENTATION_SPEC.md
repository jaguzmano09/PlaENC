# Investment portfolio implementation specification

## Current owner checkpoint — 2026-12-13

Manual funds can use statement units and a unit price in any supported currency. The optional [SFC lookup](https://www.datos.gov.co/d/qhpu-8ixx) sends only public business and participation codes. Members confirm the share class, date and currency because the source omits currency. The calculator copies a manual total. After saving, members can separately opt into scheduled SFC pricing with confirmed units, business code, participation type and a fingerprint of the fund, manager and compartment. The signed portfolio job checks up to ten least recently checked funds per invocation. Stocks and ETFs can follow an explicitly selected same-owner Trii quote of matching type and currency during sync. Missing prices preserve the stored value. Editing a position disables the link. Migration `20261213220518_portfolio_linked_prices` is applied. Live scheduled refresh still needs observation.

Manual sales accept an optional total acquisition cost for the units sold. Gross realized results exclude sales without cost. Dividends and fees are separate entries. Currency summaries cover all manual entries regardless of the selected broker date. The journal lists 50 entries per page. Migration `20261213212855_portfolio_journal_totals` is applied. A rolled-back 56-row fixture checked full totals, missing costs and cross-owner isolation. Broker holdings, budgets and trades are independent.

The portfolio opens with separate actions for adding a holding, importing CSV and recording an operation. Switching actions keeps local drafts. The explorer prioritizes broker history and separates holdings, imported movements and the manual journal. Recording an operation does not update holdings. Trii has a separate connection panel. Current allocations show a selected percentage in the ring, possible manual/import overlaps remain counted with a warning, and the alert filter defaults to 3% on each visit. Broker history offers 7, 14 or 30 daily cuts and excludes current manual positions. Select a quoted stock or ETF to compare unit prices within one connection, provider asset ID and currency. Missing endpoint quotes suppress the percentage. This is price movement only, excluding trades, fees and distributions. A scheduled time is an estimate. A rolled-back authenticated-role check verified demo ownership, denied cross-owner reads and updates of a synthetic manual position, and hid the other owner’s snapshots. Live OAuth and repeated scheduled runs remain unverified.

The homepage-wide refresh to reflect the platform's newer capabilities is explicitly deferred. The existing homepage Trii section remains published; it should not be treated as the final product-wide positioning update.

The portfolio foundation is available to all authenticated members: manual positions, Trii read-only OAuth, encrypted provider credentials, owner-scoped portfolio data, imported holdings, periodic sync, quote-derived stock values, and an allocation chart by asset type or broker. In the owner's verified Trii snapshot, five local stocks and two funds were valued and displayed. Fund values are broker-reported balances, not NAV-derived unit valuations. Quote fetch time is not an exchange observation time; prices may be delayed, and scheduled sync is periodic rather than real-time. The member screen can show a 3% change against a comparable preceding saved quote; this is not a guaranteed daily return or a proactive push/email alert.

The portfolio overview now leads with the allocation chart, followed by per-currency accumulated values, stock-price change notices, and positions; Trii connection details, history, and manual tools are secondary sections. Members can select a chart slice or its legend row to see the selected asset's value and share of the visible total; the chart tooltip and accessible legend also show both. Manual stock/ETF valuations now compare unit values across edits, while imported holdings use their provider quote comparison. The same 3% threshold applies without a broker-specific gate. Manual comparisons only update when the member saves a new valuation; they are not automatic quotes. Migration `20261213203122_portfolio_manual_quote_change_tracking` is applied in production. Lint, typecheck, and focused comparison tests passed locally; an authenticated live visual review is still blocked because no demo session is available in the browser.

Remaining portfolio work, in priority order:

1. **Prove member isolation and the full connection journey:** run an authenticated non-admin Trii connection and repeat-sync, plus synthetic two-user RLS/API isolation checks. Code paths are member-scoped, but a second-member live OAuth journey has not been evidenced.
2. **Close automation operations:** the two Supabase Cron jobs are present, but a read-only production check found zero recorded executions so far. Observe multiple scheduled runs end-to-end; verify stale/failure state and recovery when a grant expires; add a clear freshness/next-update status and operational alerting where feasible. Current retry, lease, failure-preservation, and reauthorization UX are implemented. Proactive member notification is not.
3. **Close provider coverage gaps:** verify the US quote path when a US holding is available; determine whether Trii exposes cash in a supported shape; verify movement pagination and deduplication across separate syncs. Unsupported asset classes and brokers remain manually managed.
4. **Improve valuation and performance:** document and implement fund NAV/units only with an identified confirmed fund/share class and permitted source. Trii does not provide verified cost basis for imported stocks, so per-position realized/unrealized returns are incomplete; do not infer them from snapshot changes. Validate the meaning of the existing quote-change notice.
5. **Complete the release review:** assess provider terms and data-retention/display rights, then review desktop/mobile, keyboard and assistive-technology flows, including empty, stale, error, reconnect and disconnect states.

The next implementation should begin with automated regression coverage for a second member's authorization/data boundary and operational sync states, then address the most useful user-visible automation gap. Do not expand the homepage or claim real-time prices as part of that work.

Status: Implementation in progress, based on owner feedback through 2026-12-13 and current repository/provider evidence. This does not approve new provider, billing, or data-redistribution commitments. Manual positions are available to every member. Any authenticated member can connect their own Trii account; provider-specific retention and product terms remain diligence items, not an application role gate. A successful owner snapshot was confirmed on 2026-12-13, but repeatable live verification and the release gates below remain open.

Current reliability and UX implementation (2026-12-13): additive migration `20261213180000_portfolio_quote_freshness_and_sync_health` is applied and catalog-verified. Imported positions persist quote source, fetch time, delayed/market-open state, per-unit price, and percent change versus the preceding saved quote where the identity, currency, and timestamp are comparable. Cash balances are imported as broker-reported cash grouped by currency; an unrecognized optional cash response no longer invalidates stock/fund holdings (fix `ae24607`). US positions are routed only to US quote tools. The sync endpoint claims a database lease before refresh, limits manual requests to one per minute and scheduled requests to one per five minutes, refreshes with bounded concurrency/fair ordering, and makes one retry for transient MCP/network failures. A valid complete holdings read remains publishable when a quote call fails; failed syncs preserve the previous cut and update operational status. When Trii's grant expires, the persisted sync error now shows an explicit reauthorization message and action on the next portfolio visit, not only after a manual attempt. Movements now follow up to five cursor pages, deduplicate repeated external IDs within a cut, and are withheld when the provider signals more pages without a usable cursor or exceeds the page cap; these cases have synthetic tests, but Trii's live pagination contract and repeat-sync deduplication remain unverified. The member view no longer displays the quote-diagnostics panel or cookie; server logs retain only bounded tool names and counters. UI copy labels provider-reported balances, delayed quotes, market-closed prices and fetch time without claiming live market timestamps. A change notice is shown for moves of 3% or more from the preceding saved quote, explicitly not as a daily-return guarantee. Supabase Cron is active and catalog-verified: three weekday reads (09:30, 12:30, 15:30) and one weekend read (10:00), America/Bogota, signed with an HMAC secret held in Supabase Vault. A signed production run completed successfully after the cash-parser fix. Migration `20261213183600_portfolio_sync_cron_timeout` sets pg_net's request timeout to 50 seconds to match the endpoint's 45-second processing bound. Trii's optional cash tool remains unsupported and is skipped. Privacy notice `2026-12-13.2` is active in Supabase and deployed at `0391230`. A live non-admin OAuth round trip remains unverified. Any authenticated member can connect their own Trii account; repeatable scheduled success, US positions, and live movement-pagination behavior still need verification.

Implementation progress (2026-12-13): `/inversiones` displays a circular allocation of known manual/imported values by asset type or broker, within a selected original currency, plus a text list and a count of unvalued positions. A manual Trii refresh after the quote-adaptation deploy stored seven positions (five stocks, two funds), and all seven had a current value; the owner confirmed the allocation chart and totals. Diagnostics then identified `get_stock_quote`/`get_us_stock_quote`, their required arguments and response fields, and confirmed that analysis tools should not be used as quote sources. The Trii parser no longer treats balances as holdings or a previously parsed tool response as proof that a later portfolio response decoded successfully. The current status above supersedes historical notes below where assumptions changed.

Current stock valuation rule: a fresh, market-matched quote determines `unit_price × quantity`, even if Trii reports a position total. If a quote is missing, stale, or mismatched, retain the broker-reported total or valid holdings price as fallback. This makes the displayed quote's source and fetch time essential context; it is not an exchange timestamp or real-time guarantee.

Portfolio follow-up (2026-12-12): The screen now shows a COP reporting estimate for known-valued positions only when each foreign currency has a dated reference no more than seven days before the selected cut. Missing FX or unvalued positions make it an explicitly partial subtotal; native-currency amounts remain visible. The existing Frankfurter reference supplies supported fiat quotes, so unsupported currencies such as USDC do not receive an invented COP value. A separate manual fund type now records contribution amount and date, with an optional member-entered current value. Internally it stores one placeholder unit solely to preserve the existing position schema; this is not a verified participation unit and the UI never presents it as one. Fund NAV automation remains pending.

The circular chart now offers a combined estimated COP view when every displayed currency has an accepted dated FX reference. The member can switch back to each original currency, and can group either view by asset class or broker. Missing valuations remain excluded and explicitly counted. A currency without a usable reference disables the combined view rather than silently omitting it.

Trii refresh follow-up (2026-12-12): The owner reported `trii_reconnect_required` after a connected session. Source inspection found that refreshed credentials were previously saved only after a successful portfolio read. A read failure after token rotation could therefore leave a spent refresh token in the vault. The sync flow now persists a rotated credential before the independent read and uses a conditional update against the previous record timestamp, keeping ciphertext out of the update URL. Transient token endpoint failures no longer claim that the member must reauthorize, and the connected UI offers a direct reauthorization action when the provider does reject the grant. The previously stored grant may already be invalid; a successful live retry/reconsent and first snapshot remain unverified.

Trii MCP diagnosis (2026-12-12): After reauthorization, the owner still received `trii_provider_unavailable`. The prior client collapsed HTTP failures, timeouts, malformed protocol responses, and MCP errors into that same status, so the exact stage was not observable. Server logs now record only MCP method and HTTP status or a bounded failure category. They do not log OAuth tokens, response bodies, position names, amounts, or user identifiers. Use the next owner-triggered sync to identify the failing stage before changing the provider contract.

Production logs subsequently confirmed HTTP 400 during initialization before tool discovery. The client now proposes MCP 2025-11-25, sends the negotiated version on subsequent requests, acknowledges initialization even without a session ID and matches responses by request ID. Synthetic stateful and stateless exchanges passed. A production import is still required to establish whether this resolves the rejection and whether holdings match.

The next production attempt reached tool discovery. The client now follows catalogue pagination and restricts matching to scoped read operations. Required scalar arguments must have a schema constant, default or single choice. Discovery failures record bounded technical names and required keys without argument values. Confirm the actual tool contract and first complete import before marking the connector ready.

Production discovery identified get_stock_positions, get_fund_balances and list_movements with required context. Holdings and activity calls are restricted to these three reads. Context uses the advertised schema and excludes member details. Amount-only imported funds use zero for unavailable units and null cost in the legacy snapshot schema. The trii:fund: identifier prefix preserves fund classification. A separate market phase is allowed only when `market:read` is granted and a read-only quote tool is recognized. Verify actual response fields before accepting the connector.

Historical discovery identified the local contract as `get_stock_quote` with required `stock` and `context`, returning `stock`, `currency`, `price`, `delayed`, `market_open`, `best_bid`, `best_ask`, `price_step`, `limit_price_bands` and `auction`; the US variant is `get_us_stock_quote` with `symbol` and `context`. The response has no observation timestamp, so snapshot `captured_at` is the as-of evidence, and the UI warns that a delayed quote or closed market may reflect the last available price. `get_stock_analysis` is not treated as a quote source; in production it errored on every call. Instrument search (`search_stocks`) is also excluded because it returns candidates, not a current price. Regression tests now include the observed local contract, analysis exclusion and search exclusion. Use the bounded `Trii market tools` and `Trii quotes` logs for the next schema change. Never call order tools, pass arbitrary user text as a quote symbol, match solely on display name, or write a stale/mismatched quote into a snapshot.

Manual Trii refreshes now bypass the 30-minute snapshot throttle so members can verify newly granted scopes and quote-tool availability immediately. Scheduled refreshes retain the throttle.

## Product outcome

The first production snapshot with stocks was confirmed. The allocation defaults to instrument name and class, so matching labels may combine distinct listings. Unpriced stocks appear by market with quantities. Manual activity is a separate owner-only journal with export and deletion. Reconciliation, automated prices and realized returns remain pending.

OpenFIGI candidate search returns up to 20 first-page matches. Confirmation copies the name and identifier to the manual form. The identifier is editable and cannot be trusted for automatic pricing without a fresh identity, market and currency check.

Production stock discovery returned local and us arrays with stock, quantity and currency. Use market-specific IDs and preserve missing valuations as null. Historical charts use at most 30 daily cuts per connection and exclude manual positions.

Live discovery reached fund decoding. Incomplete holdings block publication of the whole cut. Template imports check existing manual positions before insertion but cannot prevent concurrent duplicate submissions. Cost comparisons use aggregate gain divided by comparable cost in each currency.

Members should be able to see the investments they hold across brokers in one place, inspect each position and broker separately, understand the currency and source of every valuation, and tell when each figure was last refreshed. The portfolio is informational. It must not place trades, move funds, or affect PlaENC account balances, budgets, available amounts, or transaction history.

The owner confirmed broad asset and broker coverage, incremental broker integrations, Trii as the first requested connector, and a circular portfolio allocation chart. A member must search for a fund, inspect an identified candidate, and confirm the correct fund/share class before attaching its valuation source. Do not substitute a similarly named fund automatically.

## Evidence-based limits

- The existing `/inversiones` screen stores manual positions and displays provider snapshots by original currency. The schema includes `portfolio_positions`, provider connections, immutable snapshots, snapshot positions, and imported provider movements, with owner RLS and encrypted provider credentials in a service-only vault.
- `lib/trii/client.ts` discovers MCP tools at runtime, restricts reads by scopes and supported tool contracts, and normalizes Trii positions. A production snapshot on 2026-12-13 verified five locally listed stocks with quote-derived values and two provider-reported funds. No US holding has been available to verify the US quote path. Trii's optional cash result is currently skipped because its response shape is not recognized. The production Cron definitions exist, but repeatable scheduled runs have not yet been observed.
- Trii's public MCP page describes portfolio, cash, market-price and movement capabilities, with user-selected permissions and optional order access. Its general terms do not explicitly establish PlaENC's right to retain or display a connected user's data in a separate product. Request written clarification/authorization before broad public release; never call or expose order tools. [Trii MCP](https://www.trii.co/mcp), [Trii terms](https://www.trii.co/terms)
- The SFC open-data dataset for Colombian collective investment funds (FIC/FCP) is supplied by the Superintendencia Financiera, reports daily, and describes unit value/participation data. It is a promising Colombian fund lookup and NAV source, not a global fund catalogue. Its public dataset has about 3 million rows, so query/index only the required recent records and verified fund/share-class identifiers. Validate field quality and licensing/attribution before product use. [SFC FIC/FCP dataset](https://www.datos.gov.co/Hacienda-y-Cr-dito-P-blico/Rentabilidades-de-los-Fondos-de-Inversi-n-Colectiv/qhpu-8ixx)
- Twelve Data states that its free Basic plan is for evaluation and is not licensed for commercial/customer-facing display; paid business use and exchange permissions apply. It cannot be assumed to be a free production quote source for a public PlaENC product. [Twelve Data business licensing and pricing](https://twelvedata.com/pricing-business)
- SnapTrade's public MCP is explicitly a read-only personal assistant connector; its docs direct product integrations to the partner REST API. It is not evidence of free Colombian broker coverage. [SnapTrade MCP](https://docs.snaptrade.com/docs/mcp-server)

## Proposed member experience

1. **Portfolio overview:** show an estimated consolidated COP value only when a current, identified FX reference exists. Label it as an estimate and show the FX date. Keep native-currency subtotals visible beside it; never hide currency exposure or silently combine unlike currencies. If conversion is unavailable, show per-currency totals without fabricating a COP total.
2. **Circular allocation chart:** default to allocation by instrument, using the portfolio's explicitly selected reporting currency. Let the member switch to allocation by broker. Keep each broker/account and original-currency subtotal available as a detail. Each slice must expose its percentage and value on hover, keyboard focus, and direct selection, with an accessible equivalent list.
3. **Position detail:** identify instrument/fund, issuer or manager, ticker/registry ID, share class, account/broker, quantity or participation units, cost basis where known, current value, gain/loss where calculable, currency, valuation source, and “as of” time. Unknown fields stay unknown instead of being guessed.
4. **Add an investment:** choose a connected broker/account or manual custodian; search and confirm a supported instrument; then use inputs appropriate to its asset type. Unmatched instruments remain clearly labeled manual/unpriced and do not block other positions.
5. **Funds:** the form can ask for the contribution amount, as the owner requested, rather than forcing the member to type “shares.” When a confirmed fund/share class and dated NAV are available, derive participation units internally as contribution divided by that NAV. Retain contribution date and any later contributions/redemptions. Without units or a dated NAV/position balance, show only the recorded contribution, not a false current valuation or return. Many funds calculate holdings as units multiplied by current unit NAV; amount-only cannot track changes in value by itself.
6. **Refresh and failure:** provide an explicit “Actualizar” action and a last successful update time. A failed or partial refresh preserves the latest complete snapshot and labels it stale/unavailable. Explain whether the source is manual, broker-reported, market quote, or regulatory NAV. Never imply live pricing when the source is delayed or daily.
7. **Connection management:** list linked broker and broker accounts; explain exact read scopes and imported fields before consent; allow disconnect, local data deletion, export, and provider-revocation status. No broker password collection. A connection to one broker must not prevent manual entry or another provider.

## Proposed data boundaries

Use provider-neutral internal records; adapters map external payloads into them. Extend current tables additively only after the first verified payload and a migration plan.

| Record | Purpose and minimum fields |
|---|---|
| Instrument identity | Canonical ID where available (ISIN, ticker + exchange, SFC fund/business + participation type, crypto asset ID, or owner-scoped manual ID), display name, issuer/manager, asset class, share class, native currency, and match status. A display name alone is not a reliable identity. |
| Provider connection/account | Owner, provider, broker, provider account ID, read scopes, connection status, last success, last error category, and disconnect state. Tokens remain encrypted and server-only. |
| Holding/position | Owner, provider account or manual custodian, instrument ID, provider holding ID, quantity/units, native currency, known cost basis and its basis method, source type, and current snapshot reference. Imported and manual rows must be distinguishable. |
| Valuation observation | Instrument, price or NAV per unit, currency, source/provider, observed timestamp, fetched timestamp, market/session status, and quality/license metadata. Retain history; never overwrite historical observations. |
| Portfolio snapshot | Connection/account, capture time, source-reported as-of time, completeness status, item counts, and sanitized failure details. Publish a new current snapshot only after required sections parse and validate completely. |
| External activity | Provider-scoped stable ID, type, date, units, gross/net amount, fee/dividend if supplied, currency, and source. It remains separate from PlaENC transactions. Use it for cost/return calculations only when completeness and mapping are verified. |
| FX observation | Base/quote currencies, rate, source, observation time, and fetched time. Use only for labeled reporting estimates, never to rewrite source-currency holdings. |

Prevent duplicates at two levels: unique provider holding/activity IDs within a connection, and an explicit reconciliation flow when a user may have entered the same holding manually and through a broker. Never collapse same-instrument holdings held at different brokers; aggregate their exposure only in the chart.

## Calculation and display rules

- Position value = units × verified latest unit price/NAV in the instrument's own currency. If the broker supplies a trustworthy total value but no price/units, preserve the reported total and mark which fields the provider did not supply.
- Consolidated value by native currency sums that currency only. Optional COP reporting value = native value × dated FX rate and must say “equivalente estimado en COP,” with rate source/date. Do not treat this as realized money or a PlaENC account balance.
- Unrealized gain/loss requires comparable cost basis and current value. Portfolio return over time additionally requires complete external flows (contributions, redemptions, buys, sells, fees, distributions) and a documented method. Do not present a percentage return from incomplete snapshots or amount-only fund records.
- A snapshot is not “live.” Show both capture time and underlying provider/source as-of time when they differ. Freshness thresholds belong to the source/asset schedule; an equity market close, daily FIC NAV, and 24/7 crypto feed cannot share one universal promise.
- Imported activity is informational. It never silently creates PlaENC income, expense, or transfer records.

## Delivery sequence and acceptance gates

### P0 — Verify and repair the existing Trii connector

- Confirm Trii's current read-only OAuth scopes, tool names/schemas, response pagination, account selection, account/position valuation fields, timestamps, and provider terms for an application that stores and displays a user's data.
- Store only the minimum consented scopes. Use an explicit allowlist for read tool names; reject every write tool and unexpected scope. Do not infer a position from an arbitrary `name` or numeric field.
- Create synthetic fixtures from the observed schema for empty portfolios, cash, multiple accounts, missing cost basis, currencies, malformed data, pagination, revocation, timeout, and partial results.
- Verify one owner-authorized connection, first complete snapshot, correct refresh, buy/sell activity, stale state, and disconnect/revoke. Do not use private portfolio payloads in logs or tests.

### P1 — Make aggregation and the chart trustworthy

- Define a reporting currency and display policy; retain native-currency subtotals. Add duplicate reconciliation and complete-snapshot handling.
- Build the circular allocation visualization with accessible equivalent data, total by asset class and broker, empty/loading/stale/error states, desktop/mobile layout, and an audit trail for each total.
- Test several brokers, currencies, duplicate candidates, missing quotes, partial provider failure, and no connected brokers.

### P2 — Fund lookup and valuation

- Prototype the SFC catalogue against a small, recent public sample. Confirm stable IDs, participation classes, currency, NAV dates, update delay, query strategy, attribution, and permitted reuse.
- Search returns candidate funds with manager, exact fund/share class, currency, and NAV date/value. The member confirms the exact candidate.
- Accept contribution amount/date in the UX; derive and persist units only when the dated NAV supports it. Verify additional contributions, redemptions, rounding, NAV gaps, and corporate/fund events.

### P3 — Expand quote coverage and broker adapters one at a time

- Prioritize by actual member demand and confirmed Colombia availability, not by a provider's global marketing list. For each source, document coverage, API/terms, free-tier ceiling, customer-facing display rights, refresh cadence, consent, data minimization, and fallback before enabling it.
- Keep a manual/CSV path for unsupported brokers/assets. Manual data must be clearly marked and support edits without claiming automatic valuation.
- Add return analytics only after verified historical prices and complete flows are available; disclose whether figures are time-weighted or money-weighted.

## Release criteria

- No incorrect or partial import can replace a complete snapshot.
- All chart/card totals reconcile to the visible holdings by currency and broker.
- Every displayed valuation exposes the identity, source, currency, and as-of timestamp needed to explain it.
- Users can export, disconnect, and delete imported data; provider tokens cannot be read by clients, admins, or other owners.
- Provider failure, repeated sync, pagination, currency conversion, duplicate matching, and stale data have meaningful behavior and evidence.
- No “real-time,” return, price coverage, or broker compatibility claim exceeds verified source capability and license.
- Authenticated desktop/mobile and keyboard/screen-reader review passes before broad availability.

## Decisions to confirm before the next schema/UI build

Recommended defaults:

1. Overview reports an estimated COP total when FX is available, and always retains visible native-currency totals.
2. The circular chart defaults to allocation by asset class, with a control to switch to broker allocation.
3. Fund entry asks for contribution amount/date, while storing derived participation units whenever a confirmed NAV exists; otherwise it remains an unpriced contribution until enough data is available.
4. Refresh means the latest available verified source value, not continuous real-time prices. Its date and source are always visible.

These are product proposals. The owner has not explicitly approved these display/calculation defaults or whether a non-COP instrument must have a COP conversion in the main total.
