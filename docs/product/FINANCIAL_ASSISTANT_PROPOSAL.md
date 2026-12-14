# Conversational financial assistant — proposal

Status: The read-only financial assistant remains discovery-only. The WhatsApp expense-capture flow is implemented behind feature gates. Vercel Production credentials and number-linking configuration are set, and the production callback challenge was verified; Meta subscription, inbound delivery, suitability review, and expense-capture release gates remain open.
Owner input: explore a useful assistant that answers questions such as “Where did I spend the most this month?”
Constraints: Colombian personal-finance context, Spanish UI, COP, privacy-first, and free resources only.

## Product hypothesis

A person should be able to ask a natural question about their own recorded movements and receive a concise answer grounded in the product's confirmed data. The assistant could make existing account, pocket, category, and history information easier to understand. Its value is accurate, traceable help that respects the financial model, not the presence of an LLM by itself.

This is a hypothesis, not a public product claim. Competing product descriptions already mention AI assistants. Validate whether people can complete common questions more easily and trust the answer compared with ordinary filters and summaries.

## Candidate first questions

1. “¿En qué categoría gasté más este mes?” Return the period, category, COP total, confirmed movement count, and a link to matching history.
2. “¿Cuánto gasté en pizzas?” Match confirmed descriptions/merchant text, state the exact period and match count, and disclose when the phrase is ambiguous.
3. “¿Qué pasó con mi disponible?” Explain the selected account/pocket and its category allocation using the P2-verified source of truth.

Do not answer until the underlying view/query is correct and reconciled under P2. Only `confirmada` movements affect calculations. Pending, duplicate, discarded, or unclassified data must not silently enter totals.

## Privacy-first initial architecture

- Prefer a deterministic local intent parser and allowlisted, user-scoped aggregate queries for the first version. The first questions are narrow enough to avoid sending personal data to a model.
- Use the authenticated server session and existing RLS boundaries. Never use a service-role client for member-facing assistant queries.
- Expose named, read-only operations such as category totals and description search. Do not accept arbitrary SQL, table names, or generated database code.
- Return provenance with every answer: period, filters, included states, relevant account/pocket/category, and a link to the matching records. Do not fabricate an answer when records are insufficient.
- The assistant cannot create, edit, delete, transfer, or confirm financial records. Do not include prediction, investment, tax, credit, or personalized financial-advice claims in the initial scope.
- Minimize prompt/log retention. Do not log descriptions, amounts, receipts, message bodies, auth tokens, or generated answers that reproduce personal finance data.

## External-model restriction

Current source has integrations that can send receipt images/OCR text and allowlisted email bodies to Google Gemini, and images to a configurable PaddleOCR endpoint. They are not approved provider configurations. Source-level gates now block these calls by default unless explicit server-side approval flags are enabled. Production environment state and provider settings were not inspected.

Google's Gemini API terms state that unpaid services may use submitted content and responses to improve products and may involve human review; the terms warn against submitting sensitive, confidential, or personal information. The pricing page likewise says Free Tier content is used to improve products. This conflicts with the platform's sensitive personal financial data and current free-only constraint. Therefore, do not enable Gemini Free for private financial data or route assistant questions/records to it. Revisit only after an explicit provider, privacy, security, legal, consent, retention, and cost review; a paid tier would require a separate owner decision because paid resources are not currently authorized.

Sources (official/provider pages; reviewed 2026-11-13):

- Gemini API Additional Terms: <https://ai.google.dev/gemini-api/terms>
- Gemini API pricing and data-use tiers: <https://ai.google.dev/gemini-api/docs/pricing>
- Gemini API usage policies and abuse monitoring: <https://ai.google.dev/gemini-api/docs/usage-policies?hl=en>
- Gemini API billing: <https://ai.google.dev/gemini-api/docs/billing?hl=en>
- Competitor's developer-described AI feature: <https://play.google.com/store/apps/details?id=com.joxibe.finanzapp>

## Discovery and release gates

