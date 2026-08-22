# CI Operating Policy

GitHub Actions confirms a locally verified release candidate. It is not the development feedback loop.

## Three-tier verification model

### Tier A — mandatory local verification

Use targeted tests while iterating. When an application change is ready, run the full gate once:

```bash
npm run verify:local
git diff --check
```

`verify:local` runs lint, TypeScript, deterministic Vitest with at most four workers and no file parallelism, then the production build. Documentation-only changes do not require application tests unless their tooling requires them.

### Tier B — GitHub CI release confirmation

```text
final local gate → one commit → one push → wait for that exact SHA → inspect CI
```

Do not push again while that run is active unless the SHA is proven to require a source change.

- Real test/build failure: fix locally, rerun the full local gate, create one new commit, then push once.
- Transient runner/network failure: identify the job with `gh run view <run-id> --json jobs`, then rerun that job with `gh run rerun --job <databaseId>`. Use `--failed` only when multiple failed jobs genuinely require retry.
- Billing or runner-allocation failure: do not repeatedly rerun. Stop and report the external blocker.
- Vercel failure: inspect the deployment first. Use supported redeploy controls; do not create a no-op commit solely to retrigger deployment.

### Tier C — heavy/manual production qualification

Run only when explicitly required:

- authenticated production Playwright and multi-viewport visual checks;
- external-provider live verification;
- write smoke tests;
- migration and destructive/write-sensitive qualification.

The protected production read-only workflow remains manual through `workflow_dispatch`; write-sensitive suites require separate explicit authorization.

## Cost anti-patterns

Do not:

- make multiple pushes during one unfinished task;
- create empty, whitespace-only, or no-op commits to retrigger automation;
- run the entire local suite after every small edit;
- install Playwright browsers in ordinary CI when browser tests do not run;
- attach production smoke tests to every commit;
- poll GitHub Actions aggressively or from multiple agents;
- weaken or remove release checks to reduce runner usage.

Normal CI skips Markdown-only changes, cancels obsolete runs on the same workflow/ref, caches npm dependencies, uses one dependency install, and has a bounded timeout.
