# Authenticated Production Read-Only Regression

Run only against `https://nu-digital-library.vercel.app` with a dedicated account:

```bash
PROD_READONLY_EMAIL=... PROD_READONLY_PASSWORD=... npm run test:prod:readonly
```

The runner exits with code `2` and reports `SKIPPED — required secret unavailable` when either secret is absent. It never converts a missing credential into a passing test.

Safety controls:

- same-origin and Supabase write requests are blocked and fail the test;
- authentication state and count snapshots are stored only in gitignored paths and removed after the run;
- relational status counts are captured before the suite and compared after it;
- tests never click add, update, delete, share-toggle, upload, scan, or provider actions;
- the production origin is fixed in configuration.
