# Documentation index

Use this index to find the smallest relevant source of truth. Keep implementation status and evidence current in existing documents rather than creating parallel summaries.

## Product and engineering

| Document | Purpose | Status |
|---|---|---|
| [Project context](PROJECT_CONTEXT.md) | Architecture, confirmed decisions, invariants, current implementation, and evidence limits | Current working memory; verify code for the latest behavior |
| [Functional specification](../Functional_specification.md) | Intended financial rules and flows | Requirements reference; reconcile with schema |
| [Roadmap](ROADMAP.md) | Phases, dependencies, remaining release gates, and decisions | Active plan; checklist items require evidence |
| [Platform review](PLATFORM_REVIEW_2026-11-11.md) | Original critical baseline assessment | Historical baseline |
| [Public release plan](PUBLIC_RELEASE_PLAN.md) | Release direction and readiness criteria | Planning reference |
| [Development setup](DEVELOPMENT_SETUP.md) | Local setup and developer commands | Operational guide |
| [Contributing](CONTRIBUTING.md) | Contribution conventions | Contributor guide |
| [Open source readiness](OPEN_SOURCE_READINESS.md) | Repository and community release gates | Readiness plan |

## Product decisions

| Document | Purpose |
|---|---|
| [Product brief](product/PRODUCT_BRIEF.md) | Owner-confirmed decisions and open product questions |
| [Financial model proposal](product/FINANCIAL_MODEL_PROPOSAL.md) | Proposed financial semantics; proposals do not alter approved rules |
| [Privacy data map](product/PRIVACY_DATA_MAP.md) | Data flows, minimization, access, and retention boundaries |
| [Portfolio specification](product/PORTFOLIO_IMPLEMENTATION_SPEC.md) | Portfolio behavior, integration evidence, and remaining limitations |
| [Financial assistant proposal](product/FINANCIAL_ASSISTANT_PROPOSAL.md) | Read-only assistant discovery and approved WhatsApp expense-capture behavior/release gates |
| [Brand discovery](product/BRAND_DISCOVERY.md) | Brand decisions and remaining clearance |

## Security, operations, and historical evidence

| Document | Purpose |
|---|---|
| [Security threat model](SECURITY_THREAT_MODEL.md) | Threats, controls, and unresolved risks |
| [Admin access](ADMIN_ACCESS.md) | Administrative access model and evidence |
| [Implementation records](implementation/) | Dated privacy, migration, and foundation evidence |
| [Visual audit](audit/VISUAL_REVIEW_2026-11-13.md) | Historical visual review; not a current design sign-off |

### Reading status correctly

- “Implemented” means code or configuration exists.
- “Verified” means a stated test or observation supports the behavior, in the stated environment and date.
- “Pending” means evidence or a decision is still required.
- Historical audit and migration records are retained for traceability. Do not treat them as current operational instructions.
