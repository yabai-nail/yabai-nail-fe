# Batch 3 findings: full-stack browser e2e of the web site and admin console

- Under test: FE #79 `fix/e2e-audit-all` @ c5753fe (site + console), on platform #90 `fix/e2e-audit-all` @ 9642dd3 (local API, local Postgres).
- Suite: FE branch `test/web-e2e`, `e2e/` (Playwright, chromium, `workers: 1`). Run: `pnpm e2e:local` (see `e2e/README.md`).
- Rule: a finding keeps its test as `knownFailure(...)` (`test.fail`) with a `// FINDING E3-WEB-n` comment. `E2E_EXPOSE=1` shows the real failure.
- Screenshots: `e2e/artifacts/` in the FE worktree (gitignored).

## Findings

Areas done: customer site, console appointments, staff, operations, payments, money (sales reports, payroll, exports, overview count, Reports range, sale scope; no new findings there), localized error toasts (CLIENT-19) and phone masking (BR-46).

### E3-WEB-1 — medium — BUG — after a reassign the detail panel still names the previous technician

- Test: `admin-appointments.spec.ts` › reassign staff (CLIENT-30) › the detail panel names the new technician right after the reassign
- Steps: as OWNER open `/admin/appointments?id=<CONFIRMED visit of Tech1>`, press "Reassign staff", pick Tech2, press "Confirm".
- Expected: the panel (and the selected row) shows Tech2 once the API accepts. CLIENT-30 (assign modal) and CLIENT-13 (selected visit shows real names) together.
- Actual: `POST …/assignment` answers 200 with `staffId` = Tech2; Postgres has `appointments.staff_id` = Tech2 and the BOOKED staff claim moved to `STAFF:<Tech2>`. The panel keeps "Staff: Tech1 …" until a reload. Screenshot: `e2e/artifacts/findings/E3-WEB-1-reassign-stale-name.png`.
- Cause (read in the code, not changed): `withCheckoutNames` (`AdminAppointments/component.tsx`) lays the selected visit's names from its own detail read (`useAdminAppointment`) over the calendar row. `confirmAssign` refetches only the calendar (`mutateAppointments`), so the stale `checkoutStaff` of the detail read wins. A reschedule that changes the technician through "Edit appointment" goes through the same path.
- Not affected: the candidates list (only Tech1 and Tech2 offered; off-shift, busy, on-leave and unskilled technicians left out) and the saved state are right (`the modal lists only technicians who can take the slot, and the pick is saved` passes).

### E3-WEB-2 — low — BUG — the refund picker's "Completed since" day starts at 00:00 UTC, not at the salon's midnight

- Test: `admin-operations.spec.ts` › refunds › picker window (F2, CLIENT-36) › a visit early on the 'from' day itself is listed (salon-local day)
- Steps: branch in Asia/Tokyo; a paid (COMPLETED) visit at 08:00 salon time on the picker's default first day (salon today − 90). As OWNER open `/admin/operations`.
- Expected: the visit is listed. F2 / CLIENT-36: the picker opens "90 days back, salon-local", and the field reads as a salon day.
- Actual: "No paid appointments in this branch yet." The console sends `from=YYYY-MM-DD` (bare date). The API reads it as `new Date("YYYY-MM-DD")` = 00:00 UTC = 09:00 in Tokyo (07:00 in Ho Chi Minh), so anything earlier that salon day is cut. The same test shows the API answers `[]` for the bare date and `[visit]` for the salon's midnight as an instant (`localInstant(tz, day, "00:00").toISOString()`). Screenshot: `e2e/artifacts/findings/E3-WEB-2-refund-picker-from-utc.png`.
- Fix direction (not changed): send the salon's midnight as an instant (the calendar already does with `zonedIso`), or have the list read a bare date in the branch's zone as revenue-summary does (CLIENT-39).

### E3-WEB-3 — low — BUG — the refund result line shows the API's status enum

- Test: `admin-operations.spec.ts` › refunds › the refund result line names the status in the reader's language
- Steps: as OWNER in English, Operations › Refund: pick a paid visit and its capture, refund ¥1,000 with a reason.
- Expected: every word in the reader's language (CLIENT-19 spirit: no raw API text on screen).
- Actual: "Refund requested ¥1.000 · SUCCEEDED" (`refund.result` is filled with `refund.data.status` as is; vi and ja get the same English enum). Postgres: the REFUND payment is `SUCCEEDED`. Screenshot: `e2e/artifacts/findings/E3-WEB-3-refund-result-raw-status.png`.

