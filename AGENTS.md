# Permanent Instructions for Antigravity AI Agents

## Security and authorization

Keep credentials and fragments out of output, logs, command arguments and repository files. Redact sensitive command output and API responses. Use placeholders in .env.example. Only with specific authorization use secure injection, file input or OS Keychain.

Treat any visible credential as compromised. Alert the owner without quoting it and request immediate authorization before handling, rotating, revoking or testing credentials. Once authorized, verify revocation and replacement independently. Report unresolved exposure until verified. Require explicit authorization for deletion, spending, external transfer, publication, deployment and irreversible actions.

## Scope and completion

Check relevant code and current state before edits. Use docs/PRODUCT.md and docs/ROADMAP.md for scope, docs/ARCHITECTURE.md for system boundaries, docs/DECISIONS.md for affected decisions and docs/CURRENT_STATUS.md when resuming or assessing progress. Keep unapproved gamification, social features and habit tracking out of scope.

Preserve working behavior and dependent callers. Verify each changed outcome using relevant evidence and the CI policy below. Update status when progress or risk changes and decisions when architecture is decided or validated. Report changes, verification and open risks. Pause only dependent work for missing authority, credentials or manual dashboard actions.

## CI Cost & Push Discipline

1. Never push merely to discover whether code works; development feedback happens locally.
2. Run focused tests while iterating, then run the full required local gate once when the logical change is ready.
3. Commit only after the relevant local verification is green.
4. Make one commit and one push per completed logical change whenever possible.
5. After pushing, wait for CI on that exact SHA; do not make a speculative second push while it is active.
6. If CI proves a source change is necessary, fix and fully verify locally before one new commit and push.
7. For transient runner or network failures, rerun only the failed job when possible; do not rerun the full workflow by default.
8. Never use empty commits, whitespace commits, no-op pushes, repeated `gh run rerun`, or workflow weakening to manufacture a green result.
9. Keep authenticated browser, production, provider, migration, and write-sensitive qualification manual/on-demand.
10. Documentation-only changes must not consume full application CI.
11. Preserve explicit lint, typecheck, test, and build release checks; cost control must not weaken safety.
12. Report local verification. Where a commit or authorized CI run exists, include the final SHA, exact run ID and any rerun reason. Mark absent evidence explicitly.

Operational commands and failure handling are defined in `docs/CI_OPERATING_POLICY.md`.