1. Complete and verify P2 calculations before defining assistant answers.
2. Interview intended users about questions, trust, ambiguity, and when a filter is preferable.
3. Build a synthetic-data prototype with rule-based intents; compare accuracy and task completion against dashboard/history filters.
4. Measure answer correctness, abstention on ambiguity, provenance comprehension, and time-to-answer. Do not launch if answers cannot be traced to the filtered records.
5. Complete privacy/threat review, abuse/rate controls, retention policy, and accessibility review before any real user data is processed.
6. Ask the owner to approve implementation scope and provider/data-processing policy separately. No approval is implied by this proposal.

## WhatsApp expense capture — approved MVP behavior (2026-12-13)

This is a transaction-entry channel, not the read-only assistant above. It must reuse PlaENC's financial rules and must not use an LLM or send message content to an AI provider in the MVP.

### Short conversation

1. A member sends a natural message such as `Gasté 1800 en almuerzo`.
2. First extract a positive amount and description. If either is unclear, ask only for the missing detail. Do not guess a date, currency, or movement type. The initial MVP is COP expenses dated today in `America/Bogota`.
3. Use the existing deterministic destination suggestion logic only when it returns an unambiguous repeated destination. Show it as optional; never select or save it silently. Otherwise ask the member to choose an account, then its pocket when applicable.
4. Inherit the selected destination's assigned category. Do not offer category prediction or a category picker in WhatsApp. A gasto is eligible only when the selected account/pocket has an assigned category and a budget for the current period; otherwise explain the issue and link to the web flow that can resolve it.
5. Show one compact review with description, amount/currency, date, account/pocket, and inherited category. Offer `Confirmar`, `Cambiar destino`, and `Cancelar`. Changing destination repeats account → pocket selection and refreshes the inherited category.
6. Only an explicit confirmation creates a confirmed expense. Use an idempotency key from the provider message/interaction so retries cannot duplicate it. Reply with a concise receipt summary and a link to the transaction in PlaENC.

The interaction follows the web transaction form's order and review step, adapted to short WhatsApp messages rather than duplicating every advanced field. Unsupported or ambiguous inputs remain uncommitted and link to PlaENC. Income and other movement types are outside this first slice.

### Identity, storage, and quota boundaries

- Require explicit authenticated linking of a verified WhatsApp number to one PlaENC account before accepting financial commands. Never identify an account from message text or an unverified sender number alone.
- Verify Meta webhook authenticity, deduplicate provider event IDs, use owner-scoped authorization for every read/write, and make confirmation atomic and idempotent. Never log message text, amounts, account/pocket/category names, phone numbers, access tokens, or full webhook bodies.
- Persist only the minimum pending draft needed to continue the short conversation; expire abandoned drafts. Provide a way to unlink the number and purge its mapping and pending chat state.
- Enforce a hard ceiling of 950 outbound business messages per configured WhatsApp sender per calendar month, counting the warning itself. Send one in-chat warning when usage reaches 900; once 950 is reached, pause outbound processing and provide the PlaENC web link on the last permitted response. Never rely on a provider-side free allowance as the enforcement mechanism.
- MVP assumes direct Meta Cloud API and existing free-tier infrastructure, with no third-party BSP and no paid inference. Meta's current pricing documentation states that the first 1,000 delivered service messages per business phone number each month are free, and user-to-business messages are not charged. The 950-message sender-wide application ceiling is intentionally below that allowance. This supports a zero-Meta-fee design if every outbound reply is a non-template service message sent within the open 24-hour customer-service window, the number is not shared with another sender/integration, and the service-message allowance remains available. It does not guarantee zero hosting/database costs or future free-tier terms. Fail closed if the monthly counter cannot be checked.

### Implementation and release gates

