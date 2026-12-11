# Batch 3 findings: full-stack browser e2e of the web site and admin console

- Under test: FE #79 `fix/e2e-audit-all` @ c5753fe (site + console), on platform #90 `fix/e2e-audit-all` @ 9642dd3 (local API, local Postgres).
- Suite: FE branch `test/web-e2e`, `e2e/` (Playwright, chromium, `workers: 1`). Run: `pnpm e2e:local` (see `e2e/README.md`).
- Rule: a finding keeps its test as `knownFailure(...)` (`test.fail`) with a `// FINDING E3-WEB-n` comment. `E2E_EXPOSE=1` shows the real failure.
- Screenshots: `e2e/artifacts/` in the FE worktree (gitignored).

## Findings

Areas done: customer site, console appointments.

### E3-WEB-1 — medium — BUG — after a reassign the detail panel still names the previous technician

- Test: `admin-appointments.spec.ts` › reassign staff (CLIENT-30) › the detail panel names the new technician right after the reassign
- Steps: as OWNER open `/admin/appointments?id=<CONFIRMED visit of Tech1>`, press "Reassign staff", pick Tech2, press "Confirm".
- Expected: the panel (and the selected row) shows Tech2 once the API accepts. CLIENT-30 (assign modal) and CLIENT-13 (selected visit shows real names) together.
- Actual: `POST …/assignment` answers 200 with `staffId` = Tech2; Postgres has `appointments.staff_id` = Tech2 and the BOOKED staff claim moved to `STAFF:<Tech2>`. The panel keeps "Staff: Tech1 …" until a reload. Screenshot: `e2e/artifacts/findings/E3-WEB-1-reassign-stale-name.png`.
- Cause (read in the code, not changed): `withCheckoutNames` (`AdminAppointments/component.tsx`) lays the selected visit's names from its own detail read (`useAdminAppointment`) over the calendar row. `confirmAssign` refetches only the calendar (`mutateAppointments`), so the stale `checkoutStaff` of the detail read wins. A reschedule that changes the technician through "Edit appointment" goes through the same path.
- Not affected: the candidates list (only Tech1 and Tech2 offered; off-shift, busy, on-leave and unskilled technicians left out) and the saved state are right (`the modal lists only technicians who can take the slot, and the pick is saved` passes).

## Known follow-ups, confirmed (not new findings; final-report-batch2 section 4)

| Known item | Test | What the suite saw |
|---|---|---|
| Web step-2 "Name" is required but not sent | `site-booking.spec.ts` › known follow-ups › the name typed on step 2 reaches the booking | The create body has no name field; the typed name is dropped. |
| No web page for the SMS link `/appointments/{id}/confirm` | `site-booking.spec.ts` › known follow-ups › the SMS confirmation link opens a page | `/appointments/<id>/confirm` answers 404. |
| CLIENT-13: other rows keep the default name for STAFF | `admin-appointments.spec.ts` › technician view (CLIENT-13) › a STAFF login sees real names on the rows it has not selected | The selected visit shows the real customer; the other visit's row has no customer name. |
