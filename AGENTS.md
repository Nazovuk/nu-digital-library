# Permanent Instructions for Antigravity AI Agents

## Mandatory Security Rules (NON-NEGOTIABLE)

1. **Absolute Secret Protection**:
   - NEVER print, quote, echo, log, display, or return any API key, database password, service role token, or credential fragment in response text, tool calls, or output logs.
   - NEVER embed credentials directly into shell command arguments or command-line strings.
   - Use secure environment injection, file-based input, or OS Keychain storage (`security` CLI on macOS) for secret operations.
   - Redact all command outputs, environment dumps, and API responses before presenting them to the user.

2. **Immediate Remediation & Verification**:
   - Treat any credential displayed in visible logs or responses as instantly compromised.
   - Rotate compromised credentials immediately upon exposure.
   - Empirically verify revocation (confirm old credential returns HTTP 401/403 or auth failure) and verify active replacement credentials before declaring resolution.
   - NEVER claim cloud integration, database connectivity, or credential rotation success without empirical runtime proof.

## Mandatory Session Protocol
Every Antigravity session working on NU Digital Library MUST strictly adhere to the following execution protocol:

1. **Read Specifications First**:
   At the start of every session, you MUST read the core documentation files before performing any work:
   - `docs/PRODUCT.md`
   - `docs/ARCHITECTURE.md`
   - `docs/DECISIONS.md`
   - `docs/CURRENT_STATUS.md`

2. **Inspect Existing Codebase**:
   Inspect the current repository files and folder structure before writing code or running modifying commands. Never make assumptions about current implementation state.

3. **Follow Documented Scope Strictly**:
   Do NOT invent unapproved features, gamification elements, social networks, or habit trackers. All work must strictly align with `docs/PRODUCT.md` and `docs/ROADMAP.md`.

4. **Verify All Work with Empirical Evidence**:
   Never claim success or declare a task finished without running build checks, linting, or automated tests to gather empirical proof.

5. **Update Project Documentation**:
   - Update `docs/CURRENT_STATUS.md` at the end of every session to reflect true progress and open risks.
   - Update `docs/DECISIONS.md` whenever an architectural decision is modified or validated.

6. **Protect Secrets & Privacy**:
   Never write real API keys, service role secrets, or credentials into repository files or commits. Always place placeholders in `.env.example`.

7. **Preserve Working Functionality**:
   Do not overwrite existing working functionality casually. Perform surgical replacements and update dependent invocation sites.

8. **Clear Session Summary Reporting**:
   At the conclusion of your turn, provide a concise summary reporting:
   - Files created or modified.
   - Test results or empirical validation output.
   - Any unresolved issues, risks, or next recommended actions.
   - Stop and request human action ONLY when an external cloud credential or manual third-party dashboard step is genuinely required.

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
12. Completion reports must include local verification, final SHA, exact GitHub Actions run ID, and whether any rerun occurred and why.

Operational commands and failure handling are defined in `docs/CI_OPERATING_POLICY.md`.