1. Build and test the parser/conversation state machine with synthetic inputs, including ambiguous or incomplete messages, account-with-pockets selection, missing category/budget, cancellation, duplicate webhook delivery, stale draft, and quota exhaustion.
2. Add owner-isolated number linking, expiring conversation state, atomic expense confirmation, idempotency, and atomic monthly outbound quota enforcement. Review RLS, webhook signature validation, abuse limits, deletion/export, retention, and sanitized logging.
3. Configure Meta credentials and webhook outside source control, verify the test number and production callback, and confirm delivery/count semantics. Keep provider credentials in Vercel Sensitive variables; never commit them or print them in logs.
4. Exercise the end-to-end flow with a synthetic member and synthetic account data before accepting real user messages. Document provider terms, privacy notice/consent, operational quota, and recovery behavior before public enablement.

The parser and pure conversation-state helper are implemented in `lib/whatsapp/expense-message.ts` and `lib/whatsapp/expense-conversation.ts`. The authenticated settings interface explains data use and requires an explicit, versioned privacy authorization before creating a one-time, ten-minute code; existing linked members must accept the current version before expense messages are processed. The Node webhook at `/api/whatsapp/webhook` verifies Meta's HMAC signature, restricts the configured phone-number ID, claims provider events, hashes sender IDs with a server secret, limits link attempts, and consumes the code atomically. The gated expense path loads only the linked owner's active COP destinations, resolves the current month category and funded-budget eligibility, reuses the existing deterministic destination suggestion helper, and sends a numbered account → pocket → confirmation flow through Meta Graph API. It requires an explicit confirmation and records a confirmed transaction with source `whatsapp`; a service-role-only RPC checks the linked sender, event claim, unexpired confirmation snapshot and current Bogotá date, then relies on the existing transaction triggers for owner/category/budget validation. A stable submission UUID, database uniqueness, conversation row lock and webhook event lease protect against duplicate deliveries. Drafts expire after 30 minutes and are purged on a later webhook request. The sender-level monthly quota is reserved before any response or write; reservation failure stops the flow, message 900 carries the warning and message 950 carries the pause notice. Migration `20261214020801` records consent version/date and refreshes privacy notice `2026-12-13.3`; it is applied in Supabase, and RLS/table-grant/RPC-grant checks passed.

Meta pricing supports keeping PlaENC's replies within the current free service-message allowance; this is not yet verified against live billing or delivery classification. Source: [Meta WhatsApp pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing). The [WhatsApp Business Platform terms](https://www.whatsapp.com/legal/WhatsApp-Terms-for-WhatsApp-Business-Platform) require a company/business account and state that Platform Services are for business or commercial use, not personal use. This concerns the operator's use of the Business Platform; it should not be misread as a ban on a commercial product whose customers manage personal finances. Confirm which eligible company/business onboarding PlaENC can use while the owner is an individual founder. Production remains gated on successful eligible onboarding, checking that the API classifies the actual replies as service messages, and operational testing. The 950 cap provides 50 messages of headroom against the published 1,000 free service messages per number/month, but only if no other integration consumes that shared allowance. Hosting/database costs remain subject to their own free-tier quotas.

Number linking is enabled in Vercel Production and the direct production endpoint challenge has passed; Meta callback subscription and inbound delivery still need verification. It requires server-only variables: `WHATSAPP_LINK_SECRET`, `WHATSAPP_SENDER_HASH_SECRET`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_BUSINESS_NUMBER`. Expense capture has a separate `WHATSAPP_EXPENSE_CAPTURE_ENABLED=true` gate and also requires `WHATSAPP_ACCESS_TOKEN` and an explicitly pinned `WHATSAPP_GRAPH_API_VERSION` (format `vN.N`). Meta access token and App Secret are configured as sensitive Vercel Production variables. A Meta-originated test message was delivered to the owner previously, and the production callback challenge now returns the expected response; the callback is not yet confirmed subscribed in Meta and no inbound expense was processed. The consent release is deployed, while provider setup, eligible onboarding, confirmation RPC and owner-isolation checks against synthetic database rows, duplicate/concurrent provider delivery, and operational recovery remain open. Do not enable the capture gate yet.
