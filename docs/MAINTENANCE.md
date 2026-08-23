# Maintenance Mode — NU Digital Library

## Product State

`V1.3 PRODUCT COMPLETE WITH SMALL POLISH BACKLOG`

No evidence-backed V1.4 product milestone is currently justified.

## Normal Maintenance

- Security and dependency updates.
- Provider compatibility and bounded failure handling.
- Production health and deployment monitoring.
- Targeted bug fixes and small UX corrections.
- Documentation consistency.
- Periodic owner export/import verification without production mutation.
- Legitimate authenticated production browser qualification when credentials are available.

## Feature Admission Rule

A new feature milestone requires evidence of:

1. a recurring owner problem;
2. material impact on the core library promise;
3. an actual gap not already solved by the current product;
4. complexity and maintenance cost justified by that evidence.

## Not Automatically Admitted

AI summaries, AI recommendations, reading tracking, social features, ebook storage/reading, speculative analytics, background enrichment and household/loan workflows are not current requirements.

## Scale Trigger

Do not redesign Library discovery pre-emptively. Begin pagination/performance profiling when either:

- the real owner Library exceeds approximately 500–1,000 entries;
- measured Library response or render latency degrades materially; or
- query timing shows that in-memory filtering is no longer appropriate.

This trigger does not authorize pagination or schema changes now.

## Browser Qualification

Authenticated production browser qualification is a separate operational requirement. If the legitimate owner session is unavailable, report:

`BLOCKED — admin-enforced browser security policy`

Never bypass authentication, create synthetic production data or claim a visual PASS without rendered evidence.

## Release Safety

Application behavior, database schema, RLS, RPCs, migrations, public payloads and production data are protected by default. Follow `docs/CI_OPERATING_POLICY.md`: focused local checks, one final local gate, one commit, one push and exact-SHA CI/deployment verification.
