# Batch 5 findings: full-stack browser e2e of the admin console and the customer site

Date: 2026-12-16/17. Under test: FE main 3673eb5 (branch `test/web-e2e-batch5`), platform main a6f63f2 (worktree be-b5-stack, read-only), local Postgres, local API, `next build` + `next start`. No production call: the suite's guard aborts any non-local browser request and fails the test.

Stack: Postgres `yabai-e2e-b5-web-pg` on 5451, API on 4111, web on 3111. The Excel export needs object storage: with the coordinator's approval the API wrote to a throwaway local S3 (`adobe/s3mock`, container `yabai-e2e-b5-web-minio`, 127.0.0.1:9451 only, no credentials; the `minio/minio` image is no longer on Docker Hub and quay.io answered 401). Removed at teardown.

Screenshots are under the FE worktree `e2e/artifacts/` (gitignored).

## Summary

- Step 1, regression (existing suite, 90 tests, against main): 83 passed, 7 red. None is an application regression.
  - 6 in `admin-staff.spec.ts`: the tests still looked for the old inline staff detail. FE #88 moved it into a drawer with tabs (shifts under "Shifts", month calendar by default, delete with a confirm step, the row's Edit opens the drawer). Test outdated, updated. All 9 green after the update.
  - `site-booking.spec.ts` E3-WEB-6: "expected to fail, but passed". The API now sends `details.total` with QUOTE_EXPIRED. **E3-WEB-6 is fixed**; marker removed.
  - E3-WEB-5 still "failed as expected" but for a new reason: the test expected a Call button, and FE #85 now hides it for STAFF. The API masks the conversation read for STAFF. **E3-WEB-5 is fixed**; the test now checks the #85 behaviour (see coverage).
- Step 2: 4 new spec files, the booking-modal spec extended, 25 new tests. Three new findings, all low.
- Final suite: 11 spec files, 115 tests. See "Runs" for the commands and counts.

## Findings

### E5-WEB-1 — low — BUG — the staff shift calendar takes "today" from Tokyo, not from the branch's time zone

- Steps: a branch in `Asia/Ho_Chi_Minh` with one technician. Browser clock at 00:30 Tokyo on the 15th (= 22:30 on the 14th in Ho Chi Minh City). `/admin/staff` → the technician's row "Chỉnh sửa" → tab "Ca làm".
- Expected: the month calendar marks the branch's today (the 14th) and lets the manager add a shift on it (staff-detail-drawer SPEC R2 "today marked"; the shift API works on the branch's local date; the booking modal already uses the branch zone for Hôm nay/Ngày mai, FE #86 R1).
- Actual: the 15th has `aria-current=date`; the 14th, still today at the branch, is a past day and its "Thêm ca ngày 14/12" button is disabled. Cause (read, not changed): `StaffShiftsPanel` and `ShiftOrLeaveDialog` call `todayAtSalon()` with the default `Asia/Tokyo` (`src/i18n/config.ts`), not the branch timezone. It happens for two hours every day for a Vietnam branch (more for zones further from Tokyo). Screenshot: `e2e/artifacts/findings/E5-WEB-1-shift-calendar-today-tokyo.png`.
- Test: `admin-staff-drawer.spec.ts` › month shift calendar (revision 2, R2) › a branch in another time zone: the calendar marks the branch's today, not Tokyo's.

### E5-WEB-2 — low — BUG — the drawer's Services tab writes minutes as "60p" in Japanese and English

- Steps: console language ja. `/admin/staff` → a technician → tab 施術メニュー.
- Expected: the duration in the reader's language, e.g. "60分" (the catalogue has `admin.appointments.booking.minutes` = `{count}分`); staff-detail-drawer SPEC R3 "i18n vi/ja/en".
- Actual: "60p" (Vietnamese "phút"), in every language. `StaffSkillsPanel.tsx:141` hard-codes `{service.durationMinutes}p`. Screenshot: `e2e/artifacts/findings/E5-WEB-2-skills-duration-p-in-ja.png`.
- Test: `admin-staff-drawer.spec.ts` › i18n (R3) › ja: the Services tab writes a service's duration in Japanese, not with the Vietnamese 'p' (phút).

### E5-WEB-3 — low — BUG — after the API refuses a shift delete, keyboard focus is left on the page body and Escape no longer closes the dialog

