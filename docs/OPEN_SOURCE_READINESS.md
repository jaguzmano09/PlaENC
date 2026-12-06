# Open-source readiness and community roadmap

Status: preparation, 2026-12-06. Public source visibility does not grant an open-source license. No external adoption, downstream dependency or program eligibility is claimed.

## Release gates

- [ ] Owner selects an OSI-approved license after reviewing rights to source, third-party assets, fonts and bundled material. MIT is a proposed permissive option, not an approved license.
- [ ] Add the approved license and update README and package metadata consistently; preserve third-party notices.
- [ ] Prepare a sanitized database baseline and documented isolated installation with synthetic seed data. Do not replay historical personal repair migrations or use production credentials.
- [ ] Verify clean installation, Auth, actual RLS policies, cross-user references, financial invariants and concurrency.
- [ ] Review public documentation and history for secrets or personal data; coordinate any remediation without rewriting history unilaterally.
- [ ] Publish sanitized screenshots and a versioned release after the relevant privacy and integrity gates pass.
- [ ] Invite external feedback and scoped contributions through GitHub Issues and pull requests.
- [ ] Evaluate reusable financial calculation, review and accessibility components based on actual community needs, without premature extraction.

## Community purpose

PlaENC aims to help people in Colombia understand everyday finances and to provide developers with a transparent example of reviewable financial workflows. Keep Spanish product copy, English technical documentation, mobile usability and privacy central. See [product direction](../PRODUCT.md), [roadmap](ROADMAP.md) and [contribution guide](CONTRIBUTING.md).

## Evidence and funding applications

Record dated, verifiable external contributions, independent installations, downstream reuse and opt-in feedback when they occur. Never manufacture stars, forks, downloads or usage. Do not collect financial records for adoption metrics. For Claude for Open Source, recheck the official eligibility rules before applying and distinguish current evidence from future goals. A license and README alone do not demonstrate ecosystem impact.

Potential AI-assisted work: security review, synthetic regression tests, reproducible setup, documentation and maintainability. Keep human review and existing financial/privacy invariants. No paid services are authorized by this plan.
