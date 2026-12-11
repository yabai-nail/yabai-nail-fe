# Batch 3 findings: full-stack browser e2e of the web site and admin console

- Under test: FE #79 `fix/e2e-audit-all` @ c5753fe (site + console), on platform #90 `fix/e2e-audit-all` @ 9642dd3 (local API, local Postgres).
- Suite: FE branch `test/web-e2e`, `e2e/` (Playwright, chromium, `workers: 1`). Run: `pnpm e2e:local` (see `e2e/README.md`).
- Rule: a finding keeps its test as `knownFailure(...)` (`test.fail`) with a `// FINDING E3-WEB-n` comment. `E2E_EXPOSE=1` shows the real failure.
- Screenshots: `e2e/artifacts/` in the FE worktree (gitignored).

## Findings

None yet. (Areas done: customer site.)

## Known follow-ups, confirmed (not new findings; final-report-batch2 section 4)

| Known item | Test | What the suite saw |
|---|---|---|
| Web step-2 "Name" is required but not sent | `site-booking.spec.ts` › known follow-ups › the name typed on step 2 reaches the booking | The create body has no name field; the typed name is dropped. |
| No web page for the SMS link `/appointments/{id}/confirm` | `site-booking.spec.ts` › known follow-ups › the SMS confirmation link opens a page | `/appointments/<id>/confirm` answers 404. |