- Steps: a technician with a shift tomorrow 09:00–17:00 and a booking at 10:00. Drawer → "Ca làm" → the shift → "Xoá ca" → "Xác nhận xóa".
- Expected: the dialog shows the SHIFT_HAS_APPOINTMENTS reason with the booking link, and keyboard focus stays inside the dialog, so Escape closes it (staff-detail-drawer SPEC: "Tab stays inside the drawer while open"; WAI-ARIA dialog pattern).
- Actual: the reason and the link show, but `document.activeElement` is `<body>` (10 of 10 tries, still after 15 s). Escape does nothing; the dialog closes only by mouse ("Quay lại" / "Huỷ"). Likely cause (read, not changed): the confirm button is disabled while the request runs, so it drops focus, and nothing moves it back when the request fails. Screenshot: `e2e/artifacts/findings/E5-WEB-3-focus-on-body-after-refusal.png`.
- Test: `admin-staff-drawer.spec.ts` › month shift calendar (revision 2, R2) › keyboard: after the API refuses a delete, focus stays in the dialog and Escape closes it (E5-WEB-3).
- Note: an earlier version of this test took a page screenshot before reading focus, which put focus back on the page, so it passed in full runs A/B and final run A. The re-run of final run B caught it.
- Update 2026-12-17: it is a race that depends on the machine's speed. On an idle machine focus stays in the dialog (10 of 10, with the API answer delayed 0, 50, 300 or 800 ms). With the browser CPU slowed 10x (CDP `Emulation.setCPUThrottlingRate`, as on a busy PC or a slow laptop) focus falls to `<body>` every time (5 of 5) and is still there 3 s after the CPU is back to full speed. Yesterday's 10 of 10 ran on a loaded machine. The test now slows the CPU 10x only around the refused delete, so it reproduces every time.

## Earlier findings, status on main

