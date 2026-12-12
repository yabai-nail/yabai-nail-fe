# Admin booking modal, Revision 2 verification

Scope: R1-R6 on PR #86, create mode only. AppointmentFormModal's edit/reschedule controls and submit path are unchanged.

| Item | Delivered | Evidence |
| --- | --- | --- |
| R1 | Inline HeroUI v3 Calendar, vi/ja/en locale, Monday first, salon-local Today/Tomorrow, inclusive 60-day maximum and disabled past dates; calendar left/times right on desktop, stacked on mobile | Component tests cover bounds, clamped initial dates, quick dates, Japanese/Vietnamese labels and a browser/salon date mismatch; browser checks the disabled day +61 |
| R2 | Branch-local morning before 12:00, afternoon before 18:00, evening from 18:00; absent groups hidden, full slots disabled and struck through; existing loading/error/retry/empty states retained | Boundary tests at 11:59/12:00 and 17:59/18:00, disabled full slot and hidden empty groups |
| R3 | Customer, service/add-ons, date/time, technician order; any-staff day data retained alongside the specific-staff grid; busy-at-time and no-slots-on-day states; valid selected time survives a staff change, invalid times cannot revive from cached ANY data | Component tests and real API/browser staff-first and time-first selection; ANY still uses the API's first ranked staff option and incoming technician order is preserved |
| R4 | Compact avatar/name tiles, 3-4 desktop columns, 2 mobile columns; name search appears at 8 eligible staff and ignores accents including Vietnamese d-with-stroke | Search threshold, filtering and ordering component tests; screenshots use 12 qualified technicians, one afternoon-only and one without a shift |
| R5 | HeroUI SearchField and ListBox, accent-insensitive name search, category chips, compact price/duration rows in a fixed 256px scroll area capped at 320px; arrows move focus and Enter selects | Keyboard/search/category/empty-result component tests; browser seeds 32 services across 4 categories and checks list count and constrained scroll height |
| R6 | 13 new keys in each of vi/ja/en, UTF-8 and CRLF; updated screenshots, browser regressions and Vietnamese PR description | i18n check, diff/encoding review, unchanged edit-mode component and Japanese reschedule browser regression |

The coordinator approved promoting the already locked transitive dependency @internationalized/date 3.12.3 to an exact direct dependency for CalendarDate/parseDate. Installation was offline with zero downloads; other dependency versions remain unchanged.

Tests were written first: the initial revised component suite failed 12 scenarios and passed 10 on the previous implementation. The final booking suite has 27 passing scenarios. The existing customer picker, add-on selection, manual-time path, quote fallback, note and edit mode remain covered.

Final local validation:

- pnpm lint, pnpm ui:check, pnpm i18n:check and pnpm build pass.
- Two final pnpm test runs: 196 files / 1,506 tests passed in 24.48s and 21.53s.
- pnpm exec playwright test e2e/admin-booking-modal.spec.ts e2e/admin-appointments.spec.ts --grep 'counter booking:|as MANAGER:|salon reschedule past': 3/3 passed twice, in 9.2s and 9.3s.
- Real counter booking persisted as CONFIRMED/COUNTER with the selected service and a technician available at 09:00.
- The manager regression covers customer lookup, turnaround conflict, released hold and disabled day +61; the Japanese edit/reschedule regression is unchanged.
- Mobile width 390px: no horizontal overflow, staff tiles and the create button remain reachable. Screenshots were captured with animations disabled and visually reviewed.

Screenshots (synthetic local data only):

- docs/screenshots/admin-booking-modal-services.png: 32-service catalogue, search/category chips, calendar and summary.
- docs/screenshots/admin-booking-modal-desktop.png: calendar/time groups, all 12 staff, disabled reasons and summary.
- docs/screenshots/admin-booking-modal-mobile.png: stacked calendar and times.
- docs/screenshots/admin-booking-modal-mobile-staff.png: compact staff tiles and search.
- docs/screenshots/admin-booking-modal-mobile-summary.png: total and reachable create button.

Local stack: Postgres container yabai-e2e-web-pg on 5439, existing be-web-stack API on 4101 used without editing its checkout, web on 3101. The API was started with a restricted environment, CI-only secrets and no provider credentials. API/web processes were stopped and the task's container removed after verification.

Integration note carried over from Revision 1: be-web-stack predates API A1/A2, so the local browser verifies the estimated-price fallback. The Messages booking-card integration belongs to the separate API work; Revision 2 does not change that integration and has no remaining R1-R6 work.
