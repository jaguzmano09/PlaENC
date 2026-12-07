# Open-source readiness and community roadmap

Status: preparation, 2026-12-06. MIT is approved for original PlaENC software and associated documentation; third-party rights remain separate. No external adoption, downstream dependency or program eligibility is claimed.

## Release gates

- [x] Owner selects MIT for original PlaENC software (2026-12-06).
- [ ] Complete individual third-party and contributor rights clearance; see [notices](../THIRD_PARTY_NOTICES.md).
- [x] Add MIT license and update README and package metadata; preserve third-party notices.
- [ ] Prepare a sanitized database baseline and documented isolated installation with synthetic seed data. Do not replay historical personal repair migrations or use production credentials.
- [ ] Verify clean installation, Auth, actual RLS policies, cross-user references, financial invariants and concurrency.
- [ ] Review public documentation and history for secrets or personal data; coordinate any remediation without rewriting history unilaterally.
- [ ] Publish sanitized screenshots and a versioned release after the relevant privacy and integrity gates pass.
- [ ] Invite external feedback and scoped contributions through GitHub Issues and pull requests.
- [ ] Evaluate reusable financial calculation, review and accessibility components based on actual community needs, without premature extraction.

## Repository maintenance controls

The Git-index hygiene check (`node scripts/check-repository-hygiene.cjs`) runs in CI and blocks selected local configuration, provider caches, browser sessions and diagnostic artifacts. Supabase `.temp` metadata was removed from tracking without deleting local configuration. Weekly Dependabot proposals cover npm and GitHub Actions; merges still require review. These controls do not establish that historical commits are free of secrets or that hosted GitHub security settings are enabled. Full history/content review and third-party provenance clearance remain open release gates. Existing imported skills are retained pending that review; their presence is not evidence of redistribution permission.

## Community purpose

PlaENC aims to help people in Colombia understand everyday finances and to provide developers with a transparent example of reviewable financial workflows. Keep Spanish product copy, English technical documentation, mobile usability and privacy central. See [product direction](../PRODUCT.md), [roadmap](ROADMAP.md) and [contribution guide](CONTRIBUTING.md).

## Evidence and funding applications

Record dated, verifiable external contributions, independent installations, downstream reuse and opt-in feedback when they occur. Never manufacture stars, forks, downloads or usage. Do not collect financial records for adoption metrics. For Claude for Open Source, recheck the official eligibility rules before applying and distinguish current evidence from future goals. A license and README alone do not demonstrate ecosystem impact.

Potential AI-assisted work: security review, synthetic regression tests, reproducible setup, documentation and maintainability. Keep human review and existing financial/privacy invariants. No paid services are authorized by this plan.
