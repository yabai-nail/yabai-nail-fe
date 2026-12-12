# Batch 3 findings: full-stack browser e2e of the web site and admin console

- Under test: FE #79 `fix/e2e-audit-all` @ c5753fe (site + console), on platform #90 `fix/e2e-audit-all` @ 9642dd3 (local API, local Postgres).
- Suite: FE branch `test/web-e2e`, `e2e/` (Playwright, chromium, `workers: 1`). Run: `pnpm e2e:local` (see `e2e/README.md`).
- Rule: a finding keeps its test as `knownFailure(...)` (`test.fail`) with a `// FINDING E3-WEB-n` comment. `E2E_EXPOSE=1` shows the real failure.
- Screenshots: `e2e/artifacts/` in the FE worktree (gitignored).

## Findings

Areas done: customer site, console appointments, staff, operations, payments, money (sales reports, payroll, exports, overview count, Reports range, sale scope; no new findings there), localized error toasts (CLIENT-19), phone masking (BR-46), the server QUOTE_EXPIRED path (lead review #1) and money-screen resilience (lead review #1). The per-bullet coverage matrix is at the end.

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

### E3-WEB-6 — medium — BUG (API) — a quoted create refused for a moved price answers QUOTE_EXPIRED without `details.total`

- Test: `site-booking.spec.ts` › price guard (Q9, C7) › the server's QUOTE_EXPIRED for a quoted create names the new total in details.total (C7)
- Steps (vi): a service at ¥5,000. Signed in by OTP, pick a slot, fill the contact, press Book. The site quotes (¥5,000) and sends the create. That one POST `/api/v1/appointments` is held in flight with `page.route` while the owner raises the price to ¥6,000 (`PATCH /admin/services/{id}`). Then it goes on unchanged (`route.continue()`, nothing fulfilled or rewritten). The create body carries `quoteToken` and `expectedTotal: 5000`.
- Expected: 409 `QUOTE_EXPIRED` with `details.total` = 6000. Contract C7 and final-report-batch2 §5: "409 QUOTE_EXPIRED (details.total)". The site reads the new price from there (`public-booking-submit.ts` `reportedTotal`).
- Actual: 409 `{ code: "QUOTE_EXPIRED" }` with no `details`. The test records it as its `api` annotation: "409 QUOTE_EXPIRED; details.total absent". Screenshot: `e2e/artifacts/findings/E3-WEB-6-server-quote-expired-no-total.png`.
- Cause (read in the code, not changed): `create-appointment.handler.ts:52` verifies the quote token first. `booking-quote.service.ts:35` throws `QUOTE_EXPIRED` with no details when the quoted total differs. The handler's own `expectedTotal` check at `:54`, which adds `details: { total }`, is never reached when a `quoteToken` is sent. The web always sends one, and the app does as well.
- Impact today: the web still recovers. `vi: a price raised while the create is in flight gets the server's QUOTE_EXPIRED; …` passes: the price-changed alert shows, nothing is booked, ¥6,000 is on screen and one more press books (`expectedTotal` 6000, CONFIRMED, total 6000). It recovers only because the site re-reads the menu after the refusal and the menu price equals the quote. If the server's line pricing differs from the menu, the next press is a client-side refusal first, so it takes one more press.

### E3-WEB-7 — medium — BUG — leaving a console page while it is still signing in signs the login out

- FIXED in 15e2a2f

- Found as a flake: `admin-appointments.spec.ts` › appointments resilience › a reload keeps the deep-linked visit, … failed once in three full runs. Its trace shows the cause below. That test now waits for the overview's boot refresh before pressing back, which keeps its intent. The finding has its own test.
- Test: `admin-appointments.spec.ts` › appointments resilience › back pressed while the next page is still signing in keeps the login
- Steps: as OWNER, open a visit (`/admin/appointments?id=<id>`), then go to `/admin`. While the overview's boot refresh (`POST /auth/sessions/refresh`) is in flight, press back. The test lets that refresh reach the API and be answered for real, and holds only the answer until back is pressed, as a slow line would. In the flaky run, a quick back did the same with no hold: that refresh shows as aborted (status -1) in the trace.
- Expected: plain sense. Navigating does not sign anyone out. The visit shows again.
- Actual: the API rotated the refresh token, but the page that asked was gone, so the new token was never stored. The visit page then refreshes with the stored, spent token and gets 401 `SESSION_REUSE_DETECTED`. The API revokes the token family and writes a `REFRESH_TOKEN_REUSE_DETECTED` audit row. The page lands on Admin sign-in. Screenshot: `e2e/artifacts/findings/E3-WEB-7-back-during-boot-refresh-signs-out.png`.
- Cause (read in the code, not changed): every console page load exchanges the stored refresh token for a new one (`src/service/auth/context.tsx`, boot refresh). The token is single-use, and the API treats any second use as theft. A load that is left before its refresh answer arrives therefore leaves a spent token in storage. The same design is behind E3-CO-6 (a second tab).
- Impact: a back press, a click, or closing the tab within the boot refresh (about 100 ms on localhost, longer on a slow line) signs the login out and leaves a false security audit row.

### E3-WEB-8 — medium — BUG — until the owner's branch list has loaded, the console acts on the owner's home branch

- FIXED in 1349dbb

- Found as a flake: `admin-money.spec.ts` › payroll › CLIENT-40/41 (en) and (ja) failed in one full run. They queued the export for "YABAI NAIL Thao Dien" instead of the test's branch, once the local database held 501 branches from repeated runs. Those tests now wait until the console reads payroll for their branch. The finding has its own test.
- Test: `admin-money.spec.ts` › payroll › an export pressed before the owner's branch list has loaded is for the branch the owner selected
- Steps: the owner has a branch selected (stored `yabai.admin.branchId`) that is not one of the owner's own `branchIds` (the seeded owner has only Thao Dien). Open `/admin/payroll`. The branch list (`GET /admin/branches`) answers 3 s late, as on a slow line or in a long chain; the requests go on unchanged. Press "Export report details (Excel)".
- Expected: plain sense. The console acts only on the branch the owner selected, or waits until it knows that branch.
- Actual: the export is queued with `filters.branchId` = Thao Dien. The screen meanwhile shows Thao Dien's payroll (its technician, with "Mark paid" enabled), while the header and the stored selection still name the selected branch. Once the list arrives, the screen switches to the selected branch. Screenshot: `e2e/artifacts/findings/E3-WEB-8-export-before-branch-list-home-branch.png`.
- Cause (read in the code, not changed): in `src/service/admin/branch-context.tsx`, `scopedBranchIds` uses the owner's own `branchIds` until the full list has loaded. The list is read page by page, 100 at a time (`executePaginatedApiOperation`). `resolveActiveBranchId` then falls back from the stored id to the first of those, and the effect writes the fallback to storage. Every branch-scoped screen reads `useAdminBranch().branchId`, so its actions are enabled for the fallback branch in that window.
- Impact: for the first moments after each page load (one list request in a small chain, more in a long one), an owner's export, Mark paid or other action can go to a different salon than the one they picked.

## Checkout journey

The owner asked: "a customer books on the APP, the booking shows in the web console, and it is worked through until fully paid. Has that been tested?" This section covers that path in a real browser.

- Spec: `e2e/checkout-journey.spec.ts`, 19 tests. 8 of them are `knownFailure` for E3-CO-1..7. `e2e/support/app.ts` replays the customer app's requests.
- Under test: FE `test/web-e2e` with `origin/main` merged in (batch-2 fixes #79, #81, #82), against API platform `origin/main` ec61f7f (#90 merged) and a local Postgres. Mobile `main` 81a54d2 (#79 merged) is the reference for the app's requests. It is read, not run.
- How: the booking is made with exactly the requests the mobile app sends, in its order, with its body fields and keys (table below). Everything the salon does is clicked in the console: check-in, start, complete and the checkout. Each click is paired with the stored row (Postgres) or an API read. At the end, the app's own `/me` reads are checked.

### Requests mirrored from the mobile app

Paths are under `yabai-nail-mobile-app/src`. Every non-GET carries an `Idempotency-Key`, fresh unless the table names it (`shared/api/idempotency.ts` `mutationHeaders`).

| # | Request | Mobile file › function |
|---|---|---|
| 1 | `POST /auth/phone/challenges` `{ phone }`, the phone through `normalizePhone` | `features/auth/api/auth-gateway.ts` › `startChallenge`; `features/auth/model/phone.ts` › `normalizePhone` |
| 2 | `POST /auth/phone/challenges/{id}/verify` `{ code, installationId }` (development OTP) | `features/auth/api/auth-gateway.ts` › `verifyChallenge` |
| 3 | `GET /me` and `GET /me/membership-card`, then `PATCH /me` `{ fullName }` with If-Match (set-up: the name the salon sees) | `features/account/api/profile-gateway.ts` › `getProfile`, `updateProfile` |
| 4 | `GET /availability?branchId&serviceIds&date[&staffId]` (`staffId` only for a specific technician); the slot's technician is `staffOptions[0]` | `features/booking/api/booking-http.ts` › `createHttpBookingGateway` › `buildAttempt` → `httpFetchBookingAvailability`, `mapAvailabilitySlots` |
| 5 | `POST /pricing/quotes` `{ branchId, serviceIds }` | `features/booking/api/booking-http.ts` › `httpFetchQuoteForBranch` |
| 6 | `POST /appointments` `{ branchId, staffId, staffMode: "ANY" (any-technician only), serviceIds, startsAt, note, contactPhone, quoteToken, expectedTotal }`, key `book:<attempt>`. `expectedTotal` is the quote's subtotal. `contactPhone` goes through `normalizeContactPhone`. `expectedPaymentMethod` is unset, so JSON drops it. | `features/booking/ui/booking-review-screen.tsx` › `handleSubmit` → `booking-http.ts` › `createAppointment` / `buildAttempt`; `features/auth/model/phone.ts` › `normalizeContactPhone` |
| 7 | `POST /appointments/{id}/confirmation` `{}`, key `confirm:<id>`, no If-Match | `features/booking/api/booking-http.ts` › `httpConfirmAppointment` (via `confirmAppointment`) |
| 8 | Coupon variant: `POST /me/coupons/{promotionId}/claims` `{}` | `features/account/api/loyalty-http.ts` › `httpClaimCoupon` |
| 9 | Benefit intent: `GET /me/appointments/{id}` (its version), `GET /me/membership-progress`, `GET /me/coupons?limit=100`, then `PUT /appointments/{id}/benefit-intent` `{ pointRedemptionIntent, couponId? }` with If-Match | `features/account/ui/appointment-detail-screen.tsx` › `saveBenefits` → `features/booking/api/appointment-benefits-http.ts` › `httpUpdateBenefitIntent`; `features/booking/api/my-appointments-http.ts` › `httpFetchMyAppointment`; `features/account/api/loyalty-http.ts` › `httpFetchMembershipProgress`, `httpFetchMyCoupons` |
| 10 | After the visit: `GET /me/appointments`, `GET /me/appointments/{id}`, `GET /me/membership-progress`, `GET /me/point-transactions?limit=20`, `GET /me/coupons?limit=100` | `features/booking/api/my-appointments-http.ts` › `httpFetchMyAppointments`, `httpFetchMyAppointment`; `features/account/api/loyalty-http.ts` › `httpFetchMembershipProgress`, `httpFetchPointTransactions` (`POINT_HISTORY_LIMIT` 20), `httpFetchMyCoupons` |

The main journey also asserts the order (4 → 5 → 6 → 7), the exact key set of the create body, `staffMode` "ANY", `expectedTotal` equal to the price, and both keys. The STAFF variant books a specific technician, and its create carries no `staffMode`.

### Findings (checkout journey)

### E3-CO-1 — low — QUESTION — the Appointments screen shows neither the visit's price nor the points or coupon the customer chose

- Test: `checkout-journey.spec.ts` › app-booked visit → console → paid (main journey) › the Appointments detail names the visit's price and the points the customer chose to redeem
- Steps: an app booking for ¥6,000 (any technician). In the app, the customer chooses to redeem 1,000 points on it (benefit intent). As MANAGER, open `/admin/appointments?id=<id>`.
- Expected (task brief; no decision or contract names it): the panel shows the price and the pending points or coupon, so the salon knows them before the checkout. The admin detail read already carries them: `total` 6000, `discount` 1000, `pointRedemptionIntent` 1000, `couponId`, `benefitDiscount`.
- Actual: the panel shows the customer, time, day, technician, the service and its duration, the status and the actions. It shows no amount and no benefit. Only the checkout shows them (points prefilled at 1,000, ¥5,000 due). Screenshot: `e2e/artifacts/findings/E3-CO-1-appointments-no-price-no-benefit.png`.
- This is a QUESTION because no decision or contract says this panel shows money. The fields are already in the read, so it would be a display-only change.

### E3-CO-2 — medium — BUG — after a change made elsewhere, the checkout does not reload the visit (CLIENT-32)

- FIXED in 9992124

- Tests: `checkout-journey.spec.ts` › checkout refusals › a discount saved elsewhere mid-checkout: the confirm names the reason, nothing is charged, and the screen reloads the new amount; › changed elsewhere between the quote and the record (412): the checkout reloads the visit (CLIENT-32)
- Steps A (amount): an app booking for ¥6,000, awaiting payment. The MANAGER is on its checkout with cash typed in. Another device (the owner, API `PUT …/checkout-adjustments`) saves a ¥500 manual discount. Press "Confirm the payment", then confirm.
- Steps B (412): the same till. The other device saves only a checkout note, while the till's record request is between its quote and its record. The request is held with `page.route` until the other write lands, then goes on unchanged.
- Expected: CLIENT-32 (failed appointment actions refetch on 409 and 412), and plain sense. The screen reloads the visit, shows ¥5,500 (A) or the note (B), and the next press works.
- Actual A: the payment quote answers `amountDue` 5500. The screen shows the localized amount mismatch ("screen ¥6.000, server ¥5.500") and charges nothing, which is right. But it keeps ¥6.000, and every further press fails the same way until a page reload. Screenshot: `e2e/artifacts/findings/E3-CO-2-checkout-keeps-stale-total.png`.
- Actual B: 412 `VERSION_CONFLICT`. The localized reason shows and nothing is charged, which is right. No `GET …/appointments/{id}` follows; the test watches every read of that visit from the first page load. The next press still pays once, but only because the payment quote returns the current `version` and the record uses it (`changed elsewhere between the quote and the record (412): the reason is named, nothing is charged, and the next press pays once` passes).
- Cause (read in the code, not changed): the confirm handler in `AdminPayments/component.tsx` does not reload in either case. The mismatch branch (`error.amountMismatch`, about line 470) returns, and the `catch` (about line 507) only sets the message. Neither calls `mutateAppointment()`. The save-adjustments path does call it (`isStaleAppointmentRefusal` → `mutateAppointment()`, lines 376 and 415).

### E3-CO-3 — medium — BUG — the till names a point refusal by its raw code (CLIENT-19)

- FIXED in 1ed6e5d

- Test: `checkout-journey.spec.ts` › checkout refusals › points spent elsewhere mid-checkout: the API refuses, nothing is charged, and the reason is named in the reader's language
- Steps: the customer has 2,000 points and chose in the app to redeem all 2,000 on a ¥6,000 visit, now awaiting payment. The MANAGER is on the checkout (¥4,000 due, cash ¥4,000). Meanwhile, the owner's console point adjustment takes 1,500 points, leaving 500. Press confirm.
- Expected: CLIENT-19. An API refusal reads as the catalogue's sentence in the reader's language, never as the code.
- Actual: `POST …/payment-quotes` → 409 `POINT_BALANCE_INSUFFICIENT`. Nothing is charged, the balance stays 500 and the status stays AWAITING_PAYMENT, all right. But the till reads "The action could not be completed (POINT_BALANCE_INSUFFICIENT)." Screenshot: `e2e/artifacts/findings/E3-CO-3-point-refusal-raw-code.png`.
- Cause (read in the code, not changed): `src/lib/api-error-text.ts` `LOCALIZED_API_ERROR_CODES` has no point or coupon code. The API also has `POINT_REDEMPTION_LIMIT_EXCEEDED`, `POINT_REDEMPTION_INCREMENT_INVALID`, `POINT_REDEMPTION_INVALID` and `COUPON_NOT_APPLICABLE`. They were not produced here, because the screen's own check stops an over-limit amount before the API. If reached, they would print the same way.

### E3-CO-4 — low — BUG — Payment history prints the API's method enum

- Test: `checkout-journey.spec.ts` › checkout variants › payment history names the method in the reader's language (ja)
- Steps: a visit paid in cash. A MANAGER opens `/admin/payments` in Japanese.
- Expected: CLIENT-19 spirit, as in E3-WEB-3. The method should read in the reader's language ("現金", `admin.paymentMethod.cash`), as the checkout, the confirm dialog and the receipt already show it.
- Actual: the Method cell reads "CASH". Screenshot: `e2e/artifacts/findings/E3-CO-4-history-method-enum.png`.
- Cause (read in the code, not changed): `PaymentHistoryTable.tsx:40` (table) and `:50` (card) print `item.method`. The method filter's options are hard-coded "CASH" / "PayPay" / "VISA" (`PaymentHistoryScreen.tsx:49`). The detail modal header prints `payment.method` (`PaymentHistoryDetailModal.tsx:26`).

### E3-CO-5 — medium — BUG — "Take payment" pressed right after "Complete service" opens a checkout that cannot take the payment

- FIXED in 6f3c33e

- Test: `checkout-journey.spec.ts` › app-booked visit → console → paid (main journey) › Take payment pressed right after Complete service opens a checkout that can take the payment
- Steps: an app booking, checked in and started. As MANAGER on `/admin/appointments?id=<id>`, press "Complete service". The panel shows "Awaiting payment", and Postgres has AWAITING_PAYMENT. Press "Take payment" at once.
- Expected: the checkout of a visit awaiting payment, ready to take the money.
- Actual: the checkout opens with the visit card still at "In service" while the total card says "Awaiting payment". The method picker (Cash / PayPay / VISA) stays disabled (checked for 5 s) until a page reload. Screenshot: `e2e/artifacts/findings/E3-CO-5-pay-after-complete-disabled.png`.
- Cause (read in the code, not changed): after a transition, `runLifecycle` (`AdminAppointments/component.tsx`, about line 402) revalidates only the calendar (`mutateAppointments`). The visit's detail read (`useAdminAppointment`, the same SWR key the checkout uses) keeps the status from before completion, and the checkout opens on that cached read.
- The main-journey test reloads the Appointments page before pressing "Take payment", as a cashier coming back to the visit would. With the reload, the flow works.

### E3-CO-6 — high — BUG — a second console tab signs the first tab out at its next request, and then signs out both

- FIXED in 4102f6a

- Test: `checkout-journey.spec.ts` › checkout refusals › a second tab of the same console: the first tab still takes the payment
- Steps: a MANAGER is on a visit's checkout in tab 1, with cash typed in. Open the same checkout in a second tab of the same browser (tab 2). Back in tab 1, press "Confirm the payment", then confirm.
- Expected: plain sense. Opening a visit in a new tab is ordinary use, so both tabs of one login keep working and tab 1 records the payment.
- Actual (recorded from the network):
  - Tab 2's boot `POST /auth/sessions/refresh` → 200 rotates the session.
  - Tab 1's `POST …/payment-quotes` → 401 `SESSION_EXPIRED`.
  - Tab 1's own refresh, with the token it holds in memory → 401 `SESSION_REUSE_DETECTED`. The API treats this as token theft: it revokes the whole token family and writes a `REFRESH_TOKEN_REUSE_DETECTED` audit row (DENIED).
  - Tab 1 lands on Admin sign-in. Tab 2, reloaded, lands on Admin sign-in as well. Nothing is charged.
  - Screenshot: `e2e/artifacts/findings/E3-CO-6-second-tab-signs-out.png`.
- Cause (read in the code, not changed): `src/service/auth/context.tsx` keeps the refresh token in a ref (`refreshTokenRef`) and refreshes with it. It does not re-read `yabai.admin.session` from localStorage or listen for the `storage` event, so tabs never share the rotated token. The API's reuse detection (`/auth/sessions/refresh` in `platform.controller.ts`) works as designed. E3-WEB-7 is the same design reached with one tab: a page left while its refresh is in flight.
- Impact: any second tab (a ctrl-click on a visit, or two tills on one PC) signs out every tab of that login at the older tab's next request. Each time, it leaves a false security audit row.
- Paying twice from two tabs therefore cannot be tried. Two devices with two logins can, and they record one payment (`a second till (another device) that confirms after the first has paid …` passes).

### E3-CO-7 — low — BUG — the checkout shows the cashier a developer note that names an API route

- Test: `checkout-journey.spec.ts` › checkout variants › the checkout speaks to the cashier, not about API routes
- Steps: open the checkout of any visit.
- Expected: plain sense. Text on a cashier's screen is written for the cashier.
- Actual: a banner above the checkout. In en: "Connected to a real appointment — payment-quote is called before the payment is recorded." In vi: "… hệ thống gọi payment-quote trước khi ghi nhận thanh toán." In ja: "… payment-quote を呼び出します。" The key is `admin.payments.serverBackedNote`, rendered at `AdminPayments/component.tsx:544`. Screenshot: `e2e/artifacts/findings/E3-CO-7-checkout-developer-note.png`.

### Per step: test → UI assertion → state assertion

| Step | Test (`checkout-journey.spec.ts`) | UI assertion | State assertion |
|---|---|---|---|
| App booking: OTP, quote, create (ANY, `expectedTotal`, `quoteToken`), confirmation, then points intent | main journey › MANAGER: the app's booking is in Appointments; … | none (the app's requests, table above) | request order and create body keys; CONFIRMED, technician = the slot's first option, total 6000, `point_redemption_intent` 1000, `discount` 1000, no coupon, no expected method, the note, start at 10:00 salon time |
| Appointments: list, calendar, detail | same | panel: customer heading, service, technician, "10:00 – 11:00 (60 min)", day, note, "Confirmed"; list row time, service and status; calendar event (name, service, time, status) | price and pending points not shown: E3-CO-1 |
| Check in → start → complete (MANAGER) | same, one `test.step` each | panel label and calendar event label after each click | POST answer < 300; Postgres status and version + 1; admin API read |
| Same three as the assigned STAFF | main journey › the assigned STAFF login checks in, starts, completes and takes points + cash for its own app booking | panel label after each click | Postgres status after each click |
| Take payment right after Complete | main journey › Take payment pressed right after Complete service … | FINDING E3-CO-5 | AWAITING_PAYMENT |
| Checkout, points + cash | main journey › MANAGER | 2,000 points available; points prefilled 1000; subtotal ¥6.000, points −¥1.000, owes ¥5.000; ¥3,000 tendered: "insufficient", confirm disabled; ¥10,000: change ¥5.000; dialog: amount, method, tendered, change; "Payment recorded" toast; review prompt; cash result line; "Paid" disabled; 1,050 points available | quote `{ subtotal 6000, requested/accepted 1000, balance 2000, amountDue 5000 }`; capture 201 with `{ CASH, cashTendered 10000, pointsRequested 1000 }`, If-Match = version; COMPLETED, `completed_at` set, version + 1; one payment CAPTURE CASH 5000 / 10000 / 5000 SUCCEEDED; ledger REDEEM −1000 (balance 1000) and EARN +50 (balance 1050); balance 1050 |
| Same checkout as STAFF | main journey › the assigned STAFF login … | owes ¥5.000, change ¥0, toast, "Paid" disabled, no review prompt (STAFF has no `review.create`) | COMPLETED; payment 5000 / 5000 / 0; REDEEM −1000, EARN +50; balance 1050; APP report for that technician, 5000 |
| APP sales report | main journey › MANAGER | Sales reports row: automatic, Pending, no edit or delete | `sales_reports` APP, PENDING, `course_price` 5000, CASH, the technician, `reported_by_account_id` null |
| Receipt preview | same | branch, Paid, the service line ¥6.000, subtotal, points −¥1.000, total ¥5.000, method Cash, transaction id, tendered, change | none |
| Payments, Operations | same | history row (name, service, ¥5.000, Paid) and its detail (subtotal, total paid, 1000 redeemed, +50 earned, tendered, change, id); Operations' refund picker offers the visit at ¥5.000 | none |
| Overview | same | KPI revenue ¥5.000, completed 1, average ticket ¥5.000 | API overview (MONTH of the service day): revenue 0 and completed 0 before, 5000 / 1 / 5000 after |
| The app after the visit | same | none (the app's reads) | `/me/appointments` and `/me/appointments/{id}` COMPLETED; `availablePoints` 1050; ledger REDEEM −1000 / 1000, EARN 50 / 1050 |
| Coupon + cash | checkout variants › coupon + cash: … | coupon discount −¥1.000, owes ¥5.000, points unchecked, toast | booking carries the wallet coupon; payment 5000 cash; `customer_coupons` USED with the payment id and `consumed_at`; ledger EARN 50 only; the app's wallet shows USED, the visit COMPLETED |
| Web-booked visit | checkout variants › web-booked: … | site shows the booking code; console labels per step, owes ¥5.000, cash result 6000 / 1000 | CONFIRMED with the technician, total 5000; status per step; payment 5000 / 6000 / 1000; APP report 5000 CASH; EARN 50 |
| PayPay, VISA (every other tender the picker lists) | checkout variants › PayPay: …; › VISA: … | no cash field; amount received ≠ due: message, confirm disabled; equal: message; dialog method and amount received; receipt method | body `{ method, amountReceived 6000 }`; payment PAYPAY / VISA 6000 with no tender or change; COMPLETED; sales report method |
| Payment history method name | checkout variants › payment history names the method … (ja) | FINDING E3-CO-4 | none |
| Developer note | checkout variants › the checkout speaks to the cashier … | FINDING E3-CO-7 | none |
| Double-click | checkout refusals › a double-clicked confirm records one payment | one dialog, toast, no error alert | one payment, COMPLETED, one Idempotency-Key |
| Second device | checkout refusals › a second till (another device) … | second till: localized INVALID_APPOINTMENT_TRANSITION, no raw API message | 409 `INVALID_APPOINTMENT_TRANSITION`; one payment |
| Second tab | checkout refusals › a second tab of the same console … | FINDING E3-CO-6 | none |
| Stale version (412) | checkout refusals › changed elsewhere … (412): the reason is named, …; › … (412): the checkout reloads the visit (CLIENT-32) | localized VERSION_CONFLICT, no raw API message; no reload: FINDING E3-CO-2 | 412; no payment, AWAITING_PAYMENT; the next press: 201, one capture of 6000, the note written elsewhere kept |
| Amount changed elsewhere | checkout refusals › a discount saved elsewhere mid-checkout … | localized amount mismatch with both amounts; stale total kept: FINDING E3-CO-2 | quote `amountDue` 5500; no payment; AWAITING_PAYMENT |
| More points than the invoice allows | checkout refusals › points above the invoice limit … | maximum 3,000 shown; owes stays ¥6.000; `pointsLimit` alert; no dialog | no payment; balance 5000; AWAITING_PAYMENT |
| More points than owned | checkout refusals › points above the customer's balance … | maximum 1,000 shown; `pointsLimit` alert; no dialog | no payment; balance 1000; AWAITING_PAYMENT |
| Points spent elsewhere (API refusal) | checkout refusals › points spent elsewhere mid-checkout … | an alert, no raw API message; the code is printed: FINDING E3-CO-3 | 409 `POINT_BALANCE_INSUFFICIENT`; no payment; balance 500 |

### Not covered in the checkout journey, and why

- The app's own screens are not run. The mobile repo is a read-only reference, so its requests are replayed (table above), and its reads are checked through the same endpoints.
- Paying twice from two tabs of one login: E3-CO-6 signs the tabs out first. Two devices are covered instead.
- The overview screen step runs only when the visit's day (tomorrow) is in the current month. The console cannot step into a future month. On the last day of a month the test records a `skipped` annotation and checks the API only.
- Points combined with PayPay or VISA are not combined in one test: points are checked with cash, and each other tender without points.
- Reception attaching a coupon at checkout is not offered (Q7). The app has no payment-method picker (Q13).
- Refunding an app visit: already covered by `admin-operations.spec.ts` › refunds (Q6).

## Known follow-ups, confirmed (not new findings; final-report-batch2 section 4)

| Known item | Test | What the suite saw |
|---|---|---|
| Web step-2 "Name" is required but not sent | `site-booking.spec.ts` › known follow-ups › the name typed on step 2 reaches the booking | The create body has no name field; the typed name is dropped. |
| No web page for the SMS link `/appointments/{id}/confirm` | `site-booking.spec.ts` › known follow-ups › the SMS confirmation link opens a page | `/appointments/<id>/confirm` answers 404. |
| CLIENT-13: other rows keep the default name for STAFF | `admin-appointments.spec.ts` › technician view (CLIENT-13) › a STAFF login sees real names on the rows it has not selected | The selected visit shows the real customer; the other visit's row has no customer name. |
| CRM list masks phones for MANAGER | `admin-errors-masking.spec.ts` › BR-46: phone masking › the customer list shows a MANAGER the full phone | The MANAGER's customer row reads "09******01". |
| (same cause) the booking panel masks the customer phone for MANAGER | `admin-errors-masking.spec.ts` › BR-46: phone masking › the booking panel shows a MANAGER the customer's full phone | The panel prints the customer phone from the detail read's `checkoutCustomer.phone`, masked for every role but the OWNER, so a MANAGER sees "08******02". The booking's `contactPhone` is full for a MANAGER, as F3 says. Tagged `KNOWN crm-list-masks-manager`. |

Not reproduced: "Messages call dials a masked number for non-OWNER". Against API 9642dd3 the conversation read carries the full phone for every role, so a MANAGER sees and dials the whole number (`admin-errors-masking.spec.ts` › BR-46 › the Messages call button dials the full number for a MANAGER passes, API and UI). For STAFF that is now the opposite problem: E3-WEB-5.

## Coverage matrix (per bullet of dev-qa-web.md "Coverage")

Every test drives the real UI and checks the API or Postgres state it left. "FINDING"/"KNOWN" tests are `test.fail` and fail at their last assertion.

### Customer site

| Bullet | Test(s) |
|---|---|
| Site in vi + ja | `site-booking.spec.ts` › customer booking (vi) and (ja), price guard ja/vi, and the rest of the file in vi |
| Booking flow in en, if it exists | not covered: there is no en site. The site ships ja and vi; `/en` answers 307 to `/ja/en`, so en is not a site locale. |
| Any technician and a specific technician (Q12) | customer booking (vi/ja) › any technician, signed in by OTP: … (Q12, CLIENT-4..7); customer booking (vi/ja) › a specific technician is booked as SPECIFIC, … (Q12, CLIENT-52); any technician when the first option was just taken (Q12, C5) › the server moves the booking to the next eligible technician inside the create |
| 15-minute grid in the branch time zone, browser elsewhere | slot times in the branch time zone, browser elsewhere (QC-13, C6) › a Los Angeles browser sees the Ho Chi Minh branch's 15-minute grid and books the time it picked |
| 60-day window | the 60-day window (CLIENT-48, CLIENT-54) › the date picker stops at day +60, … ; › on day +60 every time shown can be booked: the last one books |
| Price changed between quote and submit: QUOTE_EXPIRED shows the new total, no dead end, can confirm (Q9, F1 of #77) | Client-side re-quote: price guard (Q9, C7) › ja / vi: a price raised after the page loaded is shown, … . Server QUOTE_EXPIRED: price guard › vi: a price raised while the create is in flight gets the server's QUOTE_EXPIRED; … (one extra press books). FINDING E3-WEB-6: › the server's QUOTE_EXPIRED for a quoted create names the new total in details.total (C7) |
| Reschedule hidden or refused inside 2h; cancel works | web is book-only; … (QC-14, BUG-STAFF-1, C6) › a web booking inside 2 hours can be neither rescheduled nor cancelled by the customer; one outside 2 hours cancels. Hidden: the confirmation has no buttons. Refused: the API gives 409 RESCHEDULE_NOT_ALLOWED, and cancel inside 2h gets 409. Cancel works outside 2h. |
| CLIENT-4, 5, 6, 7 | customer booking (vi/ja) › any technician, signed in by OTP: the booking is CONFIRMED with the slot's first option (Q12, CLIENT-4..7) |
| CLIENT-8 | price guard › a running sale shows on both booking steps and the booking is stored at the sale price (CLIENT-8) |
| CLIENT-52 | customer booking (vi/ja) › a specific technician is booked as SPECIFIC, and changing the technician drops the chosen time (Q12, CLIENT-52) |
| CLIENT-53 | session and errors › a stale customer token is refreshed once and the booking still goes through (CLIENT-53) |
| CLIENT-54 | session and errors › a technician who can no longer take bookings shows the reason and a retry, an empty day says so (CLIENT-54); the 60-day window › the date picker stops at day +60, … |
| QUESTION-CLIENT-13 | slot times in the branch time zone, browser elsewhere (QC-13, C6) › a Los Angeles browser … |
| Resilience (site) | resilience › a reload mid-flow drops the pick and books nothing; a double-click books once; back returns to step 1. Empty day: CLIENT-54 test. |
| Known: web step-2 Name, SMS confirm page | KNOWN: known follow-ups › the name typed on step 2 reaches the booking; › the SMS confirmation link opens a page |

### Admin console

| Bullet | Test(s) |
|---|---|
| Logged in as OWNER, MANAGER, STAFF; extra accounts through the UI where offered | Every admin spec logs in as OWNER. MANAGER: counter create form, Q4, CLIENT-19 (5), BR-46. STAFF: CLIENT-13, CLIENT-33, CLIENT-34, BR-46, E3-WEB-5. A STAFF login is created through the Accounts UI in `admin-staff.spec.ts` › CLIENT-23. Other MANAGER and STAFF accounts are seeded through `POST /admin/accounts`, the same API the Accounts UI calls. |
| CLIENT-29 status buttons per status; CLIENT-28 EXPIRED shown as expired | `admin-appointments.spec.ts` › appointment status buttons (CLIENT-28, CLIENT-29) › each status offers only the actions the API takes, EXPIRED reads as expired, and the offered no-show works |
| CLIENT-31 local conflict check vs the API | counter create form (CLIENT-31, CLIENT-35, CLIENT-37) › as MANAGER: a full phone finds a masked customer, the local turnaround check agrees with the API, … |
| CLIENT-32 409/412 refetch | 412 refetch (CLIENT-32) › en / ja / vi: a booking changed elsewhere shows the localized reason, reloads, and the next action works |
| CLIENT-30 assign-staff modal | reassign staff (CLIENT-30) › the modal lists only technicians who can take the slot, and the pick is saved. FINDING E3-WEB-1: › the detail panel names the new technician right after the reassign |
| CLIENT-35 customer picker, full phone lookup | counter create form › as MANAGER: a full phone finds a masked customer, … |
| CLIENT-37 60-day validation | counter create form › as MANAGER: … day +61 is refused; › a salon reschedule past day +60 is refused by the API and the console says why (CLIENT-37) |
| CLIENT-13 STAFF sees real names on the selected visit | technician view (CLIENT-13) › a STAFF login sees the real customer and staff names on the selected visit. KNOWN: › a STAFF login sees real names on the rows it has not selected |
| CLIENT-20 shift create / bulk create; edit / delete with If-Match | `admin-staff.spec.ts` › shifts › CLIENT-20: a bulk create skips a day taken meanwhile, …; › edit and delete send the shift's version; a stale one reloads the roster and changes nothing |
| F1 SHIFT_HAS_APPOINTMENTS links | shifts › F1: SHIFT_HAS_APPOINTMENTS names each stranded booking with a link that opens it |
| Skills with SKILL_IN_USE (and CLIENT-21) | skills (C3, CLIENT-21) › removing a skill a booking needs is refused with its link; another removal saves, and the next edit is not stale |
| Leave approve / cancel with LEAVE_HAS_STARTED_APPOINTMENTS | leave approval (C4) › CANCEL is refused while a booking has started and names it; REASSIGN approves and moves every booking; › CANCEL approves the leave and cancels the bookings it overlaps |
| CLIENT-22 phone shown and searchable | roster and accounts (C12, C13) › CLIENT-22: the roster shows a technician's phone and finds them by it |
| CLIENT-23 STAFF account takes over a profile | roster and accounts › CLIENT-23: a login given from Accounts to an existing technician keeps one profile and its history |
| CLIENT-43 working/off chip, no 20 cap | overview staff panel (CLIENT-43) › lists every technician past 20 and marks only those rostered today as working |
| CLIENT-34 lookup permissions, 2-character minimum | `admin-operations.spec.ts` › customer lookup (CLIENT-34) › STAFF gets the card; 2 characters search by name; a phone fragment finds nobody, the full number does (BR-46) |
| F2 / CLIENT-36 refund picker | refunds › picker window (F2, CLIENT-36) › opens 90 salon-local days back, newest first, and an older visit is reached by moving 'from'. FINDING E3-WEB-2: › a visit early on the 'from' day itself is listed (salon-local day) |
| Refund end to end with points restore | refunds › Q6: a full refund picked in Operations gives the redeemed points back, and the customer's card shows them. FINDING E3-WEB-3: › the refund result line names the status in the reader's language |
| CLIENT-33 STAFF invoice preview | receipt preview (CLIENT-33) › STAFF opens the invoice preview of their own paid visit, with the branch header |
| Sales reports: platform report read-only | `admin-money.spec.ts` › sales reports › an APP report from a payment is read-only: no edit or delete, and the API refuses both |
| Sales reports: NOT_PENDING refetch | sales reports › C11 / CLIENT-38: … a report decided elsewhere refetches on delete. The UI path answers 412 VERSION_CONFLICT, because the API checks If-Match before status. The list refetches. NOT_PENDING itself is proven through the API with the current version; it is not reachable from the UI. |
| Sales reports: totals per status | sales reports › C11 / CLIENT-38: the header sums APPROVED only, per the API's totals; … |
| Q4 manager self-approval refused, owner allowed | sales reports › Q4: a MANAGER cannot decide their own report (single or batch); the OWNER may decide their own |
| Q5 reopened report after editing a decided one | sales reports › Q5: editing an approved report warns it goes back to pending, does so, and the console offers approval again; reopen from the row in the C11 test |
| Payroll blocked while pending (pendingCount); CLIENT-55 amount guard; paidOn | payroll › Q3 + C10: Pay waits on pending reports, refuses a changed amount and shows the new one, then pays with paidOn |
| CLIENT-41 export failure reason; en export | payroll › CLIENT-40/41 (en) and (ja): an export asks for the console's language, and a failed one names its reason. Only REPORT_NO_DATA is exercised; the storage-failure reason is not, because the local stack has no object storage by rule. FINDING E3-WEB-8: payroll › an export pressed before the owner's branch list has loaded is for the branch the owner selected |
| CLIENT-44 Reports date range | overview and reports › CLIENT-44: the Reports range drives the request, and the API answers for that range |
| CLIENT-42 overview pending count = linked page | overview and reports › CLIENT-42: the pending-reports tile counts this month, as the page it opens lists |
| Q8 sale form branch scope | sale form (Q8) › the sale form offers no branch choice, and the API refuses a branch-scoped sale |
| CLIENT-19 at least 5 codes, vi/ja/en, no raw message | `admin-errors-masking.spec.ts` › CLIENT-19 › vi / ja / en: five API refusals each read as the catalogue's sentence (VERSION_CONFLICT, RESOURCE_HAS_OPEN_APPOINTMENTS, STAFF_HAS_HISTORY, PAYROLL_HAS_PENDING_REPORTS, SELF_APPROVAL_FORBIDDEN). Also CLIENT-32 en/ja/vi. FINDING E3-WEB-4: catalogue text › the customer-credentials hint reads 3–60 in every console language |
| BR-46 STAFF masked, MANAGER/OWNER full | BR-46 › STAFF reads a booking's phones masked; MANAGER and OWNER read its contact phone in full. FINDING E3-WEB-5: › Messages shows a STAFF login the customer's phone masked |
| Known: CRM list masks for MANAGER | KNOWN: BR-46 › the customer list shows a MANAGER the full phone; › the booking panel shows a MANAGER the customer's full phone (same cause) |
| Known: Messages "call" button | not reproduced: BR-46 › the Messages call button dials the full number for a MANAGER passes, API and UI |
| Resilience: appointments | appointments resilience › a reload keeps the deep-linked visit, back returns to it, a double-clicked check-in checks in once, and an empty day says so. FINDING E3-WEB-7: › back pressed while the next page is still signing in keeps the login |
| Resilience: money screens | refund resilience › a double-clicked Refund records one refund and gives the points back once; › a reload half-way through the refund form refunds nothing and starts the form over. money resilience › a double-clicked Pay confirm pays once: one PAID period and one PAYROLL_PAID audit row; › a branch with no data: sales reports and payroll show their empty text, not an error. Each double-click sent exactly one request, recorded as a test annotation. |
| Resilience: staff, lookup, invoice, reports, sale form | partly covered: stale If-Match reloads on shifts and skills, and the empty roster after a shift delete. Not covered: double-click, back and reload on the staff, lookup, invoice, Reports and sale-form screens. No money moves on these, so the time went to the money screens and the site. |
