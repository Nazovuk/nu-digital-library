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