| ID | Status | Test |
|---|---|---|
| E3-WEB-5 | fixed (API masks STAFF, FE #85 hides Call) | `admin-errors-masking.spec.ts` › Messages shows a STAFF login the customer's phone masked, with no Call button (#85) |
| E3-WEB-6 | fixed | `site-booking.spec.ts` › the server's QUOTE_EXPIRED for a quoted create names the new total in details.total (C7) |
| E3-WEB-1..4, 7, 8, E3-CO-2..7 | already fixed in batch 4 (no marker left), green here | as in batch 3/4 |
| E3-CO-1 (QUESTION) | still open | checkout-journey › the Appointments detail names the visit's price and the points the customer chose to redeem |
| KNOWN client-13-other-rows | still open | admin-appointments › a STAFF login sees real names on the rows it has not selected |
| KNOWN crm-list-masks-manager (×2) | still open (phone masking in reads is "Not decided", QUESTION-CLIENT-9) | admin-errors-masking › BR-46 › the booking panel / the customer list shows a MANAGER the full phone |
| KNOWN web-name-field | still open | site-booking › the name typed on step 2 reaches the booking |
| KNOWN web-sms-confirm-page | still open | site-booking › the SMS confirmation link opens a page |

Each still-open item was run with `E2E_EXPOSE=1` and fails for its original reason.

## Not findings (checked, as designed or not decided)

- Task asked for "a floating save bar that appears only when dirty". FE #88 R1 chose a non-sticky footer (the spec allows "or non-sticky if cleaner"): "Lưu kỹ năng" is always there and disabled until a change. Covered as such.
- Switching person (‹ ›) with an unsaved change drops it silently. The drawer does this on purpose ("a new person gets fresh form state", StaffDetailDrawer). Covered: nothing is written for either person.
- The customer site does not show `nextAvailableAt` (#98 feeds the mobile staff step, mobile #82). The API agrees with the site's grid: `nextAvailableAt` is the first slot the site offers.
- The payment export "SĐT" column and phone masking by role: QUESTION-CLIENT-9 is "Not decided".

## Coverage

| PR / item | Test(s) |
|---|---|
| #96 H1/H2 defaults 09:00–23:00, validation | admin-opening-hours › branch form › vi: create defaults to 09:00 – 23:00, refuses closing before opening, …; › the API refuses hours off the 15-minute grid, overnight, or reversed with VALIDATION_FAILED (H2) |
| #87 W1 BranchModal open/close, selects, validation, list column, edit, double-click save | admin-opening-hours › branch form › vi: create defaults … (open, Escape closes without saving, reopen, PATCH, list "10:00 – 21:45", dblclick creates one branch) |
| #87 W2 hint near "Giờ khác"; OUTSIDE_OPENING_HOURS localized vi/ja/en | admin-opening-hours › appointment modal › vi / ja / en: the modal shows the branch hours next to 'other time', and a visit past closing reads OUTSIDE_OPENING_HOURS … |
| #96 H3/H5 grid limited to hours; a visit ending at closing books | same tests (grid 10:00…17:00 only, 17:00 books and ends 18:00) |
| #96 H3 customer site, branch time zone with a New York browser | admin-opening-hours › customer site › vi / ja: slots run from opening to the last start that ends by closing, in the branch time zone; eligible-staff nextAvailableAt is the first slot |
| #98 nextAvailableAt | same (API vs site grid); the site does not display it |
| #88 drawer: row "Chỉnh sửa", no auto-open, 6 tabs, ‹ › keep tab, ends disabled, keyboard, Escape | admin-staff-drawer › drawer shell › no auto-open; the row's Chỉnh sửa opens Tổng quan; … |
| #88 widths 1280 / 390, 44px controls, no page side-scroll | admin-staff-drawer › drawer shell › 1280px … / 390px … |
| #88 R1 save footer, dirty state, switching while dirty | admin-staff-drawer › save footer (revision 2, R1) |
| #88 R2 month calendar: T2…CN, today, past days locked, add on empty day, edit, delete confirm, Quay lại keeps edit | admin-staff-drawer › month shift calendar › T2…CN header, today marked, … |
| #88 SHIFT_HAS_APPOINTMENTS with links (edit and delete), double-click delete | admin-staff-drawer › month shift calendar › SHIFT_HAS_APPOINTMENTS from the calendar: … |
| #88 keyboard after a refusal | E5-WEB-3 test |
| #88 reload, back | admin-staff-drawer › month shift calendar › reload with the drawer open keeps the roster usable; … |
| #88 R3 i18n | E5-WEB-2 test |
| #89 W1 receipt: print called, print media, 72mm, monospace, lines, no phone, PayPay without cash lines | admin-payment-history › receipt (W1) |
| #89 W2 / #97 P1-P2 filters, export body = list filters, status, Lấy link tải, file, 17 columns, totals row = list totals, filter change hides file | admin-payment-history › filters and export › filters narrow the list and the export sends exactly the list's filters; … |
| export error cleared by a filter change; double-click Xuất Excel | admin-payment-history › filters and export › a refused export shows its reason, … |
| storage not configured → FAILED + localized reason (vi, ja) | admin-payment-history › filters and export › storage not configured: … (runs with `E2E_EXPORT_STORAGE=none`) |
| #97 P1 permissions STAFF / MANAGER / OWNER | admin-payment-history › permissions › STAFF sees no history and no export, … |
| #97 P4 empty result | admin-payment-history › permissions › empty branch: … (run with s3) |
| #86 / #95 A1, A2, W9: quote total (sale), not "Tạm tính", double-click once, card in Messages | admin-booking-modal › as MANAGER: the total is the quoted sale price (not 'Tạm tính'), a double-click books once, and the booking card shows in Messages |
| #85 masked Call: STAFF / MANAGER / OWNER | admin-errors-masking › Messages shows a STAFF login the customer's phone masked, with no Call button (#85); › the Messages call button dials the full number for a MANAGER; › the OWNER sees the full number and the Call button (#85) |
| Customer site booking, any staff and chosen staff, vi and ja | site-booking › customer booking (vi / ja) › any technician … / a specific technician … (existing, green) |
| #93 availability reservations | site-booking › any technician when the first option was just taken (existing, green); not covered further in the browser |
| Resilience | reload/back (drawer), double-click (branch save, shift delete, export, counter create), empty states (payment history, export) |
| Not covered | Download through the browser's own download prompt: the file is read from the same signed URL the "Tải file" link opens (the link opens a new tab). `tel:` dialling itself (not observable headless); the number the button dials is the one shown. |

## Paused (2026-12-17), then resumed

The owner paused the run on the night of 2026-12-16. Since final run A: E5-WEB-3 added; the older site test `resilience › a reload mid-flow…` failed 1 in 3 after back/forward and now waits for the step-2 URL after `goForward`. Resumed on the morning of 2026-12-17 on a fresh stack. Test fixes made then (test code only, no app change; none is a new finding):

- `site-booking › on day +60 every time shown can be booked: the last one books` failed when run before 09:00 branch time. The 60-day window ends at now + 60 days, and the branch's default opening time (09:00, #96) is later than that end on day +60, so the day shows no time. The app is right; the test now opens that branch 00:00–23:45.
- `admin-opening-hours › branch form › vi: …` failed once: `pickAdminOption` picked "10:00" while the closing-time popover was still animating out, so two lists had that option. The helper (`e2e/support/admin.ts`) now waits until the picked popover is gone.
- `admin-money › payroll › CLIENT-40/41 (en)` failed once in a full run: the export stayed QUEUED past the 45 s poll. The cause is the test's place in the run, not the export. The API's outbox worker handles 20 due messages every 15 s, oldest first. The tests just before had queued 119 messages in one minute, and the export waited 49 s (from `outbox_messages`: created 02:02:53Z, processed 02:03:43Z). The test now waits for the outbox backlog to clear before it presses Export (4/4 after the fix).
- E5-WEB-3 was made reproducible every time (see its update above).
- The resilience test passed in every run since the fix.
- The Docker Desktop engine stopped mid-run again (09:07). The coordinator restarted it. That run is not counted.

## Runs

Commands (FE worktree, stack as in `e2e/README.md` with these ports):

```sh
E2E_WEB_URL=http://localhost:3111 E2E_API_URL=http://localhost:4111/api/v1 \
E2E_DATABASE_URL=postgres://yabai:yabai@localhost:5451/yabai_nail \
E2E_EXPORT_STORAGE=s3 pnpm e2e:local
# the storage-off test, API started without OBJECT_STORAGE_*:
E2E_EXPORT_STORAGE=none pnpm e2e:local e2e/admin-payment-history.spec.ts
```

API env for `s3`: `OBJECT_STORAGE_ENDPOINT=http://localhost:9451 OBJECT_STORAGE_BUCKET=yabai-e2e-exports OBJECT_STORAGE_FORCE_PATH_STYLE=true OBJECT_STORAGE_REGION=us-east-1 OBJECT_STORAGE_ACCESS_KEY_ID=local-dummy OBJECT_STORAGE_SECRET_ACCESS_KEY=local-dummy MEDIA_STORAGE_DRIVER=local`, plus the CI values (`NODE_ENV=test`, `JWT_SECRET=ci-only-…`, `OUTBOX_ENCRYPTION_KEY=ci-only-…`, `ADMIN_DEMO_PASSWORD=123456`).

| Run | Result |
|---|---|
| Regression run 1 (main, before changes) | 83 passed, 7 failed (see Summary) |
| Full run A (before the E5-WEB-2 test) | 113 passed, 1 skipped, 6.9 min |
| Full run B | 113 passed, 1 skipped, 6.8 min |
| Final run A | 114 passed, 1 skipped, 7.1 min |
| Final run B | interrupted: the Docker Desktop engine stopped mid-run (55 passed, then every test lost the database). Re-run after Docker came back: 113 passed, 1 failed (the focus test, now E5-WEB-3), 1 skipped |
| Resumed run (2026-12-17 08:32) | 112 passed, 2 failed (day +60 before 09:00 branch time; E5-WEB-3 passed on an idle machine), 1 skipped; both tests fixed |
| Resumed run, then fixes | 114 passed, 1 skipped, 6.3 min; the next run lost Docker at 09:07 after the payroll export failure above (not counted) |
| Last run 1 (final code, 2026-12-17) | 114 passed, 1 skipped, 8.4 min |
| Last run 2 (final code, 2026-12-17) | 114 passed, 1 skipped, 7.0 min |
| Storage off, payment spec `--repeat-each 2` | 8 passed, 4 skipped (the s3-only tests), 1.4 min |

Known failures (`test.fail`) count as passed: E5-WEB-1, E5-WEB-2, E5-WEB-3, E3-CO-1 and the 5 KNOWN items above.