### E3-WEB-4 — low — BUG — the English "Add account" hint for a customer login shows mojibake ("3â€“60")

- Test: `admin-errors-masking.spec.ts` › catalogue text › the customer-credentials hint reads 3–60 in every console language
- Steps: as OWNER open `/admin/accounts` in each console language, press "Add account", pick the role "Customer". The hint under the email and username fields appears at once (both are empty).
- Expected: the range reads "3–60" in every language, as vi ("3–60 ký tự") and ja ("3～60文字") do. CLIENT-19 spirit: the reader sees clean text in their language.
- Actual (en): "Enter a valid email and a 3â€“60 character username using letters, numbers, dots or underscores." The en catalogue holds the en dash's UTF-8 bytes read as Windows-1252 (`messages/en.json`, `admin.accounts.modal.customerCredentialsInvalid`). It is the only such string in the three catalogues. ja and vi pass. Screenshot: `e2e/artifacts/findings/E3-WEB-4-accounts-en-mojibake.png`.

### E3-WEB-5 — medium — BUG — Messages shows a STAFF login the customer's full phone number, and Call dials it

- Test: `admin-errors-masking.spec.ts` › BR-46: phone masking › Messages shows a STAFF login the customer's phone masked
- Steps: a STAFF login whose technician profile has a confirmed booking with a customer; the customer wrote in through the app. As that STAFF open `/admin/messages` and select the customer's conversation.
- Expected: masked, like "08******04". BR-46 masks a customer's phone for STAFF under both of its rules: the booking contact phone is masked for STAFF only (F3, `salonContactPhone`), and the CRM masks for every role but the OWNER. The same STAFF login sees that customer's phone masked on the booking panel (`STAFF reads a booking's phones masked; …` passes).
- Actual: the thread header prints the full number ("08042411404") under the name, and "Call" dials `tel:` + that number. The booking receipt card in the same thread also prints the full number ("Phone number 08042411404"). API: `GET /admin/conversations` as that STAFF returns `customer.phone` in full (recorded as the test's `api` annotation). Screenshot: `e2e/artifacts/findings/E3-WEB-5-messages-staff-full-phone.png`.
- Cause (read in the code, not changed): `chat.service.ts` `listConversations` returns `customer: { …, phone: customer.phone }` for every reader, and the booking receipt is a snapshot message written with the phone at confirmation time (`booking.service.ts`, `customerPhone: row.contactPhone ?? customer.phone`). Neither goes through the role masking the appointment reads use. STAFF only sees customers they served (`assignedCustomerIds`), which limits but does not remove the exposure.
- Related: for a MANAGER the conversation read is also in full. BR-46 (F3) allows that for the booking contact phone, so the known item "Messages call dials a masked number for non-OWNER" does not reproduce at 9642dd3 (see the table below).

## Known follow-ups, confirmed (not new findings; final-report-batch2 section 4)

| Known item | Test | What the suite saw |
|---|---|---|
| Web step-2 "Name" is required but not sent | `site-booking.spec.ts` › known follow-ups › the name typed on step 2 reaches the booking | The create body has no name field; the typed name is dropped. |
| No web page for the SMS link `/appointments/{id}/confirm` | `site-booking.spec.ts` › known follow-ups › the SMS confirmation link opens a page | `/appointments/<id>/confirm` answers 404. |
| CLIENT-13: other rows keep the default name for STAFF | `admin-appointments.spec.ts` › technician view (CLIENT-13) › a STAFF login sees real names on the rows it has not selected | The selected visit shows the real customer; the other visit's row has no customer name. |
| CRM list masks phones for MANAGER | `admin-errors-masking.spec.ts` › BR-46: phone masking › the customer list shows a MANAGER the full phone | The MANAGER's customer row reads "09******01". |
| (same cause) the booking panel masks the customer phone for MANAGER | `admin-errors-masking.spec.ts` › BR-46: phone masking › the booking panel shows a MANAGER the customer's full phone | The panel prints the customer phone from the detail read's `checkoutCustomer.phone`, masked for every role but the OWNER, so a MANAGER sees "08******02". The booking's `contactPhone` is full for a MANAGER, as F3 says. Tagged `KNOWN crm-list-masks-manager`. |

Not reproduced: "Messages call dials a masked number for non-OWNER". Against API 9642dd3 the conversation read carries the full phone for every role, so a MANAGER sees and dials the whole number (`admin-errors-masking.spec.ts` › BR-46 › the Messages call button dials the full number for a MANAGER passes, API and UI). For STAFF that is now the opposite problem: E3-WEB-5.
